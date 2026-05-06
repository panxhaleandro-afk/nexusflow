// PEPPOL SMP lookup — checks if a client is reachable on the PEPPOL network
// and which document types they accept. Stores result on clients table.
//
// Flow:
//   1. Build participant ID from KBO (0208:<10digits>) or VAT (9925:<vat>)
//   2. MD5-hash lowercased participant -> hex
//   3. DNS NAPTR lookup on b-<md5>.iso6523-actorid-upis.edelivery.tech.ec.europa.eu
//   4. Fetch SMP XML, parse ServiceMetadataReference hrefs -> doc type IDs
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { crypto as stdCrypto } from "https://deno.land/std@0.224.0/crypto/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Simple in-memory rate limit: one lookup / 3 s per user. Resets on cold start.
const lastCallByUser = new Map<string, number>();
const RATE_LIMIT_MS = 3000;

const SML_DOMAIN = "iso6523-actorid-upis.edelivery.tech.ec.europa.eu";

// Map well-known PEPPOL document type IDs -> friendly labels.
function labelForDocType(id: string): string {
  const s = id.toLowerCase();
  if (s.includes("invoice-2") && s.includes("billing:3")) return "BIS Billing 3.0 — Invoice";
  if (s.includes("creditnote-2") && s.includes("billing:3")) return "BIS Billing 3.0 — Credit Note";
  if (s.includes("order-2")) return "Order";
  if (s.includes("despatchadvice-2")) return "Despatch Advice";
  if (s.includes("catalogue-2")) return "Catalogue";
  if (s.includes("orderresponse-2")) return "Order Response";
  if (s.includes("applicationresponse-2")) return "Application Response";
  return id.split("##")[0].split("::").pop() || id;
}

async function md5Hex(s: string): Promise<string> {
  const buf = await stdCrypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function buildParticipantId(client: { company_number?: string | null; vat_number?: string | null; country?: string | null }): string | null {
  // Prefer KBO (Belgian Crossroads Bank for Enterprises) — scheme 0208.
  const kbo = (client.company_number || "").replace(/[^0-9]/g, "");
  if (kbo.length === 10) return `0208:${kbo}`;
  if (kbo.length === 9) return `0208:0${kbo}`; // legacy 9-digit format
  // Fallback: GLN/VAT scheme 9925 (Belgian VAT) — strip dots/spaces, ensure BE prefix.
  const vat = (client.vat_number || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  if (/^BE\d{9,10}$/.test(vat)) return `9925:${vat}`;
  return null;
}

async function resolveSmpUrl(participantId: string): Promise<string | null> {
  const hash = await md5Hex(participantId.toLowerCase());
  const host = `b-${hash}.${SML_DOMAIN}`;
  try {
    const naptr = await Deno.resolveDns(host, "NAPTR");
    // NAPTR records have a `regexp` field; the SMP URL is encoded in it.
    // Format: !^.*$!http(s)://smp.example.com!
    for (const rec of naptr as Array<{ regexp?: string; replacement?: string }>) {
      const re = rec.regexp || "";
      const m = re.match(/!\^?\.\*\$?!(https?:\/\/[^!]+)!/i);
      if (m) return m[1].replace(/\/+$/, "");
      if (rec.replacement && /^https?:\/\//i.test(rec.replacement)) {
        return rec.replacement.replace(/\/+$/, "");
      }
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
  // Extract document type IDs from <ServiceMetadataReference href="..."/>
  // The href ends with /services/<URL-encoded busdox-docid-qns::...>
  const docs: string[] = [];
  const hrefRe = /<ServiceMetadataReference[^>]*href="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(xml)) !== null) {
    const href = m[1];
    const idx = href.lastIndexOf("/services/");
    if (idx === -1) continue;
    const raw = decodeURIComponent(href.slice(idx + "/services/".length));
    // Strip scheme prefix (busdox-docid-qns::) if present
    const id = raw.replace(/^[^:]+::/, "");
    if (id) docs.push(id);
  }
  return Array.from(new Set(docs));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) return json({ error: "Unauthorized" }, 401);
    const userId = claimsData.claims.sub as string;

    const body = await req.json().catch(() => ({}));
    const clientId = typeof body.client_id === "string" ? body.client_id : null;
    const source = typeof body.source === "string" ? body.source : "manual";
    if (!clientId || !/^[0-9a-f-]{36}$/i.test(clientId)) {
      return json({ error: "client_id (uuid) required" }, 400);
    }

    // Rate limit per user
    const last = lastCallByUser.get(userId) ?? 0;
    if (Date.now() - last < RATE_LIMIT_MS) {
      return json({ error: "Too many lookups, please wait a few seconds." }, 429);
    }
    lastCallByUser.set(userId, Date.now());

    // Load client (RLS scopes to created_by = auth.uid())
    const { data: client, error: cErr } = await supabase
      .from("clients")
      .select("id, company_name, company_number, vat_number, country")
      .eq("id", clientId)
      .maybeSingle();
    if (cErr) return json({ error: cErr.message }, 500);
    if (!client) return json({ error: "Client not found" }, 404);

    const participantId = buildParticipantId(client);
    if (!participantId) {
      const errMsg = "Missing KBO/BCE number or Belgian VAT — cannot derive PEPPOL participant ID.";
      await supabase
        .from("clients")
        .update({
          peppol_capable: false,
          peppol_participant_id: null,
          peppol_document_types: null,
          peppol_smp_url: null,
          peppol_lookup_at: new Date().toISOString(),
          peppol_lookup_error: errMsg,
        })
        .eq("id", clientId);
      return json({ capable: false, error: errMsg, participant_id: null, document_types: [] });
    }

    let smpUrl: string | null = null;
    let docTypes: string[] = [];
    let lookupError: string | null = null;
    try {
      smpUrl = await resolveSmpUrl(participantId);
      if (smpUrl) docTypes = await fetchDocTypes(smpUrl, participantId);
    } catch (e) {
      lookupError = (e as Error).message || "Lookup failed";
    }

    const capable = !!smpUrl && docTypes.length > 0;

    const { error: uErr } = await supabase
      .from("clients")
      .update({
        peppol_capable: capable,
        peppol_participant_id: participantId,
        peppol_document_types: docTypes.length ? docTypes : null,
        peppol_smp_url: smpUrl,
        peppol_lookup_at: new Date().toISOString(),
        peppol_lookup_error: lookupError,
      })
      .eq("id", clientId);
    if (uErr) return json({ error: uErr.message }, 500);

    // Record history (best-effort; don't fail the request if it errors)
    await supabase.from("peppol_lookup_history").insert({
      client_id: clientId,
      created_by: userId,
      capable,
      participant_id: participantId,
      smp_url: smpUrl,
      document_types: docTypes.length ? docTypes : null,
      error: lookupError,
      source,
    });

    return json({
      capable,
      participant_id: participantId,
      smp_url: smpUrl,
      document_types: docTypes,
      document_type_labels: docTypes.map(labelForDocType),
      error: lookupError,
    });
  } catch (e) {
    console.error("peppol-lookup error", e);
    return json({ error: (e as Error).message || "Internal error" }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
