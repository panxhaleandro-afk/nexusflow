import { Odoo, normalizeVat } from "./odoo.ts";
import { canReadReceipt, firmScope } from "./firmAccess.ts";
// Structural client contract keeps this module testable outside Deno.
type Admin = { from: (table: string) => any; storage: { from: (bucket: string) => any } };

export async function loadOdoo(db: Admin, userId: string) {
  const { data: s, error } = await db.from("odoo_settings").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!s || !s.url || !s.database || !s.username || !s.api_key) throw new Error("Odoo n'est pas configuré dans Réglages");
  return { s, odoo: new Odoo({ url: s.url, database: s.database, username: s.username, api_key: s.api_key }) };
}

export async function log(db: Admin, user_id: string, action: string, ok: boolean, message: string, invoice_id?: string) {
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
  if (cache.has(rate)) return cache.get(rate) ?? null;
  const ids = await odoo.search("account.tax", [["type_tax_use", "=", "sale"], ["amount_type", "=", "percent"], ["amount", "=", rate], ["active", "=", true]]);
  cache.set(rate, ids[0] ?? null);
  return ids[0] ?? null;
}

export async function push(db: Admin, userId: string, invoiceId: string) {
  const { data: inv, error: invoiceError } = await db.from("invoices").select("*, clients(*)").eq("id", invoiceId).eq("created_by", userId).maybeSingle();
  if (invoiceError) throw invoiceError;
  if (!inv) throw new Error("Facture introuvable");
  if (inv.odoo_move_id) throw new Error(`Déjà envoyée à Odoo (${inv.odoo_name || "#" + inv.odoo_move_id})`);
  if (inv.status !== "draft") throw new Error("Seules les factures brouillon peuvent être envoyées à Odoo");
  const { data: lines, error: lineError } = await db.from("invoice_lines").select("*").eq("invoice_id", invoiceId).order("created_at");
  if (lineError) throw lineError;
  if (!lines?.length) throw new Error("La facture n'a aucune ligne");

  // This runs with the service role: check that everything sent belongs to the caller's firm.
  const scope = await firmScope(db, userId);
  if (!inv.clients || !scope.peers.has(inv.clients.created_by)) throw new Error("Le client de cette facture ne fait pas partie de votre cabinet");
  const expenseIds = lines.map((l: any) => l.expense_id).filter(Boolean);
  let expenses: any[] = [];
  if (expenseIds.length) {
    const { data, error } = await db.from("expenses").select("created_by, document_path, document_name").in("id", expenseIds);
    if (error) throw error;
    expenses = data ?? [];
    if (expenses.some((x) => !canReadReceipt(scope, x))) throw new Error("Un frais de cette facture ne fait pas partie de votre cabinet");
  }

  const { s, odoo } = await loadOdoo(db, userId);
  if (!s.enabled) throw new Error("Activez la délégation à Odoo dans Réglages");
  if (!s.last_test_ok) throw new Error("Testez la connexion Odoo avant le transfert");
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: claimed, error: claimError } = await db.from("invoices")
    .update({ odoo_transfer_started_at: now }).eq("id", invoiceId).eq("created_by", userId)
    .eq("status", "draft").is("odoo_move_id", null)
    .or(`odoo_transfer_started_at.is.null,odoo_transfer_started_at.lt.${stale}`).select("id").maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) throw new Error("Un transfert Odoo est déjà en cours. Réessayez dans quelques minutes.");
  // Keep the lease on errors: a timeout may have created the remote draft.
  // A retry searches its stable reference before creating anything again.
  const partnerId = await findOrCreatePartner(db, odoo, inv.clients);
  const reference = `NexusFlow:${invoiceId}`;
  const existing = await odoo.search("account.move", [["ref", "=", reference], ["move_type", "=", "out_invoice"], ["partner_id", "=", partnerId]]);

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
    if (!taxId && Number(l.vat_rate) !== 0) throw new Error(`Taxe de vente Odoo introuvable pour ${l.vat_rate} %`);
    const vals: Record<string, unknown> = {
      name: l.description, quantity: Number(l.quantity), price_unit: Number(l.unit_price),
      tax_ids: [[6, 0, taxId ? [taxId] : []]],
    };
    if (accountId) vals.account_id = accountId;
    invoiceLines.push([0, 0, vals]);
  }
  const move: Record<string, unknown> = {
    move_type: "out_invoice", partner_id: partnerId, invoice_date: inv.issue_date,
    ref: reference, narration: inv.notes || false, invoice_line_ids: invoiceLines,
  };
  if (inv.due_date) move.invoice_date_due = inv.due_date;
  if (journalId) move.journal_id = journalId;
  const moveId: number = existing[0] ?? await odoo.call("account.move", "create", [move]);
  const [m] = await odoo.call("account.move", "read", [[moveId]], { fields: ["name", "state", "payment_state", "amount_untaxed", "amount_tax", "amount_total"] });
  if (!m) throw new Error("Le brouillon créé dans Odoo est introuvable");
  const mismatch = Math.abs(Number(m.amount_total) - Number(inv.total)) > 0.02;
  const { error: writeError } = await db.from("invoices").update({
    odoo_move_id: moveId, odoo_name: m.name && m.name !== "/" ? m.name : null, odoo_state: m.state,
    odoo_payment_state: m.payment_state ?? null, odoo_sent_at: now, odoo_synced_at: now,
    odoo_transfer_started_at: null,
    odoo_error: mismatch ? "Écart de total avec Odoo : vérifiez les taxes et arrondis avant validation dans Odoo" : null,
  }).eq("id", invoiceId).eq("created_by", userId);
  if (writeError) throw writeError;
  if (mismatch) throw new Error("Brouillon transféré, mais son total diffère dans Odoo. Vérifiez-le avant validation.");

  // Attach rebilled-expense receipts
  let attached = 0;
  if (!existing.length) {
    for (const x of expenses) {
      if (!x.document_path) continue;
      const { data: file } = await db.storage.from("expense-documents").download(x.document_path);
      if (!file) continue;
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      await odoo.call("ir.attachment", "create", [{ name: x.document_name || "justificatif", datas: btoa(bin), res_model: "account.move", res_id: moveId }]);
      attached++;
    }
  }

  return { odoo_move_id: moveId, odoo_name: m?.name, attachments: attached };
}

export async function transferPendingDrafts(db: Admin, userId: string) {
  const { data: drafts, error } = await db.from("invoices").select("id")
    .eq("created_by", userId).eq("status", "draft").is("odoo_move_id", null).order("issue_date");
  if (error) throw error;
  const result = { transferred: 0, errors: [] as string[] };
  for (const draft of drafts ?? []) {
    try {
      const r = await push(db, userId, draft.id);
      await log(db, userId, "push", true, `Brouillon Odoo #${r.odoo_move_id} créé — validation dans Odoo`, draft.id);
      result.transferred++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await db.from("invoices").update({ odoo_error: message }).eq("id", draft.id).eq("created_by", userId);
      await log(db, userId, "push", false, message, draft.id);
      result.errors.push(`${draft.id}: ${message}`);
    }
  }
  return result;
}

