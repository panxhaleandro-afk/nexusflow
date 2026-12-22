import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron } from "../_shared/auth.ts";
import { firmScope, type FirmScope } from "../_shared/firmAccess.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];

    // Find invoices with status 'sent' and due_date <= today
    const { data: overdueInvoices, error: fetchErr } = await supabase
      .from("invoices")
      .select(`
        id, invoice_number, due_date, total, client_id, created_by,
        clients(company_name, email, created_by)
      `)
      .eq("status", "sent")
      .lte("due_date", todayStr);

    if (fetchErr) throw fetchErr;

    const results: { invoice: string; status: string; email?: string; level?: string }[] = [];

    const scopes = new Map<string, FirmScope>();
    for (const inv of overdueInvoices || []) {
      // Service role: never read or e-mail a client outside the invoice owner's firm.
      const scope = scopes.get(inv.created_by) ?? await firmScope(supabase, inv.created_by);
      scopes.set(inv.created_by, scope);
      if (!scope.peers.has((inv as any).clients?.created_by)) {
        results.push({ invoice: inv.invoice_number, status: "skipped_foreign_client" });
        continue;
      }
      const clientEmail = (inv as any).clients?.email;
      if (!clientEmail) {
        results.push({ invoice: inv.invoice_number, status: "skipped_no_email" });
        continue;
      }

      // Determine which reminder level to send
      const dueDate = inv.due_date || todayStr;
      const isOverdue7Days = dueDate <= sevenDaysAgoStr;

      // Check existing reminders for this invoice
      const { data: existingReminders } = await supabase
        .from("invoice_reminders")
        .select("reminder_type")
        .eq("invoice_id", inv.id);

      const sentTypes = (existingReminders || []).map((r: any) => r.reminder_type);

      let reminderType: string | null = null;

      if (isOverdue7Days && !sentTypes.includes("7_days_overdue")) {
        reminderType = "7_days_overdue";
      } else if (!sentTypes.includes("due_date")) {
        reminderType = "due_date";
      } else {
        results.push({ invoice: inv.invoice_number, status: "already_sent" });
        continue;
      }

      // Get seller info
      const { data: profile } = await supabase
        .from("company_profiles")
        .select("company_name, email, phone, iban, bic")
        .eq("user_id", inv.created_by)
        .maybeSingle();

      const companyName = profile?.company_name || "Votre comptable";
      const clientName = (inv as any).clients?.company_name || "Client";
      const dueDateFmt = inv.due_date
        ? new Date(inv.due_date + "T00:00:00").toLocaleDateString("fr-BE")
        : "—";
      const totalFormatted = `€${Number(inv.total).toFixed(2).replace(".", ",")}`;
      const ibanLine = profile?.iban
        ? `\n\nIBAN : ${profile.iban}${profile.bic ? ` — BIC : ${profile.bic}` : ""}`
        : "";
      const contactLine = `${profile?.email ? `\n${profile.email}` : ""}${profile?.phone ? `\n${profile.phone}` : ""}`;

      let subject: string;
      let body: string;

      if (reminderType === "due_date") {
        subject = `Rappel : Facture ${inv.invoice_number} arrivée à échéance`;
        body = `Madame, Monsieur,

Nous nous permettons de vous rappeler que la facture n° ${inv.invoice_number} d'un montant de ${totalFormatted} est arrivée à échéance le ${dueDateFmt}.

Sauf erreur ou omission de notre part, nous n'avons pas encore reçu le règlement correspondant.

Nous vous prions de bien vouloir procéder au paiement dans les meilleurs délais.${ibanLine}

En cas de paiement déjà effectué, veuillez considérer ce rappel comme sans objet.

Cordialement,
${companyName}${contactLine}`;
      } else {
        // 7 days overdue — formal second reminder
        subject = `SECOND RAPPEL : Facture ${inv.invoice_number} — paiement en souffrance`;
        body = `Madame, Monsieur,

Malgré notre précédent rappel, nous constatons que la facture n° ${inv.invoice_number} d'un montant de ${totalFormatted}, échue depuis le ${dueDateFmt}, demeure impayée à ce jour.

Nous vous mettons en demeure de procéder au règlement intégral de cette somme dans un délai de 7 jours à compter de la réception du présent courrier.

À défaut de paiement dans le délai imparti, nous nous verrons dans l'obligation d'appliquer les intérêts de retard et l'indemnité forfaitaire prévus par la loi du 2 août 2002 relative à la lutte contre le retard de paiement dans les transactions commerciales, ainsi que de confier le recouvrement de cette créance à notre conseil juridique.${ibanLine}

En cas de paiement effectué entre-temps, nous vous prions de ne pas tenir compte du présent rappel.

Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.

${companyName}${contactLine}`;
      }

      // Send email
      let emailSent = false;
      if (lovableApiKey) {
        try {
          const emailResp = await fetch("https://api.lovable.dev/v1/email/send", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${lovableApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              to: clientEmail,
              subject,
              text: body,
              from_name: companyName,
            }),
          });
          emailSent = emailResp.ok;
          await emailResp.text();
        } catch (e) {
          console.error("Email send failed:", e);
        }
      }

      // Record the reminder
      await supabase.from("invoice_reminders").insert({
        invoice_id: inv.id,
        reminder_type: reminderType,
        recipient_email: clientEmail,
      } as any);

      // Audit trail
      await supabase.from("client_correspondence").insert({
        client_id: inv.client_id,
        created_by: inv.created_by,
        subject,
        body,
        recipient_email: clientEmail,
      } as any);

      results.push({
        invoice: inv.invoice_number,
        status: emailSent ? "sent" : "recorded_no_email_service",
        email: clientEmail,
        level: reminderType,
      });
    }

    return new Response(
      JSON.stringify({ processed: results.length, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("invoice-reminders error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
