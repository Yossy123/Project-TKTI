# Cobain — Mobile Fashion E-Commerce dengan Live Virtual Try-On

MVP e-commerce fashion **mobile-first** dengan fitur **live virtual try-on** real-time di browser HP menggunakan **Google MediaPipe Pose AR** (`@mediapipe/tasks-vision`, gratis & 100% lokal di perangkat tanpa API key — dilengkapi modul opsional `@fal-ai/client`), Next.js 15 App Router, Supabase (Postgres, Auth, Storage, RLS), Drizzle ORM, Zustand, `@dnd-kit/core`, `vaul`, dan Midtrans Snap Sandbox (opsional).

## Prasyarat
- Node.js 20+
- Akun [Supabase](https://supabase.com/) (Postgres pooler port `6543`, Auth Magic Link + Google OAuth, Storage)
- *(Opsional)* API Key [fal.ai](https://fal.ai/dashboard/keys) jika suatu saat ingin mengaktifkan backend cloud VTON
- *(Opsional, default OFF)* Akun [Midtrans Sandbox](https://dashboard.sandbox.midtrans.com/)

## Setup Lokal

1. **Salin environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Isi seluruh variabel di `.env.local`:
   - `DATABASE_URL` — Postgres Supabase Transaction Pooler (`port 6543`)
   - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server only)*
   - `FAL_KEY` *(server only)*
   - `MIDTRANS_ENABLED=false` *(default OFF — checkout langsung mencatat pesanan tanpa gateway pembayaran; ubah ke `true` jika ingin mengaktifkan Midtrans Snap)*
   - `MIDTRANS_SERVER_KEY` *(server only, opsional saat OFF)* & `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` *(opsional saat OFF)*
   - `MIDTRANS_IS_PRODUCTION=false`

2. **Install dependensi**
   ```bash
   npm install
   ```

3. **Jalankan migrasi database (schema + RLS + trigger `profiles` + Storage bucket)**
   ```bash
   npm run db:migrate
   ```
   *(Atau jalankan isi `db/migrations/*.sql` berurutan lalu `db/rls_triggers_storage.sql` di Supabase SQL Editor.)*

4. **Seed 11 produk & upload foto garmen ke Supabase Storage bucket `products`**
   ```bash
   npm run db:seed
   ```

5. **Konfigurasi Supabase Auth**
   Di Supabase Dashboard → **Authentication → URL Configuration**:
   - Tambahkan Redirect URL:
     - `http://localhost:3000/auth/callback`
     - `https://<domain-vercel-kamu>/auth/callback`
   - Aktifkan provider **Email (Magic Link)** dan **Google OAuth**.

6. **Konfigurasi Webhook Midtrans Sandbox**
   Di Midtrans Sandbox Dashboard → **Settings → Configuration → Payment Notification URL**:
   - Set ke `https://<domain-vercel-kamu>/api/midtrans/webhook`

7. **Jalankan dev server**
   ```bash
   npm run dev
   ```

## Deploy ke Vercel (Wajib HTTPS untuk Kamera HP)
- `vercel.json` sudah dikonfigurasi untuk region Singapore (`sin1`).
- Tambahkan seluruh env vars dari `.env.example` di Vercel Project Settings → Environment Variables.
- Setelah deploy, uji `/try-on` langsung dari **Chrome Android** dan **Safari iOS** lewat URL HTTPS Vercel.

## Perintah Verifikasi
```bash
npm test         # Vitest unit tests (format, Zod, Midtrans signature/idempotency, quota, cart)
npm run typecheck # TypeScript strict check
npm run build    # Production Next.js 15 build
```
