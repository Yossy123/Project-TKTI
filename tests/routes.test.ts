import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockGetDb = vi.fn();
const mockCreateSnapTransaction = vi.fn();
const mockMintDecartClientToken = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  hasSupabaseServerEnv: () => true,
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: mockGetUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  }),
}));

vi.mock("@/db", () => ({
  hasDatabaseUrl: () => true,
  getDb: () => mockGetDb(),
}));

vi.mock("@/lib/midtrans", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/midtrans")>("@/lib/midtrans");
  return {
    ...actual,
    createSnapTransaction: (...args: unknown[]) =>
      mockCreateSnapTransaction(...args),
  };
});

vi.mock("@/lib/decart", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/decart")>("@/lib/decart");
  return {
    ...actual,
    mintDecartClientToken: (...args: unknown[]) =>
      mockMintDecartClientToken(...args),
  };
});

import { POST as checkoutPost } from "@/app/api/checkout/route";
import { POST as decartTokenPost } from "@/app/api/decart-token/route";
import { POST as webhookPost } from "@/app/api/midtrans/webhook/route";
import { POST as tryOnEndPost } from "@/app/api/tryon-session/end/route";
import { GET as authCallbackGet } from "@/app/auth/callback/route";

describe("API Route Handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-TESTKEY123";
  });

  it("POST /api/checkout recalculates DB price, ignores spoofed Origin, rejects >20 merged variant qty, and masks DB errors", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "buyer@cobain.id" } },
    });

    const productId = "10000000-0000-4000-8000-000000000001";
    const insertedOrders: unknown[] = [];

    mockCreateSnapTransaction.mockResolvedValue({
      token: "snap-token-123",
      redirectUrl: "https://app.sandbox.midtrans.com/snap/v2/vtweb/abc",
    });

    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          where: async () => [
            {
              id: productId,
              name: "Kaos Polo Biru",
              price: 169000,
              sizes: ["M", "L"],
              colors: ["Biru Navy"],
              isActive: true,
            },
          ],
        }),
      }),
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: async () => undefined,
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<void>) => {
        await cb({
          insert: () => ({
            values: async (val: unknown) => {
              insertedOrders.push(val);
            },
          }),
        });
      },
    });

    // 1. Valid checkout with spoofed Origin header & client-tampered price
    const req = new NextRequest("http://localhost:3000/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({
        recipientName: "Budi Santoso",
        phone: "081234567890",
        address: "Jl. Sudirman No. 10, Jakarta",
        city: "Jakarta Selatan",
        postalCode: "12190",
        items: [
          {
            productId,
            size: "M",
            color: "Biru Navy",
            qty: 2,
            price: 1,
          },
        ],
      }),
    });

    const res = await checkoutPost(req);
    expect(res.status).toBe(200);
    expect(mockCreateSnapTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        grossAmount: 353000,
        finishUrl: expect.stringMatching(/^http:\/\/localhost:3000\/orders\//),
      })
    );
    expect(insertedOrders[0]).toMatchObject({
      subtotal: 338000,
      shippingCost: 15000,
      total: 353000,
    });

    // 2. Duplicate variant lines summing to > 20 -> 400
    const dupRes = await checkoutPost(
      new NextRequest("http://localhost:3000/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: "Budi Santoso",
          phone: "081234567890",
          address: "Jl. Sudirman No. 10, Jakarta",
          city: "Jakarta Selatan",
          postalCode: "12190",
          items: [
            { productId, size: "M", color: "Biru Navy", qty: 15 },
            { productId, size: "M", color: "Biru Navy", qty: 10 },
          ],
        }),
      })
    );
    expect(dupRes.status).toBe(400);

    // 3. Internal DB error is never leaked to buyer
    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          where: async () => {
            throw new Error(
              'PostgresError: relation "secret_internal_pool" failed'
            );
          },
        }),
      }),
    });

    const errRes = await checkoutPost(
      new NextRequest("http://localhost:3000/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: "Budi Santoso",
          phone: "081234567890",
          address: "Jl. Sudirman No. 10, Jakarta",
          city: "Jakarta Selatan",
          postalCode: "12190",
          items: [{ productId, size: "M", color: "Biru Navy", qty: 1 }],
        }),
      })
    );
    const errJson = (await errRes.json()) as { error: string };
    expect(errRes.status).toBe(500);
    expect(errJson.error).not.toContain("secret_internal_pool");
  });

  it("POST /api/midtrans/webhook rejects bad signatures, rejects gross_amount mismatch, and marks settlement paid", async () => {
    const serverKey = process.env.MIDTRANS_SERVER_KEY!;
    const sign = (orderId: string, statusCode: string, grossAmount: string) =>
      crypto
        .createHash("sha512")
        .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
        .digest("hex");

    const badSigRes = await webhookPost(
      new NextRequest("http://localhost:3000/api/midtrans/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: "CBN-1",
          status_code: "200",
          gross_amount: "184000.00",
          signature_key: "deadbeef",
          transaction_status: "settlement",
        }),
      })
    );
    expect(badSigRes.status).toBe(403);

    const updatedPayloads: unknown[] = [];
    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "ord-1",
                midtransOrderId: "CBN-1",
                status: "pending",
                total: 184000,
                paidAt: null,
              },
            ],
          }),
        }),
      }),
      update: () => ({
        set: (vals: unknown) => ({
          where: async () => {
            updatedPayloads.push(vals);
          },
        }),
      }),
    });

    const mismatchRes = await webhookPost(
      new NextRequest("http://localhost:3000/api/midtrans/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: "CBN-1",
          status_code: "200",
          gross_amount: "1000.00",
          signature_key: sign("CBN-1", "200", "1000.00"),
          transaction_status: "settlement",
        }),
      })
    );
    expect(mismatchRes.status).toBe(400);
    expect(updatedPayloads).toHaveLength(0);

    const okRes = await webhookPost(
      new NextRequest("http://localhost:3000/api/midtrans/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: "CBN-1",
          status_code: "200",
          gross_amount: "184000.00",
          signature_key: sign("CBN-1", "200", "184000.00"),
          transaction_status: "settlement",
        }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(updatedPayloads[0]).toMatchObject({ status: "paid" });
  });

  it("POST /api/decart-token returns 401 unauthenticated and 429 when daily quota is exhausted", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const unauthRes = await decartTokenPost(
      new NextRequest("http://localhost:3000/api/decart-token", {
        method: "POST",
      })
    );
    expect(unauthRes.status).toBe(401);

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-quota", user_metadata: {} } },
    });

    let selectCall = 0;
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          execute: async () => undefined,
          insert: () => ({
            values: () => ({
              onConflictDoNothing: async () => undefined,
            }),
          }),
          select: () => ({
            from: () => ({
              where: async () => {
                selectCall += 1;
                if (selectCall === 1) return [];
                const now = new Date();
                return [
                  { id: "a", startedAt: now, endedAt: now, durationSec: 180 },
                  { id: "b", startedAt: now, endedAt: now, durationSec: 180 },
                  { id: "c", startedAt: now, endedAt: now, durationSec: 180 },
                  { id: "d", startedAt: now, endedAt: now, durationSec: 60 },
                ];
              },
            }),
          }),
        }),
    });

    const quotaRes = await decartTokenPost(
      new NextRequest("http://localhost:3000/api/decart-token", {
        method: "POST",
      })
    );
    expect(quotaRes.status).toBe(429);
    expect(mockMintDecartClientToken).not.toHaveBeenCalled();
  });

  it("POST /api/tryon-session/end enforces auth, caps duration at 180s, and stays idempotent on repeat beacons", async () => {
    const sid = "10000000-0000-4000-8000-000000000099";

    mockGetUser.mockResolvedValue({ data: { user: null } });
    const unauthRes = await tryOnEndPost(
      new NextRequest("http://localhost:3000/api/tryon-session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, productsTried: ["kaos-biru"] }),
      })
    );
    expect(unauthRes.status).toBe(401);

    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const updates: Array<Record<string, unknown>> = [];

    // 1. Open session started 500s ago -> capped strictly at 180s
    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: sid,
                userId: "user-1",
                startedAt: new Date(Date.now() - 500_000),
                endedAt: null,
                durationSec: 0,
                productsTried: ["kaos-polo-biru"],
              },
            ],
          }),
        }),
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => ({
          where: async () => {
            updates.push(vals);
          },
        }),
      }),
    });

    const capRes = await tryOnEndPost(
      new NextRequest("http://localhost:3000/api/tryon-session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, productsTried: ["kaos-biru"] }),
      })
    );
    expect(capRes.status).toBe(200);
    expect(await capRes.json()).toEqual({ ok: true, durationSec: 180 });
    expect(updates[0]).toMatchObject({
      durationSec: 180,
      productsTried: ["kaos-polo-biru", "kaos-biru"],
    });

    // 2. Already ended session (durationSec: 45) -> idempotent durationSec kept, new slug merged
    updates.length = 0;
    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: sid,
                userId: "user-1",
                startedAt: new Date(Date.now() - 200_000),
                endedAt: new Date(Date.now() - 155_000),
                durationSec: 45,
                productsTried: ["kaos-biru"],
              },
            ],
          }),
        }),
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => ({
          where: async () => {
            updates.push(vals);
          },
        }),
      }),
    });

    const repeatRes = await tryOnEndPost(
      new NextRequest("http://localhost:3000/api/tryon-session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid,
          productsTried: ["kaos-biru", "topi-hitam"],
        }),
      })
    );
    expect(repeatRes.status).toBe(200);
    expect(await repeatRes.json()).toEqual({ ok: true, durationSec: 45 });
    expect(updates[0]).toEqual({
      productsTried: ["kaos-biru", "topi-hitam"],
    });
  });

  it("GET /auth/callback blocks open redirects and parses chained x-forwarded-host safely", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });

    const res = await authCallbackGet(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=abc123&next=//evil.example/phish",
        {
          headers: { "x-forwarded-host": "cobain.vercel.app, edge.proxy" },
        }
      )
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://cobain.vercel.app/");
  });
});
