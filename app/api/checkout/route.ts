import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb, hasDatabaseUrl } from "@/db";
import { orderItems, orders, products, profiles } from "@/db/schema";
import { createSnapTransaction, isMidtransEnabled } from "@/lib/midtrans";
import { SHIPPING_COST_FLAT } from "@/lib/format";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";
import { checkoutRequestSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  if (!hasSupabaseServerEnv() || !hasDatabaseUrl()) {
    return NextResponse.json(
      { error: "Konfigurasi server (Supabase / Database) belum lengkap." },
      { status: 500 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk checkout." },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body request harus berupa JSON." },
      { status: 400 }
    );
  }

  const parsed = checkoutRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data checkout tidak valid.",
      },
      { status: 400 }
    );
  }

  const { recipientName, phone, address, city, postalCode, items } = parsed.data;

  // Merge duplicate productId+size+color lines so crafted requests cannot bypass the 20-pcs/variant cap
  const mergedMap = new Map<
    string,
    { productId: string; size: string; color: string; qty: number }
  >();
  for (const item of items) {
    const key = `${item.productId}__${item.size}__${item.color}`;
    const existing = mergedMap.get(key);
    if (existing) {
      existing.qty += item.qty;
    } else {
      mergedMap.set(key, { ...item });
    }
    if (mergedMap.get(key)!.qty > 20) {
      return NextResponse.json(
        { error: "Maksimal pembelian 20 pcs per varian produk." },
        { status: 400 }
      );
    }
  }
  const mergedItems = Array.from(mergedMap.values());

  try {
    const db = getDb();
    const uniqueProductIds = Array.from(
      new Set(mergedItems.map((i) => i.productId))
    );

    // Fetch authoritative active products from Postgres — NEVER trust client prices
    const dbProducts = await db
      .select()
      .from(products)
      .where(
        and(
          inArray(products.id, uniqueProductIds),
          eq(products.isActive, true)
        )
      );

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    let subtotal = 0;
    const verifiedItems: Array<{
      productId: string;
      nameSnapshot: string;
      priceSnapshot: number;
      size: string;
      color: string;
      qty: number;
    }> = [];

    for (const item of mergedItems) {
      const product = productMap.get(item.productId);
      if (!product) {
        return NextResponse.json(
          { error: "Salah satu produk di keranjang tidak lagi tersedia." },
          { status: 400 }
        );
      }

      if (!product.sizes.includes(item.size)) {
        return NextResponse.json(
          { error: `Ukuran ${item.size} tidak tersedia untuk ${product.name}.` },
          { status: 400 }
        );
      }

      if (!product.colors.includes(item.color)) {
        return NextResponse.json(
          { error: `Warna ${item.color} tidak tersedia untuk ${product.name}.` },
          { status: 400 }
        );
      }

      subtotal += product.price * item.qty;
      verifiedItems.push({
        productId: product.id,
        nameSnapshot: product.name,
        priceSnapshot: product.price,
        size: item.size,
        color: item.color,
        qty: item.qty,
      });
    }

    const shippingCost = SHIPPING_COST_FLAT;
    const total = subtotal + shippingCost;
    const orderId = crypto.randomUUID();
    const midtransOrderId = `CBN-${Date.now()}-${crypto
      .randomBytes(3)
      .toString("hex")}`;

    const finishUrl = `${request.nextUrl.origin}/orders/${orderId}`;

    // Ensure profile exists and update recipient contact info
    await db
      .insert(profiles)
      .values({
        id: user.id,
        fullName: recipientName,
        phone,
      })
      .onConflictDoUpdate({
        target: profiles.id,
        set: {
          fullName: recipientName,
          phone,
        },
      });

    const midtransEnabled = isMidtransEnabled();
    let snap: Awaited<ReturnType<typeof createSnapTransaction>> | null = null;

    if (midtransEnabled) {
      // Create Midtrans Snap transaction with itemized total matching gross_amount
      try {
        snap = await createSnapTransaction({
          orderId,
          midtransOrderId,
          grossAmount: total,
          items: [
            ...verifiedItems.map((vi) => ({
              id: vi.productId,
              name: `${vi.nameSnapshot} (${vi.size})`,
              price: vi.priceSnapshot,
              quantity: vi.qty,
            })),
            {
              id: "SHIPPING",
              name: "Ongkos Kirim (Flat)",
              price: shippingCost,
              quantity: 1,
            },
          ],
          customer: {
            firstName: recipientName,
            email: user.email,
            phone,
            address,
            city,
            postalCode,
          },
          finishUrl,
        });
      } catch (snapErr) {
        console.error("[api/checkout] Midtrans Snap error:", snapErr);
        return NextResponse.json(
          { error: "Layanan pembayaran sedang gangguan. Coba lagi sebentar." },
          { status: 502 }
        );
      }
    }

    // Save order + order_items atomically
    await db.transaction(async (tx) => {
      await tx.insert(orders).values({
        id: orderId,
        userId: user.id,
        status: midtransEnabled ? "pending" : "paid",
        subtotal,
        shippingCost,
        total,
        recipientName,
        phone,
        address,
        city,
        postalCode,
        midtransOrderId,
        snapToken: snap?.token ?? null,
        paidAt: midtransEnabled ? null : new Date(),
      });

      await tx.insert(orderItems).values(
        verifiedItems.map((vi) => ({
          orderId,
          productId: vi.productId,
          nameSnapshot: vi.nameSnapshot,
          priceSnapshot: vi.priceSnapshot,
          size: vi.size,
          color: vi.color,
          qty: vi.qty,
        }))
      );
    });

    return NextResponse.json({
      orderId,
      snapToken: snap?.token ?? null,
      redirectUrl: snap?.redirectUrl ?? null,
      paymentDisabled: !midtransEnabled,
    });
  } catch (err) {
    console.error("[api/checkout] Error:", err);
    return NextResponse.json(
      { error: "Gagal membuat pesanan. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
