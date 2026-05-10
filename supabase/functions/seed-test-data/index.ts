// Seed 20 fake users with realistic Belgian data. Admin only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const FIRST_NAMES = ["Lucas","Emma","Hugo","Léa","Noah","Chloé","Liam","Sofia","Adam","Mila","Mathis","Camille","Arthur","Manon","Louis","Eva","Jules","Inès","Nathan","Zoé"];
const LAST_NAMES = ["Janssens","Peeters","Maes","Jacobs","Mertens","Willems","Claes","Goossens","Wouters","De Smet","Dubois","Lambert","Martin","Lemaire","Leroy","Simon","Laurent","Bernard","Petit","Renard"];
const CITIES = [["Bruxelles","1000"],["Anvers","2000"],["Gand","9000"],["Liège","4000"],["Charleroi","6000"],["Namur","5000"],["Bruges","8000"],["Louvain","3000"],["Mons","7000"],["Hasselt","3500"]];
const COMPANY_SUFFIX = ["SRL","SA","SNC","SComm","ASBL"];
const NACE = ["62010","69201","70220","43210","56101"];

const rand = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

// Generate a syntactically valid BE VAT number with mod-97 checksum
function generateBceNumber(): string {
  const base = String(randInt(100000000, 199999999));
  const root = base.slice(0, 8);
  const check = 97 - (parseInt(root, 10) % 97);
  return `0${root}${String(check).padStart(2, "0")}`;
}

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Verify caller is admin
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: roleRow } = await userClient.from("user_roles").select("role").eq("user_id", userData.user.id).eq("role", "admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden: admin role required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Refuse if test data already present (force purge first)
    const { count: existing } = await admin.from("profiles").select("*", { count: "exact", head: true }).eq("is_test_data", true);
    if ((existing ?? 0) > 0) {
      return new Response(JSON.stringify({ error: "Données de test déjà présentes. Lancez la purge avant de re-seeder.", existing }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const summary = { users: 0, clients: 0, deadlines: 0, invoices: 0, expenses: 0 };

    for (let i = 1; i <= 20; i++) {
      const firstName = rand(FIRST_NAMES);
      const lastName = rand(LAST_NAMES);
      const email = `test+${i.toString().padStart(2, "0")}.${Date.now()}@nexusflow.test`;
      const password = `Test!${Math.random().toString(36).slice(2, 10)}A1`;

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: `${firstName} ${lastName}`, is_test: true },
      });
      if (createErr || !created.user) {
        console.error("createUser failed", createErr);
        continue;
      }
      const uid = created.user.id;

      // The handle_new_user trigger already created profile, role 'user', subscription 'freemium'.
      // Mark them as test data + adjust role/plan distribution.
      await admin.from("profiles").update({ is_test_data: true, full_name: `${firstName} ${lastName}` }).eq("user_id", uid);
      await admin.from("subscriptions").update({ is_test_data: true, plan: i <= 4 ? "pro" : "freemium" }).eq("user_id", uid);

      // 2 admins, rest users — overwrite existing 'user' role for the first 2
      if (i <= 2) {
        await admin.from("user_roles").update({ role: "admin", is_test_data: true }).eq("user_id", uid);
      } else {
        await admin.from("user_roles").update({ is_test_data: true }).eq("user_id", uid);
      }
      summary.users++;

      // Clients (3–8)
      const clientCount = randInt(3, 8);
      for (let c = 0; c < clientCount; c++) {
        const isCompany = Math.random() > 0.3;
        const [city, postal] = rand(CITIES);
        const company = isCompany
          ? `${rand(LAST_NAMES)} ${rand(COMPANY_SUFFIX)}`
          : `${rand(FIRST_NAMES)} ${rand(LAST_NAMES)}`;
        const bce = generateBceNumber();

        const { data: client } = await admin.from("clients").insert({
          created_by: uid,
          company_name: company,
          email: `contact${c}@${company.toLowerCase().replace(/[^a-z]/g, "")}.test`,
          phone: `+32 ${randInt(2, 9)} ${randInt(100, 999)} ${randInt(1000, 9999)}`,
          city,
          postal_code: postal,
          address: `Rue ${rand(LAST_NAMES)} ${randInt(1, 200)}`,
          country: "Belgium",
          client_type: isCompany ? "business" : "individual",
          vat_number: isCompany ? `BE${bce}` : null,
          company_number: isCompany ? bce : null,
          nace_codes: isCompany ? [rand(NACE)] : null,
          vat_frequency: rand(["monthly", "quarterly"]),
          payment_delay_days: rand([15, 30, 45, 60]),
          status: "active",
          is_test_data: true,
        }).select("id").single();
        if (!client) continue;
        summary.clients++;

        // Compliance
        await admin.from("client_compliance").insert({
          created_by: uid, client_id: client.id,
          aml_risk: rand(["low", "low", "medium", "high"]),
          kyc_status: rand(["not_started", "in_progress", "verified"]),
          gdpr_consent: Math.random() > 0.2,
          is_test_data: true,
        });

        // Deadlines (2–5)
        const dlCount = randInt(2, 5);
        for (let d = 0; d < dlCount; d++) {
          await admin.from("deadlines").insert({
            created_by: uid, client_id: client.id,
            title: rand(["Déclaration TVA", "IPP 2024", "ISOC 2024", "Bilan annuel", "AGO"]),
            category: rand(["vat", "income_tax", "corporate_tax", "other"]),
            priority: rand(["low", "medium", "high"]),
            status: rand(["pending", "pending", "in_progress", "completed"]),
            due_date: isoDateOffset(randInt(-30, 90)),
            is_test_data: true,
          });
          summary.deadlines++;
        }

        // Invoices (1–3)
        const invCount = randInt(1, 3);
        for (let inv = 0; inv < invCount; inv++) {
          const subtotal = randInt(500, 8000);
          const vat = Math.round(subtotal * 0.21);
          const total = subtotal + vat;
          const issueDate = isoDateOffset(randInt(-90, -1));
          const invNumber = `${new Date().getFullYear()}-T${i.toString().padStart(2, "0")}${c}${inv}`;
          const { data: invoice } = await admin.from("invoices").insert({
            created_by: uid, client_id: client.id,
            invoice_number: invNumber,
            issue_date: issueDate,
            due_date: isoDateOffset(randInt(0, 60)),
            subtotal, vat_amount: vat, total,
            status: rand(["draft", "sent", "paid", "sent"]),
            is_test_data: true,
          }).select("id").single();
          if (invoice) {
            await admin.from("invoice_lines").insert({
              invoice_id: invoice.id,
              description: rand(["Honoraires comptables", "Conseil fiscal", "Déclaration TVA Q1", "Bilan annuel"]),
              quantity: 1, unit_price: subtotal, line_total: subtotal, vat_rate: 21,
              is_test_data: true,
            });
            summary.invoices++;
          }
        }

        // Expenses (0–2)
        const expCount = randInt(0, 2);
        for (let e = 0; e < expCount; e++) {
          await admin.from("expenses").insert({
            created_by: uid, client_id: client.id,
            amount: randInt(20, 500), vat_amount: randInt(4, 100),
            category: rand(["general", "travel", "office", "software"]),
            description: rand(["Fournitures", "Déplacement client", "Licence logiciel", "Repas"]),
            expense_date: isoDateOffset(randInt(-60, 0)),
            is_test_data: true,
          });
          summary.expenses++;
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("seed-test-data error", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
