// Public: a client opens an upload link without an account. The key in the link is the only access, and no file is ever returned.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { receiveFile, viewRequest } from "../_shared/clientUpload.ts";
import { brusselsDay } from "../_shared/documentRequests.ts";
import { MAX_UPLOAD } from "../_shared/uploadType.ts";

const token = z.string().regex(/^[\w-]{43}$/), itemId = z.string().uuid();
const Body = z.union([
  z.object({ action: z.literal("view"), token }).strict(),
  z.object({ action: z.literal("none"), token, itemId, note: z.string().trim().max(500) }).strict(),
]);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const unknown = () => json({ error: "unknown" }, 404);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // Refused before the body is read; a little more than the file itself for the form around it.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 100_000) return json({ error: "size" }, 413);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), today = brusselsDay(new Date());
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await req.formData(), file = form.get("file"), ids = z.object({ token, itemId }).safeParse({ token: form.get("token"), itemId: form.get("itemId") });
      if (!ids.success || !(file instanceof File)) return unknown();
      if (file.size > MAX_UPLOAD) return json({ error: "size" }, 413);
      const { code, ...reply } = await receiveFile(db, { ...ids.data, name: file.name, content: new Uint8Array(await file.arrayBuffer()) }, today);
      return json(reply, code);
    }
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return unknown();
    const body = parsed.data;
    if (body.action === "none") {
      const { data, error } = await db.rpc("client_has_no_document", { _token: body.token, _item: body.itemId, _note: body.note || null });
      if (error) throw error;
      return data === "ok" ? json({}) : json({ error: data }, data === "closed" ? 410 : 409);
    }
    const view = await viewRequest(db, body.token, today);
    return view ? json(view) : unknown();
  } catch (e) {
    console.error("client-upload:", (e as Error).message);
    return json({ error: "server" }, 500);
  }
});
