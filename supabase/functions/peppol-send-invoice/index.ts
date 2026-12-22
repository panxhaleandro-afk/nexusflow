import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireUser } from "../_shared/auth.ts";
import { odooManagesInvoice } from "../_shared/odooHandoff.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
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

function esc(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildUblXml(inv: any, client: any, profile: any): string {
  const lines = (inv.invoice_lines || []) as any[];
  const cur = "EUR";
  const supplierVat = (profile.vat_number || "").replace(/\s/g, "");
  const customerVat = (client.vat_number || "").replace(/\s/g, "");
  const senderId = profile.peppol_sender_id || `9925:${supplierVat}`;
  const receiverId = client.peppol_participant_id || `9925:${customerVat}`;
  const [sScheme, ...sRest] = senderId.split(":");
  const [rScheme, ...rRest] = receiverId.split(":");

  const lineXml = lines
    .map(
      (l, i) => `  <cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">${Number(l.quantity)}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${cur}">${Number(l.line_total).toFixed(2)}</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>${esc(l.description)}</cbc:Name>
      <cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${Number(l.vat_rate)}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="${cur}">${Number(l.unit_price).toFixed(2)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${esc(inv.invoice_number)}</cbc:ID>
  <cbc:IssueDate>${inv.issue_date}</cbc:IssueDate>
  ${inv.due_date ? `<cbc:DueDate>${inv.due_date}</cbc:DueDate>` : ""}
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>${cur}</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party>
    <cbc:EndpointID schemeID="${sScheme}">${esc(sRest.join(":"))}</cbc:EndpointID>
    <cac:PartyName><cbc:Name>${esc(profile.company_name)}</cbc:Name></cac:PartyName>
    <cac:PartyLegalEntity><cbc:RegistrationName>${esc(profile.company_name)}</cbc:RegistrationName></cac:PartyLegalEntity>
  </cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party>
    <cbc:EndpointID schemeID="${rScheme}">${esc(rRest.join(":"))}</cbc:EndpointID>
    <cac:PartyName><cbc:Name>${esc(client.company_name)}</cbc:Name></cac:PartyName>
    <cac:PartyLegalEntity><cbc:RegistrationName>${esc(client.company_name)}</cbc:RegistrationName></cac:PartyLegalEntity>
  </cac:Party></cac:AccountingCustomerParty>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${cur}">${Number(inv.subtotal).toFixed(2)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${cur}">${Number(inv.subtotal).toFixed(2)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${cur}">${Number(inv.total).toFixed(2)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${cur}">${Number(inv.total).toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${lineXml}
</Invoice>`;
}

interface SendResult {
  ok: boolean;
  status: number;
  message_id?: string;
  body: any;
  error?: string;
}

async function callMockProvider(xml: string): Promise<SendResult> {
  const messageId = `MOCK-${crypto.randomUUID()}`;
  return {
    ok: true,
    status: 200,
    message_id: messageId,
    body: {
      provider: "mock",
      message_id: messageId,
      simulated_mlr: "delivered",
      bytes: xml.length,
      received_at: new Date().toISOString(),
    },
  };
}

async function callFalco(
  xml: string,
  profile: any,
  inv: any,
  client: any,
  senderId: string,
): Promise<SendResult> {
  const baseUrl = resolvePeppolBaseUrl(profile.peppol_endpoint_url, "https://api.falco.be");
  const apiKey = profile.peppol_api_key as string;
  const url = `${baseUrl}/v1/peppol/outbound`;

  const payload = {
    test_mode: !!profile.peppol_test_mode,
    sender_participant_id: senderId,
    receiver_participant_id: client.peppol_participant_id,
    document_type:
      "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0::2.1",
    process_id: "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
    invoice_number: inv.invoice_number,
    document_xml_base64: btoa(unescape(encodeURIComponent(xml))),
  };

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await r.text();
    let body: any = text;
    try { body = JSON.parse(text); } catch { /* keep as text */ }
    if (!r.ok) {
      const msg = (body && (body.error || body.message)) || `Falco HTTP ${r.status}`;
      return { ok: false, status: r.status, body, error: typeof msg === "string" ? msg : JSON.stringify(msg) };
    }
    const messageId =
      (body && (body.message_id || body.transmission_id || body.id)) ||
      r.headers.get("x-message-id") ||
      undefined;
    return { ok: true, status: r.status, body, message_id: messageId };
  } catch (e) {
    const msg = (e as Error).message || "Falco request failed";
    return { ok: false, status: 0, body: { error: msg }, error: msg };
  }
}

async function callRealProvider(
  provider: string,
  xml: string,
  profile: any,
  inv: any,
  client: any,
  senderId: string,
): Promise<SendResult> {
  if (provider === "falco") return callFalco(xml, profile, inv, client, senderId);
  return {
    ok: false,
    status: 501,
    body: { provider, error: "Provider not yet implemented" },
    error: `Le provider "${provider}" n'est pas encore connecté. Activez "mock" dans les paramètres pour simuler l'envoi.`,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const userId = await requireUser(req);
    if (userId instanceof Response) {
      return new Response(userId.body, { status: userId.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json().catch(() => ({}));
    const invoiceId = typeof body?.invoice_id === "string" ? body.invoice_id : null;
    if (!invoiceId || !/^[0-9a-f-]{36}$/i.test(invoiceId)) {
      return new Response(JSON.stringify({ error: "invoice_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Load invoice + lines + client (RLS-scoped to user via JWT client)
    const { data: inv, error: invErr } = await supabase
      .from("invoices")
      .select("*, invoice_lines!invoice_lines_invoice_id_fkey(*), clients(*)")
      .eq("id", invoiceId)
      .eq("created_by", userId)
      .maybeSingle();
    if (invErr || !inv) {
      return new Response(JSON.stringify({ error: "Invoice not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: odooSettings, error: odooError } = await supabase.from("odoo_settings").select("enabled").eq("user_id", userId).maybeSingle();
    if (odooError) throw odooError;
    if (odooManagesInvoice(odooSettings?.enabled === true, inv)) {
      return new Response(JSON.stringify({ error: "Facturation déléguée à Odoo : confirmez et envoyez la facture depuis Odoo" }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // The API key is not readable with the user's own rights.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: profile, error: profErr } = await admin
      .from("company_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (profErr || !profile) {
      return new Response(JSON.stringify({ error: "Company profile required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const client = inv.clients;
    if (!client?.peppol_capable || !client?.peppol_participant_id) {
      return new Response(
        JSON.stringify({
          error:
            "Client non capable PEPPOL. Lancez d'abord la vérification PEPPOL sur la fiche client.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const provider = profile.peppol_provider || "mock";
    if (provider !== "mock" && !profile.peppol_api_key) {
      return new Response(
        JSON.stringify({ error: `Clé API ${provider} manquante dans les paramètres.` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!profile.peppol_sender_id && !profile.vat_number) {
      return new Response(
        JSON.stringify({ error: "Identifiant participant PEPPOL expéditeur manquant." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Rate limit: 1 send per invoice per 10s
    const { data: recent } = await supabase
      .from("peppol_transmissions")
      .select("created_at")
      .eq("invoice_id", invoiceId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (recent?.[0]) {
      const age = Date.now() - new Date(recent[0].created_at).getTime();
      if (age < 10_000) {
        return new Response(
          JSON.stringify({ error: "Veuillez patienter quelques secondes avant de réessayer." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    // Compute next attempt number
    const { count } = await supabase
      .from("peppol_transmissions")
      .select("*", { count: "exact", head: true })
      .eq("invoice_id", invoiceId);
    const attemptNumber = (count || 0) + 1;

    const xml = buildUblXml(inv, client, profile);
    const supplierVat = (profile.vat_number || "").replace(/\s/g, "");
    const senderId = profile.peppol_sender_id || `9925:${supplierVat}`;

    // Insert pending transmission row
    const { data: tx, error: txErr } = await supabase
      .from("peppol_transmissions")
      .insert({
        invoice_id: invoiceId,
        created_by: userId,
        attempt_number: attemptNumber,
        direction: "outbound",
        provider,
        participant_id_sender: senderId,
        participant_id_receiver: client.peppol_participant_id,
        document_type:
          "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0::2.1",
        request_payload: xml.length > 100_000 ? xml.slice(0, 100_000) + "\n<!-- truncated -->" : xml,
        status: "pending",
      })
      .select()
      .single();
    if (txErr) throw txErr;

    // Call provider
    const result =
      provider === "mock"
        ? await callMockProvider(xml)
        : await callRealProvider(provider, xml, profile, inv, client, senderId);

    // Falco real-mode: don't auto-mark delivered, wait for webhook
    const finalStatus = result.ok
      ? (provider === "mock" || profile.peppol_test_mode)
        ? "delivered"
        : "accepted"
      : "error";
    const nowIso = new Date().toISOString();

    await supabase
      .from("peppol_transmissions")
      .update({
        response_status: result.status,
        response_body: result.body,
        message_id: result.message_id,
        status: finalStatus,
        error: result.error || null,
        mlr_received_at: result.ok && profile.peppol_test_mode ? nowIso : null,
      })
      .eq("id", tx.id);

    // Update invoice
    const invUpdate: Record<string, any> = {
      peppol_error: result.error || null,
    };
    if (result.ok) {
      invUpdate.peppol_message_id = result.message_id;
      invUpdate.peppol_sent_at = inv.peppol_sent_at || nowIso;
      invUpdate.einvoice_status = profile.peppol_test_mode ? "delivered" : "sent";
      if (profile.peppol_test_mode) invUpdate.peppol_delivered_at = nowIso;
    } else {
      invUpdate.einvoice_status = "rejected";
    }
    await supabase.from("invoices").update(invUpdate).eq("id", invoiceId);

    return new Response(
      JSON.stringify({
        ok: result.ok,
        status: finalStatus,
        message_id: result.message_id,
        transmission_id: tx.id,
        attempt_number: attemptNumber,
        error: result.error,
      }),
      {
        status: result.ok ? 200 : result.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err: any) {
    console.error("peppol-send-invoice error:", err);
    return new Response(JSON.stringify({ error: err?.message || "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
