// Monthly invoicing: creates one DRAFT invoice per (user, client) for the previous
// month, with uninvoiced billable time entries + rebillable expenses.
// - Cron (1st of month): processes every user.
// - Authenticated user (manual "Générer maintenant"): processes only that user.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron, requireUser } from "../_shared/auth.ts";
import { billingClientId, sourceDescription } from "../_shared/billingClient.ts";
import { isFlatFeeDue, FLAT_FEE_LABELS } from "../_shared/flatFees.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const r2 = (n: number) => Math.round(n * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function previousMonth(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  return { start: iso(start), end: iso(end), period: iso(start).slice(0, 7) };
}

const MONTHS_FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let onlyUser: string | null = null;
  let trigger = "cron";
  if (requireCron(req)) {
    const u = await requireUser(req);
    if (u instanceof Response) return json({ error: "Unauthorized" }, 401);
    onlyUser = u;
    trigger = "manual";
  }

  const url = Deno.env.get("SUPABASE_URL");
  const keyValue = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !keyValue) return json({ error: "Configuration manquante" }, 500);
  const admin = createClient(url, keyValue);
  const { start, end, period } = previousMonth();
  const [y, m] = period.split("-").map(Number);
  const periodLabel = `${MONTHS_FR[m - 1]} ${y}`;

  let teQ = admin.from("time_entries")
    .select("id, created_by, client_id, description, date, duration_minutes, hourly_rate")
    .eq("billable", true).eq("invoiced", false).eq("approval_status", "approved").not("client_id", "is", null)
    .gte("date", start).lte("date", end).eq("is_test_data", false);
  let exQ = admin.from("expenses")
    .select("id, created_by, client_id, description, category, amount, vat_amount, markup_percent, expense_date")
    .eq("rebillable", true).eq("invoiced", false).not("client_id", "is", null)
    .lte("expense_date", end).eq("is_test_data", false);
  let ffQ = admin.from("client_flat_fees").select("*").eq("active", true);
  if (onlyUser) { teQ = teQ.eq("created_by", onlyUser); exQ = exQ.eq("created_by", onlyUser); ffQ = ffQ.eq("created_by", onlyUser); }

  const [{ data: entries, error: e1 }, { data: expenses, error: e2 }, { data: allFees, error: e3 }] = await Promise.all([teQ, exQ, ffQ]);
  const inputError = e1 || e2 || e3;
  if (inputError) return json({ error: inputError.message }, 500);
  const fees = (allFees ?? []).filter((f: any) => isFlatFeeDue(f, period));

  const { data: billingClients, error: clientError } = await admin.from("clients").select("id, company_name, client_type, billing_client_id");
  if (clientError) return json({ error: clientError.message }, 500);
  const clients = billingClients ?? [];
  // Preserve invoice ownership; consolidate each user's source dossiers by debtor.
  const groups = new Map<string, { user: string; client: string; entries: any[]; expenses: any[]; fees: any[] }>();
  const add = (item: any, kind: "entries" | "expenses" | "fees") => {
    const target = billingClientId(item.client_id, clients);
    const k = `${item.created_by}|${target}`;
    const group = groups.get(k) ?? { user: item.created_by, client: target, entries: [], expenses: [], fees: [] };
    group[kind].push(item);
    groups.set(k, group);
  };
  try {
    for (const e of entries ?? []) add(e, "entries");
    for (const x of expenses ?? []) add(x, "expenses");
    for (const f of fees) add(f, "fees");
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Liaison de facturation invalide" }, 400);
  }

  const perUser = new Map<string, { created: any[]; errors: string[] }>();
  if (onlyUser) perUser.set(onlyUser, { created: [], errors: [] });

  for (const g of groups.values()) {
    if (!perUser.has(g.user)) perUser.set(g.user, { created: [], errors: [] });
    const bucket = perUser.get(g.user);
    if (!bucket) continue;
    try {
      const { data: client } = await admin.from("clients").select("company_name, payment_delay_days").eq("id", g.client).single();
      const lines: any[] = [];
      for (const f of g.fees) {
        const amt = r2(Number(f.amount));
        lines.push({ flat_fee_id: f.id, description: sourceDescription(`${f.label} — forfait ${FLAT_FEE_LABELS[f.frequency] ?? ""} (${periodLabel})`, f.client_id, g.client, clients), quantity: 1, unit_price: amt, vat_rate: Number(f.vat_rate), line_total: amt });
      }
      for (const e of g.entries.sort((a, b) => a.date.localeCompare(b.date))) {
        const qty = r2(e.duration_minutes / 60);
        const price = Number(e.hourly_rate || 0);
        lines.push({ time_entry_id: e.id, description: sourceDescription(`${e.description || "Prestation"} (${e.date.split("-").reverse().join("/")})`, e.client_id, g.client, clients), quantity: qty, unit_price: price, vat_rate: 21, line_total: r2(qty * price) });
      }
      for (const x of g.expenses) {
        const base = r2(Number(x.amount) * (1 + Number(x.markup_percent || 0) / 100));
        const rate = Number(x.amount) > 0 && x.vat_amount != null ? Math.round((Number(x.vat_amount) / Number(x.amount)) * 100) : 21;
        lines.push({ expense_id: x.id, description: sourceDescription(`Frais refacturés — ${x.description || x.category} (${x.expense_date.split("-").reverse().join("/")})`, x.client_id, g.client, clients), quantity: 1, unit_price: base, vat_rate: rate, line_total: base });
      }
      if (lines.length === 0) continue;
      const subtotal = r2(lines.reduce((s, l) => s + l.line_total, 0));
      const vat = r2(lines.reduce((s, l) => s + l.line_total * l.vat_rate / 100, 0));
      const issue = new Date();
      const due = new Date(issue); due.setUTCDate(due.getUTCDate() + (client?.payment_delay_days ?? 30));

      const { data: num, error: numErr } = await admin.rpc("next_invoice_number", { _user_id: g.user });
      if (numErr) throw numErr;
      const { data: inv, error: invErr } = await admin.from("invoices").insert({
        created_by: g.user, client_id: g.client, invoice_number: num, issue_date: iso(issue), due_date: iso(due),
        status: "draft", subtotal, vat_amount: vat, total: r2(subtotal + vat),
        notes: `Facturation mensuelle — ${periodLabel}`,
      }).select("id, invoice_number").single();
      if (invErr) throw invErr;
      const { error: lErr } = await admin.from("invoice_lines").insert(lines.map((l) => ({ ...l, invoice_id: inv.id })));
      if (lErr) throw lErr;
      if (g.entries.length) await admin.from("time_entries").update({ invoiced: true, invoiced_at: new Date().toISOString() }).in("id", g.entries.map((e) => e.id));
      if (g.expenses.length) await admin.from("expenses").update({ invoiced: true, invoice_id: inv.id }).in("id", g.expenses.map((x) => x.id));
      if (g.fees.length) await admin.from("client_flat_fees").update({ last_billed_period: period }).in("id", g.fees.map((f) => f.id));
      bucket.created.push({ invoice_id: inv.id, invoice_number: inv.invoice_number, client: client?.company_name, total: r2(subtotal + vat), entries: g.entries.length, expenses: g.expenses.length, fees: g.fees.length });
    } catch (err: any) {
      bucket.errors.push(`${g.client}: ${err?.message ?? err}`);
    }
  }

  for (const [user, b] of perUser) {
    await admin.from("monthly_invoice_runs").insert({
      user_id: user, period, trigger, invoices_created: b.created.length, details: b.created,
      error: b.errors.length ? b.errors.join("; ") : null,
    });
  }

  const mine = onlyUser ? perUser.get(onlyUser) : null;
  return json({ period, invoices_created: mine ? mine.created.length : [...perUser.values()].reduce((s, b) => s + b.created.length, 0), details: mine?.created, errors: mine?.errors });
});
