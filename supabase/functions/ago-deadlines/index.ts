import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron } from "../_shared/auth.ts";
import { rollDeadlines } from "../_shared/rollDeadlines.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/** Map month name (lowercase french) → month index (0-based) */
const MONTH_MAP: Record<string, number> = {
  janvier: 0, février: 1, mars: 2, avril: 3, mai: 4, juin: 5,
  juillet: 6, août: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11,
  // Also accept numeric strings "01"-"12"
  "01": 0, "02": 1, "03": 2, "04": 3, "05": 4, "06": 5,
  "07": 6, "08": 7, "09": 8, "10": 9, "11": 10, "12": 11,
  "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5,
  "7": 6, "8": 7, "9": 8, "10 ": 9, "11 ": 10, "12 ": 11,
};

function parseAgoMonth(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  return MONTH_MAP[cleaned] ?? null;
}

/** Returns a date N days before the last day of the given month/year. */
function dueDateBeforeEnd(year: number, monthIndex: number, daysBefore: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0);
  const due = new Date(lastDay);
  due.setDate(due.getDate() - daysBefore);
  return due.toISOString().slice(0, 10); // YYYY-MM-DD
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const cronCheck = requireCron(req);
  if (cronCheck) {
    return new Response(cronCheck.body, {
      status: cronCheck.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }


  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Repeating deadlines share this daily run; a problem there must not stop the AGO deadlines.
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
    const repeated = await rollDeadlines(supabase, today).catch((e) => ({ created: 0, errors: [(e as Error).message ?? String(e)] }));
    if (repeated.errors.length) console.error("Repeating deadlines", repeated.errors);

    const currentYear = new Date().getFullYear();

    // Fetch all active business clients that have ago_month set
    const { data: clients, error: clientErr } = await supabase
      .from("clients")
      .select("id, company_name, ago_month, created_by")
      .eq("client_type", "business")
      .eq("status", "active")
      .not("ago_month", "is", null);

    if (clientErr) throw clientErr;
    if (!clients || clients.length === 0) {
      return new Response(JSON.stringify({ created: 0, message: "No clients with AGO month", repeated }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch per-user AGO offset settings
    const userIds = [...new Set(clients.map((c: any) => c.created_by))];
    const { data: profiles } = await supabase
      .from("company_profiles")
      .select("user_id, ago_deadline_days_before")
      .in("user_id", userIds);
    const offsetMap = new Map<string, number>();
    for (const p of (profiles || []) as any[]) {
      offsetMap.set(p.user_id, p.ago_deadline_days_before ?? 15);
    }

    // Fetch existing AGO deadlines for this year to avoid duplicates
    const { data: existingDeadlines, error: dlErr } = await supabase
      .from("deadlines")
      .select("client_id")
      .eq("category", "other")
      .ilike("title", "%assemblée générale%")
      .gte("due_date", `${currentYear}-01-01`)
      .lte("due_date", `${currentYear}-12-31`);

    if (dlErr) throw dlErr;

    const existingClientIds = new Set((existingDeadlines || []).map((d: any) => d.client_id));

    let created = 0;
    const errors: string[] = [];

    for (const client of clients) {
      if (existingClientIds.has(client.id)) continue;

      const monthIndex = parseAgoMonth(client.ago_month);
      if (monthIndex === null) {
        errors.push(`Client ${client.id}: unrecognised ago_month "${client.ago_month}"`);
        continue;
      }

      const daysBefore = offsetMap.get(client.created_by) ?? 15;
      const dueDate = dueDateBeforeEnd(currentYear, monthIndex, daysBefore);

      // Don't create deadlines that are already far in the past (> 30 days ago)
      const dueDateObj = new Date(dueDate);
      const now = new Date();
      const diffDays = (now.getTime() - dueDateObj.getTime()) / (1000 * 60 * 60 * 24);
      if (diffDays > 30) continue;

      const { error: insertErr } = await supabase.from("deadlines").insert({
        title: `Assemblée Générale Ordinaire — ${client.company_name}`,
        description: `Rappel : l'AGO de ${client.company_name} doit se tenir au cours du mois prévu dans les statuts. Préparer les comptes annuels et convocations.`,
        due_date: dueDate,
        client_id: client.id,
        created_by: client.created_by,
        category: "other",
        priority: "high",
        status: "pending",
      });

      if (insertErr) {
        errors.push(`Client ${client.id}: ${insertErr.message}`);
      } else {
        created++;
      }
    }

    return new Response(
      JSON.stringify({ created, checked: clients.length, errors, repeated }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
