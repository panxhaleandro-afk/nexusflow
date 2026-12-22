import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireUser } from "../_shared/auth.ts";
import { AI_MAX_TEXT } from "../_shared/aiQuota.ts";
import { limitAiCall } from "../_shared/aiLimit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = await requireUser(req);
  if (auth instanceof Response) {
    return new Response(auth.body, { status: auth.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const { financialData } = await req.json();
    if (JSON.stringify(financialData ?? {}).length > AI_MAX_TEXT) {
      return new Response(JSON.stringify({ error: "Texte trop long pour l'analyse" }), { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const expenseBreakdown = Object.entries(financialData.expensesByCategory || {})
      .map(([cat, amount]) => `- ${cat}: €${(amount as number).toFixed(2)}`)
      .join("\n");

    const monthlyTrend = (financialData.monthlyRevenue || [])
      .map((m: any) => `${m.month}: CA €${m.revenue.toFixed(2)}, Dépenses €${m.expenses.toFixed(2)}`)
      .join("\n");

    const systemPrompt = `Tu es un conseiller financier expert pour un cabinet comptable belge. 
Tu analyses les données financières et donnes des conseils concrets et actionnables en français.
Tes domaines: optimisation de trésorerie, rentabilité, réduction des charges, planification fiscale belge (IPP, ISoc, TVA), gestion du BFR.
Structure ta réponse avec des sections claires et des recommandations prioritaires.
Sois direct, précis et pragmatique. Utilise des émojis pour la lisibilité.`;

    const userPrompt = `Voici les données financières de mon cabinet:

📊 KPIs globaux:
- Chiffre d'affaires: €${financialData.totalRevenue.toFixed(2)}
- Total dépenses: €${financialData.totalExpenses.toFixed(2)}
- Coût du temps: €${financialData.totalCost.toFixed(2)}
- Marge brute: €${financialData.margin.toFixed(2)}
- Taux de recouvrement: ${financialData.recoveryRate.toFixed(1)}%

💰 Dépenses par catégorie:
${expenseBreakdown || "Aucune dépense enregistrée"}

📈 Évolution mensuelle (12 derniers mois):
${monthlyTrend || "Pas de données mensuelles"}

Analyse ces données et donne-moi:
1. 🔍 Diagnostic rapide (forces et faiblesses)
2. 💡 3-5 recommandations prioritaires pour optimiser la rentabilité
3. 🏦 Conseils trésorerie et BFR
4. 📋 Points de vigilance fiscale belge
5. 🎯 Plan d'action immédiat (ce mois-ci)`;

    const refusal = await limitAiCall(auth);
    if (refusal) return new Response(JSON.stringify({ error: refusal.error }), { status: refusal.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded" }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required" }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const result = await response.json();
    const advice = result.choices?.[0]?.message?.content || "Aucun conseil disponible.";

    return new Response(JSON.stringify({ advice }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("financial-advisor error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
