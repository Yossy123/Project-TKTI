import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb, hasDatabaseUrl } from "@/db";
import { tryonSessions } from "@/db/schema";
import { MAX_SESSION_SEC } from "@/lib/decart";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";
import { endTryOnSessionSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  if (!hasSupabaseServerEnv() || !hasDatabaseUrl()) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  }

  const parsed = endTryOnSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Payload tidak valid" },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(tryonSessions)
      .where(
        and(
          eq(tryonSessions.id, parsed.data.sessionId),
          eq(tryonSessions.userId, user.id)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Sesi tidak ditemukan" }, { status: 404 });
    }

    const mergedProducts = Array.from(
      new Set([...(existing.productsTried ?? []), ...parsed.data.productsTried])
    );

    // Idempotent: if already ended, keep original duration & endedAt, just merge tried slugs
    if (existing.endedAt) {
      await db
        .update(tryonSessions)
        .set({ productsTried: mergedProducts })
        .where(eq(tryonSessions.id, existing.id));

      return NextResponse.json({
        ok: true,
        durationSec: existing.durationSec,
      });
    }

    const now = new Date();
    const elapsedSec = Math.round(
      (now.getTime() - existing.startedAt.getTime()) / 1000
    );
    const durationSec = Math.max(1, Math.min(MAX_SESSION_SEC, elapsedSec));

    await db
      .update(tryonSessions)
      .set({
        endedAt: now,
        durationSec,
        productsTried: mergedProducts,
      })
      .where(eq(tryonSessions.id, existing.id));

    return NextResponse.json({ ok: true, durationSec });
  } catch (err) {
    console.error("[api/tryon-session/end] Error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan akhir sesi" },
      { status: 500 }
    );
  }
}
