"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Mail, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  createBrowserSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/client";
import { loginEmailSchema } from "@/lib/validations";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const callbackError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    callbackError ? "Link masuk tidak valid atau sudah kedaluwarsa. Coba lagi ya." : null
  );

  const supabaseReady = hasSupabaseEnv();

  const buildCallbackUrl = () => {
    const safeNext =
      nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
  };

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = loginEmailSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Email tidak valid");
      return;
    }

    if (!supabaseReady) {
      setErrorMsg("Konfigurasi Supabase belum diisi di .env.local.");
      return;
    }

    setLoadingEmail(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: parsed.data.email,
        options: {
          emailRedirectTo: buildCallbackUrl(),
        },
      });
      if (error) throw error;
      setMagicLinkSent(true);
      toast.success("Magic link terkirim! Cek kotak masuk email kamu.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengirim magic link.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoadingEmail(false);
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg(null);
    if (!supabaseReady) {
      setErrorMsg("Konfigurasi Supabase belum diisi di .env.local.");
      return;
    }

    setLoadingGoogle(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildCallbackUrl(),
        },
      });
      if (error) throw error;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal masuk dengan Google.";
      setErrorMsg(msg);
      toast.error(msg);
      setLoadingGoogle(false);
    }
  }

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6 flex flex-col">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke toko
        </Link>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Masuk ke Cobain
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Masuk untuk coba baju live di kamera HP & lanjutkan belanja.
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Pilih cara masuk</CardTitle>
            <CardDescription>
              Tanpa ribet bikin password — cukup pakai Google atau link email.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              disabled={loadingGoogle || loadingEmail}
              onClick={handleGoogleLogin}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z"
                />
              </svg>
              {loadingGoogle ? "Mengarahkan ke Google..." : "Masuk dengan Google"}
            </Button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-400">
                  atau pakai email
                </span>
              </div>
            </div>

            {magicLinkSent ? (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-center space-y-2">
                <CheckCircle2 className="mx-auto h-8 w-8 text-blue-600" />
                <p className="text-sm font-semibold text-slate-900">
                  Link masuk sudah dikirim!
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Buka email <span className="font-semibold">{email}</span> dan
                  ketuk link di dalamnya untuk langsung masuk ke Cobain.
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMagicLinkSent(false)}
                >
                  Pakai email lain
                </Button>
              </div>
            ) : (
              <form onSubmit={handleMagicLink} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Alamat Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="kamu@email.com"
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={loadingEmail || loadingGoogle}
                >
                  <Mail className="h-4 w-4" />
                  {loadingEmail ? "Mengirim link..." : "Kirim Magic Link"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
