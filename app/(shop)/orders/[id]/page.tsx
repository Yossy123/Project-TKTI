import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, MapPin } from "lucide-react";
import { SnapPayButton } from "@/components/orders/SnapPayButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, hasDatabaseUrl } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  getMidtransSnapScriptUrl,
  isMidtransEnabled,
  ORDER_STATUS_META,
} from "@/lib/midtrans";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  if (!hasSupabaseServerEnv() || !hasDatabaseUrl()) {
    notFound();
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/orders/${id}`)}`);
  }

  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) {
    notFound();
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));

  const statusMeta = ORDER_STATUS_META[order.status];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        href="/orders"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Semua Pesanan
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Detail Pesanan
          </h1>
          <p className="text-xs text-slate-500">
            {order.midtransOrderId ?? order.id}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex rounded-full border px-3 py-1 text-xs font-bold",
            statusMeta.className
          )}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Item Pesanan */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Item Dibeli</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y divide-slate-100 text-sm">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.nameSnapshot}
                  </p>
                  <p className="text-xs text-slate-500">
                    Ukuran {item.size} · {item.color} × {item.qty}
                  </p>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatRupiah(item.priceSnapshot * item.qty)}
                </span>
              </li>
            ))}
          </ul>

          <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatRupiah(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Ongkir</span>
              <span>{formatRupiah(order.shippingCost)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>Total</span>
              <span className="text-blue-600">{formatRupiah(order.total)}</span>
            </div>
          </div>

          {order.paidAt && (
            <p className="text-xs text-emerald-700">
              Dibayar pada {formatDateTimeId(order.paidAt, "long")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Alamat Pengiriman */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-base">
            <MapPin className="h-4 w-4 text-blue-600" />
            Alamat Pengiriman
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">{order.recipientName}</p>
          <p>{order.phone}</p>
          <p>{order.address}</p>
          <p>
            {order.city}, {order.postalCode}
          </p>
        </CardContent>
      </Card>

      {isMidtransEnabled() && order.status === "pending" && order.snapToken && (
        <SnapPayButton
          snapToken={order.snapToken}
          snapScriptUrl={getMidtransSnapScriptUrl()}
          clientKey={process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? ""}
        />
      )}
    </div>
  );
}
