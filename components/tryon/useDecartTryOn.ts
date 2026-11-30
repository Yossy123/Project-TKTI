"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDecartClient,
  models,
  type ConnectionQualityReport,
  type RealTimeClient,
} from "@decartai/sdk";
import type { Product } from "@/db/schema";
import { resolveProductImageUrl } from "@/lib/format";

export type FacingMode = "user" | "environment";

export type TryOnPhase =
  | "idle"
  | "preparing_camera"
  | "connecting"
  | "changing_garment"
  | "ready"
  | "error";

export type TryOnErrorKind =
  | "permission_denied"
  | "unsupported"
  | "quota_exceeded"
  | "connection_failed"
  | null;

export type SessionEndedReason = "timeout" | "idle" | null;

const MAX_SESSION_FALLBACK_SEC = 180;
const IDLE_TIMEOUT_SEC = 30;

class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

/**
 * Loads a product garment image and normalizes it onto a clean #FFFFFF white
 * canvas (>= 512px, <= 1024px) exported as JPEG File for Decart lucy-vton-latest.
 */
async function urlToGarmentFile(url: string, slug: string): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      const natW = img.naturalWidth || 768;
      const natH = img.naturalHeight || 768;

      let targetW = natW;
      let targetH = natH;
      const minDim = Math.min(targetW, targetH);
      if (minDim < 512) {
        const scale = 512 / minDim;
        targetW = Math.round(targetW * scale);
        targetH = Math.round(targetH * scale);
      }
      const maxDim = Math.max(targetW, targetH);
      if (maxDim > 1024) {
        const scale = 1024 / maxDim;
        targetW = Math.round(targetW * scale);
        targetH = Math.round(targetH * scale);
      }

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D tidak tersedia di browser ini"));
        return;
      }

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Gagal memproses gambar baju"));
            return;
          }
          resolve(new File([blob], `${slug}.jpg`, { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.9
      );
    };

    img.onerror = () =>
      reject(new Error(`Gagal memuat foto baju (${slug})`));
    img.src = url;
  });
}

export function useDecartTryOn(initialProduct: Product | null) {
  const [phase, setPhase] = useState<TryOnPhase>("idle");
  const [errorKind, setErrorKind] = useState<TryOnErrorKind>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionEndedReason, setSessionEndedReason] =
    useState<SessionEndedReason>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>("user");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [activeProduct, setActiveProduct] = useState<Product | null>(
    initialProduct
  );
  const [remainingSessionSec, setRemainingSessionSec] = useState<number>(
    MAX_SESSION_FALLBACK_SEC
  );
  const [remainingDailySec, setRemainingDailySec] = useState<number | null>(
    null
  );
  const [idleRemainingSec, setIdleRemainingSec] =
    useState<number>(IDLE_TIMEOUT_SEC);
  const [qualityReport, setQualityReport] =
    useState<ConnectionQualityReport | null>(null);

  const rtClientRef = useRef<RealTimeClient | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<FacingMode>("user");
  const sessionIdRef = useRef<string | null>(null);
  const productsTriedRef = useRef<Set<string>>(new Set());
  const garmentCacheRef = useRef<Map<string, File>>(new Map());
  const activeProductRef = useRef<Product | null>(initialProduct);
  const applySeqRef = useRef(0);
  const runIdRef = useRef(0);
  const phaseRef = useRef<TryOnPhase>("idle");
  const sessionEndsAtMsRef = useRef<number>(0);
  const idleEndsAtMsRef = useRef<number>(0);

  phaseRef.current = phase;

  const reportSessionEnd = useCallback((useBeacon: boolean) => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    sessionIdRef.current = null;

    const payload = JSON.stringify({
      sessionId: sid,
      productsTried: Array.from(productsTriedRef.current),
    });

    if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/tryon-session/end", blob);
      return;
    }

    fetch("/api/tryon-session/end", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }, []);

  const stopCameraTracks = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
  }, []);

  const disconnectSession = useCallback(
    (options?: { useBeacon?: boolean; reason?: SessionEndedReason }) => {
      // Cancel any in-flight camera request or WebRTC dial so it cannot leak after exit/hide
      runIdRef.current += 1;
      applySeqRef.current += 1;

      if (rtClientRef.current) {
        try {
          rtClientRef.current.disconnect();
        } catch {
          // Ignore already disconnected errors
        }
        rtClientRef.current = null;
      }

      stopCameraTracks();
      setRemoteStream(null);
      setQualityReport(null);
      reportSessionEnd(Boolean(options?.useBeacon));

      if (options?.reason) {
        setSessionEndedReason(options.reason);
      }
      setPhase("idle");
    },
    [stopCameraTracks, reportSessionEnd]
  );

  const getGarmentFile = useCallback(async (product: Product): Promise<File> => {
    const cached = garmentCacheRef.current.get(product.slug);
    if (cached) return cached;

    const resolvedUrl = resolveProductImageUrl(product.tryOnImage);
    const file = await urlToGarmentFile(resolvedUrl, product.slug);
    garmentCacheRef.current.set(product.slug, file);
    return file;
  }, []);

  const applyProduct = useCallback(
    async (product: Product) => {
      setActiveProduct(product);
      activeProductRef.current = product;
      productsTriedRef.current.add(product.slug);

      // Reset 30-second idle countdown whenever user selects/swaps a garment
      idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
      setIdleRemainingSec(IDLE_TIMEOUT_SEC);

      const rtClient = rtClientRef.current;
      if (!rtClient) return;

      const seq = ++applySeqRef.current;
      setPhase("changing_garment");

      try {
        const garmentFile = await getGarmentFile(product);
        if (seq !== applySeqRef.current || !rtClientRef.current) return;

        // Always send BOTH prompt and image together since set() replaces full state
        await rtClientRef.current.set({
          prompt: product.tryOnPrompt,
          image: garmentFile,
          enhance: false,
        });

        if (seq === applySeqRef.current && rtClientRef.current) {
          setPhase("ready");
        }
      } catch (err) {
        console.error("[useDecartTryOn] Gagal ganti baju:", err);
        if (seq === applySeqRef.current && rtClientRef.current) {
          setPhase("ready");
        }
      }
    },
    [getGarmentFile]
  );

  const openCamera = useCallback(
    async (mode: FacingMode, runId: number): Promise<MediaStream | null> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof window === "undefined" ||
        typeof window.RTCPeerConnection === "undefined"
      ) {
        if (runId !== runIdRef.current) return null;
        setErrorKind("unsupported");
        setErrorMessage(
          "Browser kamu belum mendukung kamera atau WebRTC untuk Live Try-On. Gunakan Chrome terbaru di Android atau Safari terbaru di iOS."
        );
        setPhase("error");
        return null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 720 },
            height: { ideal: 1280 },
          },
          audio: false,
        });
        if (runId !== runIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return null;
        }
        stopCameraTracks();
        localStreamRef.current = stream;
        facingModeRef.current = mode;
        setFacingMode(mode);
        setLocalStream(stream);
        return stream;
      } catch (err) {
        if (runId !== runIdRef.current) return null;
        const domErr = err as DOMException | Error;
        if (
          domErr?.name === "NotAllowedError" ||
          domErr?.name === "PermissionDeniedError"
        ) {
          setErrorKind("permission_denied");
          setErrorMessage(
            "Izin kamera ditolak. Aktifkan akses kamera di browser kamu untuk mencoba baju secara live."
          );
        } else {
          setErrorKind("connection_failed");
          setErrorMessage(
            "Kamera tidak bisa dibuka. Pastikan tidak ada aplikasi lain yang sedang memakai kamera."
          );
        }
        setPhase("error");
        return null;
      }
    },
    [stopCameraTracks]
  );

  const connectWithStream = useCallback(
    async (
      stream: MediaStream,
      preserveSessionId: boolean,
      runId: number
    ) => {
      if (runId !== runIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      setPhase("connecting");
      setErrorKind(null);
      setErrorMessage(null);

      try {
        const client = createDecartClient({
          apiKeyProvider: async () => {
            const res = await fetch("/api/decart-token", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                preserveSessionId && sessionIdRef.current
                  ? { sessionId: sessionIdRef.current }
                  : {}
              ),
            });

            const data = await res.json().catch(() => ({}));
            if (res.status === 429) {
              throw new QuotaExceededError(
                data.error ??
                  "Kuota try-on harian (10 menit/hari) kamu sudah habis."
              );
            }
            if (!res.ok || !data.apiKey) {
              throw new Error(
                data.error ?? "Gagal mendapatkan token sesi try-on."
              );
            }

            if (data.sessionId) {
              sessionIdRef.current = data.sessionId;
            }
            if (typeof data.maxSessionSec === "number") {
              sessionEndsAtMsRef.current =
                Date.now() + data.maxSessionSec * 1000;
              setRemainingSessionSec(data.maxSessionSec);
            }
            if (typeof data.remainingDailySec === "number") {
              setRemainingDailySec(data.remainingDailySec);
            }

            return data.apiKey as string;
          },
        });

        const model = models.realtime("lucy-vton-latest");
        const rtClient = await client.realtime.connect(stream, {
          model,
          mirror: "auto",
          onRemoteStream: (editedStream) => {
            if (runId === runIdRef.current) {
              setRemoteStream(editedStream);
            }
          },
          onConnectionQuality: (report) => {
            if (runId === runIdRef.current) {
              setQualityReport(report);
            }
          },
        });

        // User left, hid tab, or switched camera while connect() was in flight
        if (runId !== runIdRef.current) {
          try {
            rtClient.disconnect();
          } catch {
            // Ignore
          }
          stream.getTracks().forEach((track) => track.stop());
          stopCameraTracks();
          reportSessionEnd(true);
          return;
        }

        rtClient.on("error", (sdkErr) => {
          if (runId !== runIdRef.current) return;
          console.error("[Decart SDK error]:", sdkErr);
          setErrorKind("connection_failed");
          setErrorMessage("Koneksi live terputus. Coba sambungkan lagi ya.");
          disconnectSession({ useBeacon: false });
          setPhase("error");
        });

        rtClient.on("sessionEnded", () => {
          if (runId !== runIdRef.current) return;
          disconnectSession({ useBeacon: false, reason: "timeout" });
        });

        rtClientRef.current = rtClient;
        if (sessionEndsAtMsRef.current <= Date.now()) {
          sessionEndsAtMsRef.current =
            Date.now() + MAX_SESSION_FALLBACK_SEC * 1000;
        }
        idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
        setIdleRemainingSec(IDLE_TIMEOUT_SEC);
        setPhase("ready");

        if (activeProductRef.current) {
          await applyProduct(activeProductRef.current);
        }
      } catch (err) {
        if (runId !== runIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        stopCameraTracks();
        if (err instanceof QuotaExceededError) {
          setErrorKind("quota_exceeded");
          setErrorMessage(err.message);
        } else {
          setErrorKind("connection_failed");
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Koneksi ke server try-on gagal. Coba lagi ya."
          );
        }
        setPhase("error");
      }
    },
    [applyProduct, disconnectSession, reportSessionEnd, stopCameraTracks]
  );

  const startTryOn = useCallback(async () => {
    const runId = ++runIdRef.current;
    setSessionEndedReason(null);
    setErrorKind(null);
    setErrorMessage(null);
    productsTriedRef.current = new Set();
    setPhase("preparing_camera");

    const stream = await openCamera(facingModeRef.current, runId);
    if (!stream || runId !== runIdRef.current) return;

    await connectWithStream(stream, false, runId);
  }, [openCamera, connectWithStream]);

  const switchCamera = useCallback(async () => {
    const runId = ++runIdRef.current;
    const nextMode: FacingMode =
      facingModeRef.current === "user" ? "environment" : "user";

    if (rtClientRef.current) {
      try {
        rtClientRef.current.disconnect();
      } catch {
        // Ignore
      }
      rtClientRef.current = null;
    }

    setRemoteStream(null);
    setPhase("preparing_camera");

    let stream = await openCamera(nextMode, runId);
    if (!stream && runId === runIdRef.current) {
      stream = await openCamera("user", runId);
    }
    if (!stream || runId !== runIdRef.current) return;

    // Reconnect preserving active sessionId so mirror: "auto" adapts to new facingMode
    await connectWithStream(stream, true, runId);
  }, [openCamera, connectWithStream]);

  // Wall-clock ticker for 3-minute max session & 30-second idle auto-disconnect.
  // Depends only on `isLive` so garment swaps never clear/drift the interval.
  const isLive = phase === "ready" || phase === "changing_garment";

  useEffect(() => {
    if (!isLive) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const remainingSec = Math.max(
        0,
        Math.ceil((sessionEndsAtMsRef.current - now) / 1000)
      );
      setRemainingSessionSec(remainingSec);
      if (remainingSec <= 0) {
        disconnectSession({ useBeacon: false, reason: "timeout" });
        return;
      }

      if (phaseRef.current === "changing_garment") {
        idleEndsAtMsRef.current = now + IDLE_TIMEOUT_SEC * 1000;
        setIdleRemainingSec(IDLE_TIMEOUT_SEC);
        return;
      }

      const idleSec = Math.max(
        0,
        Math.ceil((idleEndsAtMsRef.current - now) / 1000)
      );
      setIdleRemainingSec(idleSec);
      if (idleSec <= 0) {
        disconnectSession({ useBeacon: false, reason: "idle" });
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [isLive, disconnectSession]);

  // Auto-disconnect & stop camera when tab is hidden, page unloads, or component unmounts
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (rtClientRef.current || localStreamRef.current) {
          disconnectSession({ useBeacon: true });
        }
      }
    };

    const handlePageHide = () => {
      if (rtClientRef.current || localStreamRef.current) {
        disconnectSession({ useBeacon: true });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      disconnectSession({ useBeacon: true });
    };
  }, [disconnectSession]);

  const isWeakConnection = Boolean(
    qualityReport &&
      !qualityReport.warmingUp &&
      (qualityReport.quality === "poor" ||
        qualityReport.quality === "critical")
  );

  return {
    phase,
    errorKind,
    errorMessage,
    sessionEndedReason,
    clearSessionEndedReason: () => setSessionEndedReason(null),
    facingMode,
    localStream,
    remoteStream,
    activeProduct,
    remainingSessionSec,
    remainingDailySec,
    idleRemainingSec,
    isWeakConnection,
    startTryOn,
    applyProduct,
    switchCamera,
    disconnectSession,
  };
}
