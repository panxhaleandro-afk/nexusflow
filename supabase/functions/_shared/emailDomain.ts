// The domain a firm sends from. Rows in email_senders are written here only, and "verified" comes only from the mail service.
import type { FirmScope } from "./firmAccess.ts";
import { type Http, resend } from "./mailer.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };
export interface DomainContext { db: Db; http: Http; apiKey?: string }
export interface Reply { code: number; error?: string }

const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const LOCAL = /^[a-z0-9._+-]{1,64}$/;
const PUBLIC = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|gmx|proton|protonmail|pm|skynet|telenet|proximus|voo|scarlet|belgacom|orange|laposte|free|sfr)\.[a-z.]{2,6}$/;

/** The firm whose settings this person may change: their own, or one where they are admin or partner. */
export function managedOwner(scope: FirmScope, userId: string): string | null {
  if (!scope.firms.length) return userId;
  return (scope.firms.find((f) => f.owner === userId) ?? scope.firms.find((f) => f.manages))?.owner ?? null;
}

export function senderAddress(domain: string, from: string): string | null {
  const [local, host, ...rest] = from.trim().toLowerCase().split("@");
  return LOCAL.test(local) && host === domain && !rest.length ? `${local}@${host}` : null;
}

const NO_KEY: Reply = { code: 503, error: "Service e-mail non configuré" };
const UNREACHABLE: Reply = { code: 502, error: "Le service e-mail ne répond pas. Réessayez plus tard." };
const domainStatus = (status: unknown) => status === "verified" ? "verified" : status === "failed" ? "failed" : "pending";

export async function updateDomainStatus(db: Db, d: { id: string; status?: unknown; records?: unknown }): Promise<Reply> {
  const { error } = await db.from("email_senders").update({
    status: domainStatus(d.status), checked_at: new Date().toISOString(), ...(Array.isArray(d.records) ? { records: d.records } : {}),
  }).eq("provider_id", d.id);
  return error ? { code: 500, error: "Enregistrement impossible" } : { code: 200 };
}

export async function addDomain({ db, http, apiKey }: DomainContext, owner: string, domainInput: string, from: string): Promise<Reply> {
  if (!apiKey) return NO_KEY;
  const domain = domainInput.trim().toLowerCase();
  if (!DOMAIN.test(domain)) return { code: 422, error: "Nom de domaine non valable, par exemple : moncabinet.be" };
  if (PUBLIC.test(domain)) return { code: 422, error: "Utilisez le domaine de votre cabinet, pas une messagerie publique" };
  const from_email = senderAddress(domain, from);
  if (!from_email) return { code: 422, error: `L'adresse d'expédition doit se terminer par @${domain}` };
  // The row comes first: its unique keys decide who gets the domain. An existing domain is never taken over.
  const { error } = await db.from("email_senders").insert({ owner_id: owner, domain, from_email, status: "pending", records: [] });
  if (error) return error.code === "23505" ? { code: 409, error: "Ce domaine est déjà utilisé, ou votre cabinet en a déjà un" } : { code: 500, error: "Enregistrement impossible" };
  let created: Awaited<ReturnType<typeof resend>>;
  try {
    created = await resend(http, apiKey, "POST", "/domains", { name: domain, region: "eu-west-1", open_tracking: false, click_tracking: false });
  } catch {
    created = { ok: false, status: 0, data: null };
  }
  if (!created.ok || typeof created.data?.id !== "string") {
    await db.from("email_senders").delete().eq("owner_id", owner);
    return created.status >= 400 && created.status < 500 ? { code: 502, error: "Le service e-mail refuse ce domaine. Contactez le support." } : UNREACHABLE;
  }
  const saved = await db.from("email_senders").update({ provider_id: created.data.id, records: created.data.records ?? [] }).eq("owner_id", owner);
  return saved.error ? { code: 500, error: "Enregistrement impossible" } : { code: 200 };
}

async function own(db: Db, owner: string): Promise<{ provider_id: string | null; status: string; domain: string } | null> {
  const { data } = await db.from("email_senders").select("provider_id, status, domain").eq("owner_id", owner).maybeSingle();
  return data;
}

export async function checkDomain({ db, http, apiKey }: DomainContext, owner: string): Promise<Reply> {
  if (!apiKey) return NO_KEY;
  const row = await own(db, owner);
  // Verified without a provider_id: a domain that other applications use too, registered by hand. Never touch it there.
  if (row && !row.provider_id && row.status === "verified") return { code: 200 };
  if (!row?.provider_id) return { code: 404, error: "Aucun domaine enregistré" };
  try {
    if (row.status !== "verified") await resend(http, apiKey, "POST", `/domains/${row.provider_id}/verify`);
    const now = await resend(http, apiKey, "GET", `/domains/${row.provider_id}`);
    if (!now.ok) return UNREACHABLE;
    return await updateDomainStatus(db, { id: row.provider_id, status: now.data?.status, records: now.data?.records });
  } catch {
    return UNREACHABLE;
  }
}

export async function changeFrom({ db }: DomainContext, owner: string, from: string): Promise<Reply> {
  const row = await own(db, owner);
  if (!row) return { code: 404, error: "Aucun domaine enregistré" };
  const from_email = senderAddress(row.domain, from);
  if (!from_email) return { code: 422, error: `L'adresse d'expédition doit se terminer par @${row.domain}` };
  const { error } = await db.from("email_senders").update({ from_email }).eq("owner_id", owner);
  return error ? { code: 500, error: "Enregistrement impossible" } : { code: 200 };
}

export async function removeDomain({ db, http, apiKey }: DomainContext, owner: string): Promise<Reply> {
  if (!apiKey) return NO_KEY;
  const row = await own(db, owner);
  if (!row) return { code: 200 };
  if (row.provider_id) {
    try {
      const gone = await resend(http, apiKey, "DELETE", `/domains/${row.provider_id}`);
      if (!gone.ok && gone.status !== 404) return UNREACHABLE;
    } catch {
      return UNREACHABLE;
    }
  }
  const { error } = await db.from("email_senders").delete().eq("owner_id", owner);
  return error ? { code: 500, error: "Suppression impossible" } : { code: 200 };
}
