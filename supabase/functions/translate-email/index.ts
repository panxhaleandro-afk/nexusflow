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
    return new Response("ok", { headers: corsHeaders });
  }

  const auth = await requireUser(req);
  if (auth instanceof Response) {
    return new Response(auth.body, { status: auth.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const { subject, body, targetLanguage } = await req.json();

    if (!subject || !body || !targetLanguage) {
      return new Response(JSON.stringify({ error: "Missing subject, body, or targetLanguage" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (String(subject).length + String(body).length > AI_MAX_TEXT) {
      return new Response(JSON.stringify({ error: "Texte trop long pour l'analyse" }), { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const langNames: Record<string, string> = {
      fr: "French",
      en: "English",
      nl: "Dutch",
    };
    const langName = langNames[targetLanguage];
    if (!langName) {
      return new Response(JSON.stringify({ error: "Langue non prise en charge" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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
            content: `You are a professional email translator for an accounting firm. Translate the given email subject and body into ${langName}. Keep the same tone, formatting, and structure. Return ONLY valid JSON with two keys: "subject" and "body". Do not add any explanation.`,
          },
          {
            role: "user",
            content: JSON.stringify({ subject, body }),
          },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`AI gateway error: ${err}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";

    // Parse the JSON response from AI
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Could not parse AI response");

    const translated = JSON.parse(jsonMatch[0]);

    return new Response(JSON.stringify(translated), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
