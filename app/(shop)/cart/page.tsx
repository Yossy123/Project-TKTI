"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CartItem } from "@/components/cart/CartItem";
import { formatRupiah } from "@/lib/format";
import {
  SHIPPING_COST_FLAT,
  selectCartSubtotal,
  useCartStore,
} from "@/lib/store/cart";

export default function CartPage() {
  const items = useCartStore((s) => s.items);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Memuat keranjang...
      </div>
    );
  }

  const subtotal = selectCartSubtotal(items);
  const total = items.length > 0 ? subtotal + SHIPPING_COST_FLAT : 0;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md py-16 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">
            Keranjang kamu masih kosong
          </h1>
          <p className="text-sm text-slate-500">
            Yuk pilih baju di katalog atau cobain langsung pakai kamera HP!
          </p>
        </div>
        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
          <Button asChild size="lg">
            <Link href="/try-on">Coba Live Try-On</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/products">Lihat Katalog</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Keranjang Belanja
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Kamu bisa langsung ganti ukuran atau jumlah item di sini.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {items.map((item) => (
            <CartItem
              key={`${item.productId}__${item.size}__${item.color}`}
              item={item}
            />
          ))}
        </div>

        <div className="lg:col-span-1">
          <Card className="sticky top-20">
            <CardContent className="p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Ringkasan Belanja
              </h2>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-medium text-slate-900">
                    {formatRupiah(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Ongkir (Flat)</span>
                  <span className="font-medium text-slate-900">
                    {formatRupiah(SHIPPING_COST_FLAT)}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2.5 flex justify-between text-base font-extrabold text-slate-900">
                  <span>Total</span>
                  <span className="text-blue-600">{formatRupiah(total)}</span>
                </div>
              </div>

              <Button asChild size="lg" className="w-full">
                <Link href="/checkout">
                  Lanjut ke Checkout
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
