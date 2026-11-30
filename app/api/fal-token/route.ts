import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, hasDatabaseUrl } from "@/db";
import { profiles, tryonSessions } from "@/db/schema";
import {
  FalBillingLockedError,
  MAX_SESSION_SEC,
  STALE_SESSION_GRACE_SEC,
  calculateQuotaAllowance,
  getWibStartOfDay,
  mintFalRealtimeToken,
} from "@/lib/fal";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";

const requestBodySchema = z
  .object({
    sessionId: z.string().uuid().optional(),
  })
  .optional();

export async function POST(request: NextRequest) {
  if (!hasSupabaseServerEnv()) {
    return NextResponse.json(
      { error: "Konfigurasi Supabase belum diisi di server." },
      { status: 500 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menggunakan Live Try-On." },
      { status: 401 }
    );
  }

  let requestedSessionId: string | undefined;
  try {
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      const parsed = requestBodySchema.safeParse(JSON.parse(rawText));
      if (parsed.success) {
        requestedSessionId = parsed.data?.sessionId;
      }
    }
  } catch {
    // Empty or malformed optional JSON body is ignored safely
  }

  if (!hasDatabaseUrl()) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi di server." },
      { status: 500 }
    );
  }

  const db = getDb();
  let newlyInsertedSessionId: string | null = null;

  try {
    const now = new Date();
    const startOfWibDay = getWibStartOfDay(now);

    // Serialize quota checks & session creation per user to stop parallel bypass
    const reservation = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`
      );

      // Ensure profile exists (defensive fallback if auth user predated trigger)
      await tx
        .insert(profiles)
        .values({
          id: user.id,
          fullName:
            (user.user_metadata?.full_name as string | undefined) ??
            (user.user_metadata?.name as string | undefined) ??
            null,
        })
        .onConflictDoNothing();

      // Auto-close stale unclosed sessions older than 185s for this user
      const staleThreshold = new Date(
        now.getTime() - STALE_SESSION_GRACE_SEC * 1000
      );
      const staleSessions = await tx
        .select({ id: tryonSessions.id, startedAt: tryonSessions.startedAt })
        .from(tryonSessions)
        .where(
          and(
            eq(tryonSessions.userId, user.id),
            isNull(tryonSessions.endedAt),
            lt(tryonSessions.startedAt, staleThreshold)
          )
        );

      for (const stale of staleSessions) {
        await tx
          .update(tryonSessions)
          .set({
            endedAt: new Date(
              stale.startedAt.getTime() + MAX_SESSION_SEC * 1000
            ),
            durationSec: MAX_SESSION_SEC,
          })
          .where(eq(tryonSessions.id, stale.id));
      }

      // Fetch today's (WIB) sessions to compute daily quota usage
      const todaySessions = await tx
        .select({
          id: tryonSessions.id,
          startedAt: tryonSessions.startedAt,
          endedAt: tryonSessions.endedAt,
          durationSec: tryonSessions.durationSec,
        })
        .from(tryonSessions)
        .where(
          and(
            eq(tryonSessions.userId, user.id),
            gte(tryonSessions.startedAt, startOfWibDay)
          )
        );

      // Reuse active unclosed session when caller refreshes token (e.g. camera switch)
      let activeSessionId: string | undefined;
      if (requestedSessionId) {
        const existing = todaySessions.find(
          (s) => s.id === requestedSessionId && s.endedAt === null
        );
        if (existing) {
          activeSessionId = existing.id;
        }
      }

      const allowance = calculateQuotaAllowance(
        todaySessions,
        now,
        activeSessionId
      );

      if (allowance.isExhausted || allowance.isSessionExpired) {
        return {
          allowance,
          sessionId: activeSessionId ?? null,
          isNewSession: false,
        };
      }

      if (!activeSessionId) {
        const [created] = await tx
          .insert(tryonSessions)
          .values({
            userId: user.id,
            startedAt: now,
            durationSec: 0,
            productsTried: [],
          })
          .returning({ id: tryonSessions.id });
        return {
          allowance,
          sessionId: created.id,
          isNewSession: true,
        };
      }

      return {
        allowance,
        sessionId: activeSessionId,
        isNewSession: false,
      };
    });

    if (reservation.allowance.isExhausted) {
      return NextResponse.json(
        {
          error:
            "Kuota try-on harian kamu (10 menit/hari) sudah habis. Coba lagi besok ya!",
          remainingDailySec: 0,
        },
        { status: 429 }
      );
    }

    if (reservation.allowance.isSessionExpired || !reservation.sessionId) {
      return NextResponse.json(
        {
          error: "Sesi 3 menit sudah berakhir. Mulai sesi baru untuk lanjut.",
          remainingDailySec: reservation.allowance.remainingDailySec,
        },
        { status: 400 }
      );
    }

    if (reservation.isNewSession) {
      newlyInsertedSessionId = reservation.sessionId;
    }

    // Mint ephemeral fal.ai realtime JWT scoped to lucy2-vton
    const { token, expiresIn } = await mintFalRealtimeToken();

    return NextResponse.json({
      token,
      expiresIn,
      sessionId: reservation.sessionId,
      maxSessionSec: reservation.allowance.maxAllowedSessionSec,
      remainingDailySec: reservation.allowance.remainingDailySec,
    });
  } catch (err) {
    // Roll back newly reserved session row if fal.ai token minting failed
    if (newlyInsertedSessionId) {
      await db
        .delete(tryonSessions)
        .where(eq(tryonSessions.id, newlyInsertedSessionId))
        .catch(() => {});
    }

    if (err instanceof FalBillingLockedError) {
      return NextResponse.json({ error: err.message }, { status: 402 });
    }

    console.error("[api/fal-token] Error:", err);
    return NextResponse.json(
      { error: "Gagal menyiapkan sesi Live Try-On. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
