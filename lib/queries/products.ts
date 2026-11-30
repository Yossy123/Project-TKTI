import { and, asc, eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/db";
import { products, type Product, type ProductCategory } from "@/db/schema";
import { getFallbackSeedProducts } from "@/db/seed-data";

export function isValidCategory(value: string | undefined): value is ProductCategory {
  return value === "atasan" || value === "outer" || value === "topi";
}

export async function getActiveProducts(category?: ProductCategory): Promise<Product[]> {
  if (!hasDatabaseUrl()) {
    const fallback = getFallbackSeedProducts();
    return category ? fallback.filter((p) => p.category === category) : fallback;
  }

  const db = getDb();
  const condition = category
    ? and(eq(products.isActive, true), eq(products.category, category))
    : eq(products.isActive, true);

  return db
    .select()
    .from(products)
    .where(condition)
    .orderBy(asc(products.createdAt), asc(products.name));
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  if (!hasDatabaseUrl()) {
    return getFallbackSeedProducts().find((p) => p.slug === slug) ?? null;
  }

  const db = getDb();
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.isActive, true)))
    .limit(1);

  return row ?? null;
}
