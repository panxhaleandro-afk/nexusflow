// Scheduled PEPPOL SMP rechecks for clients whose lookup is stale.
// Triggered by pg_cron. Reads admin settings from app_settings:
//   - peppol_recheck_enabled   ('true' | 'false')
//   - peppol_recheck_interval_days (integer, default 30)
//   - peppol_recheck_batch_size    (integer, default 50)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { crypto as stdCrypto } from "https://deno.land/std@0.224.0/crypto/mod.ts";
import { requireCron } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const SML_DOMAIN = "iso6523-actorid-upis.edelivery.tech.ec.europa.eu";

async function md5Hex(s: string): Promise<string> {
  const buf = await stdCrypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildParticipantId(c: { company_number?: string | null; vat_number?: string | null }): string | null {
  const kbo = (c.company_number || "").replace(/[^0-9]/g, "");
  if (kbo.length === 10) return `0208:${kbo}`;
  if (kbo.length === 9) return `0208:0${kbo}`;
  const vat = (c.vat_number || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  if (/^BE\d{9,10}$/.test(vat)) return `9925:${vat}`;
  return null;
}

async function resolveSmpUrl(participantId: string): Promise<string | null> {
  const hash = await md5Hex(participantId.toLowerCase());
  const host = `b-${hash}.${SML_DOMAIN}`;
  try {
    const naptr = await Deno.resolveDns(host, "NAPTR");
    for (const rec of naptr as Array<{ regexp?: string; replacement?: string }>) {
      const re = rec.regexp || "";
      const m = re.match(/!\^?\.\*\$?!(https?:\/\/[^!]+)!/i);
      if (m) return m[1].replace(/\/+$/, "");
      if (rec.replacement && /^https?:\/\//i.test(rec.replacement)) return rec.replacement.replace(/\/+$/, "");
    }
    return null;
  } catch (e) {
    if ((e as Error).name === "NotFound" || /NXDOMAIN|not found/i.test(String(e))) return null;
    throw e;
  }
}

async function fetchDocTypes(smpUrl: string, participantId: string): Promise<string[]> {
  const url = `${smpUrl}/iso6523-actorid-upis::${encodeURIComponent(participantId)}`;
  const r = await fetch(url, { headers: { Accept: "application/xml" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`SMP HTTP ${r.status}`);
  const xml = await r.text();
  const docs: string[] = [];
  const hrefRe = /<ServiceMetadataReference[^>]*href="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(xml)) !== null) {
    const idx = m[1].lastIndexOf("/services/");
    if (idx === -1) continue;
    const raw = decodeURIComponent(m[1].slice(idx + "/services/".length));
    const id = raw.replace(/^[^:]+::/, "");
    if (id) docs.push(id);
  }
  return Array.from(new Set(docs));
}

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
    const participantId = buildParticipantId(c);
    let smpUrl: string | null = null;
    let docTypes: string[] = [];
    let lookupError: string | null = null;

    if (!participantId) {
      lookupError = "Missing KBO/BCE or BE VAT.";
    } else {
      try {
        smpUrl = await resolveSmpUrl(participantId);
        if (smpUrl) docTypes = await fetchDocTypes(smpUrl, participantId);
      } catch (e) {
        lookupError = (e as Error).message || "Lookup failed";
      }
    }
    const capable = !!smpUrl && docTypes.length > 0;
    if (capable) capableCount++;

    await supabase.from("clients").update({
      peppol_capable: capable,
      peppol_participant_id: participantId,
      peppol_document_types: docTypes.length ? docTypes : null,
      peppol_smp_url: smpUrl,
      peppol_lookup_at: new Date().toISOString(),
      peppol_lookup_error: lookupError,
    }).eq("id", c.id);

    await supabase.from("peppol_lookup_history").insert({
      client_id: c.id,
      created_by: c.created_by,
      capable,
      participant_id: participantId,
      smp_url: smpUrl,
      document_types: docTypes.length ? docTypes : null,
      error: lookupError,
      source: "cron",
    });

    processed++;
  }

  return new Response(JSON.stringify({ processed, capable: capableCount, intervalDays, batchSize }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
