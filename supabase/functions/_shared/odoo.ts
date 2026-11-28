// Minimal Odoo external API client (JSON-RPC, execute_kw).
export interface OdooCreds { url: string; database: string; username: string; api_key: string }

export function validateOdooUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("URL Odoo invalide"); }
  if (u.protocol !== "https:") throw new Error("L'URL Odoo doit commencer par https://");
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || /^[\d.]+$/.test(h) || h.includes(":")) {
    throw new Error("Adresse Odoo non autorisée");
  }
  return `${u.protocol}//${u.host}`;
}

async function rpc(base: string, service: string, method: string, args: unknown[]) {
  const res = await fetch(`${base}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "call", params: { service, method, args }, id: Date.now() }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Odoo HTTP ${res.status}: ${text.slice(0, 300)}`);
  let body: any;
  try { body = JSON.parse(text); } catch { throw new Error(`Réponse Odoo illisible: ${text.slice(0, 200)}`); }
  if (body.error) {
    const msg = body.error?.data?.message ?? body.error?.message ?? "Erreur Odoo";
    throw new Error(`Odoo: ${msg}`);
  }
  return body.result;
}

export class Odoo {
  private uid: number | null = null;
  private base: string;
  constructor(private c: OdooCreds) { this.base = validateOdooUrl(c.url); }

  async login(): Promise<number> {
    if (this.uid) return this.uid;
    const uid = await rpc(this.base, "common", "authenticate", [this.c.database, this.c.username, this.c.api_key, {}]);
    if (!uid) throw new Error("Identifiants Odoo refusés (base, utilisateur ou clé API)");
    this.uid = uid;
    return uid;
  }
  async version() { return rpc(this.base, "common", "version", []); }
  async call(model: string, method: string, args: unknown[], kwargs: Record<string, unknown> = {}) {
    const uid = await this.login();
    return rpc(this.base, "object", "execute_kw", [this.c.database, uid, this.c.api_key, model, method, args, kwargs]);
  }
  search(model: string, domain: unknown[], limit = 1) {
    return this.call(model, "search", [domain], { limit }) as Promise<number[]>;
  }
}

/** Normalise a VAT/company number to Odoo's usual form, e.g. "BE 0123.456.789" -> "BE0123456789". */
export function normalizeVat(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.replace(/[\s.\-]/g, "").toUpperCase();
  if (/^\d{10}$/.test(s)) return `BE${s}`;
  if (/^\d{9}$/.test(s)) return `BE0${s}`;
  return s;
}
