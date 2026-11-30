import { z } from "zod";

export const loginEmailSchema = z.object({
  email: z.string().trim().email("Format email tidak valid"),
});

export const indonesianPhoneRegex = /^(\+62|62|0)8[1-9][0-9]{6,11}$/;

export const checkoutFormSchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, "Nama penerima minimal 2 karakter")
    .max(100, "Nama penerima maksimal 100 karakter"),
  phone: z
    .string()
    .trim()
    .regex(
      indonesianPhoneRegex,
      "Nomor HP harus format Indonesia valid (contoh: 081234567890)"
    ),
  address: z
    .string()
    .trim()
    .min(10, "Alamat lengkap minimal 10 karakter")
    .max(400, "Alamat maksimal 400 karakter"),
  city: z
    .string()
    .trim()
    .min(2, "Kota/Kabupaten minimal 2 karakter")
    .max(100, "Kota maksimal 100 karakter"),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "Kode pos harus 5 digit angka"),
});

export const checkoutItemSchema = z.object({
  productId: z.string().uuid("ID produk tidak valid"),
  size: z.string().trim().min(1, "Ukuran wajib dipilih").max(30),
  color: z.string().trim().min(1, "Warna wajib dipilih").max(50),
  qty: z.number().int().min(1, "Jumlah minimal 1").max(20, "Maksimal 20 per item"),
});

export const checkoutRequestSchema = checkoutFormSchema.extend({
  items: z
    .array(checkoutItemSchema)
    .min(1, "Keranjang tidak boleh kosong")
    .max(50),
});

export const endTryOnSessionSchema = z.object({
  sessionId: z.string().uuid("Session ID tidak valid"),
  productsTried: z
    .array(z.string().trim().min(1).max(120))
    .max(100)
    .optional()
    .default([]),
});

export type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;
export type CheckoutRequestPayload = z.infer<typeof checkoutRequestSchema>;
export type EndTryOnSessionPayload = z.infer<typeof endTryOnSessionSchema>;
