// Users ask clients for documents and check what arrives.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { requireUser } from "../_shared/auth.ts";
import { brusselsDay, DEFAULT_SITE } from "../_shared/documentRequests.ts";
import { requestAction } from "../_shared/requestActions.ts";

const id = z.string().uuid();
const day = z.string().date().refine((d) => d >= "2020-01-01" && d < "2100-01-01");
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"), id, clientId: id, deadlineId: id.nullish(), dueDate: day, language: z.enum(["fr", "nl", "en"]), reminders: z.boolean(),
    labels: z.array(z.string().trim().min(1).max(200)).min(1).max(30),
  }).strict(),
  z.object({ action: z.literal("firm"), clientId: id }).strict(),
  z.object({ action: z.enum(["link", "renew", "cancel", "called"]), id }).strict(),
  z.object({ action: z.literal("update"), id, dueDate: day.optional(), reminders: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("review"), itemId: id, accept: z.boolean(), note: z.string().trim().max(500).nullish() }).strict(),
]);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const uid = await requireUser(req);
  if (uid instanceof Response) return json({ error: "Connexion requise" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Demande incomplète" }, 400);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { code, ...reply } = await requestAction(db, uid, parsed.data, Deno.env.get("SITE_URL") ?? DEFAULT_SITE, brusselsDay(new Date()));
    return json(reply, code);
  } catch (e) {
    console.error("document-requests:", (e as Error).message);
    return json({ error: "Action impossible. Réessayez plus tard." }, 500);
  }
});
