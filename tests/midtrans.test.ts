import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  mapMidtransStatus,
  shouldApplyOrderStatusTransition,
  verifyMidtransSignature,
} from "@/lib/midtrans";

describe("Midtrans webhook signature & status transitions", () => {
  const serverKey = "SB-Mid-server-TESTKEY123";

  it("accepts a valid SHA-512 signature and rejects tampered payloads", () => {
    const orderId = "CBN-1700000000000-abcdef";
    const statusCode = "200";
    const grossAmount = "184000.00";

    const validSig = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest("hex");

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: validSig,
        serverKey,
      })
    ).toBe(true);

    // Tampered gross_amount
    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount: "1000.00",
        signatureKey: validSig,
        serverKey,
      })
    ).toBe(false);

    // Wrong server key
    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: validSig,
        serverKey: "WRONG-KEY",
      })
    ).toBe(false);

    // Malformed length signature
    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: "short",
        serverKey,
      })
    ).toBe(false);
  });

  it("maps Midtrans transaction statuses correctly", () => {
    expect(mapMidtransStatus("settlement")).toBe("paid");
    expect(mapMidtransStatus("capture", "accept")).toBe("paid");
    expect(mapMidtransStatus("capture", "challenge")).toBe("pending");
    expect(mapMidtransStatus("capture", "deny")).toBe("failed");
    expect(mapMidtransStatus("expire")).toBe("expired");
    expect(mapMidtransStatus("deny")).toBe("failed");
    expect(mapMidtransStatus("cancel")).toBe("failed");
    expect(mapMidtransStatus("pending")).toBe("pending");
  });

  it("enforces idempotent order status transitions and prevents paid downgrade", () => {
    expect(shouldApplyOrderStatusTransition("pending", "paid")).toBe(true);
    expect(shouldApplyOrderStatusTransition("pending", "expired")).toBe(true);
    expect(shouldApplyOrderStatusTransition("paid", "paid")).toBe(false);
    expect(shouldApplyOrderStatusTransition("paid", "expired")).toBe(false);
    expect(shouldApplyOrderStatusTransition("paid", "failed")).toBe(false);
    expect(shouldApplyOrderStatusTransition("shipped", "paid")).toBe(false);
    expect(shouldApplyOrderStatusTransition("done", "failed")).toBe(false);
  });
});
