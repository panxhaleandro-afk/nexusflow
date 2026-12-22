import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { requireUser } from "../_shared/auth.ts";
import { AI_MAX_TEXT } from "../_shared/aiQuota.ts";
import { limitAiCall } from "../_shared/aiLimit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await requireUser(req);
  if (auth instanceof Response) {
    return new Response(auth.body, { status: auth.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const { text } = await req.json();
    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Missing or empty text" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (text.length > AI_MAX_TEXT) {
      return new Response(JSON.stringify({ error: "Texte trop long pour l'analyse" }), { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const refusal = await limitAiCall(auth);
    if (refusal) return new Response(JSON.stringify({ error: refusal.error }), { status: refusal.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`,
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content:
              "You are a data extraction assistant for a Belgian accounting firm. Extract structured client information from the provided unstructured text. Only extract fields you can confidently identify. For Belgian VAT numbers use format BE0xxx.xxx.xxx. For company numbers use format 0xxx.xxx.xxx. Detect whether the client is a business or physical person.",
          },
          { role: "user", content: text },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_client_info",
              description: "Extract structured client information from unstructured text.",
              parameters: {
                type: "object",
                properties: {
                  client_type: {
                    type: "string",
                    enum: ["business", "physical_person"],
                    description: "business for companies/BVs/NVs/SRLs, physical_person for freelancers/sole-traders/individuals",
                  },
                  company_name: { type: "string", description: "Company name or full name for physical persons" },
                  vat_number: { type: "string", description: "Belgian VAT number, e.g. BE0123.456.789" },
                  company_number: { type: "string", description: "KBO/BCE company number, e.g. 0123.456.789" },
                  address: { type: "string", description: "Street and house number" },
                  city: { type: "string", description: "City name" },
                  postal_code: { type: "string", description: "Postal/ZIP code" },
                  country: { type: "string", description: "Country name, default Belgium" },
                  email: { type: "string", description: "Email address" },
                  phone: { type: "string", description: "Phone number" },
                  contact_person: { type: "string", description: "Contact person name" },
                  date_of_birth: { type: "string", description: "Date of birth in YYYY-MM-DD format" },
                  nace_codes: { type: "string", description: "Comma-separated NACE codes, e.g. 62010, 69201" },
                  tax_regime: { type: "string", description: "Tax regime, e.g. Normal, Forfait, Micro" },
                  vat_frequency: {
                    type: "string",
                    enum: ["monthly", "quarterly", "none"],
                    description: "VAT declaration frequency",
                  },
                },
                required: [],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "extract_client_info" } },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("AI gateway error:", response.status, errText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      throw new Error("No tool call in AI response");
    }

    const extracted = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify({ extracted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("extract-client-info error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
