import { createClient } from "@/lib/supabase/server";
import MfaClient from "./mfa-client";

export default async function MfaPage() {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  return (
    <MfaClient
      accessToken={session?.access_token ?? null}
      refreshToken={session?.refresh_token ?? null}
    />
  );
}
