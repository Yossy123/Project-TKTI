import { CategoryFilter } from "@/components/product/CategoryFilter";
import { ProductCard } from "@/components/product/ProductCard";
import { getActiveProducts, isValidCategory } from "@/lib/queries/products";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const activeCategory = isValidCategory(category) ? category : undefined;
  const products = await getActiveProducts(activeCategory);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Katalog Produk
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Pilih baju favoritmu atau langsung coba pakai di kamera HP.
        </p>
      </div>

      <CategoryFilter basePath="/products" activeCategory={activeCategory} />

      {products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Produk belum tersedia untuk kategori ini.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
