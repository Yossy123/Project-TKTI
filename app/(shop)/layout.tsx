import { Navbar } from "@/components/shop/Navbar";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";

export default async function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let userEmail: string | null = null;

  if (hasSupabaseServerEnv()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userEmail = user?.email ?? null;
    } catch {
      userEmail = null;
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50/60">
      <Navbar userEmail={userEmail} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-4">
        {children}
      </main>
      <footer className="border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-500 safe-bottom">
        <div className="mx-auto max-w-5xl px-4">
          <p className="font-semibold text-slate-700">Cobain</p>
          <p className="mt-1">
            Fashion E-Commerce Mobile dengan Live Virtual Try-On.
          </p>
        </div>
      </footer>
    </div>
  );
}
