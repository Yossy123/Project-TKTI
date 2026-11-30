import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { products } from "./schema";
import { SEED_PRODUCTS } from "./seed-data";

dotenv.config({ path: [".env.local", ".env"] });

const BUCKET_NAME = "products";

async function ensureBucketAndUploadImages() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      "[seed] NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diisi — skip upload Storage, hanya seed tabel products."
    );
    return;
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === BUCKET_NAME);

  if (!exists) {
    const { error } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: true,
      allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
    });
    if (error && !error.message.toLowerCase().includes("already exists")) {
      throw new Error(`Gagal membuat bucket '${BUCKET_NAME}': ${error.message}`);
    }
    console.log(`[seed] Bucket '${BUCKET_NAME}' dibuat (public).`);
  }

  const publicProductsDir = path.join(process.cwd(), "public", "products");

  await Promise.all(
    SEED_PRODUCTS.map(async (product) => {
      const localPath = path.join(publicProductsDir, `${product.slug}.png`);
      const fileBuffer = await fs.readFile(localPath);
      const storagePath = `garments/${product.slug}.png`;

      const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, fileBuffer, {
          contentType: "image/png",
          upsert: true,
        });

      if (error) {
        throw new Error(`Gagal upload ${storagePath}: ${error.message}`);
      }
      console.log(`[seed] Uploaded ${storagePath}`);
    })
  );
}

async function seedProducts() {
  const db = getDb();

  await db
    .insert(products)
    .values(SEED_PRODUCTS)
    .onConflictDoUpdate({
      target: products.slug,
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        category: sql`excluded.category`,
        price: sql`excluded.price`,
        images: sql`excluded.images`,
        tryOnImage: sql`excluded.try_on_image`,
        tryOnPrompt: sql`excluded.try_on_prompt`,
        sizes: sql`excluded.sizes`,
        colors: sql`excluded.colors`,
        badge: sql`excluded.badge`,
        isActive: sql`excluded.is_active`,
      },
    });

  console.log(`[seed] ${SEED_PRODUCTS.length} produk berhasil di-seed.`);
}

async function main() {
  await ensureBucketAndUploadImages();
  await seedProducts();
  process.exit(0);
}

main().catch((err) => {
  console.error("[seed] Error:", err);
  process.exit(1);
});
