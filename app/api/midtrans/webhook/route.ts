import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb, hasDatabaseUrl } from "@/db";
import { orders } from "@/db/schema";
import {
  isMidtransEnabled,
  mapMidtransStatus,
  shouldApplyOrderStatusTransition,
  verifyMidtransSignature,
} from "@/lib/midtrans";

interface MidtransWebhookBody {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
}

export async function POST(request: NextRequest) {
  if (!isMidtransEnabled()) {
    return NextResponse.json(
      { error: "Midtrans sedang dinonaktifkan." },
      { status: 503 }
    );
  }

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey || !hasDatabaseUrl()) {
    return NextResponse.json(
      { error: "Konfigurasi webhook belum lengkap." },
      { status: 500 }
    );
  }

  let body: MidtransWebhookBody;
  try {
    body = (await request.json()) as MidtransWebhookBody;
  } catch {
    return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  }

  const orderId = String(body.order_id ?? "");
  const statusCode = String(body.status_code ?? "");
  const grossAmount = String(body.gross_amount ?? "");
  const signatureKey = String(body.signature_key ?? "");
  const transactionStatus = String(body.transaction_status ?? "");

  const validSignature = verifyMidtransSignature({
    orderId,
    statusCode,
    grossAmount,
    signatureKey,
    serverKey,
  });

  if (!validSignature) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  try {
    const db = getDb();
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.midtransOrderId, orderId))
      .limit(1);

    if (!existingOrder) {
      return NextResponse.json({ error: "Order tidak ditemukan" }, { status: 404 });
    }

    // Verify gross_amount matches the DB order total
    const parsedGross = Math.round(Number(grossAmount));
    if (!Number.isFinite(parsedGross) || parsedGross !== existingOrder.total) {
      return NextResponse.json(
        { error: "Nominal pembayaran tidak cocok" },
        { status: 400 }
      );
    }

    const nextStatus = mapMidtransStatus(transactionStatus, body.fraud_status);

    // Idempotent update — never overwrite or downgrade already paid/shipped/done orders
    if (shouldApplyOrderStatusTransition(existingOrder.status, nextStatus)) {
      await db
        .update(orders)
        .set({
          status: nextStatus,
          ...(nextStatus === "paid" && !existingOrder.paidAt
            ? { paidAt: new Date() }
            : {}),
        })
        .where(eq(orders.id, existingOrder.id));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/midtrans/webhook] Error:", err);
    return NextResponse.json(
      { error: "Gagal memproses notifikasi" },
      { status: 500 }
    );
  }
}
