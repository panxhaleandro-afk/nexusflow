import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { requireUser } from "../_shared/auth.ts";
import { limitAiCall } from "../_shared/aiLimit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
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
    const { enterprise_number } = await req.json();
    if (!enterprise_number || typeof enterprise_number !== "string") {
      return new Response(JSON.stringify({ error: "Missing enterprise_number" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
    if (!FIRECRAWL_API_KEY) {
      return new Response(JSON.stringify({ error: "Firecrawl connector not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Clean the number: remove dots and spaces
    const cleanNumber = enterprise_number.replace(/^\s*BE/i, "").replace(/[\.\s-]/g, "");
    if (!/^\d{9,10}$/.test(cleanNumber)) {
      return new Response(JSON.stringify({ error: "Numéro d'entreprise invalide" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const refusal = await limitAiCall(auth);
    if (refusal) return new Response(JSON.stringify({ error: refusal.error }), { status: refusal.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const bceUrl = `https://kbopub.economie.fgov.be/kbopub/zoeknummerform.html?lang=fr&nummer=${cleanNumber}&actionLu=Rechercher`;
    console.log("Scraping BCE URL:", bceUrl);

    // Step 1: Scrape BCE page with Firecrawl
    const scrapeResponse = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: bceUrl,
        formats: ["markdown"],
        onlyMainContent: true,
        waitFor: 2000,
      }),
    });

    if (!scrapeResponse.ok) {
      const errText = await scrapeResponse.text();
      console.error("Firecrawl error:", scrapeResponse.status, errText);
      if (scrapeResponse.status === 402) {
        return new Response(JSON.stringify({ error: "Firecrawl credits exhausted" }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`Firecrawl error: ${scrapeResponse.status}`);
    }

    const scrapeData = await scrapeResponse.json();
    const markdown = scrapeData?.data?.markdown || scrapeData?.markdown || "";

    if (!markdown || markdown.length < 100) {
      return new Response(JSON.stringify({ error: "Enterprise not found in BCE/KBO" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Step 2: Use AI to extract structured data from the scraped content
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "AI gateway not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You extract structured Belgian company data from a BCE/KBO public search page (scraped as markdown). Extract relevant fields. The page may be in Dutch or French. For the address, extract street, postal code, city separately. For NACE codes, extract the numeric codes from the "Btw-activiteiten" or "Activités TVA" section (use the latest version). For VAT number, format as BE + enterprise number (e.g. BE0474.429.572). Determine if the entity is a business or physical person based on "Type entiteit" / "Type d'entité".`,
          },
          {
            role: "user",
            content: `Extract company data from this BCE page:\n\n${markdown.substring(0, 8000)}`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_bce_data",
              description: "Extract structured company data from BCE/KBO page",
              parameters: {
                type: "object",
                properties: {
                  company_name: { type: "string", description: "Official company/entity name" },
                  company_number: { type: "string", description: "Enterprise number formatted as 0xxx.xxx.xxx" },
                  vat_number: { type: "string", description: "VAT number formatted as BE0xxx.xxx.xxx" },
                  address: { type: "string", description: "Street address" },
                  postal_code: { type: "string", description: "Postal code" },
                  city: { type: "string", description: "City name" },
                  country: { type: "string", description: "Country, default Belgium" },
                  legal_form: { type: "string", description: "Legal form (e.g. SRL, SA, BV, NV)" },
                  client_type: { type: "string", enum: ["business", "physical_person"], description: "business for legal entities, physical_person for natural persons" },
                  nace_codes: { type: "string", description: "Comma-separated NACE codes (e.g. 70200, 62010)" },
                  status: { type: "string", description: "Active or Inactive based on BCE status" },
                  start_date: { type: "string", description: "Entity start date in YYYY-MM-DD format" },
                },
                required: [],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "extract_bce_data" } },
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error("AI gateway error:", aiResponse.status, errText);
      throw new Error(`AI extraction failed: ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      throw new Error("No tool call in AI response");
    }

    const extracted = JSON.parse(toolCall.function.arguments);

    // Map status
    if (extracted.status) {
      const lower = extracted.status.toLowerCase();
      extracted.status = lower.includes("actif") || lower.includes("actief") || lower.includes("active") ? "active" : "inactive";
    }

    console.log("BCE extraction successful:", extracted);

    return new Response(JSON.stringify({ extracted, source_url: bceUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("bce-lookup error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
