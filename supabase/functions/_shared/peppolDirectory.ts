import { participantCandidates } from "./peppolIds.ts";

// The directory address in use since the MD5 one was retired: base32 of SHA-256, no padding.
const DIRECTORY = "iso6523-actorid-upis.participant.sml.prod.tech.peppol.org";
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
type Get = (url: string, init?: RequestInit) => Promise<Response>;

export async function directoryHost(participantId: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(participantId.toLowerCase())));
  let bits = "";
  for (const byte of hash) bits += byte.toString(2).padStart(8, "0");
  let name = "";
  for (let i = 0; i < bits.length; i += 5) name += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return `${name}.${DIRECTORY}`;
}

/** The company's Peppol server, or null when the directory says it is not registered. Throws when it cannot tell. */
async function serverUrl(participantId: string, get: Get): Promise<string | null> {
  const r = await get(`https://dns.google/resolve?name=${await directoryHost(participantId)}&type=NAPTR`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Annuaire Peppol indisponible (HTTP ${r.status})`);
  const answer = await r.json() as { Status: number; Answer?: { data?: string }[] };
  if (answer.Status === 3) return null;
  if (answer.Status !== 0) throw new Error(`Annuaire Peppol indisponible (DNS ${answer.Status})`);
  for (const { data } of answer.Answer ?? []) {
    const url = /!(https?:\/\/[^!\s]+)!/i.exec(data ?? "")?.[1];
    if (url) return url.replace(/\/+$/, "");
  }
  return null;
}

async function documentTypes(server: string, participantId: string, get: Get): Promise<string[]> {
  const r = await get(`${server}/iso6523-actorid-upis::${encodeURIComponent(participantId)}`, { headers: { Accept: "application/xml" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Serveur Peppol du client indisponible (HTTP ${r.status})`);
  const found = new Set<string>();
  for (const [, href] of (await r.text()).matchAll(/<(?:\w+:)?ServiceMetadataReference\s[^>]*?href="([^"]+)"/gi)) {
    const at = href.lastIndexOf("/services/");
    if (at < 0) continue;
    const id = decodeURIComponent(href.slice(at + "/services/".length)).replace(/^[^:]+::/, "");
    if (id) found.add(id);
  }
  return [...found];
}

export interface PeppolCheck {
  /** null: could not be checked, so the earlier answer stays. */
  capable: boolean | null;
  participantId: string | null;
  smpUrl: string | null;
  documentTypes: string[];
  error: string | null;
  /** Columns of `clients` to write. */
  update: Record<string, unknown>;
}

export async function checkPeppol(client: { company_number?: string | null; vat_number?: string | null }, now: string, get: Get = fetch): Promise<PeppolCheck> {
  const candidates = participantCandidates(client);
  const unknown = (error: string): PeppolCheck => ({
    capable: null, participantId: candidates[0] ?? null, smpUrl: null, documentTypes: [], error,
    update: { peppol_lookup_at: now, peppol_lookup_error: error },
  });
  if (!candidates.length) return unknown("Numéro d'entreprise belge manquant ou invalide");
  const known = (participantId: string, smpUrl: string | null, types: string[]): PeppolCheck => ({
    capable: types.length > 0, participantId, smpUrl, documentTypes: types, error: null,
    update: {
      peppol_capable: types.length > 0, peppol_participant_id: participantId, peppol_smp_url: smpUrl,
      peppol_document_types: types.length ? types : null, peppol_lookup_at: now, peppol_lookup_error: null,
    },
  });
  try {
    for (const id of candidates) {
      const server = await serverUrl(id, get);
      if (!server) continue;
      const types = await documentTypes(server, id, get);
      if (types.length) return known(id, server, types);
    }
    return known(candidates[0], null, []);
  } catch (e) {
    return unknown((e as Error).message || "Vérification Peppol impossible");
  }
}
