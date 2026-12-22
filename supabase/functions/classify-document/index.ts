import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { generateChatCompletion, GatewayError } from "npm:@lovable.dev/ai-gateway";
import { z } from "npm:zod@3";
import { parseVatXml, UnsafeXmlError } from "../_shared/vatXml.ts";
import { requireUser } from "../_shared/auth.ts";
import { limitAiCall } from "../_shared/aiLimit.ts";

const Body = z.object({ path: z.string().min(3).max(500), fileName: z.string().max(300) });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const TYPES = ["declaration_tva", "versement_anticipe", "liasse_fiscale", "pv_ago", "comptes_annuels", "kyc_identite", "facture", "contrat", "autre"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "unauthorized" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const userId = await requireUser(req);
  if (userId instanceof Response) return json({ error: "unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { path, fileName } = parsed.data;
  if (!path.startsWith(`${userId}/`)) return json({ error: "forbidden" }, 403);

  const { data: file, error } = await sb.storage.from("client-documents").download(path);
  if (error || !file) return json({ error: "file not found" }, 404);

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xml")) {
    try {
      const x = parseVatXml(await file.text()) as any;
      return json({ document_type: "declaration_tva", vat_number: x.vatNumber ?? null, company_name: null, period: x.period ?? null, summary: "Déclaration TVA (XML)", xml: x });
    } catch (e) {
      if (e instanceof UnsafeXmlError) return json({ error: "XML refusé" }, 400);
      return json({ document_type: "autre", vat_number: null, company_name: null, period: null, summary: "XML non reconnu" });
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 15_000_000) return json({ document_type: "autre", vat_number: null, company_name: null, period: null, summary: "Fichier trop volumineux pour l'analyse" });
  const refusal = await limitAiCall(userId);
  if (refusal) return json({ error: refusal.error }, refusal.status);
  let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const mime = lower.endsWith(".pdf") ? "application/pdf" : (file.type || "image/jpeg");

  try {
    const res: any = await generateChatCompletion({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: `Tu classes des documents de fiduciaire belge. Réponds uniquement en JSON: {"document_type": one of ${JSON.stringify(TYPES)}, "vat_number": n° TVA/BCE du client concerné (pas celui du SPF ni du cabinet) ou null, "company_name": nom du client concerné ou null, "period": période ou null, "summary": résumé d'une phrase en français}.` },
        { role: "user", content: [
          { type: "text", text: `Fichier: ${fileName}` },
          { type: "image_url", image_url: { url: `data:${mime};base64,${btoa(bin)}` } },
        ] },
      ],
      response_format: { type: "json_object" },
    } as any);
    const text = res?.choices?.[0]?.message?.content ?? "{}";
    const out = JSON.parse(typeof text === "string" ? text.replace(/^```json|```$/g, "") : "{}");
    if (!TYPES.includes(out.document_type)) out.document_type = "autre";
    return json(out);
  } catch (e) {
    console.error("classify failed", e instanceof GatewayError ? e.code : e);
    const status = e instanceof GatewayError && e.httpStatus === 402 ? 402 : e instanceof GatewayError && e.httpStatus === 429 ? 429 : 500;
    return json({ error: "Analyse impossible" }, status);
  }
});
