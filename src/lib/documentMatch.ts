/** Suggest the client a document belongs to: VAT/BCE number first, then name. */
export interface MatchClient { id: string; company_name: string; vat_number?: string | null; company_number?: string | null }

const digits = (s?: string | null) => (s ?? "").replace(/\D/g, "").replace(/^0+/, "");
const norm = (s?: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(srl|sprl|sa|nv|bv|bvba|asbl|vzw|sc|scrl)\b/g, "").replace(/[^a-z0-9]/g, "");

export function matchClient(clients: MatchClient[], s: { vat_number?: string | null; company_name?: string | null }): MatchClient | null {
  const v = digits(s.vat_number);
  if (v.length >= 8) {
    const hit = clients.find((c) => digits(c.vat_number) === v || digits(c.company_number) === v);
    if (hit) return hit;
  }
  const n = norm(s.company_name);
  if (n.length >= 3) {
    return clients.find((c) => norm(c.company_name) === n) ?? clients.find((c) => { const cn = norm(c.company_name); return cn.length >= 3 && (cn.includes(n) || n.includes(cn)); }) ?? null;
  }
  return null;
}
