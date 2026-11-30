import { afterEach, describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatRupiah,
  resolveProductImageUrl,
} from "@/lib/format";

describe("format utilities", () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  afterEach(() => {
    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }
  });

  it("formats Indonesian Rupiah cleanly without decimals", () => {
    expect(formatRupiah(149000)).toBe("Rp 149.000");
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
  });

  it("formats MM:SS session countdowns", () => {
    expect(formatCountdown(180)).toBe("03:00");
    expect(formatCountdown(65)).toBe("01:05");
    expect(formatCountdown(-5)).toBe("00:00");
  });

  it("resolves Supabase Storage path when NEXT_PUBLIC_SUPABASE_URL is set", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co/";
    expect(resolveProductImageUrl("garments/kaos-biru.png")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/products/garments/kaos-biru.png"
    );
  });

  it("falls back to local /products/<file> when NEXT_PUBLIC_SUPABASE_URL is empty", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(resolveProductImageUrl("garments/kaos-biru.png")).toBe(
      "/products/kaos-biru.png"
    );
    expect(resolveProductImageUrl("https://cdn.example.com/a.png")).toBe(
      "https://cdn.example.com/a.png"
    );
  });
});
