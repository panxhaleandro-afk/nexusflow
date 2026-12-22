// Firm team management: the firm owner/admin invites or removes collaborators.
// Inviting never gives access: the person accepts through respond_firm_invitation().
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { requireUser } from "../_shared/auth.ts";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("invite"), email: z.string().trim().email().max(255), role: z.enum(["admin", "partner", "manager", "collaborator"]), redirectTo: z.string().url().optional() }),
  z.object({ action: z.literal("remove"), memberId: z.string().uuid() }),
  z.object({ action: z.literal("role"), memberId: z.string().uuid(), role: z.enum(["admin", "partner", "manager", "collaborator"]) }),
]);

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const uid = await requireUser(req);
  if (uid instanceof Response) return json({ error: "Unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // The caller manages their own firm (created on first use), or one where they are admin/partner.
  const { data: membership } = await admin.from("firm_members").select("firm_id, role").eq("user_id", uid).eq("status", "active").in("role", ["admin", "partner"]).maybeSingle();
  let firmId = membership?.firm_id as string | undefined;
  if (!firmId) {
    const { data: isCollab } = await admin.from("firm_members").select("id").eq("user_id", uid).eq("status", "active").limit(1);
    if (isCollab?.length) return json({ error: "Seul l'associé peut gérer l'équipe" }, 403);
    const { data: own } = await admin.from("firms").select("id").eq("owner_id", uid).maybeSingle();
    firmId = own?.id;
    if (!firmId) {
      const { data: prof } = await admin.from("company_profiles").select("company_name").eq("user_id", uid).maybeSingle();
      const { data: f, error } = await admin.from("firms").insert({ owner_id: uid, name: prof?.company_name ?? null }).select("id").single();
      if (error) return json({ error: error.message }, 500);
      firmId = f.id;
    }
  }

  const p = parsed.data;
  if (p.action === "remove" || p.action === "role") {
    const patch = p.action === "remove" ? { status: "removed" } : { role: p.role };
    const { error } = await admin.from("firm_members").update(patch).eq("id", p.memberId).eq("firm_id", firmId);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  const email = p.email.toLowerCase();
  let userId: string | null = null;
  const { data: inv, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: p.redirectTo });
  if (inv?.user) userId = inv.user.id;
  else if (invErr) {
    // Existing account: find it.
    for (let page = 1; page <= 20 && !userId; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      const u = data?.users.find((x) => x.email?.toLowerCase() === email);
      if (u) userId = u.id;
      if (!data || data.users.length < 200) break;
    }
    if (!userId) return json({ error: "Invitation impossible : " + invErr.message }, 400);
  }
  if (userId === uid) return json({ error: "Vous êtes déjà le titulaire du cabinet" }, 400);
  const { data: current, error: currentErr } = await admin.from("firm_members").select("status").eq("firm_id", firmId).eq("email", email).maybeSingle();
  if (currentErr) return json({ error: currentErr.message }, 500);
  if (current?.status === "active") return json({ error: "Cette personne fait déjà partie de l'équipe" }, 400);
  const { error } = await admin.from("firm_members").upsert({ firm_id: firmId, email, user_id: userId, role: p.role, status: "invited" }, { onConflict: "firm_id,email" });
  return error ? json({ error: error.message }, 500) : json({ ok: true });
});
