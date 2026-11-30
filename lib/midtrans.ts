import crypto from "node:crypto";
import type { OrderStatus } from "@/db/schema";

export function isMidtransEnabled(): boolean {
  return process.env.MIDTRANS_ENABLED === "true";
}

export function isMidtransProduction(): boolean {
  return process.env.MIDTRANS_IS_PRODUCTION === "true";
}

export function getMidtransSnapScriptUrl(): string {
  return isMidtransProduction()
    ? "https://app.midtrans.com/snap/snap.js"
    : "https://app.sandbox.midtrans.com/snap/snap.js";
}

export function getMidtransSnapApiUrl(): string {
  return isMidtransProduction()
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";
}

export interface SnapItemDetail {
  id: string;
  price: number;
  quantity: number;
  name: string;
}

export interface CreateSnapTransactionParams {
  orderId: string;
  midtransOrderId: string;
  grossAmount: number;
  items: SnapItemDetail[];
  customer: {
    firstName: string;
    email?: string;
    phone: string;
    address: string;
    city: string;
    postalCode: string;
  };
  finishUrl?: string;
}

export interface CreateSnapTransactionResult {
  token: string;
  redirectUrl: string;
}

export async function createSnapTransaction(
  params: CreateSnapTransactionParams
): Promise<CreateSnapTransactionResult> {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi di server.");
  }

  const authHeader = Buffer.from(`${serverKey}:`).toString("base64");
  const payload = {
    transaction_details: {
      order_id: params.midtransOrderId,
      gross_amount: params.grossAmount,
    },
    item_details: params.items.map((item) => ({
      id: item.id.slice(0, 50),
      price: item.price,
      quantity: item.quantity,
      name: item.name.slice(0, 50),
    })),
    customer_details: {
      first_name: params.customer.firstName.slice(0, 50),
      email: params.customer.email,
      phone: params.customer.phone,
      shipping_address: {
        first_name: params.customer.firstName.slice(0, 50),
        phone: params.customer.phone,
        address: params.customer.address.slice(0, 200),
        city: params.customer.city.slice(0, 50),
        postal_code: params.customer.postalCode,
        country_code: "IDN",
      },
    },
    ...(params.finishUrl
      ? {
          callbacks: {
            finish: params.finishUrl,
          },
        }
      : {}),
  };

  const res = await fetch(getMidtransSnapApiUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Basic ${authHeader}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!res.ok || !data.token) {
    const detail = data.error_messages?.join(", ") || `HTTP ${res.status}`;
    throw new Error(`Midtrans Snap gagal: ${detail}`);
  }

  return {
    token: data.token,
    redirectUrl: data.redirect_url ?? "",
  };
}

export interface VerifyMidtransSignatureInput {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKey: string;
}

/**
 * Verifies Midtrans webhook SHA-512 signature_key using constant-time comparison:
 * SHA512(order_id + status_code + gross_amount + server_key)
 */
export function verifyMidtransSignature(
  input: VerifyMidtransSignatureInput
): boolean {
  if (
    !input.orderId ||
    !input.statusCode ||
    !input.grossAmount ||
    !input.signatureKey ||
    !input.serverKey
  ) {
    return false;
  }

  const expectedHex = crypto
    .createHash("sha512")
    .update(
      `${input.orderId}${input.statusCode}${input.grossAmount}${input.serverKey}`
    )
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(input.signatureKey.toLowerCase(), "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Maps Midtrans `transaction_status` + `fraud_status` to Cobain `order_status`.
 */
export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string | null
): OrderStatus {
  const status = transactionStatus.toLowerCase();
  const fraud = (fraudStatus ?? "").toLowerCase();

  switch (status) {
    case "settlement":
      return "paid";
    case "capture":
      if (fraud === "challenge") return "pending";
      if (fraud === "deny") return "failed";
      return "paid";
    case "expire":
      return "expired";
    case "deny":
    case "cancel":
    case "failure":
      return "failed";
    case "pending":
    default:
      return "pending";
  }
}

const TERMINAL_PAID_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "paid",
  "shipped",
  "done",
]);

/**
 * Idempotent transition guard: never downgrade an already paid/shipped/done order
 * if a duplicate or out-of-order webhook notification arrives later.
 */
export function shouldApplyOrderStatusTransition(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus
): boolean {
  if (currentStatus === nextStatus) {
    return false;
  }
  if (TERMINAL_PAID_STATUSES.has(currentStatus)) {
    return false;
  }
  return true;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Menunggu Pembayaran",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  paid: {
    label: "Sudah Dibayar",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  failed: {
    label: "Pembayaran Gagal",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  expired: {
    label: "Kedaluwarsa",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  shipped: {
    label: "Sedang Dikirim",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  done: {
    label: "Selesai",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};
