import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { getDb, hasDatabaseUrl } from "@/db";
import { profiles } from "@/db/schema";
import { getMidtransSnapScriptUrl, isMidtransEnabled } from "@/lib/midtrans";
import {
  createServerSupabaseClient,
  hasSupabaseServerEnv,
} from "@/lib/supabase/server";

export default async function CheckoutPage() {
  let initialRecipientName = "";
  let initialPhone = "";

  if (hasSupabaseServerEnv()) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect("/login?next=/checkout");
    }

    initialRecipientName =
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "";

    if (hasDatabaseUrl()) {
      try {
        const db = getDb();
        const [profile] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.id, user.id))
          .limit(1);

        if (profile?.fullName) initialRecipientName = profile.fullName;
        if (profile?.phone) initialPhone = profile.phone;
      } catch {
        // Fallback to user metadata if profile query fails
      }
    }
  }

  return (
    <CheckoutClient
      midtransEnabled={isMidtransEnabled()}
      snapScriptUrl={getMidtransSnapScriptUrl()}
      midtransClientKey={process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? ""}
      initialRecipientName={initialRecipientName}
      initialPhone={initialPhone}
    />
  );
}
