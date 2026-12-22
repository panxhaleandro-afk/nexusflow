// Sends an e-mail to a client from the firm's own domain, or repeats one that failed.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { requireUser } from "../_shared/auth.ts";
import { sendClientMail } from "../_shared/clientMail.ts";

const id = z.string().uuid();
const Body = z.union([
  z.object({ retryId: id }).strict(),
  z.object({
    requestId: id, clientId: id,
    subject: z.string().trim().min(1).max(200).regex(/^[^\r\n]*$/),
    body: z.string().trim().min(1).max(20_000),
    templateId: id.nullish(), deadlineId: id.nullish(), documentId: id.nullish(), vatSubmissionId: id.nullish(),
    documentRequestId: id.nullish(), statusMonth: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).nullish(),
  }).strict(),
]);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const uid = await requireUser(req);
  if (uid instanceof Response) return json({ error: "Connexion requise" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Objet ou message manquant ou trop long" }, 400);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { code, ...reply } = await sendClientMail({ db, http: fetch, apiKey: Deno.env.get("RESEND_API_KEY") }, uid, parsed.data);
    return json(reply, code);
  } catch (e) {
    console.error("send-client-email:", (e as Error).message);
    return json({ error: "Envoi impossible. Réessayez plus tard." }, 500);
  }
});
