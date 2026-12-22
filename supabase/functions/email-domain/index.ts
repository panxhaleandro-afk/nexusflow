// Settings of the firm's sending domain: add, check, change the address, remove, and a test mail to oneself.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { requireUser } from "../_shared/auth.ts";
import { firmScope } from "../_shared/firmAccess.ts";
import { sendMail } from "../_shared/mailer.ts";
import { takeMail, verifiedSender } from "../_shared/clientMail.ts";
import { addDomain, changeFrom, checkDomain, managedOwner, removeDomain, type Reply } from "../_shared/emailDomain.ts";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("add"), domain: z.string().max(253), from: z.string().max(320) }),
  z.object({ action: z.literal("from"), from: z.string().max(320) }),
  z.object({ action: z.literal("check") }),
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("test") }),
]);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const uid = await requireUser(req);
  if (uid instanceof Response) return json({ error: "Connexion requise" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Demande non valable" }, 400);
  const p = parsed.data;
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const owner = managedOwner(await firmScope(db, uid), uid);
    if (!owner) return p.action === "status" ? json({ canManage: false }) : json({ error: "Seul le titulaire ou un associé peut modifier l'envoi des e-mails" }, 403);

    const ctx = { db, http: fetch, apiKey };
    let reply: Reply = { code: 200 };
    if (p.action === "add") reply = await addDomain(ctx, owner, p.domain, p.from);
    else if (p.action === "from") reply = await changeFrom(ctx, owner, p.from);
    else if (p.action === "check") reply = await checkDomain(ctx, owner);
    else if (p.action === "remove") reply = await removeDomain(ctx, owner);
    else if (p.action === "test") {
      const [from, me] = await Promise.all([verifiedSender(db, owner), db.auth.admin.getUserById(uid)]);
      const to = me.data.user?.email;
      if (!from || !to) return json({ error: "Le domaine n'est pas encore vérifié" }, 409);
      const limit = await takeMail(db, owner);
      if (limit) return json({ error: limit }, 429);
      const sent = await sendMail(fetch, apiKey, `test-${crypto.randomUUID()}`, { ...from, to, subject: "Test d'envoi NexusFlow", text: "Cet e-mail confirme que votre cabinet peut envoyer des messages depuis NexusFlow." });
      if (sent.status !== "sent") return json({ error: sent.error }, 502);
      return json({ sentTo: to });
    }
    if (reply.code !== 200) return json({ error: reply.error }, reply.code);
    const { data, error } = await db.from("email_senders").select("domain, from_email, status, records, checked_at").eq("owner_id", owner).maybeSingle();
    if (error) throw error;
    return json({ canManage: true, configured: !!apiKey, sender: data });
  } catch (e) {
    console.error("email-domain:", (e as Error).message);
    return json({ error: "Opération impossible. Réessayez plus tard." }, 500);
  }
});
