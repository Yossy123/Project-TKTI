import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductDetailActions } from "@/components/product/ProductDetailActions";
import {
  CATEGORY_LABELS,
  formatRupiah,
  resolveProductImageUrl,
} from "@/lib/format";
import { getProductBySlug } from "@/lib/queries/products";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const gallery =
    product.images.length > 0
      ? product.images.map(resolveProductImageUrl)
      : [resolveProductImageUrl(product.tryOnImage)];

  return (
    <div className="space-y-4">
      <Link
        href="/products"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Katalog
      </Link>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Galeri Foto */}
        <div className="space-y-3">
          <div className="relative aspect-square w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
            <Image
              src={gallery[0]}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-contain p-6"
            />
            {product.badge && (
              <span className="absolute left-4 top-4 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white">
                {product.badge}
              </span>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {gallery.map((src, idx) => (
                <div
                  key={`${src}-${idx}`}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <Image
                    src={src}
                    alt={`${product.name} foto ${idx + 1}`}
                    fill
                    sizes="80px"
                    className="object-contain p-2"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Info & Aksi */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 space-y-5">
          <div className="space-y-3">
            <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {CATEGORY_LABELS[product.category] ?? product.category}
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {product.name}
            </h1>
            <p className="text-2xl font-extrabold text-blue-600">
              {formatRupiah(product.price)}
            </p>
            <p className="text-sm leading-relaxed text-slate-600">
              {product.description}
            </p>
          </div>

          <ProductDetailActions product={product} />
        </div>
      </div>
    </div>
  );
}
