import Link from "next/link";
import type { ProductCategory } from "@/db/schema";
import { CATEGORY_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORIES = ["all", "atasan", "outer", "topi"] as const;

interface CategoryFilterProps {
  basePath: "/" | "/products";
  activeCategory?: ProductCategory;
}

export function CategoryFilter({
  basePath,
  activeCategory,
}: CategoryFilterProps) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
      {CATEGORIES.map((cat) => {
        const isActive =
          (cat === "all" && !activeCategory) || activeCategory === cat;
        const href = cat === "all" ? basePath : `${basePath}?category=${cat}`;
        return (
          <Link
            key={cat}
            href={href}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-2xl px-4 text-sm font-semibold transition-colors",
              isActive
                ? "bg-blue-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            )}
          >
            {CATEGORY_LABELS[cat]}
          </Link>
        );
      })}
    </div>
  );
}
