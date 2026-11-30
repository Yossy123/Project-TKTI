"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { type CartItemData, useCartStore } from "@/lib/store/cart";

interface CartItemProps {
  item: CartItemData;
}

export function CartItem({ item }: CartItemProps) {
  const updateQty = useCartStore((s) => s.updateQty);
  const updateSize = useCartStore((s) => s.updateSize);
  const removeItem = useCartStore((s) => s.removeItem);

  return (
    <div className="flex gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5">
      <Link
        href={`/products/${item.slug}`}
        className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-50 border border-slate-100"
      >
        <Image
          src={item.image}
          alt={item.name}
          fill
          sizes="80px"
          className="object-contain p-1.5"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/products/${item.slug}`}
              className="line-clamp-1 text-sm font-semibold text-slate-900 hover:text-blue-600"
            >
              {item.name}
            </Link>
            <p className="mt-0.5 text-xs text-slate-500">{item.color}</p>
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.productId, item.size, item.color)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            aria-label={`Hapus ${item.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm font-bold text-slate-900">
          {formatRupiah(item.price)}
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {/* Ubah ukuran langsung di keranjang */}
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Ukuran:</span>
            <select
              aria-label={`Ukuran ${item.name}`}
              value={item.size}
              onChange={(e) =>
                updateSize(item.productId, item.size, item.color, e.target.value)
              }
              className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {item.availableSizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          {/* Kontrol jumlah */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() =>
                updateQty(item.productId, item.size, item.color, item.qty - 1)
              }
              className="flex h-10 w-10 items-center justify-center text-slate-700 hover:bg-slate-200/70 rounded-l-xl cursor-pointer"
              aria-label="Kurangi jumlah"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-7 text-center text-xs font-bold text-slate-900">
              {item.qty}
            </span>
            <button
              type="button"
              onClick={() =>
                updateQty(item.productId, item.size, item.color, item.qty + 1)
              }
              className="flex h-10 w-10 items-center justify-center text-slate-700 hover:bg-slate-200/70 rounded-r-xl cursor-pointer"
              aria-label="Tambah jumlah"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
