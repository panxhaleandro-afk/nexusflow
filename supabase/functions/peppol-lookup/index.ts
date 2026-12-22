// Checks whether a client is on the Peppol network and which documents they accept.
// The rules live in _shared/peppolDirectory.ts, shared with the scheduled recheck.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireUser } from "../_shared/auth.ts";
import { checkPeppol } from "../_shared/peppolDirectory.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Simple in-memory rate limit: one lookup / 3 s per user. Resets on cold start.
const lastCallByUser = new Map<string, number>();
const RATE_LIMIT_MS = 3000;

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
    const userId = await requireUser(req);
    if (userId instanceof Response) {
      return new Response(userId.body, { status: userId.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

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

    const check = await checkPeppol(client, new Date().toISOString());
    const { error: uErr } = await supabase.from("clients").update(check.update).eq("id", clientId);
    if (uErr) return json({ error: uErr.message }, 500);

    // Record history (best-effort; don't fail the request if it errors)
    await supabase.from("peppol_lookup_history").insert({
      client_id: clientId,
      created_by: userId,
      capable: check.capable === true,
      participant_id: check.participantId,
      smp_url: check.smpUrl,
      document_types: check.documentTypes.length ? check.documentTypes : null,
      error: check.error,
      source,
    });

    return json({
      capable: check.capable,
      participant_id: check.participantId,
      smp_url: check.smpUrl,
      document_types: check.documentTypes,
      document_type_labels: check.documentTypes.map(labelForDocType),
      error: check.error,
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
