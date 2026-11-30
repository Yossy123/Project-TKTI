import { TryOnClient } from "@/components/tryon/TryOnClient";
import { getActiveProducts } from "@/lib/queries/products";

export default async function TryOnPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const { product } = await searchParams;
  const products = await getActiveProducts();

  return <TryOnClient products={products} initialProductSlug={product} />;
}
