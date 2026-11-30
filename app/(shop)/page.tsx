import Link from "next/link";
import { ArrowRight, Camera, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryFilter } from "@/components/product/CategoryFilter";
import { ProductCard } from "@/components/product/ProductCard";
import { getActiveProducts, isValidCategory } from "@/lib/queries/products";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const activeCategory = isValidCategory(category) ? category : undefined;
  const products = await getActiveProducts(activeCategory);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-5 py-7 text-white shadow-sm sm:px-8 sm:py-10">
        <div className="relative z-10 max-w-lg space-y-3.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-200 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5" />
            Live Virtual Try-On di Browser HP
          </div>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Cobain bajunya langsung di badanmu, sebelum checkout.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Nyalakan kamera HP, pilih baju atau topi favoritmu, dan lihat
            hasilnya secara live mengikuti gerak tubuhmu.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/try-on">
                <Camera className="h-5 w-5" />
                Coba Live Try-On
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="lg"
              className="w-full bg-white/10 text-white hover:bg-white/20 sm:w-auto"
            >
              <Link href="/products">
                Lihat Semua Produk
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-blue-600/30 blur-3xl"
          aria-hidden="true"
        />
      </section>

      {/* Filter kategori */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Koleksi Pilihan
          </h2>
          <Link
            href="/products"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Semua ({products.length})
          </Link>
        </div>

        <CategoryFilter basePath="/" activeCategory={activeCategory} />

        {products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada produk di kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
