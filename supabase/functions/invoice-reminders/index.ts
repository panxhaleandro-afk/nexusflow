import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron } from "../_shared/auth.ts";
import { firmOwnerFor, firmScope, type FirmScope } from "../_shared/firmAccess.ts";
import { sendDocumentReminders } from "../_shared/documentReminders.ts";
import { DEFAULT_SITE } from "../_shared/documentRequests.ts";
import { sendMail } from "../_shared/mailer.ts";
import { takeMail, verifiedSender } from "../_shared/clientMail.ts";
import { fetchAll } from "../_shared/fetchAll.ts";
import { invoiceRemainingAmount } from "../_shared/invoiceBalance.ts";
import { nextReminder, reminderMail, reminderMailId } from "../_shared/reminders.ts";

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

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // The same daily run reminds clients of missing documents. Neither part may stop the other.
  const documentReminders = () => sendDocumentReminders({ db: supabase, http: fetch, apiKey: Deno.env.get("RESEND_API_KEY") }, Deno.env.get("SITE_URL") ?? DEFAULT_SITE)
    .catch((e) => { console.error("document reminders:", (e as Error).message); return { error: "failed" }; });

  try {
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");

    const today = new Date().toISOString().slice(0, 10);
    const overdue = await fetchAll((from, to) => supabase
      .from("invoices")
      .select(`
        id, invoice_number, due_date, total, status, client_id, created_by, reminder_error,
        clients(company_name, email, created_by),
        invoice_reminders(reminder_type, sent_at)
      `)
      .eq("status", "sent").lte("due_date", today).order("id").range(from, to));

    const results: { invoice: string; status: string; level?: string; error?: string }[] = [];
    const scopes = new Map<string, FirmScope>();

    // deno-lint-ignore no-explicit-any
    for (const inv of overdue as any[]) {
      const report = (status: string, extra = {}) => results.push({ invoice: inv.invoice_number, status, ...extra });
      const failed = async (reason: string) => {
        report("failed", { error: reason });
        const { error } = await supabase.from("invoices").update({ reminder_error: reason.slice(0, 500) }).eq("id", inv.id);
        if (error) console.error("reminder_error not saved", inv.id, error.message);
      };
      // One invoice that fails must not stop the reminders of the others.
      try {
        // Service role: never read or e-mail a client outside the invoice owner's firm.
        const scope = scopes.get(inv.created_by) ?? await firmScope(supabase, inv.created_by);
        scopes.set(inv.created_by, scope);
        if (!scope.peers.has(inv.clients?.created_by)) { report("skipped_foreign_client"); continue; }

        const type = nextReminder(inv.due_date, inv.invoice_reminders ?? [], today);
        if (!type) { report("already_sent"); continue; }

        const [payments, credits] = await Promise.all([
          supabase.from("client_payments").select("invoice_id, amount").eq("invoice_id", inv.id),
          supabase.from("credit_notes").select("invoice_id, total, status").eq("invoice_id", inv.id),
        ]);
        if (payments.error) throw payments.error;
        if (credits.error) throw credits.error;
        const remaining = invoiceRemainingAmount(inv, payments.data, credits.data);
        if (remaining <= 0) { report("skipped_paid"); continue; }
        const to = inv.clients?.email;
        if (!to) { report("skipped_no_email"); continue; }

        const { data: profile, error: profileError } = await supabase
          .from("company_profiles")
          .select("company_name, email, phone, iban, bic")
          .eq("user_id", inv.created_by)
          .maybeSingle();
        if (profileError) throw profileError;
        const { subject, body } = reminderMail(type, { invoiceNumber: inv.invoice_number, dueDate: inv.due_date, total: Number(inv.total), remaining, company: profile ?? {} });

        // From the firm's own domain once it is verified, otherwise through the general sender.
        const mailId = await reminderMailId(inv.id, type);
        let providerId: string | null = null;
        const owner = firmOwnerFor(scope.firms, inv.created_by, inv.clients.created_by);
        const from = await verifiedSender(supabase, owner);
        if (from) {
          const limit = await takeMail(supabase, owner);
          if (limit) { await failed(limit); continue; }
          const sent = await sendMail(fetch, Deno.env.get("RESEND_API_KEY"), `reminder-${inv.id}-${type}`, { ...from, to, subject, text: body, correspondenceId: mailId });
          if (sent.status !== "sent") { await failed(sent.error); continue; }
          providerId = sent.id;
        } else {
          if (!lovableApiKey) { await failed("Service e-mail non configuré"); continue; }
          const response = await fetch("https://api.lovable.dev/v1/email/send", {
            method: "POST",
            headers: { "Authorization": `Bearer ${lovableApiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ to, subject, text: body, from_name: profile?.company_name || "Votre comptable" }),
            signal: AbortSignal.timeout(20_000),
          });
          const answer = await response.text();
          if (!response.ok) {
            console.error("Reminder refused", inv.id, response.status, answer.slice(0, 300));
            await failed(`E-mail refusé (HTTP ${response.status})`);
            continue;
          }
        }

        // Only an accepted message counts as a reminder; anything else is tried again on the next run.
        const { error: logError } = await supabase.from("invoice_reminders").insert({ invoice_id: inv.id, reminder_type: type, recipient_email: to });
        if (logError) console.error("Reminder sent but not recorded", inv.id, logError.message);
        const { error: mailError } = await supabase.from("client_correspondence").insert({ id: mailId, client_id: inv.client_id, created_by: inv.created_by, subject, body, recipient_email: to, status: "sent", provider_id: providerId });
        if (mailError) console.error("Correspondence not recorded", inv.id, mailError.message);
        if (inv.reminder_error) await supabase.from("invoices").update({ reminder_error: null }).eq("id", inv.id);
        report("sent", { level: type });
      } catch (e) {
        await failed((e as Error).message || "Erreur inconnue");
      }
    }

    return new Response(
      JSON.stringify({ processed: results.length, results, documents: await documentReminders() }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("invoice-reminders error:", err);
    return new Response(
      JSON.stringify({ error: err.message, documents: await documentReminders() }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
