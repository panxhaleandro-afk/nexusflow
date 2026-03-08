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
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const clientName = formData.get("clientName") as string || "the client";
    const clientEmail = formData.get("clientEmail") as string || "";
    const deadlineTitle = formData.get("deadlineTitle") as string || "VAT Return";

    if (!file) {
      return new Response(JSON.stringify({ error: "No file provided" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Convert file to base64
    const arrayBuffer = await file.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));

    const systemPrompt = `You are a Belgian VAT return document parser. You will receive a PDF of a Belgian VAT declaration (BTW/TVA aangifte).

Your task:
1. Find "Case 71" (Vak 71 / Case 71) — this is the VAT amount to be PAID by the client to the government.
2. Find "Case 72" (Vak 72 / Case 72) — this is the VAT amount to be RECUPERATED (refunded) by the government to the client.
3. Extract the period of the declaration if visible.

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
                  url: `data:application/pdf;base64,${base64}`,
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
                },
                required: ["case71", "case72", "period"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "extract_vat_data" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, please try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add credits in Settings." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const text = await response.text();
      console.error("AI gateway error:", response.status, text);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const aiResult = await response.json();
    const toolCall = aiResult.choices?.[0]?.message?.tool_calls?.[0];

    let case71 = 0;
    let case72 = 0;
    let period = "";

    if (toolCall?.function?.arguments) {
      const parsed = JSON.parse(toolCall.function.arguments);
      case71 = parsed.case71 || 0;
      case72 = parsed.case72 || 0;
      period = parsed.period || "";
    }

    // Generate suggested email
    const periodStr = period || deadlineTitle;
    let emailSubject = "";
    let emailBody = "";

    if (case71 > 0 && case72 === 0) {
      // VAT to pay
      emailSubject = `BTW-aangifte ${periodStr} – te betalen`;
      emailBody = `Beste,

Hierbij de BTW-aangifte voor ${periodStr}.

Het te betalen bedrag (vak 71) bedraagt: €${case71.toFixed(2).replace(".", ",")}

Gelieve dit bedrag tijdig over te maken aan de FOD Financiën.

Met vriendelijke groeten`;
    } else if (case72 > 0 && case71 === 0) {
      // VAT to recuperate
      emailSubject = `BTW-aangifte ${periodStr} – terug te vorderen`;
      emailBody = `Beste,

Hierbij de BTW-aangifte voor ${periodStr}.

Het terug te vorderen bedrag (vak 72) bedraagt: €${case72.toFixed(2).replace(".", ",")}

Dit bedrag zal door de FOD Financiën worden teruggestort.

Met vriendelijke groeten`;
    } else if (case71 > 0 && case72 > 0) {
      emailSubject = `BTW-aangifte ${periodStr}`;
      emailBody = `Beste,

Hierbij de BTW-aangifte voor ${periodStr}.

Te betalen BTW (vak 71): €${case71.toFixed(2).replace(".", ",")}
Terug te vorderen BTW (vak 72): €${case72.toFixed(2).replace(".", ",")}

Gelieve het verschuldigde bedrag tijdig over te maken.

Met vriendelijke groeten`;
    } else {
      emailSubject = `BTW-aangifte ${periodStr}`;
      emailBody = `Beste,

Hierbij de BTW-aangifte voor ${periodStr}.

Er is geen BTW te betalen of terug te vorderen voor deze periode.

Met vriendelijke groeten`;
    }

    return new Response(
      JSON.stringify({
        case71,
        case72,
        period,
        suggestedEmail: emailBody,
        emailSubject,
        clientEmail,
      }),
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
