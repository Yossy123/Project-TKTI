import { createDecartClient } from "@decartai/sdk";

export const MAX_SESSION_SEC = 180; // 3 menit per sesi
export const DAILY_QUOTA_SEC = 600; // 10 menit per user per hari
export const STALE_SESSION_GRACE_SEC = 185;

export interface SessionUsageRecord {
  id: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number;
}

export interface QuotaAllowance {
  usedSec: number;
  remainingDailySec: number;
  maxAllowedSessionSec: number;
  isExhausted: boolean;
  isSessionExpired: boolean;
}

/**
 * Returns the UTC Date representing 00:00:00 of the current day in WIB (Asia/Jakarta, UTC+7).
 */
export function getWibStartOfDay(now: Date = new Date()): Date {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + wibOffsetMs);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - wibOffsetMs);
}

/**
 * Pure daily quota & per-session cap calculator.
 * Accounts for finished sessions (`durationSec`) plus active unclosed sessions
 * (capped at `MAX_SESSION_SEC`) to prevent multi-tab quota bypass.
 * When `activeSessionId` is provided (e.g. camera switch / reconnect), subtracts
 * its elapsed time from both the daily quota and the 3-minute per-session cap.
 */
export function calculateQuotaAllowance(
  sessions: SessionUsageRecord[],
  now: Date = new Date(),
  activeSessionId?: string
): QuotaAllowance {
  let usedSec = 0;
  let activeSessionElapsedSec = 0;
  let foundActiveSession = false;

  for (const session of sessions) {
    if (session.endedAt) {
      usedSec += Math.max(0, Math.min(MAX_SESSION_SEC, session.durationSec));
      continue;
    }

    const elapsedSec = Math.max(
      0,
      Math.min(
        MAX_SESSION_SEC,
        Math.floor((now.getTime() - session.startedAt.getTime()) / 1000)
      )
    );
    usedSec += elapsedSec;

    if (activeSessionId && session.id === activeSessionId) {
      foundActiveSession = true;
      activeSessionElapsedSec = elapsedSec;
    }
  }

  const remainingDailySec = Math.max(0, DAILY_QUOTA_SEC - usedSec);
  const isExhausted = remainingDailySec <= 0;

  const remainingInCurrentSession = foundActiveSession
    ? Math.max(0, MAX_SESSION_SEC - activeSessionElapsedSec)
    : MAX_SESSION_SEC;

  const isSessionExpired = foundActiveSession && remainingInCurrentSession <= 0;
  const maxAllowedSessionSec =
    isExhausted || isSessionExpired
      ? 0
      : Math.min(remainingInCurrentSession, remainingDailySec);

  return {
    usedSec,
    remainingDailySec,
    maxAllowedSessionSec,
    isExhausted,
    isSessionExpired,
  };
}

/**
 * Server-side ephemeral Decart client token minter.
 * NEVER import or call this from client components.
 */
export async function mintDecartClientToken(maxSessionDurationSec: number) {
  const apiKey = process.env.DECART_API_KEY;
  if (!apiKey) {
    throw new Error("DECART_API_KEY belum dikonfigurasi di server.");
  }

  const cappedDuration = Math.max(
    1,
    Math.min(MAX_SESSION_SEC, Math.floor(maxSessionDurationSec))
  );

  const client = createDecartClient({ apiKey });
  const token = await client.tokens.create({
    expiresIn: 60,
    allowedModels: ["lucy-vton-latest"],
    constraints: {
      realtime: {
        maxSessionDuration: cappedDuration,
      },
    },
  });

  return {
    apiKey: token.apiKey,
    expiresAt: token.expiresAt,
  };
}
