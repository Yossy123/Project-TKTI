export const SHIPPING_COST_FLAT = 15000;

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const dateTimeMediumFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

const dateTimeLongFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export function formatRupiah(amount: number): string {
  return rupiahFormatter.format(amount).replace(/\u00a0/g, " ");
}

export function formatDateTimeId(
  date: Date,
  style: "medium" | "long" = "medium"
): string {
  return (
    style === "long" ? dateTimeLongFormatter : dateTimeMediumFormatter
  ).format(date);
}

export function resolveProductImageUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return "/products/kaos-biru.png";
  if (
    pathOrUrl.startsWith("http://") ||
    pathOrUrl.startsWith("https://") ||
    pathOrUrl.startsWith("/")
  ) {
    return pathOrUrl;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseUrl) {
    const cleanBase = supabaseUrl.replace(/\/+$/, "");
    const cleanPath = pathOrUrl.replace(/^\/+/, "");
    return `${cleanBase}/storage/v1/object/public/products/${cleanPath}`;
  }

  // Fallback to local public/products/<filename> when Supabase URL is not yet configured
  const filename = pathOrUrl.split("/").pop() ?? pathOrUrl;
  return `/products/${filename}`;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const CATEGORY_LABELS: Record<string, string> = {
  all: "Semua",
  atasan: "Atasan",
  outer: "Outer",
  topi: "Topi",
};
