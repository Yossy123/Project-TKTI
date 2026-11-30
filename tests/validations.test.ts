import { describe, expect, it } from "vitest";
import {
  checkoutFormSchema,
  checkoutRequestSchema,
  endTryOnSessionSchema,
  loginEmailSchema,
} from "@/lib/validations";

describe("Zod validation schemas", () => {
  it("validates checkout form with valid Indonesian address and phone", () => {
    const res = checkoutFormSchema.safeParse({
      recipientName: "Budi Santoso",
      phone: "081234567890",
      address: "Jl. Sudirman No. 10, RT 01/RW 02",
      city: "Jakarta Selatan",
      postalCode: "12190",
    });
    expect(res.success).toBe(true);
  });

  it("rejects invalid Indonesian phone numbers and postal codes", () => {
    const badPhone = checkoutFormSchema.safeParse({
      recipientName: "Budi",
      phone: "12345",
      address: "Jl. Sudirman No. 10, Jakarta",
      city: "Jakarta",
      postalCode: "12190",
    });
    expect(badPhone.success).toBe(false);

    const badPostal = checkoutFormSchema.safeParse({
      recipientName: "Budi",
      phone: "+628123456789",
      address: "Jl. Sudirman No. 10, Jakarta",
      city: "Jakarta",
      postalCode: "12AB5",
    });
    expect(badPostal.success).toBe(false);
  });

  it("rejects checkout request with empty cart or zero qty", () => {
    const empty = checkoutRequestSchema.safeParse({
      recipientName: "Siti Rahma",
      phone: "085712345678",
      address: "Jl. Braga No. 25, Bandung",
      city: "Bandung",
      postalCode: "40111",
      items: [],
    });
    expect(empty.success).toBe(false);

    const zeroQty = checkoutRequestSchema.safeParse({
      recipientName: "Siti Rahma",
      phone: "085712345678",
      address: "Jl. Braga No. 25, Bandung",
      city: "Bandung",
      postalCode: "40111",
      items: [
        {
          productId: "10000000-0000-4000-8000-000000000001",
          size: "M",
          color: "Biru Navy",
          qty: 0,
        },
      ],
    });
    expect(zeroQty.success).toBe(false);
  });

  it("validates login email and session end payloads", () => {
    expect(loginEmailSchema.safeParse({ email: "user@cobain.id" }).success).toBe(true);
    expect(loginEmailSchema.safeParse({ email: "not-an-email" }).success).toBe(false);

    const sessionRes = endTryOnSessionSchema.safeParse({
      sessionId: "10000000-0000-4000-8000-000000000099",
      productsTried: ["kaos-biru", "topi-hitam"],
    });
    expect(sessionRes.success).toBe(true);
  });
});
