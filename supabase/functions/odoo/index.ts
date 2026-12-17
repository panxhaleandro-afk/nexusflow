// Odoo integration: test connection, push draft invoices, pull status back.
// - Signed-in user: { action: "test" | "push" | "pull", invoice_id? }
// - Cron (service role / x-cron-secret): pulls status for every user with Odoo enabled.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { requireCron, requireUser } from "../_shared/auth.ts";
import { loadOdoo, log, push } from "../_shared/odooBilling.ts";
import { newOdooSendEvents } from "../_shared/odooHandoff.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  action: z.enum(["test", "push", "pull"]),
  invoice_id: z.string().uuid().optional(),
});

const admin = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
type Admin = ReturnType<typeof admin>;

async function pullUser(db: Admin, userId: string) {
  const { data: invs, error: invoicesError } = await db.from("invoices").select("id, status, total, odoo_move_id").eq("created_by", userId).not("odoo_move_id", "is", null).neq("status", "cancelled");
  if (invoicesError) throw invoicesError;
  if (!invs?.length) return { updated: 0 };
  const { odoo } = await loadOdoo(db, userId);
  // Older Odoo versions may not expose this flag. Never infer sending from posting.
  const fields = await odoo.call("account.move", "fields_get", [["is_move_sent"]], { attributes: ["type"] });
  const moves: any[] = await odoo.call("account.move", "read", [invs.map((i) => i.odoo_move_id)], { fields: ["name", "state", "payment_state", "amount_total", ...(fields?.is_move_sent ? ["is_move_sent"] : [])] });
  const { data: recorded, error: historyError } = await db.from("odoo_sync_log")
    .select("invoice_id").eq("user_id", userId).eq("action", "sent").eq("ok", true);
  if (historyError) throw historyError;
  const sentEvents = newOdooSendEvents(
    invs.filter((inv): inv is typeof inv & { odoo_move_id: number } => typeof inv.odoo_move_id === "number"),
    moves,
    new Set((recorded ?? []).flatMap((row) => row.invoice_id ? [row.invoice_id] : [])),
  );
  for (const event of sentEvents) {
    const { error } = await db.from("odoo_sync_log").insert({
      user_id: userId, invoice_id: event.invoiceId, action: "sent", ok: true,
      message: `Envoi confirmé par Odoo (${event.odooName || "facture"}) — détecté lors de la synchronisation`,
    });
    if (error) throw error;
  }
  const byId = new Map(moves.map((m) => [m.id, m]));
  let updated = 0;
  for (const inv of invs) {
    const m = byId.get(inv.odoo_move_id);
    const now = new Date().toISOString();
    if (!m) {
      await db.from("invoices").update({ odoo_error: "Facture supprimée dans Odoo", odoo_synced_at: now }).eq("id", inv.id);
      continue;
    }
    let status = inv.status;
    if (m.state === "cancel") status = "cancelled";
    else if (["paid", "in_payment"].includes(m.payment_state)) status = "paid";
    else if (m.state === "posted") status = "sent";
    const { error: updateError } = await db.from("invoices").update({
      odoo_name: m.name && m.name !== "/" ? m.name : null, odoo_state: m.state, odoo_payment_state: m.payment_state,
      odoo_synced_at: now, odoo_error: Math.abs(Number(m.amount_total) - Number(inv.total)) > 0.02 ? "Écart de total avec Odoo : vérifiez les taxes et arrondis" : null, status,
    }).eq("id", inv.id);
    if (updateError) throw updateError;
    if (status === "cancelled" && inv.status !== "cancelled") {
      // Free the services and expenses so they can be billed again
      const { data: ls } = await db.from("invoice_lines").select("time_entry_id").eq("invoice_id", inv.id);
      const te = (ls ?? []).map((l: any) => l.time_entry_id).filter(Boolean);
      if (te.length) await db.from("time_entries").update({ invoiced: false, invoiced_at: null }).in("id", te);
      await db.from("expenses").update({ invoiced: false, invoice_id: null }).eq("invoice_id", inv.id);
      await log(db, userId, "cancel", true, `Annulée dans Odoo (${m.name}) — prestations et frais libérés`, inv.id);
    }
    if (status !== inv.status) updated++;
  }
  return { updated, checked: invs.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const db = admin();

  if (!requireCron(req)) {
    const { data: users } = await db.from("odoo_settings").select("user_id").eq("enabled", true);
    const results: Record<string, unknown> = {};
    for (const u of users ?? []) {
      try { results[u.user_id] = await pullUser(db, u.user_id); }
      catch (e) { results[u.user_id] = { error: String((e as Error).message) }; await log(db, u.user_id, "pull", false, String((e as Error).message)); }
    }
    return json({ ok: true, users: Object.keys(results).length });
  }

  const userId = await requireUser(req);
  if (userId instanceof Response) return json({ error: "Unauthorized" }, 401);
  let parsed;
  try { parsed = Body.safeParse(await req.json()); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { action, invoice_id } = parsed.data;

  try {
    if (action === "test") {
      const { odoo } = await loadOdoo(db, userId);
      const v = await odoo.version();
      await odoo.login();
      const n = await odoo.call("account.move", "search_count", [[["move_type", "=", "out_invoice"]]]);
      const msg = `Connecté à Odoo ${v?.server_version ?? ""} — ${n} facture(s) client visibles`;
      await db.from("odoo_settings").update({ last_test_at: new Date().toISOString(), last_test_ok: true, last_test_message: msg }).eq("user_id", userId);
      await log(db, userId, "test", true, msg);
      return json({ ok: true, message: msg });
    }
    if (action === "push") {
      if (!invoice_id) return json({ error: { invoice_id: ["requis"] } }, 400);
      const r = await push(db, userId, invoice_id);
      await log(db, userId, "push", true, `Brouillon Odoo #${r.odoo_move_id} créé (${r.attachments} pièce(s) jointe(s))`, invoice_id);
      return json({ ok: true, ...r });
    }
    const r = await pullUser(db, userId);
    await log(db, userId, "pull", true, `${r.checked ?? 0} facture(s) vérifiée(s), ${r.updated} mise(s) à jour`);
    return json({ ok: true, ...r });
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (action === "test") await db.from("odoo_settings").update({ last_test_at: new Date().toISOString(), last_test_ok: false, last_test_message: msg }).eq("user_id", userId);
    if (action === "push" && invoice_id) await db.from("invoices").update({ odoo_error: msg }).eq("id", invoice_id).eq("created_by", userId);
    await log(db, userId, action, false, msg, invoice_id);
    return json({ ok: false, error: msg }, 200);
  }
});
