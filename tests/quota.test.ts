import { describe, expect, it } from "vitest";
import {
  DAILY_QUOTA_SEC,
  MAX_SESSION_SEC,
  calculateQuotaAllowance,
  getWibStartOfDay,
} from "@/lib/decart";

describe("Decart daily try-on quota & session caps", () => {
  it("allows full 3-minute session when no usage recorded today", () => {
    const now = new Date("2026-11-30T05:00:00Z");
    const allowance = calculateQuotaAllowance([], now);

    expect(allowance.usedSec).toBe(0);
    expect(allowance.remainingDailySec).toBe(DAILY_QUOTA_SEC);
    expect(allowance.maxAllowedSessionSec).toBe(MAX_SESSION_SEC);
    expect(allowance.isExhausted).toBe(false);
  });

  it("caps per-session duration to remaining daily quota when < 3 minutes remain", () => {
    const now = new Date("2026-11-30T05:00:00Z");
    const allowance = calculateQuotaAllowance(
      [
        {
          id: "s1",
          startedAt: new Date("2026-11-30T01:00:00Z"),
          endedAt: new Date("2026-11-30T01:03:00Z"),
          durationSec: 180,
        },
        {
          id: "s2",
          startedAt: new Date("2026-11-30T02:00:00Z"),
          endedAt: new Date("2026-11-30T02:03:00Z"),
          durationSec: 180,
        },
        {
          id: "s3",
          startedAt: new Date("2026-11-30T03:00:00Z"),
          endedAt: new Date("2026-11-30T03:02:30Z"),
          durationSec: 150,
        },
      ],
      now
    );

    expect(allowance.usedSec).toBe(510);
    expect(allowance.remainingDailySec).toBe(90);
    expect(allowance.maxAllowedSessionSec).toBe(90);
    expect(allowance.isExhausted).toBe(false);
  });

  it("counts active unclosed sessions and rejects (exhausted) once 10 minutes reached", () => {
    const now = new Date("2026-11-30T05:00:00Z");
    const allowance = calculateQuotaAllowance(
      [
        {
          id: "s1",
          startedAt: new Date("2026-11-30T01:00:00Z"),
          endedAt: new Date("2026-11-30T01:03:00Z"),
          durationSec: 180,
        },
        {
          id: "s2",
          startedAt: new Date("2026-11-30T02:00:00Z"),
          endedAt: new Date("2026-11-30T02:03:00Z"),
          durationSec: 180,
        },
        {
          id: "s3",
          startedAt: new Date("2026-11-30T03:00:00Z"),
          endedAt: new Date("2026-11-30T03:03:00Z"),
          durationSec: 180,
        },
        {
          // Active unclosed session started 70 seconds ago -> 70s elapsed (total 610 >= 600)
          id: "s4-active",
          startedAt: new Date(now.getTime() - 70 * 1000),
          endedAt: null,
          durationSec: 0,
        },
      ],
      now
    );

    expect(allowance.isExhausted).toBe(true);
    expect(allowance.remainingDailySec).toBe(0);
    expect(allowance.maxAllowedSessionSec).toBe(0);
  });

  it("subtracts elapsed active session time on camera-switch reconnect instead of resetting 180s", () => {
    const now = new Date("2026-11-30T05:00:00Z");
    const allowance = calculateQuotaAllowance(
      [
        {
          id: "s-active",
          startedAt: new Date(now.getTime() - 150 * 1000), // 2m30s elapsed
          endedAt: null,
          durationSec: 0,
        },
      ],
      now,
      "s-active"
    );

    expect(allowance.usedSec).toBe(150);
    expect(allowance.remainingDailySec).toBe(450);
    expect(allowance.maxAllowedSessionSec).toBe(30);
    expect(allowance.isSessionExpired).toBe(false);

    const expired = calculateQuotaAllowance(
      [
        {
          id: "s-active",
          startedAt: new Date(now.getTime() - 185 * 1000),
          endedAt: null,
          durationSec: 0,
        },
      ],
      now,
      "s-active"
    );
    expect(expired.isSessionExpired).toBe(true);
    expect(expired.maxAllowedSessionSec).toBe(0);
  });

  it("computes WIB (UTC+7) midnight start of day accurately", () => {
    // 2026-11-30 01:00 WIB = 2026-11-29 18:00 UTC -> WIB start of day is 2026-11-29 17:00 UTC
    const wibMorning = new Date("2026-11-29T18:00:00Z");
    expect(getWibStartOfDay(wibMorning).toISOString()).toBe(
      "2026-11-29T17:00:00.000Z"
    );
  });
});
