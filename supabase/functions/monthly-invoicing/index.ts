// Monthly invoicing: creates one DRAFT invoice per (firm owner, client) with everything
// approved and still unbilled up to the end of the previous month: hours, rebillable expenses, flat fees.
// - Cron (1st of month): processes every firm; a problem in one firm never stops the others.
// - Authenticated user (manual "Générer maintenant"): that user, plus the firms they manage.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron, requireUser } from "../_shared/auth.ts";
import { fetchAll } from "../_shared/fetchAll.ts";
import { type FlatFee, isFlatFeeDue } from "../_shared/flatFees.ts";
import { type MonthlyClient, type MonthlyEntry, type MonthlyFirm, monthlyGroups, type MonthlyMember, monthlyRunUsers, type MonthlySource } from "../_shared/monthlyGroups.ts";
import { transferPendingDrafts } from "../_shared/odooBilling.ts";
import { monthlyOdooTransferEnabled } from "../_shared/odooHandoff.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const iso = (d: Date) => d.toISOString().slice(0, 10);

function previousMonth(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  return { end: iso(end), period: iso(start).slice(0, 7) };
}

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
  const { end, period } = previousMonth();

  let prepared: ReturnType<typeof monthlyGroups>;
  let runUsers: Set<string> | null = null;
  try {
    const [entries, expenses, fees, clients, firms, members] = await Promise.all([
      // No lower date limit: hours approved after their own month was billed are still due.
      fetchAll<MonthlyEntry>((from, to) => admin.from("time_entries").select("id, created_by, client_id, hourly_rate")
        .eq("billable", true).eq("invoiced", false).eq("approval_status", "approved").not("client_id", "is", null)
        .lte("date", end).eq("is_test_data", false).order("id").range(from, to)),
      fetchAll<MonthlySource>((from, to) => admin.from("expenses").select("id, created_by, client_id")
        .eq("rebillable", true).eq("invoiced", false).not("client_id", "is", null)
        .lte("expense_date", end).eq("is_test_data", false).order("id").range(from, to)),
      fetchAll<MonthlySource & FlatFee>((from, to) => admin.from("client_flat_fees")
        .select("id, created_by, client_id, frequency, start_date, end_date, active, last_billed_period").eq("active", true).order("id").range(from, to)),
      fetchAll<MonthlyClient>((from, to) => admin.from("clients").select("id, created_by, company_name, client_type, billing_client_id").order("id").range(from, to)),
      fetchAll<MonthlyFirm>((from, to) => admin.from("firms").select("id, owner_id").order("id").range(from, to)),
      fetchAll<MonthlyMember>((from, to) => admin.from("firm_members").select("firm_id, user_id, role").eq("status", "active").order("id").range(from, to)),
    ]);
    if (onlyUser) runUsers = monthlyRunUsers(onlyUser, firms, members);
    prepared = monthlyGroups({ entries, expenses, fees: fees.filter((f) => isFlatFeeDue(f, period)), clients, firms, members });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : (error as { message?: string })?.message ?? "Lecture impossible" }, 500);
  }

  const inRun = (user: string) => !runUsers || runUsers.has(user);
  const perUser = new Map<string, { created: any[]; errors: string[] }>();
  if (onlyUser) perUser.set(onlyUser, { created: [], errors: [] });
  for (const [user, errors] of prepared.errors) if (inRun(user)) perUser.set(user, { created: [], errors: [...errors] });
  if (onlyUser && prepared.groups.some((g) => !inRun(g.user) && [...g.entries, ...g.expenses, ...g.fees].some((s) => s.created_by === onlyUser))) {
    perUser.get(onlyUser)?.errors.push("Les brouillons du cabinet sont générés par son titulaire ou un associé");
  }

  for (const g of prepared.groups) {
    if (!inRun(g.user)) continue;
    if (!perUser.has(g.user)) perUser.set(g.user, { created: [], errors: [] });
    const bucket = perUser.get(g.user);
    if (!bucket) continue;
    try {
      const { data: draft, error: prepErr } = await admin.rpc("prepare_monthly_invoice", {
        _user: g.user, _client: g.client, _period: period,
        _time_ids: g.entries.map((e) => e.id), _expense_ids: g.expenses.map((x) => x.id), _fee_ids: g.fees.map((f) => f.id),
      });
      if (prepErr) {
        if (prepErr.message?.includes("NO_BILLABLE_LINES")) continue;
        throw prepErr;
      }
      bucket.created.push({ ...(draft as any), entries: g.entries.length, expenses: g.expenses.length, fees: g.fees.length });
    } catch (err: any) {
      bucket.errors.push(`${g.clientName} : ${err?.message ?? err}`);
    }
  }

  let settingsQuery = admin.from("odoo_settings").select("user_id, enabled, monthly_auto_transfer, last_test_ok").eq("enabled", true).eq("monthly_auto_transfer", true);
  if (runUsers) settingsQuery = settingsQuery.in("user_id", [...runUsers]);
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

  const results = [...perUser.values()];
  return json({
    period,
    invoices_created: results.reduce((sum, b) => sum + b.created.length, 0),
    details: onlyUser ? results.flatMap((b) => b.created) : undefined,
    errors: onlyUser ? results.flatMap((b) => b.errors) : undefined,
    odoo_transfer: onlyUser ? transfers[onlyUser] ?? Object.values(transfers)[0] : undefined,
  });
});
