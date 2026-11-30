export const MAX_SESSION_SEC = 180; // 3 menit per sesi
export const DAILY_QUOTA_SEC = 600; // 10 menit per user per hari
export const STALE_SESSION_GRACE_SEC = 185;

export const FAL_TRYON_ENDPOINT = "decart/lucy2-vton/realtime";
export const FAL_TRYON_APP_ALIAS = "lucy2-vton";
export const FAL_TOKEN_EXPIRATION_SEC = 120;

export class FalBillingLockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalBillingLockedError";
  }
}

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
 * Server-side temporary JWT minter for fal.ai realtime WebRTC/WebSocket sessions.
 * Scoped strictly to `lucy2-vton` for 120 seconds. NEVER call from client code.
 */
export async function mintFalRealtimeToken(): Promise<{
  token: string;
  expiresIn: number;
}> {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey) {
    throw new Error("FAL_KEY belum dikonfigurasi di server.");
  }

  const res = await fetch("https://rest.alpha.fal.ai/tokens/", {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      allowed_apps: [FAL_TRYON_APP_ALIAS],
      token_expiration: FAL_TOKEN_EXPIRATION_SEC,
    }),
  });

  const rawText = await res.text();
  let parsed: unknown = rawText;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    // Response may be a bare token string
  }

  if (!res.ok) {
    const detail =
      typeof parsed === "object" && parsed !== null && "detail" in parsed
        ? String((parsed as { detail: unknown }).detail)
        : rawText;

    if (
      res.status === 403 &&
      (detail.toLowerCase().includes("exhausted balance") ||
        detail.toLowerCase().includes("locked"))
    ) {
      throw new FalBillingLockedError(
        "Saldo akun fal.ai habis / terkunci. Silakan top up saldo di fal.ai/dashboard/billing."
      );
    }

    throw new Error(`Gagal membuat token fal.ai (HTTP ${res.status}).`);
  }

  const token =
    typeof parsed === "string"
      ? parsed
      : typeof parsed === "object" && parsed !== null && "detail" in parsed
        ? String((parsed as { detail: unknown }).detail)
        : rawText.replace(/^"|"$/g, "");

  if (!token) {
    throw new Error("Token fal.ai kosong.");
  }

  return {
    token,
    expiresIn: FAL_TOKEN_EXPIRATION_SEC,
  };
}
