"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { ArrowLeft, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRupiah } from "@/lib/format";
import {
  SHIPPING_COST_FLAT,
  selectCartSubtotal,
  useCartStore,
} from "@/lib/store/cart";
import { checkoutFormSchema } from "@/lib/validations";

interface CheckoutClientProps {
  midtransEnabled: boolean;
  snapScriptUrl: string;
  midtransClientKey: string;
  initialRecipientName: string;
  initialPhone: string;
}

export function CheckoutClient({
  midtransEnabled,
  snapScriptUrl,
  midtransClientKey,
  initialRecipientName,
  initialPhone,
}: CheckoutClientProps) {
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);

  const [mounted, setMounted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [recipientName, setRecipientName] = useState(initialRecipientName);
  const [phone, setPhone] = useState(initialPhone);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Memuat checkout...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          Belum ada barang untuk di-checkout
        </h1>
        <p className="text-sm text-slate-500">
          Tambahkan baju ke keranjang dulu sebelum melanjutkan pembayaran.
        </p>
        <Button asChild size="lg">
          <Link href="/products">Lihat Katalog</Link>
        </Button>
      </div>
    );
  }

  const subtotal = selectCartSubtotal(items);
  const total = subtotal + SHIPPING_COST_FLAT;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});

    const parsed = checkoutFormSchema.safeParse({
      recipientName,
      phone,
      address,
      city,
      postalCode,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      toast.error(parsed.error.issues[0]?.message ?? "Periksa kembali form alamat.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed.data,
          items: items.map((i) => ({
            productId: i.productId,
            size: i.size,
            color: i.color,
            qty: i.qty,
          })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string;
        snapToken?: string | null;
        redirectUrl?: string | null;
        paymentDisabled?: boolean;
        error?: string;
      };

      if (!res.ok || !data.orderId || (midtransEnabled && !data.snapToken)) {
        throw new Error(data.error ?? "Gagal memproses checkout.");
      }

      const targetOrderUrl = `/orders/${data.orderId}`;
      const finishToOrder = () => {
        clearCart();
        router.push(targetOrderUrl);
      };

      if (!midtransEnabled || data.paymentDisabled || !data.snapToken) {
        toast.success("Pesanan berhasil dibuat!");
        finishToOrder();
        return;
      }

      if (window.snap) {
        try {
          window.snap.pay(data.snapToken, {
            onSuccess: () => {
              toast.success("Pembayaran berhasil!");
              finishToOrder();
            },
            onPending: () => {
              toast.info(
                "Pesanan dibuat. Selesaikan pembayaran sesuai instruksi."
              );
              finishToOrder();
            },
            onError: () => {
              toast.error(
                "Pembayaran gagal. Kamu bisa coba bayar ulang dari detail pesanan."
              );
              finishToOrder();
            },
            onClose: finishToOrder,
          });
        } catch {
          toast.error(
            "Popup pembayaran gagal dibuka. Lanjutkan bayar dari detail pesanan."
          );
          finishToOrder();
        }
      } else if (data.redirectUrl) {
        clearCart();
        window.location.href = data.redirectUrl;
      } else {
        finishToOrder();
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat checkout."
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {midtransEnabled && midtransClientKey && (
        <Script
          src={snapScriptUrl}
          data-client-key={midtransClientKey}
          strategy="afterInteractive"
        />
      )}

      <Link
        href="/cart"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Keranjang
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Checkout
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {midtransEnabled
            ? "Isi alamat pengiriman dan lanjutkan pembayaran via Midtrans Sandbox."
            : "Isi alamat pengiriman untuk membuat pesanan (pembayaran Midtrans sementara dinonaktifkan)."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-5">
        {/* Form Alamat */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Alamat Pengiriman</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="recipientName"
                className="block text-xs font-semibold text-slate-700"
              >
                Nama Penerima
              </label>
              <input
                id="recipientName"
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Nama lengkap penerima"
                className="min-h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {fieldErrors.recipientName && (
                <p className="text-xs text-red-600">
                  {fieldErrors.recipientName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="phone"
                className="block text-xs font-semibold text-slate-700"
              >
                Nomor HP / WhatsApp
              </label>
              <input
                id="phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081234567890"
                className="min-h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {fieldErrors.phone && (
                <p className="text-xs text-red-600">{fieldErrors.phone}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="address"
                className="block text-xs font-semibold text-slate-700"
              >
                Alamat Lengkap
              </label>
              <textarea
                id="address"
                rows={3}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Nama jalan, nomor rumah, RT/RW, patokan"
                className="w-full rounded-xl border border-slate-200 p-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {fieldErrors.address && (
                <p className="text-xs text-red-600">{fieldErrors.address}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="city"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Kota / Kabupaten
                </label>
                <input
                  id="city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Jakarta Selatan"
                  className="min-h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                {fieldErrors.city && (
                  <p className="text-xs text-red-600">{fieldErrors.city}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="postalCode"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Kode Pos
                </label>
                <input
                  id="postalCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="12345"
                  className="min-h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                {fieldErrors.postalCode && (
                  <p className="text-xs text-red-600">
                    {fieldErrors.postalCode}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Ringkasan Pesanan */}
        <Card className="lg:col-span-2 h-fit">
          <CardHeader>
            <CardTitle className="text-base">Ringkasan Pesanan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((item) => (
                <li
                  key={`${item.productId}__${item.size}__${item.color}`}
                  className="flex items-start justify-between gap-2 py-2.5 first:pt-0"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 line-clamp-1">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.size} · {item.color} × {item.qty}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-slate-900">
                    {formatRupiah(item.price * item.qty)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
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
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-extrabold text-slate-900">
                <span>Total Bayar</span>
                <span className="text-blue-600">{formatRupiah(total)}</span>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {midtransEnabled
                    ? "Menyiapkan pembayaran..."
                    : "Membuat pesanan..."}
                </>
              ) : (
                <>
                  <CreditCard className="h-5 w-5" />
                  {midtransEnabled ? "Bayar Sekarang" : "Buat Pesanan"}
                </>
              )}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              {midtransEnabled
                ? "Harga diverifikasi otomatis di server & dibayar via Midtrans"
                : "Harga diverifikasi otomatis di server · Pembayaran online nonaktif"}
            </p>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
