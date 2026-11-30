"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import type { Product } from "@/db/schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatRupiah, resolveProductImageUrl } from "@/lib/format";
import { useCartStore } from "@/lib/store/cart";
import {
  GarmentSheet,
  SHEET_SNAP_COLLAPSED,
  SHEET_SNAP_EXPANDED,
} from "./GarmentSheet";
import { TryOnStage } from "./TryOnStage";
import { useDecartTryOn } from "./useDecartTryOn";

const ONBOARDING_STORAGE_KEY = "cobain_tryon_onboarded_v1";

interface TryOnClientProps {
  products: Product[];
  initialProductSlug?: string;
}

function OnboardingIllustration() {
  return (
    <div className="mx-auto flex h-36 w-full max-w-[240px] items-center justify-center rounded-2xl bg-blue-50/80 p-4">
      <svg
        viewBox="0 0 220 120"
        className="h-full w-full text-blue-600"
        fill="none"
        aria-hidden="true"
      >
        {/* Floor line */}
        <line
          x1="14"
          y1="104"
          x2="206"
          y2="104"
          stroke="#CBD5E1"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Propped-up smartphone */}
        <rect
          x="28"
          y="58"
          width="18"
          height="36"
          rx="4"
          transform="rotate(-10 28 58)"
          fill="#0F172A"
        />
        <rect
          x="31"
          y="63"
          width="12"
          height="24"
          rx="2"
          transform="rotate(-10 28 58)"
          fill="#60A5FA"
        />
        {/* Camera field-of-view rays */}
        <path
          d="M48 70 L146 26 L146 98 Z"
          fill="#2563EB"
          fillOpacity="0.1"
          stroke="#2563EB"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        {/* Distance label 1-2 m */}
        <line
          x1="54"
          y1="112"
          x2="152"
          y2="112"
          stroke="#2563EB"
          strokeWidth="1.5"
        />
        <text
          x="103"
          y="109"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#1D4ED8"
        >
          1–2 meter
        </text>
        {/* Person silhouette framed to waist */}
        <circle cx="164" cy="36" r="11" fill="#2563EB" />
        <path
          d="M144 64 C144 54 152 50 164 50 C176 50 184 54 184 64 L181 88 L147 88 Z"
          fill="#2563EB"
          fillOpacity="0.85"
        />
        <line
          x1="138"
          y1="88"
          x2="190"
          y2="88"
          stroke="#0EA5E9"
          strokeWidth="2"
          strokeDasharray="3 3"
        />
      </svg>
    </div>
  );
}

export function TryOnClient({
  products,
  initialProductSlug,
}: TryOnClientProps) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);

  const initialProduct =
    (initialProductSlug
      ? products.find((p) => p.slug === initialProductSlug)
      : products[0]) ?? null;

  const {
    phase,
    errorKind,
    errorMessage,
    sessionEndedReason,
    clearSessionEndedReason,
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
  } = useDecartTryOn(initialProduct);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [draggingProduct, setDraggingProduct] = useState<Product | null>(null);
  const [sheetSnap, setSheetSnap] = useState<number | string | null>(
    SHEET_SNAP_EXPANDED
  );

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (!seen) {
        setShowOnboarding(true);
      }
    } catch {
      // Ignore storage access errors in private mode
    }
  }, []);

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // Ignore
    }
  };

  // TouchSensor with 180ms delay lets quick taps select and horizontal swipes scroll smoothly
  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(MouseSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  function handleDragStart(event: DragStartEvent) {
    const prod = event.active.data.current?.product as Product | undefined;
    if (prod) setDraggingProduct(prod);
  }

  function handleDragEnd(event: DragEndEvent) {
    const prod = event.active.data.current?.product as Product | undefined;
    setDraggingProduct(null);
    if (event.over?.id === "tryon-video-stage" && prod) {
      void applyProduct(prod);
    }
  }

  function handleAddActiveToCart() {
    if (!activeProduct) return;
    const defaultSize = activeProduct.sizes[0] ?? "All Size";
    const defaultColor = activeProduct.colors[0] ?? "Default";

    addItem({
      productId: activeProduct.id,
      slug: activeProduct.slug,
      name: activeProduct.name,
      price: activeProduct.price,
      image: resolveProductImageUrl(
        activeProduct.images[0] ?? activeProduct.tryOnImage
      ),
      size: defaultSize,
      availableSizes: activeProduct.sizes,
      color: defaultColor,
      availableColors: activeProduct.colors,
      qty: 1,
    });

    toast.success(
      `${activeProduct.name} (${defaultSize}) masuk keranjang! Ukuran bisa diubah di Keranjang.`,
      {
        action: {
          label: "Keranjang",
          onClick: () => {
            disconnectSession({ useBeacon: false });
            router.push("/cart");
          },
        },
      }
    );
  }

  function handleExit() {
    disconnectSession({ useBeacon: false });
    router.push("/products");
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingProduct(null)}
    >
      <div className="relative h-dvh w-full overflow-hidden bg-slate-950">
        <TryOnStage
          phase={phase}
          errorKind={errorKind}
          errorMessage={errorMessage}
          facingMode={facingMode}
          localStream={localStream}
          remoteStream={remoteStream}
          activeProduct={activeProduct}
          remainingSessionSec={remainingSessionSec}
          idleRemainingSec={idleRemainingSec}
          isWeakConnection={isWeakConnection}
          isDraggingGarment={Boolean(draggingProduct)}
          isSheetCollapsed={sheetSnap === SHEET_SNAP_COLLAPSED}
          onStart={() => void startTryOn()}
          onSwitchCamera={() => void switchCamera()}
          onAddActiveToCart={handleAddActiveToCart}
          onOpenGuide={() => setShowOnboarding(true)}
          onExit={handleExit}
        />

        <GarmentSheet
          products={products}
          activeProductId={activeProduct?.id ?? null}
          disabled={phase === "preparing_camera" || phase === "connecting"}
          snap={sheetSnap}
          onSnapChange={setSheetSnap}
          onSelectProduct={(product) => void applyProduct(product)}
        />
      </div>

      {/* Floating dragged garment card */}
      <DragOverlay>
        {draggingProduct ? (
          <div className="flex w-28 flex-col rounded-2xl border-2 border-blue-500 bg-white/95 p-2 shadow-2xl">
            <div className="h-24 w-full overflow-hidden rounded-xl bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveProductImageUrl(
                  draggingProduct.images[0] ?? draggingProduct.tryOnImage
                )}
                alt={draggingProduct.name}
                className="h-full w-full object-contain p-1"
              />
            </div>
            <p className="mt-1 line-clamp-1 text-xs font-bold text-slate-900">
              {draggingProduct.name}
            </p>
            <p className="text-[11px] font-bold text-blue-600">
              {formatRupiah(draggingProduct.price)}
            </p>
          </div>
        ) : null}
      </DragOverlay>

      {/* First-time onboarding modal */}
      <Dialog open={showOnboarding} onOpenChange={setShowOnboarding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tips biar hasil Try-On makin pas</DialogTitle>
            <DialogDescription>
              Sandarkan HP, mundur 1–2 meter supaya badan kelihatan sampai
              pinggang.
            </DialogDescription>
          </DialogHeader>

          <OnboardingIllustration />

          <ul className="space-y-1.5 text-xs text-slate-600">
            <li>• Pastikan ruangan cukup terang agar detail baju terlihat jelas.</li>
            <li>• Ketuk kartu baju (atau tahan & seret ke video) untuk langsung ganti baju.</li>
            <li>• Maksimal 3 menit per sesi (kuota 10 menit per hari).</li>
          </ul>

          <DialogFooter>
            <Button type="button" className="w-full" onClick={dismissOnboarding}>
              Siap, Mengerti!
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Session timeout / idle ended modal */}
      <Dialog
        open={Boolean(sessionEndedReason)}
        onOpenChange={(open) => {
          if (!open) clearSessionEndedReason();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {sessionEndedReason === "idle"
                ? "Sesi dijeda otomatis, mulai lagi?"
                : "Sesi selesai, mulai lagi?"}
            </DialogTitle>
            <DialogDescription>
              {sessionEndedReason === "idle"
                ? "Kamera dimatikan otomatis karena tidak ada pergantian baju selama 30 detik."
                : "Batas waktu 3 menit untuk sesi ini sudah tercapai dan kamera telah dimatikan."}
              {remainingDailySec !== null &&
                ` Sisa kuota harianmu sekitar ${Math.max(
                  0,
                  Math.ceil(remainingDailySec / 60)
                )} menit.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                clearSessionEndedReason();
                router.push("/products");
              }}
            >
              Kembali ke Toko
            </Button>
            <Button
              type="button"
              onClick={() => {
                clearSessionEndedReason();
                void startTryOn();
              }}
            >
              Mulai Lagi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DndContext>
  );
}
