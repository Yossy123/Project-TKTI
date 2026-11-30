"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useDroppable } from "@dnd-kit/core";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Clock,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  SwitchCamera,
  WifiOff,
} from "lucide-react";
import type { Product } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { formatCountdown, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  FacingMode,
  TryOnErrorKind,
  TryOnPhase,
} from "./useDecartTryOn";

interface TryOnStageProps {
  phase: TryOnPhase;
  errorKind: TryOnErrorKind;
  errorMessage: string | null;
  facingMode: FacingMode;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  activeProduct: Product | null;
  remainingSessionSec: number;
  idleRemainingSec: number;
  isWeakConnection: boolean;
  isDraggingGarment: boolean;
  isSheetCollapsed: boolean;
  onStart: () => void;
  onSwitchCamera: () => void;
  onAddActiveToCart: () => void;
  onOpenGuide: () => void;
  onExit: () => void;
}

function getStatusPillText(phase: TryOnPhase): string | null {
  switch (phase) {
    case "preparing_camera":
    case "connecting":
      return "Menyiapkan kamera…";
    case "changing_garment":
      return "Lagi ganti baju…";
    case "ready":
      return "Siap";
    default:
      return null;
  }
}

export function TryOnStage({
  phase,
  errorKind,
  errorMessage,
  facingMode,
  localStream,
  remoteStream,
  activeProduct,
  remainingSessionSec,
  idleRemainingSec,
  isWeakConnection,
  isDraggingGarment,
  isSheetCollapsed,
  onStart,
  onSwitchCamera,
  onAddActiveToCart,
  onOpenGuide,
  onExit,
}: TryOnStageProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const { setNodeRef: setDropZoneRef, isOver } = useDroppable({
    id: "tryon-video-stage",
  });

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream;
    if (localStream) {
      el.play().catch(() => {});
    }
  }, [localStream]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.srcObject = remoteStream;
    if (remoteStream) {
      el.play().catch(() => {});
    }
  }, [remoteStream]);

  const hasRemote = Boolean(remoteStream);
  const isLive = phase === "ready" || phase === "changing_garment";
  const isBusy =
    phase === "preparing_camera" ||
    phase === "connecting" ||
    phase === "changing_garment";
  const statusPill = getStatusPillText(phase);

  return (
    <div
      ref={setDropZoneRef}
      className="relative h-dvh w-full overflow-hidden bg-slate-950 select-none"
    >
      {/* Local preview video: CSS-mirrored on front camera until AI remote stream arrives */}
      <video
        ref={localVideoRef}
        autoPlay
        playsInline
        muted
        className={cn(
          "absolute inset-0 h-full w-full object-cover",
          facingMode === "user" && "scale-x-[-1]",
          hasRemote && "opacity-0"
        )}
      />

      {/* Remote AI video: NO CSS mirror because @decartai/sdk mirror:"auto" already flips front camera input */}
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        muted
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-200",
          hasRemote ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      />

      {/* Drop target visual feedback */}
      {isDraggingGarment && (
        <div
          className={cn(
            "pointer-events-none absolute inset-3 bottom-[33vh] z-30 flex items-center justify-center rounded-3xl border-2 border-dashed transition-all",
            isOver
              ? "border-blue-400 bg-blue-600/25 backdrop-blur-[2px]"
              : "border-white/50 bg-black/25"
          )}
        >
          <div className="rounded-2xl bg-black/70 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-lg">
            {isOver
              ? "Lepas sekarang untuk langsung dipakai!"
              : "Seret baju ke sini untuk mencoba"}
          </div>
        </div>
      )}

      {/* Top transparent header */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 via-black/30 to-transparent px-3 pb-6 pt-3 safe-top">
        <button
          type="button"
          onClick={onExit}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md active:bg-white/20 cursor-pointer"
          aria-label="Kembali"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        {/* Center Status + Timer */}
        <div className="flex flex-col items-center gap-1">
          {statusPill && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
              {phase === "ready" ? (
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-300" />
              )}
              <span>{statusPill}</span>
            </div>
          )}

          {isLive && (
            <div className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-md">
              <Clock className="h-3 w-3" />
              <span>{formatCountdown(remainingSessionSec)}</span>
              {idleRemainingSec <= 10 && phase === "ready" && (
                <span className="ml-1 text-amber-300">
                  · Idle {idleRemainingSec}d
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenGuide}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md active:bg-white/20 cursor-pointer"
            aria-label="Panduan posisi"
          >
            <HelpCircle className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onSwitchCamera}
            disabled={!isLive && phase !== "connecting"}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md active:bg-white/20 disabled:opacity-40 cursor-pointer"
            aria-label="Ganti kamera depan atau belakang"
          >
            <SwitchCamera className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Weak connection banner */}
      {isLive && isWeakConnection && (
        <div className="absolute inset-x-4 top-24 z-20 flex justify-center safe-top">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Koneksi lemah — disarankan pakai Wi-Fi</span>
          </div>
        </div>
      )}

      {/* Pre-start Idle Overlay (explicit user gesture for iOS Safari camera & autoplay) */}
      {phase === "idle" && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-[32vh] text-center">
          <div className="max-w-xs space-y-4 rounded-3xl border border-white/15 bg-slate-900/85 p-6 text-white backdrop-blur-md shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
              <Camera className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold">Live Virtual Try-On</h1>
              <p className="text-xs leading-relaxed text-slate-300">
                {activeProduct
                  ? `Siap coba ${activeProduct.name} langsung di badanmu. Video kamera tidak pernah direkam atau disimpan.`
                  : "Nyalakan kamera lalu tap atau seret baju dari bawah untuk langsung memakainya."}
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={onStart}
            >
              <Camera className="h-5 w-5" />
              Mulai
            </Button>
          </div>
        </div>
      )}

      {/* Loading overlay while connecting */}
      {(phase === "preparing_camera" || phase === "connecting") && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/45 pb-[30vh]">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-black/60 px-6 py-4 text-white backdrop-blur-md">
            <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
            <p className="text-sm font-medium">Menyiapkan kamera…</p>
          </div>
        </div>
      )}

      {/* Error & Permission Fallback Overlays */}
      {phase === "error" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/90 px-5 pb-[28vh]">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold">
                  {errorKind === "permission_denied"
                    ? "Izin Kamera Dibutuhkan"
                    : errorKind === "quota_exceeded"
                      ? "Kuota Harian Habis"
                      : "Gagal Memulai Try-On"}
                </h2>
                <p className="text-xs leading-relaxed text-slate-300">
                  {errorMessage}
                </p>
              </div>
            </div>

            {errorKind === "permission_denied" && (
              <div className="space-y-2 rounded-2xl bg-white/5 p-3.5 text-xs text-slate-200">
                <p className="font-semibold text-white">
                  Cara mengaktifkan izin kamera:
                </p>
                <ul className="list-disc space-y-1.5 pl-4 text-slate-300">
                  <li>
                    <strong className="text-white">Chrome Android:</strong>{" "}
                    Ketuk ikon gembok / pengaturan di kiri kolom URL → Izin →
                    Kamera → Izinkan, lalu muat ulang.
                  </li>
                  <li>
                    <strong className="text-white">Safari iOS:</strong> Ketuk
                    ikon <strong>aA</strong> (atau ikon pengaturan situs) di bar
                    alamat → Pengaturan Situs Web → Kamera → Izinkan.
                  </li>
                </ul>
              </div>
            )}

            <div className="flex gap-2">
              {errorKind !== "quota_exceeded" && (
                <Button
                  type="button"
                  className="flex-1"
                  onClick={onStart}
                >
                  <RefreshCw className="h-4 w-4" />
                  Coba Lagi
                </Button>
              )}
              <Button
                asChild
                variant="secondary"
                className="flex-1 bg-white/10 text-white hover:bg-white/20"
              >
                <Link href="/products">Ke Katalog</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Active product floating overlay synced with bottom sheet snap height */}
      {activeProduct && (
        <div
          className="absolute inset-x-3 z-20 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-white backdrop-blur-md shadow-lg transition-[bottom] duration-200"
          style={{
            bottom: isSheetCollapsed
              ? "calc(134px + env(safe-area-inset-bottom))"
              : "calc(270px + env(safe-area-inset-bottom))",
          }}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{activeProduct.name}</p>
            <p className="text-xs font-semibold text-blue-300">
              {formatRupiah(activeProduct.price)}
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={isBusy && phase !== "changing_garment"}
            onClick={onAddActiveToCart}
            className="min-h-11 shrink-0 rounded-xl px-4 text-xs"
          >
            <Plus className="h-4 w-4" />
            Keranjang
          </Button>
        </div>
      )}
    </div>
  );
}
