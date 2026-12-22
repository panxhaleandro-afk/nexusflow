// Delivery reports of the mail service. Only signed reports are read.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { applyMailEvent } from "../_shared/clientMail.ts";
import { updateDomainStatus } from "../_shared/emailDomain.ts";
import { verifySvix } from "../_shared/svix.ts";

const reply = (status: number) => new Response(null, { status });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) return reply(503);
  const body = await req.text();
  const signed = await verifySvix(secret, { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") }, body);
  if (!signed) return reply(401);
  try {
    const event = JSON.parse(body);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (event.type === "domain.updated" && event.data?.id) return reply((await updateDomainStatus(db, event.data)).code);
    // Any other answer than 2xx makes the service repeat the report later.
    return reply(await applyMailEvent(db, event) === "retry" ? 409 : 200);
  } catch (e) {
    console.error("resend-webhook:", (e as Error).message);
    return reply(500);
  }
});
