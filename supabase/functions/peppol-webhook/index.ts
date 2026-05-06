import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-peppol-signature, x-peppol-token",
};

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const ALLOWED_EVENTS = new Set(["accepted", "delivered", "rejected", "error"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const rawBody = await req.text();
    const secret = Deno.env.get("PEPPOL_WEBHOOK_SECRET");

    // Auth
    if (secret) {
      const sig = req.headers.get("x-peppol-signature");
      const token = req.headers.get("x-peppol-token");
      let ok = false;
      if (sig) {
        const expected = await hmacHex(secret, rawBody);
        ok = timingSafeEqual(expected, sig.trim());
      } else if (token) {
        ok = timingSafeEqual(secret, token.trim());
      }
      if (!ok) {
        return new Response(JSON.stringify({ ok: false, error: "Invalid signature" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      console.warn("PEPPOL_WEBHOOK_SECRET not set — accepting unsigned requests (dev mode)");
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const messageId = typeof payload?.message_id === "string" ? payload.message_id : null;
    const transmissionId =
      typeof payload?.transmission_id === "string" ? payload.transmission_id : null;
    const event = typeof payload?.event === "string" ? payload.event : null;
    const errorMessage =
      typeof payload?.error_message === "string" ? payload.error_message : null;
    const receivedAt =
      typeof payload?.received_at === "string" ? payload.received_at : new Date().toISOString();

    if (!event || !ALLOWED_EVENTS.has(event)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid event", allowed: [...ALLOWED_EVENTS] }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!messageId && !transmissionId) {
      return new Response(
        JSON.stringify({ ok: false, error: "message_id or transmission_id required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Service-role client (no JWT context)
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Lookup transmission
    let q = supabase.from("peppol_transmissions").select("*");
    q = transmissionId ? q.eq("id", transmissionId) : q.eq("message_id", messageId!);
    const { data: tx, error: txErr } = await q.maybeSingle();
    if (txErr) throw txErr;
    if (!tx) {
      console.log("Webhook: unknown message", { messageId, transmissionId });
      return new Response(JSON.stringify({ ok: false, reason: "unknown_message" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Idempotency
    if (tx.status === event && tx.mlr_received_at) {
      return new Response(
        JSON.stringify({ ok: true, idempotent: true, transmission_id: tx.id }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Update transmission
    const mergedBody = {
      ...(tx.response_body || {}),
      mlr: payload.raw ?? payload,
    };
    await supabase
      .from("peppol_transmissions")
      .update({
        status: event,
        mlr_received_at: receivedAt,
        error: errorMessage,
        response_body: mergedBody,
      })
      .eq("id", tx.id);

    // Reconcile invoice — only if this is the latest attempt for that invoice
    const { data: latest } = await supabase
      .from("peppol_transmissions")
      .select("id, attempt_number")
      .eq("invoice_id", tx.invoice_id)
      .order("attempt_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    let invoiceStatusUpdate: string | null = null;
    if (latest?.id === tx.id) {
      const update: Record<string, any> = {};
      if (event === "delivered") {
        update.einvoice_status = "delivered";
        update.peppol_delivered_at = receivedAt;
        update.peppol_error = null;
        invoiceStatusUpdate = "delivered";
      } else if (event === "accepted") {
        update.einvoice_status = "sent";
        update.peppol_error = null;
        invoiceStatusUpdate = "sent";
      } else if (event === "rejected" || event === "error") {
        update.einvoice_status = "rejected";
        update.peppol_error = errorMessage;
        invoiceStatusUpdate = "rejected";
      }
      if (Object.keys(update).length) {
        await supabase.from("invoices").update(update).eq("id", tx.invoice_id);
      }
    }

    console.log("Webhook reconciled", {
      transmission_id: tx.id,
      invoice_id: tx.invoice_id,
      event,
      invoice_status: invoiceStatusUpdate,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        transmission_id: tx.id,
        new_status: event,
        invoice_status: invoiceStatusUpdate,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("peppol-webhook error:", err);
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
