<div align="center">

<img src="docs/readme/banner.svg" alt="Cobain — Mobile Fashion E-Commerce dengan Live AR Virtual Try-On" width="100%" />

<br />
<br />

[![Next.js](https://img.shields.io/badge/Next.js_15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
<br />
[![MediaPipe](https://img.shields.io/badge/MediaPipe_Pose-0097A7?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

**Cobain** adalah MVP e-commerce fashion *mobile-first*. Pembeli bisa **mencoba baju secara live lewat kamera HP** sebelum checkout.<br />
Pose tracking berjalan **100% di perangkat** dengan Google MediaPipe, tanpa API key, tanpa biaya, dan tanpa mengirim video ke server.

[Fitur](#-fitur-utama) · [Cara Kerja Try-On](#-cara-kerja-live-try-on) · [Katalog](#-katalog-produk) · [Arsitektur](#-arsitektur) · [Setup](#-setup-lokal) · [Deploy](#-deploy-ke-vercel)

</div>

---

## ✨ Fitur Utama

<table>
<tr>
<td width="50%" valign="top">

### 📸 Live AR Virtual Try-On
Garmen ditempel ke tubuh secara real-time mengikuti bahu dan pinggul, dari landmark **MediaPipe Pose**. Kamera depan/belakang bisa diganti, dan gerakan dihaluskan supaya baju tidak bergetar.

</td>
<td width="50%" valign="top">

### 👆 Drag & Drop Garmen
Pilih baju dari *bottom sheet* lalu seret ke kamera (`@dnd-kit/core` + `vaul`). Ganti outfit tanpa keluar dari sesi try-on.

</td>
</tr>
<tr>
<td valign="top">

### 🔐 Auth Tanpa Password
Login dengan **Magic Link** email atau **Google OAuth** lewat Supabase Auth. Data dilindungi **Row Level Security**.

</td>
<td valign="top">

### 🛒 Keranjang & Checkout
Keranjang tersimpan dengan Zustand, input divalidasi dengan Zod, dan riwayat pesanan lengkap dengan status. Pembayaran **Midtrans Snap** bisa dinyalakan atau dimatikan.

</td>
</tr>
<tr>
<td valign="top">

### ⏱️ Kuota & Batas Sesi
Satu sesi try-on maksimal 3 menit, berhenti otomatis kalau idle, dan backend cloud opsional punya kuota harian per user yang aman dari *multi-tab bypass*.

</td>
<td valign="top">

### 📱 Mobile-First
Didesain untuk layar HP dengan *safe-area inset* dan navigasi bawah. Sudah diuji di **Chrome Android** dan **Safari iOS**.

</td>
</tr>
</table>

---

## 🪄 Cara Kerja Live Try-On

```mermaid
flowchart LR
    A["📷 Kamera HP<br/>(getUserMedia)"] --> B["🧠 MediaPipe<br/>Pose Landmarker<br/>(WASM, on-device)"]
    B --> C["📍 Landmark<br/>bahu & pinggul"]
    C --> D["📐 Hitung posisi,<br/>skala & rotasi garmen"]
    D --> E["〰️ Smoothing<br/>anti-jitter"]
    E --> F["🎨 Render garmen<br/>transparan di canvas"]
    F --> G["👕 Overlay live<br/>di atas video"]
```

> [!TIP]
> Model `pose_landmarker_lite` dan runtime WASM diunduh otomatis ke `public/mediapipe` saat `npm install` (lewat `postinstall`), lalu di-*serve* dari domain sendiri. Kalau gagal, otomatis *fallback* ke CDN.

---

## 👕 Katalog Produk

Data seed berisi **11 produk** dalam 3 kategori. Semuanya siap dicoba langsung di halaman `/try-on`.

<table>
<tr>
<td align="center" width="25%"><img src="docs/readme/products/kaos-polo-biru.jpg" width="150" alt="Kaos Polo Biru" /><br /><b>Kaos Polo Biru</b><br /><sub>Rp169.000 · 🔥 Populer</sub></td>
<td align="center" width="25%"><img src="docs/readme/products/kaos-biru.jpg" width="150" alt="Kaos Biru Essential" /><br /><b>Kaos Biru Essential</b><br /><sub>Rp119.000</sub></td>
<td align="center" width="25%"><img src="docs/readme/products/hoodie-hitam.jpg" width="150" alt="Hoodie Hitam Zip-Up" /><br /><b>Hoodie Hitam Zip-Up</b><br /><sub>Rp269.000 · ⭐ Terlaris</sub></td>
<td align="center" width="25%"><img src="docs/readme/products/jas-hujan-kuning.jpg" width="150" alt="Jas Hujan Kuning Urban" /><br /><b>Jas Hujan Kuning Urban</b><br /><sub>Rp299.000 · 🔥 Populer</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/readme/products/blazer-biru-dasi.jpg" width="150" alt="Blazer Biru + Dasi" /><br /><b>Blazer Biru + Dasi</b><br /><sub>Rp449.000 · 💎 Eksklusif</sub></td>
<td align="center"><img src="docs/readme/products/crewneck-abu.jpg" width="150" alt="Crewneck Abu Minimalis" /><br /><b>Crewneck Abu Minimalis</b><br /><sub>Rp219.000</sub></td>
<td align="center"><img src="docs/readme/products/baby-tee-pink.jpg" width="150" alt="Baby Tee Pink Pastel" /><br /><b>Baby Tee Pink Pastel</b><br /><sub>Rp129.000 · 🆕 Baru</sub></td>
<td align="center"><img src="docs/readme/products/jersey-retro-hijau.jpg" width="150" alt="Jersey Retro Hijau" /><br /><b>Jersey Retro Hijau</b><br /><sub>Rp189.000 · 🆕 Baru</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/readme/products/kemeja-batik.jpg" width="150" alt="Kemeja Batik Modern" /><br /><b>Kemeja Batik Modern</b><br /><sub>Rp249.000 · 🔥 Populer</sub></td>
<td align="center"><img src="docs/readme/products/topi-hitam.jpg" width="150" alt="Topi Hitam Baseball" /><br /><b>Topi Hitam Baseball</b><br /><sub>Rp89.000</sub></td>
<td align="center"><img src="docs/readme/products/beanie-biru.jpg" width="150" alt="Beanie Biru Rajut" /><br /><b>Beanie Biru Rajut</b><br /><sub>Rp99.000 · 🆕 Baru</sub></td>
<td align="center" valign="middle"><sub>Kategori:<br /><b>atasan</b> · <b>outer</b> · <b>topi</b></sub></td>
</tr>
</table>

---

## 🏗️ Arsitektur

```mermaid
flowchart TB
    subgraph Client["📱 Browser HP"]
        UI["Next.js App Router<br/>React 19 + Tailwind 4"]
        AR["MediaPipe Pose<br/>(on-device)"]
        Store["Zustand<br/>(keranjang)"]
    end

    subgraph Server["▲ Vercel · region sin1"]
        RSC["Server Components<br/>+ Drizzle ORM"]
        API["Route Handlers<br/>/api/checkout · /api/midtrans/webhook<br/>/api/fal-token · /api/tryon-session/end"]
        MW["Middleware<br/>(refresh sesi Supabase)"]
    end

    subgraph Supa["🟢 Supabase"]
        PG[("Postgres + RLS<br/>products · orders · order_items<br/>profiles · tryon_sessions")]
        AUTH["Auth<br/>Magic Link + Google"]
        ST["Storage<br/>bucket products"]
    end

    MT["💳 Midtrans Snap<br/>(opsional)"]
    FAL["☁️ fal.ai VTON<br/>(opsional)"]

    UI --> RSC --> PG
    UI --> API --> PG
    UI --> AUTH
    UI -. gambar garmen .-> ST
    AR -. frame kamera .-> UI
    API <-. webhook .-> MT
    API -. token .-> FAL
```

<details>
<summary><b>📂 Struktur Folder</b></summary>

```
.
├── app/
│   ├── (shop)/            # Beranda, katalog, detail produk, cart, checkout, orders
│   ├── try-on/            # Halaman live AR try-on
│   ├── login/             # Magic Link + Google OAuth
│   ├── auth/callback/     # Callback OAuth Supabase
│   └── api/               # checkout, midtrans webhook, fal-token, tryon-session
├── components/
│   ├── tryon/             # TryOnClient, TryOnStage, GarmentSheet, hooks MediaPipe/fal
│   ├── product/ cart/ checkout/ orders/ shop/
│   └── ui/                # Komponen dasar (Radix + CVA)
├── db/                    # Schema Drizzle, migrasi SQL, RLS, seed
├── lib/                   # Supabase client, Midtrans, garment-canvas, validasi Zod
├── scripts/               # setup-mediapipe (postinstall)
└── tests/                 # Vitest unit tests
```

</details>

---

## 🚀 Setup Lokal

### Prasyarat
- **Node.js 20+**
- Akun **[Supabase](https://supabase.com/)** (Postgres pooler port `6543`, Auth Magic Link + Google OAuth, Storage)
- *(Opsional)* API key **[fal.ai](https://fal.ai/dashboard/keys)**, kalau mau mengaktifkan backend cloud VTON
- *(Opsional, default OFF)* Akun **[Midtrans Sandbox](https://dashboard.sandbox.midtrans.com/)**

### Langkah-langkah

**1. Clone & install**
```bash
git clone https://github.com/Yossy123/Project-TKTI.git
cd Project-TKTI
npm install
```

**2. Salin environment variables**
```bash
cp .env.example .env.local
```

<details>
<summary>📋 Daftar variabel di <code>.env.local</code></summary>

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Postgres Supabase, Transaction Pooler (port `6543`) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | 🔒 *Server only*, dipakai untuk seed & upload Storage |
| `FAL_KEY` | 🔒 *Server only*, opsional |
| `MIDTRANS_ENABLED` | `false` (default): checkout langsung mencatat pesanan tanpa gateway pembayaran |
| `MIDTRANS_SERVER_KEY` | 🔒 *Server only*, opsional selama Midtrans OFF |
| `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` | Opsional selama Midtrans OFF |
| `MIDTRANS_IS_PRODUCTION` | `false` |

</details>

**3. Migrasi database** (schema, RLS, trigger `profiles`, bucket Storage)
```bash
npm run db:migrate
```
> Bisa juga dengan menjalankan isi `db/migrations/*.sql` secara berurutan, lalu `db/rls_triggers_storage.sql`, di Supabase SQL Editor.

**4. Seed 11 produk** (sekaligus upload foto garmen ke bucket `products`)
```bash
npm run db:seed
```

**5. Konfigurasi Supabase Auth**

Di **Supabase Dashboard → Authentication → URL Configuration**, tambahkan Redirect URL:
- `http://localhost:3000/auth/callback`
- `https://<domain-vercel-kamu>/auth/callback`

Lalu aktifkan provider **Email (Magic Link)** dan **Google OAuth**.

**6. *(Opsional)* Webhook Midtrans Sandbox**

Di **Midtrans Dashboard → Settings → Configuration → Payment Notification URL**, isi dengan:
`https://<domain-vercel-kamu>/api/midtrans/webhook`

**7. Jalankan!**
```bash
npm run dev          # http://localhost:3000
npm run dev:https    # HTTPS lokal, untuk tes kamera dari HP di jaringan yang sama
```

> [!IMPORTANT]
> Browser HP hanya mengizinkan akses kamera lewat **HTTPS**. Untuk mencoba try-on dari HP, pakai `npm run dev:https` atau deploy ke Vercel.

---

## ☁️ Deploy ke Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Yossy123/Project-TKTI)

1. `vercel.json` sudah diatur ke region Singapore (`sin1`), dekat dengan pengguna Indonesia.
2. Masukkan semua env vars dari `.env.example` di **Project Settings → Environment Variables**.
3. Setelah deploy, buka `/try-on` dari **Chrome Android** atau **Safari iOS** lewat URL HTTPS Vercel.

---

## 🧪 Testing & Verifikasi

```bash
npm test            # Vitest unit tests
npm run typecheck   # TypeScript strict check
npm run build       # Production build Next.js 15
```

| Test | Yang diuji |
|---|---|
| `mediapipe-ar.test.ts` | Hapus background garmen, posisi baju & topi (kamera depan/belakang), smoothing EMA |
| `quota.test.ts` | Kuota harian 10 menit, batas sesi 3 menit, reset tengah malam WIB |
| `midtrans.test.ts` | Signature SHA-512, mapping status, transisi status yang idempoten |
| `routes.test.ts` | API checkout, webhook, fal-token, tryon-session, dan proteksi *open redirect* di auth callback |
| `validations.test.ts` | Skema Zod: alamat, nomor HP & kode pos Indonesia |
| `cart-store.test.ts` | Tambah item, gabung varian, subtotal di keranjang Zustand |
| `format.test.ts` | Format Rupiah, countdown MM:SS, URL gambar Storage |

---

<div align="center">

Dibuat untuk tugas mata kuliah **TKTI**, Semester 7 · 2026

<sub>Gambar produk adalah aset demo untuk keperluan pembelajaran.</sub>

</div>
