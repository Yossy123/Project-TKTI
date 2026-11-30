import Link from "next/link";
import Image from "next/image";
import { Camera } from "lucide-react";
import type { Product } from "@/db/schema";
import { CATEGORY_LABELS, formatRupiah, resolveProductImageUrl } from "@/lib/format";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const imageUrl = resolveProductImageUrl(
    product.images[0] ?? product.tryOnImage
  );

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-shadow hover:shadow-md">
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-[4/5] w-full overflow-hidden bg-slate-50"
      >
        <Image
          src={imageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
        />
        {product.badge && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
            {product.badge}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3">
        <span className="text-[11px] font-medium text-slate-400">
          {CATEGORY_LABELS[product.category] ?? product.category}
        </span>
        <Link
          href={`/products/${product.slug}`}
          className="mt-0.5 line-clamp-1 text-sm font-semibold text-slate-900 hover:text-blue-600"
        >
          {product.name}
        </Link>
        <p className="mt-1 text-sm font-bold text-slate-900">
          {formatRupiah(product.price)}
        </p>

        <div className="mt-auto pt-2.5">
          <Link
            href={`/try-on?product=${encodeURIComponent(product.slug)}`}
            className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 active:bg-blue-200"
          >
            <Camera className="h-3.5 w-3.5" />
            Coba Live
          </Link>
        </div>
      </div>
    </div>
  );
}
