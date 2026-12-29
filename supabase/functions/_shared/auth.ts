// Shared auth helpers for edge functions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { authenticateCronRequest } from "./cron-auth.ts";
import { needsSecondFactor } from "./mfa.ts";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Require a valid Supabase user JWT, opened with the second factor when the user has one. Returns the user id or a 401 Response. */
export async function requireUser(req: Request): Promise<string | Response> {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const token = authHeader.slice(7).trim();
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: `Bearer ${token}` } } },
    );
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (needsSecondFactor(data.user.factors, token)) {
      return new Response(JSON.stringify({ error: "Vérification en deux étapes requise" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return data.user.id;
  } catch {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
}

/**
 * Require a cron-grade caller. Accepts one of:
 *   - a Bearer Authorization header equal to LOVABLE_CRON_SECRET (what the scheduled jobs send),
 *   - a Bearer Authorization header equal to SUPABASE_SERVICE_ROLE_KEY, or
 *   - an x-cron-secret header equal to CRON_SECRET (if configured).
 * Returns null on success, or a 401 Response.
 */
export function requireCron(req: Request): Response | null {
  if (authenticateCronRequest(req) === null) return null;
  const auth = req.headers.get("authorization") ?? req.headers.get("Authorization") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (auth.toLowerCase().startsWith("bearer ") && serviceKey) {
    const token = auth.slice(7).trim();
    if (timingSafeEqual(token, serviceKey)) return null;
  }
  const cronSecret = Deno.env.get("CRON_SECRET");
  const incoming = req.headers.get("x-cron-secret");
  if (cronSecret && incoming && timingSafeEqual(incoming, cronSecret)) return null;
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}
