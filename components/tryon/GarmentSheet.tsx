"use client";

import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripHorizontal } from "lucide-react";
import type { Product } from "@/db/schema";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatRupiah, resolveProductImageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const SHEET_SNAP_COLLAPSED = "124px";
export const SHEET_SNAP_EXPANDED = "260px";

interface GarmentSheetProps {
  products: Product[];
  activeProductId: string | null;
  disabled: boolean;
  snap: number | string | null;
  onSnapChange: (snap: number | string | null) => void;
  onSelectProduct: (product: Product) => void;
}

interface DraggableGarmentCardProps {
  product: Product;
  isSelected: boolean;
  disabled: boolean;
  onSelect: (product: Product) => void;
}

function DraggableGarmentCard({
  product,
  isSelected,
  disabled,
  onSelect,
}: DraggableGarmentCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: product.id,
    data: { product },
    disabled,
  });

  const imageUrl = resolveProductImageUrl(
    product.images[0] ?? product.tryOnImage
  );

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-vaul-no-drag=""
      onClick={() => onSelect(product)}
      disabled={disabled}
      {...listeners}
      {...attributes}
      className={cn(
        "flex w-28 shrink-0 flex-col rounded-2xl border bg-white p-2 text-left transition-all cursor-pointer touch-pan-x",
        isSelected
          ? "border-blue-600 ring-2 ring-blue-600/25 shadow-sm"
          : "border-slate-200 hover:border-slate-300",
        isDragging && "opacity-40 scale-95",
        disabled && "opacity-60"
      )}
    >
      <div className="relative h-24 w-full overflow-hidden rounded-xl bg-slate-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={product.name}
          draggable={false}
          className="h-full w-full object-contain p-1.5"
        />
      </div>
      <p className="mt-1.5 line-clamp-1 text-xs font-semibold text-slate-900">
        {product.name}
      </p>
      <p className="text-[11px] font-bold text-blue-600">
        {formatRupiah(product.price)}
      </p>
    </button>
  );
}

export function GarmentSheet({
  products,
  activeProductId,
  disabled,
  snap,
  onSnapChange,
  onSelectProduct,
}: GarmentSheetProps) {
  const [category, setCategory] = useState<string>("all");

  const filtered =
    category === "all"
      ? products
      : products.filter((p) => p.category === category);

  return (
    <Drawer
      open
      modal={false}
      dismissible={false}
      snapPoints={[SHEET_SNAP_COLLAPSED, SHEET_SNAP_EXPANDED]}
      activeSnapPoint={snap}
      setActiveSnapPoint={onSnapChange}
    >
      <DrawerContent
        showOverlay={false}
        showHandle={false}
        className="z-20 mx-auto max-w-lg rounded-t-3xl border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_-8px_30px_rgba(0,0,0,0.22)] safe-bottom"
      >
        <DrawerTitle className="sr-only">Pilih Baju untuk Dicoba</DrawerTitle>

        {/* Swipe handle + helper text */}
        <div className="flex flex-col items-center pt-2 pb-1.5">
          <div className="h-1.5 w-11 rounded-full bg-slate-300" />
          <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <GripHorizontal className="h-3.5 w-3.5" />
            Seret / pilih baju ke badanmu
          </p>
        </div>

        {/* Category Tabs */}
        <div className="px-3 pb-2" data-vaul-no-drag="">
          <Tabs value={category} onValueChange={setCategory}>
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="all">Semua</TabsTrigger>
              <TabsTrigger value="atasan">Atasan</TabsTrigger>
              <TabsTrigger value="outer">Outer</TabsTrigger>
              <TabsTrigger value="topi">Topi</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Horizontal product carousel */}
        <div
          data-vaul-no-drag=""
          className="flex gap-2.5 overflow-x-auto px-3 pb-3.5 pt-0.5 no-scrollbar"
        >
          {filtered.map((product) => (
            <DraggableGarmentCard
              key={product.id}
              product={product}
              isSelected={activeProductId === product.id}
              disabled={disabled}
              onSelect={onSelectProduct}
            />
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
