"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createFalClient,
  type ManagedRealtimeSession,
} from "@fal-ai/client";
import {
  lucyRealtime,
  type LucyRealtimeSession,
} from "@fal-ai/client/realtime/lucy";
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
  | "billing_locked"
  | "connection_failed"
  | null;

export type SessionEndedReason = "timeout" | "idle" | null;

interface LucyVtonInput {
  prompt?: string;
  reference_image_url?: string | null;
}

const FAL_TRYON_ENDPOINT = "decart/lucy2-vton/realtime";
const FAL_TOKEN_EXPIRATION_SEC = 120;
const MAX_SESSION_FALLBACK_SEC = 180;
const IDLE_TIMEOUT_SEC = 30;

class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

class BillingLockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingLockedError";
  }
}

/**
 * Loads a product garment image onto a clean #FFFFFF white canvas (>= 512px, <= 768px)
 * and encodes it as a compact JPEG data URI for fal.ai Lucy 2.1 VTON Realtime.
 */
async function urlToGarmentDataUri(url: string, slug: string): Promise<string> {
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
      if (maxDim > 768) {
        const scale = 768 / maxDim;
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

      try {
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      } catch {
        reject(new Error(`Gagal memproses gambar baju (${slug})`));
      }
    };

    img.onerror = () => reject(new Error(`Gagal memuat foto baju (${slug})`));
    img.src = url;
  });
}

type ActiveFalSession = ManagedRealtimeSession<LucyRealtimeSession<LucyVtonInput>>;

export function useFalTryOn(initialProduct: Product | null) {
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
  const [isWeakConnection, setIsWeakConnection] = useState<boolean>(false);

  const sessionHandleRef = useRef<ActiveFalSession | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<FacingMode>("user");
  const sessionIdRef = useRef<string | null>(null);
  const productsTriedRef = useRef<Set<string>>(new Set());
  const garmentCacheRef = useRef<Map<string, string>>(new Map());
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

      if (sessionHandleRef.current) {
        const handle = sessionHandleRef.current;
        sessionHandleRef.current = null;
        void handle.close().catch(() => {});
      }

      stopCameraTracks();
      setRemoteStream(null);
      setIsWeakConnection(false);
      reportSessionEnd(Boolean(options?.useBeacon));

      if (options?.reason) {
        setSessionEndedReason(options.reason);
      }
      setPhase("idle");
    },
    [stopCameraTracks, reportSessionEnd]
  );

  const getGarmentDataUri = useCallback(
    async (product: Product): Promise<string> => {
      const cached = garmentCacheRef.current.get(product.slug);
      if (cached) return cached;

      const resolvedUrl = resolveProductImageUrl(product.tryOnImage);
      const dataUri = await urlToGarmentDataUri(resolvedUrl, product.slug);
      garmentCacheRef.current.set(product.slug, dataUri);
      return dataUri;
    },
    []
  );

  const applyProduct = useCallback(
    async (product: Product) => {
      setActiveProduct(product);
      activeProductRef.current = product;
      productsTriedRef.current.add(product.slug);

      // Reset 30-second idle countdown whenever user selects/swaps a garment
      idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
      setIdleRemainingSec(IDLE_TIMEOUT_SEC);

      const handle = sessionHandleRef.current;
      if (!handle) return;

      const seq = ++applySeqRef.current;
      setPhase("changing_garment");

      try {
        const garmentDataUri = await getGarmentDataUri(product);
        if (seq !== applySeqRef.current || !sessionHandleRef.current) return;

        // Swap garment live over the existing WebSocket + WebRTC session without reconnecting
        sessionHandleRef.current.send({
          prompt: product.tryOnPrompt,
          reference_image_url: garmentDataUri,
        });

        window.setTimeout(() => {
          if (seq === applySeqRef.current && sessionHandleRef.current) {
            setPhase("ready");
          }
        }, 650);
      } catch (err) {
        console.error("[useFalTryOn] Gagal ganti baju:", err);
        if (seq === applySeqRef.current && sessionHandleRef.current) {
          setPhase("ready");
        }
      }
    },
    [getGarmentDataUri]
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
      setIsWeakConnection(false);

      try {
        // Prepare initial garment payload before opening fal WebSocket
        let initialInput: LucyVtonInput = {
          prompt: "Keep the person looking natural as is",
        };
        if (activeProductRef.current) {
          const initialGarmentUri = await getGarmentDataUri(
            activeProductRef.current
          );
          if (runId !== runIdRef.current) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          productsTriedRef.current.add(activeProductRef.current.slug);
          initialInput = {
            prompt: activeProductRef.current.tryOnPrompt,
            reference_image_url: initialGarmentUri,
          };
        }

        const falClient = createFalClient();
        const lucy = lucyRealtime<LucyVtonInput>({
          endpoints: [FAL_TRYON_ENDPOINT],
        });

        const handle = falClient.realtime.open(lucy, {
          endpointId: FAL_TRYON_ENDPOINT,
          localStream: stream,
          input: initialInput,
          tokenExpirationSeconds: FAL_TOKEN_EXPIRATION_SEC,
          tokenProvider: async () => {
            const res = await fetch("/api/fal-token", {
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
            if (res.status === 402) {
              throw new BillingLockedError(
                data.error ??
                  "Saldo akun fal.ai habis. Silakan top up di fal.ai/dashboard/billing."
              );
            }
            if (!res.ok || !data.token) {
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

            return data.token as string;
          },
          onMedia: (editedStream) => {
            if (runId === runIdRef.current) {
              setRemoteStream(editedStream);
            }
          },
          onDiagnostic: (event) => {
            if (runId !== runIdRef.current) return;
            if (event.kind === "progress" && event.phase === "connection-state") {
              const state = event.detail?.state;
              if (state === "disconnected") {
                setIsWeakConnection(true);
              } else if (state === "connected") {
                setIsWeakConnection(false);
              }
            }
          },
          onError: (sdkErr) => {
            if (runId !== runIdRef.current) return;
            if (
              sdkErr instanceof QuotaExceededError ||
              sdkErr instanceof BillingLockedError
            ) {
              return;
            }
            console.error("[fal.ai realtime error]:", sdkErr);
            if (phaseRef.current === "ready" || phaseRef.current === "changing_garment") {
              setErrorKind("connection_failed");
              setErrorMessage(
                "Koneksi live terputus. Coba sambungkan lagi ya."
              );
              disconnectSession({ useBeacon: false });
              setPhase("error");
            }
          },
        });

        // Store handle synchronously so disconnectSession() can cancel negotiation if user leaves early
        sessionHandleRef.current = handle;

        await handle.ready;

        if (runId !== runIdRef.current) {
          void handle.close().catch(() => {});
          stream.getTracks().forEach((track) => track.stop());
          stopCameraTracks();
          reportSessionEnd(true);
          return;
        }

        if (sessionEndsAtMsRef.current <= Date.now()) {
          sessionEndsAtMsRef.current =
            Date.now() + MAX_SESSION_FALLBACK_SEC * 1000;
        }
        idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
        setIdleRemainingSec(IDLE_TIMEOUT_SEC);
        setPhase("ready");
      } catch (err) {
        if (runId !== runIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (sessionHandleRef.current) {
          const handle = sessionHandleRef.current;
          sessionHandleRef.current = null;
          void handle.close().catch(() => {});
        }
        stopCameraTracks();
        if (err instanceof QuotaExceededError) {
          setErrorKind("quota_exceeded");
          setErrorMessage(err.message);
        } else if (err instanceof BillingLockedError) {
          setErrorKind("billing_locked");
          setErrorMessage(err.message);
        } else {
          setErrorKind("connection_failed");
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Koneksi ke server fal.ai gagal. Coba lagi ya."
          );
        }
        setPhase("error");
      }
    },
    [disconnectSession, getGarmentDataUri, reportSessionEnd, stopCameraTracks]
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

    if (sessionHandleRef.current) {
      const prev = sessionHandleRef.current;
      sessionHandleRef.current = null;
      await prev.close().catch(() => {});
    }

    setRemoteStream(null);
    setPhase("preparing_camera");

    let stream = await openCamera(nextMode, runId);
    if (!stream && runId === runIdRef.current) {
      stream = await openCamera("user", runId);
    }
    if (!stream || runId !== runIdRef.current) return;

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
        if (sessionHandleRef.current || localStreamRef.current) {
          disconnectSession({ useBeacon: true });
        }
      }
    };

    const handlePageHide = () => {
      if (sessionHandleRef.current || localStreamRef.current) {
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
