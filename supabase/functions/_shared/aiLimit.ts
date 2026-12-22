import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { takeAiCall, type QuotaDb } from "./aiQuota.ts";

/** Call right before a paid AI or lookup request. Returns the refusal to send back, or null. */
export function limitAiCall(userId: string) {
  return takeAiCall(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!) as unknown as QuotaDb, userId);
}
