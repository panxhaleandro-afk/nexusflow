// Monthly invoicing: creates one DRAFT invoice per (user, client) for the previous
// month, with uninvoiced billable time entries + rebillable expenses.
// - Cron (1st of month): processes every user.
// - Authenticated user (manual "Générer maintenant"): processes only that user.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron, requireUser } from "../_shared/auth.ts";
import { billingClientId } from "../_shared/billingClient.ts";
import { isFlatFeeDue } from "../_shared/flatFees.ts";
import { transferPendingDrafts } from "../_shared/odooBilling.ts";
import { monthlyOdooTransferEnabled } from "../_shared/odooHandoff.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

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
      const { data: prepared, error: prepErr } = await admin.rpc("prepare_monthly_invoice", {
        _user: g.user, _client: g.client, _period: period,
        _time_ids: g.entries.map((e) => e.id), _expense_ids: g.expenses.map((x) => x.id), _fee_ids: g.fees.map((f) => f.id),
      });
      if (prepErr) {
        if (prepErr.message?.includes("NO_BILLABLE_LINES")) continue;
        throw prepErr;
      }
      bucket.created.push({ ...(prepared as any), entries: g.entries.length, expenses: g.expenses.length, fees: g.fees.length });
    } catch (err: any) {
      bucket.errors.push(`${g.client}: ${err?.message ?? err}`);
    }
  }

  let settingsQuery = admin.from("odoo_settings").select("user_id, enabled, monthly_auto_transfer, last_test_ok").eq("enabled", true).eq("monthly_auto_transfer", true);
  if (onlyUser) settingsQuery = settingsQuery.eq("user_id", onlyUser);
  const { data: settings, error: settingsError } = await settingsQuery;
  if (settingsError) return json({ error: settingsError.message }, 500);
  const transfers: Record<string, unknown> = {};
  for (const setting of settings ?? []) {
    if (!perUser.has(setting.user_id)) perUser.set(setting.user_id, { created: [], errors: [] });
    const bucket = perUser.get(setting.user_id);
    if (!bucket) continue;
    if (!monthlyOdooTransferEnabled(setting)) {
      bucket.errors.push("Transfert Odoo en attente : testez la connexion dans Réglages");
      continue;
    }
    try {
      const result = await transferPendingDrafts(admin, setting.user_id);
      transfers[setting.user_id] = result;
      bucket.errors.push(...result.errors);
    } catch (error) {
      bucket.errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  for (const [user, b] of perUser) {
    await admin.from("monthly_invoice_runs").insert({
      user_id: user, period, trigger, invoices_created: b.created.length, details: b.created,
      error: b.errors.length ? b.errors.join("; ") : null,
    });
  }

  const mine = onlyUser ? perUser.get(onlyUser) : null;
  return json({ period, invoices_created: mine ? mine.created.length : [...perUser.values()].reduce((s, b) => s + b.created.length, 0), details: mine?.created, errors: mine?.errors, odoo_transfer: onlyUser ? transfers[onlyUser] : undefined });
});
