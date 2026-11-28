import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseVatXml, UnsafeXmlError } from "../_shared/vatXml.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function processVatPdf(
  jobId: string | null,
  fileBase64: string,
  clientName: string,
  clientEmail: string,
  deadlineTitle: string,
) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

  try {
    const systemPrompt = `You are a Belgian VAT return document parser. You will receive a PDF of a Belgian VAT declaration (BTW/TVA aangifte).

Your task:
1. Find "Case 71" (Vak 71 / Case 71) — this is the VAT amount to be PAID by the client to the government.
2. Find "Case 72" (Vak 72 / Case 72) — this is the VAT amount to be RECUPERATED (refunded) by the government to the client.
3. Extract the period of the declaration if visible.
4. Extract the FPS Finance (SPF Finances) bank account (IBAN), BIC and the structured communication (+++xxx/xxxx/xxxxx+++) shown for payment.
5. The document may instead be an advance tax payment notice (versements anticipés / voorafbetalingen): then set documentType to "va", amountDue to the amount to pay, quarter/year and dueDate; case71/case72 stay 0.

Return the extracted data using the provided tool.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Please analyze this Belgian VAT return PDF and extract Case 71 and Case 72 amounts. The declaration is for client "${clientName}" and the deadline is "${deadlineTitle}".`,
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:application/pdf;base64,${fileBase64}`,
                },
              },
            ],
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_vat_data",
              description: "Extract VAT case 71 and case 72 amounts from a Belgian VAT declaration",
              parameters: {
                type: "object",
                properties: {
                  case71: {
                    type: "number",
                    description: "Amount from Case 71 (VAT to be paid). Use 0 if not found or empty.",
                  },
                  case72: {
                    type: "number",
                    description: "Amount from Case 72 (VAT to be recuperated/refunded). Use 0 if not found or empty.",
                  },
                  period: {
                    type: "string",
                    description: "The VAT declaration period (e.g. 'Q1 2026', 'January 2026'). Empty string if not found.",
                  },
                  vatNumber: { type: "string", description: "Declarant Belgian VAT/enterprise number, digits only. Empty if not found." },
                  year: { type: "number", description: "Year of the period, 0 if unknown." },
                  month: { type: "number", description: "Month 1-12 for a monthly return, 0 otherwise." },
                  quarter: { type: "number", description: "Quarter 1-4 for a quarterly return, 0 otherwise." },
                  ogm: { type: "string", description: "Structured payment communication (+++xxx/xxxx/xxxxx+++) digits only, empty if absent." },
                  spfIban: { type: "string", description: "Payment IBAN of the FPS Finance shown on the document, no spaces. Empty if absent." },
                  spfBic: { type: "string", description: "BIC shown for that account. Empty if absent." },
                  documentType: { type: "string", enum: ["vat", "va"], description: "vat for a VAT return/acknowledgement, va for an advance tax payment notice." },
                  amountDue: { type: "number", description: "For va: amount to pay. 0 otherwise." },
                  dueDate: { type: "string", description: "Payment due date YYYY-MM-DD if shown, else empty." },
                },
                required: ["case71", "case72", "period", "vatNumber", "year", "month", "quarter", "ogm", "spfIban", "spfBic", "documentType", "amountDue", "dueDate"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "extract_vat_data" } },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI gateway error ${response.status}: ${text}`);
    }

    const aiResult = await response.json();
    const toolCall = aiResult.choices?.[0]?.message?.tool_calls?.[0];

    let case71 = 0;
    let case72 = 0;
    let period = "";
    let extra: Record<string, unknown> = {};

    if (toolCall?.function?.arguments) {
      const parsed = JSON.parse(toolCall.function.arguments);
      case71 = parsed.case71 || 0;
      case72 = parsed.case72 || 0;
      period = parsed.period || "";
      extra = {
        vatNumber: String(parsed.vatNumber || "").replace(/[^0-9]/g, "") || null,
        year: parsed.year || null,
        month: parsed.month || null,
        quarter: parsed.quarter || null,
        ogm: String(parsed.ogm || "").replace(/[^0-9]/g, "") || null,
        spfIban: String(parsed.spfIban || "").replace(/\s/g, "").toUpperCase() || null,
        spfBic: String(parsed.spfBic || "").trim().toUpperCase() || null,
        documentType: parsed.documentType === "va" ? "va" : "vat",
        amountDue: Number(parsed.amountDue) || 0,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(parsed.dueDate || "") ? parsed.dueDate : null,
      };
    }

    // Generate suggested email
    const periodStr = period || deadlineTitle;
    let emailSubject = "";
    let emailBody = "";

    if (case71 > 0 && case72 === 0) {
      emailSubject = `Déclaration TVA ${periodStr} – à payer`;
      emailBody = `Bonjour,\n\nVeuillez trouver ci-joint la déclaration TVA pour ${periodStr}.\n\nLe montant à payer (case 71) s'élève à : €${case71.toFixed(2).replace(".", ",")}\n\nNous vous prions de bien vouloir effectuer le paiement au SPF Finances dans les délais impartis.\n\nCordialement`;
    } else if (case72 > 0 && case71 === 0) {
      emailSubject = `Déclaration TVA ${periodStr} – à récupérer`;
      emailBody = `Bonjour,\n\nVeuillez trouver ci-joint la déclaration TVA pour ${periodStr}.\n\nLe montant à récupérer (case 72) s'élève à : €${case72.toFixed(2).replace(".", ",")}\n\nCe montant sera remboursé par le SPF Finances.\n\nCordialement`;
    } else if (case71 > 0 && case72 > 0) {
      emailSubject = `Déclaration TVA ${periodStr}`;
      emailBody = `Bonjour,\n\nVeuillez trouver ci-joint la déclaration TVA pour ${periodStr}.\n\nTVA à payer (case 71) : €${case71.toFixed(2).replace(".", ",")}\nTVA à récupérer (case 72) : €${case72.toFixed(2).replace(".", ",")}\n\nNous vous prions de bien vouloir effectuer le paiement dans les délais impartis.\n\nCordialement`;
    } else {
      emailSubject = `Déclaration TVA ${periodStr}`;
      emailBody = `Bonjour,\n\nVeuillez trouver ci-joint la déclaration TVA pour ${periodStr}.\n\nAucune TVA n'est à payer ou à récupérer pour cette période.\n\nCordialement`;
    }

    const result = { case71, case72, period, suggestedEmail: emailBody, emailSubject, clientEmail, format: "pdf", ...extra };
    if (!jobId) return result;
    await supabase
      .from("pdf_parse_jobs")
      .update({
        status: "complete",
        result,
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId);
    return result;
  } catch (error) {
    console.error(`PDF parse job ${jobId} failed:`, error);
    if (!jobId) throw error;
    await supabase
      .from("pdf_parse_jobs")
      .update({
        status: "failed",
        error: error.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  }
}

async function processGeneralDocument(
  jobId: string,
  clientName: string,
  clientEmail: string,
  deadlineTitle: string,
  category: string,
) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

  const categoryLabels: Record<string, string> = {
    vat_return: "Déclaration TVA",
    income_tax: "Impôt des personnes physiques",
    corporate_tax: "Impôt des sociétés",
    annual_accounts: "Comptes annuels",
    payroll: "Administration des salaires",
    social_contributions: "Cotisations sociales",
    advance_payment: "Versement anticipé",
    other: "Mission",
  };

  const categoryLabel = categoryLabels[category] || categoryLabels.other;

  try {
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          {
            role: "system",
            content: `You are a Belgian accountant's assistant. Generate short, professional emails in French. Always use "Bonjour" as greeting and "Cordialement" as closing. Keep it concise — max 4-5 lines of body text.`,
          },
          {
            role: "user",
            content: `Generate a short email to client "${clientName}" informing them that the "${deadlineTitle}" (${categoryLabel}) is complete and the document is attached. Return the email subject and body using the provided tool.`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_email",
              description: "Generate a professional email subject and body in Dutch",
              parameters: {
                type: "object",
                properties: {
                  emailSubject: {
                    type: "string",
                    description: "The email subject line in Dutch",
                  },
                  suggestedEmail: {
                    type: "string",
                    description: "The email body in Dutch. Use \\n for line breaks.",
                  },
                },
                required: ["emailSubject", "suggestedEmail"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "generate_email" } },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI gateway error ${response.status}: ${text}`);
    }

    const aiResult = await response.json();
    const toolCall = aiResult.choices?.[0]?.message?.tool_calls?.[0];

    let emailSubject = `${categoryLabel} – ${deadlineTitle}`;
    let suggestedEmail = `Bonjour,\n\nVeuillez trouver ci-joint le document relatif à "${deadlineTitle}" (${categoryLabel}).\n\nLe document est joint à cet e-mail.\n\nCordialement`;

    if (toolCall?.function?.arguments) {
      const parsed = JSON.parse(toolCall.function.arguments);
      emailSubject = parsed.emailSubject || emailSubject;
      suggestedEmail = parsed.suggestedEmail || suggestedEmail;
    }

    await supabase
      .from("pdf_parse_jobs")
      .update({
        status: "complete",
        result: { case71: 0, case72: 0, period: "", suggestedEmail, emailSubject, clientEmail },
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  } catch (error) {
    console.error(`General email job ${jobId} failed:`, error);
    await supabase
      .from("pdf_parse_jobs")
      .update({
        status: "failed",
        error: error.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // Authenticate user
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = claimsData.claims.sub as string;

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const clientName = formData.get("clientName") as string || "";
    const clientEmail = formData.get("clientEmail") as string || "";
    const deadlineTitle = formData.get("deadlineTitle") as string || "";
    const deadlineId = formData.get("deadlineId") as string || "";
    const category = formData.get("category") as string || "other";

    if (!file) {
      return new Response(JSON.stringify({ error: "No file provided" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (file.size > 10 * 1024 * 1024) return json({ error: "Fichier trop volumineux (max 10 Mo)" }, 400);

    const isXml = /\.(xml|vat)$/i.test(file.name) || /xml/i.test(file.type);
    if (isXml) {
      try {
        const parsed = parseVatXml(await file.text());
        return json({ status: "complete", result: { ...parsed, period: "", format: "xml", clientEmail } });
      } catch (e) {
        if (e instanceof UnsafeXmlError) return json({ error: e.message }, 400);
        throw e;
      }
    }
    if (file.type && file.type !== "application/pdf") return json({ error: "Seuls les fichiers PDF ou XML sont acceptés" }, 400);

    if (!deadlineId) {
      // Direct import (no deadline yet): analyse synchronously.
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const result = await processVatPdf(null, btoa(bin), clientName, clientEmail, deadlineTitle);
      return json({ status: "complete", result });
    }

    // Create job record
    const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: job, error: jobError } = await serviceClient
      .from("pdf_parse_jobs")
      .insert({
        deadline_id: deadlineId,
        created_by: userId,
        status: "processing",
      })
      .select()
      .single();

    if (jobError) throw jobError;

    if (category === "vat_return") {
      // Convert file to base64 for VAT PDF analysis
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);

      EdgeRuntime.waitUntil(
        processVatPdf(job.id, base64, clientName, clientEmail, deadlineTitle)
      );
    } else {
      // General document — just generate an email, no need to read the PDF
      EdgeRuntime.waitUntil(
        processGeneralDocument(job.id, clientName, clientEmail, deadlineTitle, category)
      );
    }

    return new Response(
      JSON.stringify({ jobId: job.id, status: "processing" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("parse-vat-pdf error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
