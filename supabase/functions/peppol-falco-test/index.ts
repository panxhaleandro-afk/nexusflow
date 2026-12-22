import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// SSRF guard — allowlist of approved PEPPOL access-point hostnames.
const PEPPOL_ALLOWED_HOSTS = new Set([
  "api.falco.be",
  "api.storecove.com",
  "api.ibanity.com",
  "api.sandbox.ibanity.com",
]);

function resolvePeppolBaseUrl(rawUrl: string | null | undefined, fallback: string): string {
  const candidate = (rawUrl && rawUrl.trim().length > 0 ? rawUrl : fallback).trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return fallback.replace(/\/+$/, "");
  }
  if (parsed.protocol !== "https:" || !PEPPOL_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return fallback.replace(/\/+$/, "");
  }
  return (parsed.origin + parsed.pathname).replace(/\/+$/, "");
}

function buildTestUbl(senderId: string) {
  const now = new Date().toISOString();
  const id = `TEST-${Date.now()}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${id}</cbc:ID>
  <cbc:IssueDate>${now.slice(0, 10)}</cbc:IssueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyName><cbc:Name>Test Sender (${senderId})</cbc:Name></cac:PartyName></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyName><cbc:Name>Test Receiver</cbc:Name></cac:PartyName></cac:Party></cac:AccountingCustomerParty>
  <cac:LegalMonetaryTotal><cbc:PayableAmount currencyID="EUR">1.00</cbc:PayableAmount></cac:LegalMonetaryTotal>
</Invoice>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const userId = await requireUser(req);
    if (userId instanceof Response) {
      return new Response(userId.body, { status: userId.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    // The API key is not readable with the user's own rights.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: profile } = await admin
      .from("company_profiles")
      .select("peppol_provider, peppol_sender_id, peppol_api_key, peppol_test_mode, peppol_endpoint_url")
      .eq("user_id", userId)
      .maybeSingle();

    if (!profile || profile.peppol_provider !== "falco") {
      return new Response(JSON.stringify({ ok: false, error: "Configurez d'abord le fournisseur Falco." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!profile.peppol_api_key) {
      return new Response(JSON.stringify({ ok: false, error: "Clé API Falco manquante." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const senderId = profile.peppol_sender_id || "0208:0000000000";

    const xml = buildTestUbl(senderId);
    const xmlB64 = btoa(xml);
    const baseUrl = resolvePeppolBaseUrl(profile.peppol_endpoint_url, "https://api.falco.be");
    const url = `${baseUrl}/v1/peppol/outbound`;

    const body = {
      test_mode: true,
      sender_participant_id: senderId,
      receiver_participant_id: "0208:0000000000",
      document_type: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0::2.1",
      process_id: "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
      invoice_number: `TEST-${Date.now()}`,
      document_xml_base64: xmlB64,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${profile.peppol_api_key}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { /* not json */ }
    const messageId =
      parsed?.message_id ?? parsed?.id ?? parsed?.transmission_id ??
      res.headers.get("x-message-id") ?? res.headers.get("x-peppol-message-id") ?? null;

    return new Response(
      JSON.stringify({
        ok: res.ok,
        endpoint: url,
        http_status: res.status,
        message_id: messageId,
        response: parsed ?? text.slice(0, 2000),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Erreur interne" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
