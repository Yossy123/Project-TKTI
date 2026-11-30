import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ChevronRight, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getDb, hasDatabaseUrl } from "@/db";
import { orders, type Order } from "@/db/schema";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { ORDER_STATUS_META } from "@/lib/midtrans";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export default async function OrdersPage() {
  let userOrders: Order[] = [];

  if (hasSupabaseServerEnv()) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect("/login?next=/orders");
    }

    if (hasDatabaseUrl()) {
      const db = getDb();
      userOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.userId, user.id))
        .orderBy(desc(orders.createdAt));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Riwayat Pesanan
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Pantau status pembayaran dan pengiriman pesananmu.
        </p>
      </div>

      {userOrders.length === 0 ? (
        <div className="mx-auto max-w-md py-16 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
            <Package className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Belum ada pesanan
            </h2>
            <p className="text-sm text-slate-500">
              Pesanan yang kamu buat akan otomatis muncul di halaman ini.
            </p>
          </div>
          <Button asChild size="lg">
            <Link href="/products">Mulai Belanja</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {userOrders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            return (
              <Link key={order.id} href={`/orders/${order.id}`} className="block">
                <Card className="transition-shadow hover:shadow-md">
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            statusMeta.className
                          )}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatDateTimeId(order.createdAt, "medium")}
                        </span>
                      </div>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {order.midtransOrderId ?? order.id.slice(0, 8)}
                      </p>
                      <p className="text-sm font-extrabold text-blue-600">
                        {formatRupiah(order.total)}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
