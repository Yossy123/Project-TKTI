"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Product } from "@/db/schema";
import { resolveProductImageUrl } from "@/lib/format";
import {
  computeGarmentPlacement,
  prepareTransparentGarmentCanvas,
  smoothPlacement,
  type GarmentPlacement,
} from "@/lib/garment-canvas";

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
  | "connection_failed"
  | null;

export type SessionEndedReason = "timeout" | "idle" | null;

const MAX_SESSION_SEC = 180; // 3 menit per sesi
const IDLE_TIMEOUT_SEC = 120; // 2 menit idle di browser (gratis / lokal)
const POSE_DROPOUT_GRACE_MS = 450;

const LOCAL_WASM_ROOT = "/mediapipe/wasm";
const CDN_WASM_ROOT =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const LOCAL_MODEL_URL = "/mediapipe/pose_landmarker_lite.task";
const CDN_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let poseLandmarkerPromise: Promise<PoseLandmarker> | null = null;
let lastVideoTimestampMs = 0;

async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (!poseLandmarkerPromise) {
    poseLandmarkerPromise = (async () => {
      const { FilesetResolver, PoseLandmarker: PoseLandmarkerCtor } =
        await import("@mediapipe/tasks-vision");

      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_ROOT);
      } catch {
        vision = await FilesetResolver.forVisionTasks(CDN_WASM_ROOT);
      }

      const modelCandidates = [LOCAL_MODEL_URL, CDN_MODEL_URL];
      const delegateCandidates: Array<"GPU" | "CPU"> = ["GPU", "CPU"];
      let lastErr: unknown;

      for (const modelAssetPath of modelCandidates) {
        for (const delegate of delegateCandidates) {
          try {
            return await PoseLandmarkerCtor.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath,
                delegate,
              },
              runningMode: "VIDEO",
              numPoses: 1,
              minPoseDetectionConfidence: 0.45,
              minPosePresenceConfidence: 0.45,
              minTrackingConfidence: 0.45,
            });
          } catch (err) {
            lastErr = err;
          }
        }
      }

      throw lastErr instanceof Error
        ? lastErr
        : new Error("Gagal memuat model deteksi postur MediaPipe.");
    })().catch((err) => {
      poseLandmarkerPromise = null;
      throw err;
    });
  }

  return poseLandmarkerPromise;
}

export function useMediaPipeTryOn(initialProduct: Product | null) {
  const [phase, setPhase] = useState<TryOnPhase>("idle");
  const [errorKind, setErrorKind] = useState<TryOnErrorKind>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionEndedReason, setSessionEndedReason] =
    useState<SessionEndedReason>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>("user");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [activeProduct, setActiveProduct] = useState<Product | null>(
    initialProduct
  );
  const [remainingSessionSec, setRemainingSessionSec] =
    useState<number>(MAX_SESSION_SEC);
  const [idleRemainingSec, setIdleRemainingSec] =
    useState<number>(IDLE_TIMEOUT_SEC);
  const [poseDetected, setPoseDetected] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<FacingMode>("user");
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const activeProductRef = useRef<Product | null>(initialProduct);
  const activeGarmentCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const garmentCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const smoothedPlacementRef = useRef<GarmentPlacement | null>(null);
  const lastPoseSeenAtMsRef = useRef<number>(0);
  const poseDetectedRef = useRef<boolean>(false);
  const lastVideoTimeRef = useRef<number>(-1);
  const rafIdRef = useRef<number | null>(null);
  const applySeqRef = useRef(0);
  const runIdRef = useRef(0);
  const phaseRef = useRef<TryOnPhase>("idle");
  const sessionEndsAtMsRef = useRef<number>(0);
  const idleEndsAtMsRef = useRef<number>(0);

  phaseRef.current = phase;

  const clearOverlayCanvas = useCallback(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const stopRenderLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    smoothedPlacementRef.current = null;
    lastVideoTimeRef.current = -1;
    poseDetectedRef.current = false;
    setPoseDetected(false);
    clearOverlayCanvas();
  }, [clearOverlayCanvas]);

  const stopCameraTracks = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
  }, []);

  const disconnectSession = useCallback(
    (options?: { useBeacon?: boolean; reason?: SessionEndedReason }) => {
      runIdRef.current += 1;
      applySeqRef.current += 1;
      stopRenderLoop();
      stopCameraTracks();

      if (options?.reason) {
        setSessionEndedReason(options.reason);
      }
      setPhase("idle");
    },
    [stopRenderLoop, stopCameraTracks]
  );

  const loadGarmentCutout = useCallback(
    async (product: Product): Promise<HTMLCanvasElement> => {
      const cached = garmentCacheRef.current.get(product.slug);
      if (cached) return cached;

      const localUrl = `/products/${product.slug}.png`;
      const fallbackUrl = resolveProductImageUrl(product.tryOnImage);
      const canvas = await prepareTransparentGarmentCanvas(
        localUrl,
        fallbackUrl
      );
      garmentCacheRef.current.set(product.slug, canvas);
      return canvas;
    },
    []
  );

  const applyProduct = useCallback(
    async (product: Product) => {
      setActiveProduct(product);
      activeProductRef.current = product;
      smoothedPlacementRef.current = null;

      idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
      setIdleRemainingSec(IDLE_TIMEOUT_SEC);

      const isCurrentlyLive =
        phaseRef.current === "ready" || phaseRef.current === "changing_garment";
      const seq = ++applySeqRef.current;

      if (isCurrentlyLive) {
        setPhase("changing_garment");
      }

      try {
        const cutout = await loadGarmentCutout(product);
        if (seq !== applySeqRef.current) return;
        activeGarmentCanvasRef.current = cutout;

        if (isCurrentlyLive) {
          setPhase("ready");
        }
      } catch (err) {
        console.error("[useMediaPipeTryOn] Gagal memuat gambar baju:", err);
        if (seq === applySeqRef.current && isCurrentlyLive) {
          setPhase("ready");
        }
      }
    },
    [loadGarmentCutout]
  );

  const openCamera = useCallback(
    async (mode: FacingMode, runId: number): Promise<MediaStream | null> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (runId !== runIdRef.current) return null;
        setErrorKind("unsupported");
        setErrorMessage(
          "Browser kamu belum mendukung akses kamera untuk Live AR Try-On. Gunakan Chrome terbaru di Android atau Safari terbaru di iOS lewat HTTPS."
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

  const startLiveSession = useCallback(
    async (stream: MediaStream, resetSessionClock: boolean, runId: number) => {
      if (runId !== runIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      setPhase("connecting");
      setErrorKind(null);
      setErrorMessage(null);

      try {
        const productToLoad = activeProductRef.current;
        const [landmarker, cutout] = await Promise.all([
          getPoseLandmarker(),
          productToLoad ? loadGarmentCutout(productToLoad) : Promise.resolve(null),
        ]);

        if (runId !== runIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          stopCameraTracks();
          return;
        }

        landmarkerRef.current = landmarker;
        activeGarmentCanvasRef.current = cutout;
        smoothedPlacementRef.current = null;
        lastVideoTimeRef.current = -1;

        if (resetSessionClock || sessionEndsAtMsRef.current <= Date.now()) {
          sessionEndsAtMsRef.current = Date.now() + MAX_SESSION_SEC * 1000;
          setRemainingSessionSec(MAX_SESSION_SEC);
        }
        idleEndsAtMsRef.current = Date.now() + IDLE_TIMEOUT_SEC * 1000;
        setIdleRemainingSec(IDLE_TIMEOUT_SEC);
        setPhase("ready");
      } catch (err) {
        if (runId !== runIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        console.error("[useMediaPipeTryOn] Gagal inisialisasi AR:", err);
        stopCameraTracks();
        setErrorKind("connection_failed");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat deteksi postur AR di browser. Coba lagi ya."
        );
        setPhase("error");
      }
    },
    [loadGarmentCutout, stopCameraTracks]
  );

  const startTryOn = useCallback(async () => {
    const runId = ++runIdRef.current;
    setSessionEndedReason(null);
    setErrorKind(null);
    setErrorMessage(null);
    stopRenderLoop();
    setPhase("preparing_camera");

    const stream = await openCamera(facingModeRef.current, runId);
    if (!stream || runId !== runIdRef.current) return;

    await startLiveSession(stream, true, runId);
  }, [openCamera, startLiveSession, stopRenderLoop]);

  const switchCamera = useCallback(async () => {
    const runId = ++runIdRef.current;
    const nextMode: FacingMode =
      facingModeRef.current === "user" ? "environment" : "user";

    stopRenderLoop();
    setPhase("preparing_camera");

    let stream = await openCamera(nextMode, runId);
    if (!stream && runId === runIdRef.current) {
      stream = await openCamera("user", runId);
    }
    if (!stream || runId !== runIdRef.current) return;

    await startLiveSession(stream, false, runId);
  }, [openCamera, startLiveSession, stopRenderLoop]);

  // Real-time PoseLandmarker + transparent AR canvas overlay loop
  const isLive = phase === "ready" || phase === "changing_garment";

  useEffect(() => {
    if (!isLive) return;

    let cancelled = false;

    const renderFrame = () => {
      if (cancelled) return;

      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      const landmarker = landmarkerRef.current;

      if (
        video &&
        canvas &&
        landmarker &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        const viewportW = canvas.clientWidth;
        const viewportH = canvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const backingW = Math.max(1, Math.round(viewportW * dpr));
        const backingH = Math.max(1, Math.round(viewportH * dpr));

        if (canvas.width !== backingW || canvas.height !== backingH) {
          canvas.width = backingW;
          canvas.height = backingH;
        }

        const currentVideoTime = video.currentTime;
        if (currentVideoTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = currentVideoTime;
          const nowMs = performance.now();
          const ts = Math.max(Math.round(nowMs), lastVideoTimestampMs + 1);
          lastVideoTimestampMs = ts;

          let placement: GarmentPlacement | null = null;
          const product = activeProductRef.current;
          const garmentCanvas = activeGarmentCanvasRef.current;

          try {
            const result = landmarker.detectForVideo(video, ts);
            const landmarks = result.landmarks?.[0];
            if (
              landmarks &&
              product &&
              garmentCanvas &&
              garmentCanvas.width > 0
            ) {
              placement = computeGarmentPlacement({
                landmarks,
                videoWidth: video.videoWidth,
                videoHeight: video.videoHeight,
                viewportWidth: viewportW,
                viewportHeight: viewportH,
                facingMode: facingModeRef.current,
                category: product.category,
                slug: product.slug,
                garmentAspect: garmentCanvas.height / garmentCanvas.width,
              });
            }
          } catch (err) {
            console.warn("[useMediaPipeTryOn] Frame detection skipped:", err);
          }

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, viewportW, viewportH);

            if (placement && garmentCanvas) {
              const smoothed = smoothPlacement(
                smoothedPlacementRef.current,
                placement
              );
              smoothedPlacementRef.current = smoothed;
              lastPoseSeenAtMsRef.current = nowMs;

              if (!poseDetectedRef.current) {
                poseDetectedRef.current = true;
                setPoseDetected(true);
              }

              ctx.translate(smoothed.centerX, smoothed.centerY);
              ctx.rotate(smoothed.angleRad);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = "high";
              ctx.drawImage(
                garmentCanvas,
                -smoothed.width / 2,
                -smoothed.height / 2,
                smoothed.width,
                smoothed.height
              );
            } else if (
              smoothedPlacementRef.current &&
              garmentCanvas &&
              nowMs - lastPoseSeenAtMsRef.current <= POSE_DROPOUT_GRACE_MS
            ) {
              // Hold last known placement briefly across 1-2 dropped frames
              const held = smoothedPlacementRef.current;
              ctx.translate(held.centerX, held.centerY);
              ctx.rotate(held.angleRad);
              ctx.drawImage(
                garmentCanvas,
                -held.width / 2,
                -held.height / 2,
                held.width,
                held.height
              );
            } else {
              smoothedPlacementRef.current = null;
              if (poseDetectedRef.current) {
                poseDetectedRef.current = false;
                setPoseDetected(false);
              }
            }

            ctx.restore();
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(renderFrame);
    };

    rafIdRef.current = window.requestAnimationFrame(renderFrame);

    return () => {
      cancelled = true;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isLive]);

  // Wall-clock session & idle timers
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
        disconnectSession({ reason: "timeout" });
        return;
      }

      const idleSec = Math.max(
        0,
        Math.ceil((idleEndsAtMsRef.current - now) / 1000)
      );
      setIdleRemainingSec(idleSec);
      if (idleSec <= 0) {
        disconnectSession({ reason: "idle" });
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [isLive, disconnectSession]);

  // Auto-stop camera when tab hides, page unloads, or component unmounts
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && localStreamRef.current) {
        disconnectSession();
      }
    };

    const handlePageHide = () => {
      if (localStreamRef.current) {
        disconnectSession();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      disconnectSession();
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
    videoRef,
    overlayCanvasRef,
    poseDetected,
    activeProduct,
    remainingSessionSec,
    idleRemainingSec,
    startTryOn,
    applyProduct,
    switchCamera,
    disconnectSession,
  };
}
