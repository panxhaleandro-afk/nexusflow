// Odoo integration: test connection, push draft invoices, pull status back.
// - Signed-in user: { action: "test" | "push" | "pull", invoice_id? }
// - Cron (service role / x-cron-secret): pulls status for every user with Odoo enabled.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { requireCron, requireUser } from "../_shared/auth.ts";
import { Odoo, normalizeVat } from "../_shared/odoo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  action: z.enum(["test", "push", "pull"]),
  invoice_id: z.string().uuid().optional(),
});

const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
type Admin = ReturnType<typeof admin>;

async function loadOdoo(db: Admin, userId: string) {
  const { data: s } = await db.from("odoo_settings").select("*").eq("user_id", userId).maybeSingle();
  if (!s || !s.url || !s.database || !s.username || !s.api_key) throw new Error("Odoo n'est pas configuré dans Réglages");
  return { s, odoo: new Odoo({ url: s.url, database: s.database, username: s.username, api_key: s.api_key }) };
}

async function log(db: Admin, user_id: string, action: string, ok: boolean, message: string, invoice_id?: string) {
  await db.from("odoo_sync_log").insert({ user_id, action, ok, message: message.slice(0, 1000), invoice_id: invoice_id ?? null });
}

async function findOrCreatePartner(db: Admin, odoo: Odoo, client: any): Promise<number> {
  if (client.odoo_partner_id) {
    const ids = await odoo.search("res.partner", [["id", "=", client.odoo_partner_id]]);
    if (ids.length) return ids[0];
  }
  const vat = normalizeVat(client.vat_number || client.company_number);
  let ids: number[] = [];
  if (vat) ids = await odoo.search("res.partner", [["vat", "=", vat], ["parent_id", "=", false]]);
  if (!ids.length) ids = await odoo.search("res.partner", [["name", "=ilike", client.company_name], ["parent_id", "=", false]]);
  let id = ids[0];
  if (!id) {
    const vals: Record<string, unknown> = {
      name: client.company_name, is_company: client.client_type !== "individual",
      email: client.email || false, phone: client.phone || false,
      street: client.address || false, zip: client.postal_code || false, city: client.city || false,
    };
    if (vat) vals.vat = vat;
    try {
      id = await odoo.call("res.partner", "create", [vals]);
    } catch (e) {
      // VAT validation in Odoo can refuse unusual numbers; retry without it.
      if (!vat) throw e;
      delete vals.vat;
      id = await odoo.call("res.partner", "create", [vals]);
    }
  }
  await db.from("clients").update({ odoo_partner_id: id }).eq("id", client.id);
  return id;
}

async function resolveTax(odoo: Odoo, map: Record<string, number>, rate: number, cache: Map<number, number | null>) {
  if (map[String(rate)]) return map[String(rate)];
  if (cache.has(rate)) return cache.get(rate)!;
  const ids = await odoo.search("account.tax", [["type_tax_use", "=", "sale"], ["amount_type", "=", "percent"], ["amount", "=", rate], ["active", "=", true]]);
  cache.set(rate, ids[0] ?? null);
  return ids[0] ?? null;
}

async function push(db: Admin, userId: string, invoiceId: string) {
  const { data: inv } = await db.from("invoices").select("*, clients(*)").eq("id", invoiceId).eq("created_by", userId).maybeSingle();
  if (!inv) throw new Error("Facture introuvable");
  if (inv.odoo_move_id) throw new Error(`Déjà envoyée à Odoo (${inv.odoo_name || "#" + inv.odoo_move_id})`);
  if (inv.status !== "draft") throw new Error("Seules les factures brouillon peuvent être envoyées à Odoo");
  const { data: lines } = await db.from("invoice_lines").select("*").eq("invoice_id", invoiceId).order("created_at");
  if (!lines?.length) throw new Error("La facture n'a aucune ligne");

  const { s, odoo } = await loadOdoo(db, userId);
  const partnerId = await findOrCreatePartner(db, odoo, inv.clients);

  let accountId: number | null = null;
  if (s.sales_account_code) {
    const a = await odoo.search("account.account", [["code", "=like", `${s.sales_account_code}%`]]);
    accountId = a[0] ?? null;
  }
  let journalId: number | null = null;
  const jDomain: unknown[] = [["type", "=", "sale"]];
  if (s.journal_code) jDomain.push(["code", "=", s.journal_code]);
  journalId = (await odoo.search("account.journal", jDomain))[0] ?? (await odoo.search("account.journal", [["type", "=", "sale"]]))[0] ?? null;

  const taxCache = new Map<number, number | null>();
  const map = (s.tax_map ?? {}) as Record<string, number>;
  const invoiceLines = [];
  for (const l of lines) {
    const taxId = await resolveTax(odoo, map, Number(l.vat_rate), taxCache);
    const vals: Record<string, unknown> = {
      name: l.description, quantity: Number(l.quantity), price_unit: Number(l.unit_price),
      tax_ids: [[6, 0, taxId ? [taxId] : []]],
    };
    if (accountId) vals.account_id = accountId;
    invoiceLines.push([0, 0, vals]);
  }
  const move: Record<string, unknown> = {
    move_type: "out_invoice", partner_id: partnerId, invoice_date: inv.issue_date,
    ref: inv.invoice_number, narration: inv.notes || false, invoice_line_ids: invoiceLines,
  };
  if (inv.due_date) move.invoice_date_due = inv.due_date;
  if (journalId) move.journal_id = journalId;
  const moveId: number = await odoo.call("account.move", "create", [move]);

  // Attach rebilled-expense receipts
  const expenseIds = lines.map((l: any) => l.expense_id).filter(Boolean);
  let attached = 0;
  if (expenseIds.length) {
    const { data: exps } = await db.from("expenses").select("document_path, document_name").in("id", expenseIds);
    for (const x of exps ?? []) {
      if (!x.document_path) continue;
      const { data: file } = await db.storage.from("expense-documents").download(x.document_path);
      if (!file) continue;
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      await odoo.call("ir.attachment", "create", [{ name: x.document_name || "justificatif", datas: btoa(bin), res_model: "account.move", res_id: moveId }]);
      attached++;
    }
  }

  const [m] = await odoo.call("account.move", "read", [[moveId]], { fields: ["name", "state", "payment_state"] });
  await db.from("invoices").update({
    odoo_move_id: moveId, odoo_name: m?.name && m.name !== "/" ? m.name : null, odoo_state: m?.state ?? "draft",
    odoo_payment_state: m?.payment_state ?? null, odoo_sent_at: new Date().toISOString(), odoo_synced_at: new Date().toISOString(), odoo_error: null,
  }).eq("id", invoiceId);
  return { odoo_move_id: moveId, odoo_name: m?.name, attachments: attached };
}

async function pullUser(db: Admin, userId: string) {
  const { data: invs } = await db.from("invoices").select("id, status, odoo_move_id").eq("created_by", userId).not("odoo_move_id", "is", null).neq("status", "cancelled");
  if (!invs?.length) return { updated: 0 };
  const { odoo } = await loadOdoo(db, userId);
  const moves: any[] = await odoo.call("account.move", "read", [invs.map((i) => i.odoo_move_id)], { fields: ["name", "state", "payment_state"] });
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
    await db.from("invoices").update({
      odoo_name: m.name && m.name !== "/" ? m.name : null, odoo_state: m.state, odoo_payment_state: m.payment_state,
      odoo_synced_at: now, odoo_error: null, status,
    }).eq("id", inv.id);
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
