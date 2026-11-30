import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const SAFE_HOST_REGEX = /^[a-z0-9.:-]+$/i;

function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam) return "/";
  if (!nextParam.startsWith("/") || nextParam.startsWith("//")) return "/";
  return nextParam;
}

function resolveCallbackOrigin(request: NextRequest): string {
  if (process.env.NODE_ENV === "development") {
    return request.nextUrl.origin;
  }

  const rawForwarded = request.headers.get("x-forwarded-host");
  const firstHost = rawForwarded?.split(",")[0]?.trim();
  if (firstHost && SAFE_HOST_REGEX.test(firstHost)) {
    return `https://${firstHost}`;
  }

  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const safeOrigin = resolveCallbackOrigin(request);

  if (code) {
    try {
      const supabase = await createServerSupabaseClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${safeOrigin}${nextPath}`);
      }
    } catch (err) {
      console.error("[auth/callback] Gagal exchange code:", err);
    }
  }

  return NextResponse.redirect(
    `${safeOrigin}/login?error=auth_callback&next=${encodeURIComponent(nextPath)}`
  );
}
