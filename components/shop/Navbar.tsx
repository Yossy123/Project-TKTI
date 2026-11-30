"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  LogOut,
  Package,
  ShoppingBag,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  selectCartTotalQty,
  useCartStore,
} from "@/lib/store/cart";
import {
  createBrowserSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface NavbarProps {
  userEmail: string | null;
}

export function Navbar({ userEmail }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const [mounted, setMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const totalQty = mounted ? selectCartTotalQty(items) : 0;

  async function handleLogout() {
    if (!hasSupabaseEnv()) return;
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
      setMenuOpen(false);
      toast.success("Kamu sudah keluar.");
      router.refresh();
    } catch {
      toast.error("Gagal keluar, coba lagi.");
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md safe-top">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 min-h-11">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-slate-900">
            Cobain
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <Link
            href="/"
            className={cn(
              "text-sm font-medium transition-colors hover:text-blue-600",
              pathname === "/" ? "text-blue-600 font-semibold" : "text-slate-600"
            )}
          >
            Beranda
          </Link>
          <Link
            href="/products"
            className={cn(
              "text-sm font-medium transition-colors hover:text-blue-600",
              pathname.startsWith("/products")
                ? "text-blue-600 font-semibold"
                : "text-slate-600"
            )}
          >
            Katalog
          </Link>
          <Link
            href="/try-on"
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
          >
            <Camera className="h-4 w-4" />
            Live Try-On
          </Link>
        </nav>

        <div className="flex items-center gap-1.5">
          <Link
            href="/try-on"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 md:hidden"
            aria-label="Live Try-On"
          >
            <Camera className="h-4 w-4" />
            <span>Try-On</span>
          </Link>

          <Link
            href="/cart"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
            aria-label="Keranjang"
          >
            <ShoppingBag className="h-5 w-5" />
            {totalQty > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                {totalQty > 99 ? "99+" : totalQty}
              </span>
            )}
          </Link>

          {userEmail ? (
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Akun"
                >
                  <UserIcon className="h-5 w-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>Akun Kamu</SheetTitle>
                </SheetHeader>
                <div className="mt-6 space-y-4">
                  <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/80">
                    <p className="text-xs text-slate-500">Masuk sebagai</p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                      {userEmail}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      asChild
                      variant="outline"
                      className="justify-start"
                      onClick={() => setMenuOpen(false)}
                    >
                      <Link href="/orders">
                        <Package className="h-4 w-4" />
                        Pesanan Saya
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="justify-start"
                      onClick={() => setMenuOpen(false)}
                    >
                      <Link href="/try-on">
                        <Camera className="h-4 w-4" />
                        Buka Live Try-On
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={handleLogout}
                    >
                      <LogOut className="h-4 w-4" />
                      Keluar
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          ) : (
            <Button asChild variant="outline" size="sm" className="min-h-11 px-3.5">
              <Link href="/login">Masuk</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
