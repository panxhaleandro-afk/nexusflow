// Scheduled PEPPOL SMP rechecks for clients whose lookup is stale.
// Triggered by pg_cron. Reads admin settings from app_settings:
//   - peppol_recheck_enabled   ('true' | 'false')
//   - peppol_recheck_interval_days (integer, default 30)
//   - peppol_recheck_batch_size    (integer, default 50)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { checkPeppol } from "../_shared/peppolDirectory.ts";
import { requireCron } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const cronCheck = requireCron(req);
  if (cronCheck) {
    return new Response(cronCheck.body, {
      status: cronCheck.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }



  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Read admin settings
  const { data: settings } = await supabase
    .from("app_settings")
    .select("key,value")
    .in("key", ["peppol_recheck_enabled", "peppol_recheck_interval_days", "peppol_recheck_batch_size"]);
  const map = new Map((settings ?? []).map((s) => [s.key, s.value]));
  const enabled = (map.get("peppol_recheck_enabled") ?? "false") === "true";
  const intervalDays = Math.max(1, parseInt(map.get("peppol_recheck_interval_days") ?? "30", 10));
  const batchSize = Math.max(1, Math.min(500, parseInt(map.get("peppol_recheck_batch_size") ?? "50", 10)));

  if (!enabled) {
    return new Response(JSON.stringify({ skipped: true, reason: "disabled" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const cutoff = new Date(Date.now() - intervalDays * 24 * 3600 * 1000).toISOString();

  // Stale clients: never checked OR older than cutoff. Only those with KBO or BE VAT.
  const { data: clients, error } = await supabase
    .from("clients")
    .select("id, created_by, company_number, vat_number")
    .or(`peppol_lookup_at.is.null,peppol_lookup_at.lt.${cutoff}`)
    .eq("status", "active")
    .limit(batchSize);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  let processed = 0;
  let capableCount = 0;
  for (const c of clients ?? []) {
    const check = await checkPeppol(c, new Date().toISOString());
    if (check.capable) capableCount++;

    await supabase.from("clients").update(check.update).eq("id", c.id);
    await supabase.from("peppol_lookup_history").insert({
      client_id: c.id,
      created_by: c.created_by,
      capable: check.capable === true,
      participant_id: check.participantId,
      smp_url: check.smpUrl,
      document_types: check.documentTypes.length ? check.documentTypes : null,
      error: check.error,
      source: "cron",
    });

    processed++;
  }

  return new Response(JSON.stringify({ processed, capable: capableCount, intervalDays, batchSize }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
