"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Check, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { resolveProductImageUrl } from "@/lib/format";
import { useCartStore } from "@/lib/store/cart";
import { cn } from "@/lib/utils";

interface ProductDetailActionsProps {
  product: Product;
}

export function ProductDetailActions({ product }: ProductDetailActionsProps) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);

  const [selectedSize, setSelectedSize] = useState(
    product.sizes[0] ?? "All Size"
  );
  const [selectedColor, setSelectedColor] = useState(
    product.colors[0] ?? "Default"
  );

  function handleAddToCart() {
    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: resolveProductImageUrl(product.images[0] ?? product.tryOnImage),
      size: selectedSize,
      availableSizes: product.sizes,
      color: selectedColor,
      availableColors: product.colors,
      qty: 1,
    });

    toast.success(`${product.name} (${selectedSize}) masuk keranjang!`, {
      action: {
        label: "Lihat",
        onClick: () => router.push("/cart"),
      },
    });
  }

  return (
    <div className="space-y-5">
      {/* Ukuran */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Ukuran
          </span>
          <span className="text-xs font-semibold text-slate-900">
            {selectedSize}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {product.sizes.map((size) => {
            const active = selectedSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                className={cn(
                  "min-h-11 min-w-12 rounded-xl border px-3.5 text-sm font-semibold transition-all cursor-pointer",
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                )}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Warna */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Warna
          </span>
          <span className="text-xs font-semibold text-slate-900">
            {selectedColor}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {product.colors.map((color) => {
            const active = selectedColor === color;
            return (
              <button
                key={color}
                type="button"
                onClick={() => setSelectedColor(color)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold transition-all cursor-pointer",
                  active
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                )}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {color}
              </button>
            );
          })}
        </div>
      </div>

      {/* CTA Buttons */}
      <div className="flex flex-col gap-2.5 pt-2">
        <Button asChild size="lg" className="w-full">
          <Link href={`/try-on?product=${encodeURIComponent(product.slug)}`}>
            <Camera className="h-5 w-5" />
            Coba Pakai (Live)
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={handleAddToCart}
        >
          <ShoppingBag className="h-5 w-5" />
          Tambah ke Keranjang
        </Button>
      </div>
    </div>
  );
}
