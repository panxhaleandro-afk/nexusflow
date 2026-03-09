import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const today = new Date().toISOString().split("T")[0];

    // Find invoices with status 'sent' and due_date <= today, not yet reminded
    const { data: overdueInvoices, error: fetchErr } = await supabase
      .from("invoices")
      .select(`
        id, invoice_number, due_date, total, client_id, created_by,
        clients(company_name, email)
      `)
      .eq("status", "sent")
      .lte("due_date", today);

    if (fetchErr) throw fetchErr;

    const results: { invoice: string; status: string; email?: string }[] = [];

    for (const inv of overdueInvoices || []) {
      const clientEmail = (inv as any).clients?.email;
      if (!clientEmail) {
        results.push({ invoice: inv.invoice_number, status: "skipped_no_email" });
        continue;
      }

      // Check if reminder already sent
      const { data: existing } = await supabase
        .from("invoice_reminders")
        .select("id")
        .eq("invoice_id", inv.id)
        .eq("reminder_type", "due_date")
        .maybeSingle();

      if (existing) {
        results.push({ invoice: inv.invoice_number, status: "already_sent" });
        continue;
      }

      // Get seller info for the email
      const { data: profile } = await supabase
        .from("company_profiles")
        .select("company_name, email, phone, iban, bic")
        .eq("user_id", inv.created_by)
        .maybeSingle();

      const companyName = profile?.company_name || "Votre comptable";
      const clientName = (inv as any).clients?.company_name || "Client";
      const dueDate = inv.due_date
        ? new Date(inv.due_date).toLocaleDateString("fr-BE")
        : "—";
      const totalFormatted = `€${Number(inv.total).toFixed(2).replace(".", ",")}`;

      const subject = `Rappel : Facture ${inv.invoice_number} arrivée à échéance`;
      const body = `
Madame, Monsieur,

Nous nous permettons de vous rappeler que la facture n° ${inv.invoice_number} d'un montant de ${totalFormatted} est arrivée à échéance le ${dueDate}.

Sauf erreur ou omission de notre part, nous n'avons pas encore reçu le règlement correspondant.

Nous vous prions de bien vouloir procéder au paiement dans les meilleurs délais.${profile?.iban ? `\n\nIBAN : ${profile.iban}${profile.bic ? ` — BIC : ${profile.bic}` : ""}` : ""}

En cas de paiement déjà effectué, veuillez considérer ce rappel comme sans objet.

Cordialement,
${companyName}${profile?.email ? `\n${profile.email}` : ""}${profile?.phone ? `\n${profile.phone}` : ""}
      `.trim();

      // Send email via Lovable AI proxy (transactional)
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
          await emailResp.text(); // consume body
        } catch (e) {
          console.error("Email send failed:", e);
        }
      }

      // Record the reminder regardless (to avoid retrying)
      await supabase.from("invoice_reminders").insert({
        invoice_id: inv.id,
        reminder_type: "due_date",
        recipient_email: clientEmail,
      } as any);

      // Also store in client_correspondence for audit trail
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
