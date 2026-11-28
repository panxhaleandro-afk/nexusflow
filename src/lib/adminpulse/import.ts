import Papa from "papaparse";
import * as XLSX from "xlsx";
import { resolveFiscalOgm, ogmDigits } from "@/lib/vat/ogm";

export type ImportKind = "clients" | "time" | "history";
export type Cell = XLSX.CellObject | string | number | null;
export type Field = { key: string; label: string; aliases: string[]; required?: boolean };
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 10000;
const field = (key: string, label: string, aliases: string[], required = false): Field => ({ key, label, aliases: [key, label, ...aliases], required });
const identity = [
  field("source_id", "Identifiant AdminPulse", ["id", "relation id", "relationid", "dossiernummer", "code client"]),
  field("company_name", "Nom du client", ["name", "naam", "nom", "company", "dénomination", "relation", "client", "relation name"], true),
  field("company_number", "Numéro BCE / entreprise", ["enterprise number", "company number", "ondernemingsnummer", "bce", "kbo"]),
  field("vat_number", "Numéro TVA / NIPT", ["vat", "vatnumber", "btw nummer", "btwnummer", "tva", "nipt", "Numéro de TVA"]),
];
const reference = [
  field("client_ref", "Identifiant AdminPulse du client", ["relationid", "relation id", "client id", "dossiernummer"]),
  field("company_name", "Nom du client", ["client", "relation", "relation name", "naam klant", "nom client"]),
  field("vat_number", "TVA / BCE du client", ["vat", "tva", "btwnummer", "ondernemingsnummer", "bce", "kbo"]),
];
export const FIELDS: Record<ImportKind, Field[]> = {
  clients: [...identity,
    field("email", "E-mail", ["emailaddress", "e-mailadres"]), field("phone", "Téléphone", ["telephone", "telefoon", "phone number", "GSM"]),
    field("contact_person", "Personne de contact", ["contact", "contactperson", "Référent"]), field("address", "Adresse", ["street", "adres", "Rue"]),
    field("postal_code", "Code postal", ["postcode", "zip"]), field("city", "Commune", ["ville", "stad", "gemeente", "Lieu"]),
    field("country", "Pays", ["land", "country"]), field("client_type", "Type de client", ["type", "relation type"]),
    field("legal_form", "Forme juridique", ["rechtsvorm", "legal form"]), field("vat_frequency", "Périodicité TVA", ["vat frequency", "btw periodiciteit"]),
    field("tax_regime", "Régime fiscal", ["tax regime"]), field("ago_month", "Mois AGO", ["ago", "agm month", "Prochaine Assemblée Générale"]),
    field("payment_delay_days", "Délai de paiement (jours)", ["payment term", "betalingstermijn"]),
    field("preferred_language", "Langue", ["language", "taal"]), field("start_date", "Début d’activité", ["start date", "Date de création"]),
    field("date_of_birth", "Date de naissance", ["birth date", "geboortedatum"]), field("nace_codes", "Codes NACE", ["nace"]),
  ],
  time: [field("source_id", "Identifiant de la prestation", ["id", "registrationid", "time entry id"]), ...reference,
    field("date", "Date de prestation", ["date", "datum", "registration date"], true),
    field("duration", "Durée", ["duration", "duur", "hours", "heures", "minutes", "tijd"], true),
    field("description", "Description", ["description", "omschrijving", "task", "tache", "activité"]),
    field("collaborator", "Collaborateur d’origine", ["user", "employee", "medewerker", "collaborator", "collaborateur"]),
    field("category", "Catégorie / mandat", ["category", "categorie", "mandat", "activity", "activiteit"]),
    field("hourly_rate", "Tarif horaire", ["rate", "tarif", "hourly rate", "uurtarief"]),
    field("billable", "Facturable", ["billable", "factureerbaar"]),
    field("invoiced", "Déjà facturée", ["invoiced", "facturé", "gefactureerd", "billed"]),
  ],
  history: [field("source_id", "Identifiant de la note", ["id", "note id"]), ...reference,
    field("date", "Date historique", ["date", "datum"]),
    field("content", "Contenu historique", ["note", "notes", "description", "omschrijving", "historique", "comment"], true),
    field("collaborator", "Auteur d’origine", ["author", "user", "employee", "medewerker"]),
  ],
};
export function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
export function text(cell: Cell | undefined): string {
  if (cell == null) return "";
  if (typeof cell === "object") return String(cell.w ?? cell.v ?? "").trim();
  return String(cell).trim();
}
export function raw(cell: Cell | undefined): unknown {
  return cell && typeof cell === "object" ? cell.v : cell;
}
export function parseCsv(value: string): Cell[][] {
  const parsed = Papa.parse<string[]>(value.replace(/^\uFEFF/, ""), { dynamicTyping: false, skipEmptyLines: false });
  const error = parsed.errors.find(e => e.code !== "UndetectableDelimiter");
  if (error) throw new Error(`CSV invalide : ${error.message}`);
  return parsed.data;
}
export type Source = { sheets: Record<string, Cell[][]>; hash: string; fileName: string };
export async function readSource(file: File): Promise<Source> {
  if (file.size > MAX_BYTES) throw new Error("Fichier trop volumineux : maximum 10 Mo.");
  const bytes = await file.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
  const sheets: Record<string, Cell[][]> = {};
  if (/\.csv$/i.test(file.name)) {
    const prefix = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 2));
    let decoded: string;
    if (prefix[0] === 255 && prefix[1] === 254) decoded = new TextDecoder("utf-16le").decode(bytes);
    else if (prefix[0] === 254 && prefix[1] === 255) decoded = new TextDecoder("utf-16be").decode(bytes);
    else {
      try { decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { decoded = new TextDecoder("windows-1252").decode(bytes); }
    }
    const grid = parseCsv(decoded);
    if (grid.length > MAX_ROWS + 50) throw new Error("Maximum 10 000 lignes par feuille. Scindez votre export.");
    sheets.CSV = grid;
  } else if (/\.xlsx$/i.test(file.name)) {
    const book = XLSX.read(bytes, { type: "array", cellDates: false, cellText: true });
    for (const name of book.SheetNames) {
      const sheet = book.Sheets[name];
      if (!sheet?.["!ref"]) { sheets[name] = []; continue; }
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      if (range.e.r > MAX_ROWS + 49 || range.e.c > 255) throw new Error("Feuille trop grande : maximum 10 000 lignes et 256 colonnes. Scindez votre export.");
      // Preserve original row numbers and fill missing cells until columns are mapped.
      const grid: Cell[][] = [];
      for (let r = 0; r <= range.e.r; r++) {
        grid.push(Array.from({ length: range.e.c + 1 }, (_, c) => sheet[XLSX.utils.encode_cell({ r, c })] ?? null));
      }
      sheets[name] = grid;
    }
  } else throw new Error("Choisissez un fichier .xlsx ou .csv.");
  return { sheets, hash, fileName: file.name };
}
export function autoMapping(header: Cell[], kind: ImportKind): Record<string, number> {
  const mapping: Record<string, number> = {};
  const used = new Set<number>();
  for (const f of FIELDS[kind]) {
    const i = header.findIndex((h, index) => !used.has(index) && f.aliases.some(alias => normalize(alias) === normalize(text(h))));
    if (i >= 0) { mapping[f.key] = i; used.add(i); }
  }
  return mapping;
}
export function parseNumber(cell: Cell | undefined): number {
  const value = raw(cell);
  if (typeof value === "number") return value;
  let s = String(value ?? "").trim().replace(/[€\s\u00a0]/g, "");
  if (!s) return NaN;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else s = s.replace(",", ".");
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
export function parseDate(cell: Cell | undefined): string {
  const value = raw(cell);
  let year: number, month: number, day: number;
  if (typeof value === "number") {
    const d = XLSX.SSF.parse_date_code(value);
    if (!d) throw new Error("Date Excel invalide");
    year = d.y; month = d.m; day = d.d;
  } else {
    const s = text(cell);
    const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/.exec(s);
    const local = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);
    if (iso) { year = +iso[1]; month = +iso[2]; day = +iso[3]; }
    else if (local) { year = +local[3]; month = +local[2]; day = +local[1]; }
    else throw new Error("Date attendue : JJ/MM/AAAA ou AAAA-MM-JJ");
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2200 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("Date invalide");
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
export function parseBoolean(cell: Cell | undefined, fallback: boolean): boolean {
  const s = normalize(text(cell));
  if (!s) return fallback;
  if (["true", "1", "oui", "yes", "ja", "facture", "invoiced", "gefactureerd", "billed"].includes(s)) return true;
  if (["false", "0", "non", "no", "nee", "nonfacture", "unbilled", "notinvoiced"].includes(s)) return false;
  throw new Error(`Valeur oui/non inconnue : ${text(cell)}`);
}
export function parseDuration(cell: Cell | undefined, unit: "hours" | "minutes" | "excel"): number {
  const s = text(cell);
  const clock = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(s);
  const minutes = clock ? +clock[1] * 60 + +clock[2] + +(clock[3] ?? 0) / 60 : parseNumber(cell) * (unit === "hours" ? 60 : unit === "excel" ? 1440 : 1);
  if (clock && (+clock[2] > 59 || +(clock[3] ?? 0) > 59)) throw new Error("Durée HH:MM invalide");
  if (!Number.isFinite(minutes) || Math.round(minutes) < 1 || minutes > 1440) throw new Error("Durée attendue : de 1 à 1 440 minutes");
  return Math.round(minutes);
}
export type MatchClient = { id: string; company_name: string; vat_number?: string | null; company_number?: string | null };
export function matchClient(values: Record<string, unknown>, clients: MatchClient[]) {
  const identifier = normalize(String(values.vat_number || values.company_number || "")).replace(/^be/, "");
  const matches = identifier ? clients.filter(c => [c.vat_number, c.company_number].some(v => normalize(v ?? "").replace(/^be/, "") === identifier)) : clients.filter(c => c.company_name.trim().toLowerCase() === String(values.company_name ?? "").trim().toLowerCase());
  return matches;
}
export type PreviewRow = { record: number; values: Record<string, unknown>; errors: string[]; warnings: string[]; action: string; source_key: string };
export function previewRows(grid: Cell[][], mapping: Record<string, number>, kind: ImportKind, options: {
  headerRow: number; unit: "hours" | "minutes" | "excel"; hash: string; sheet: string;
  clients: MatchClient[]; sourceClients?: Record<string, string>; update: boolean;
}): PreviewRow[] {
  const header = grid[options.headerRow - 1];
  if (!header?.some(c => text(c))) throw new Error("Choisissez une ligne d’en-tête non vide.");
  for (const [key, index] of Object.entries(mapping)) if (!Number.isInteger(index) || index < 0 || index >= header.length) throw new Error(`Colonne invalide : ${key}`);
  for (const f of FIELDS[kind].filter(f => f.required)) if (mapping[f.key] === undefined) throw new Error(`Associez la colonne « ${f.label} ».`);
  if (kind !== "clients" && !["client_ref", "company_name", "vat_number"].some(k => mapping[k] !== undefined)) throw new Error("Associez une référence client (identifiant, nom ou TVA/BCE).");
  const seen = new Set<string>();
  const rows = grid.slice(options.headerRow).flatMap((cells, offset) => {
    if (cells.every(c => !text(c))) return [];
    const record = options.headerRow + offset + 1;
    const values: Record<string, unknown> = {};
    const errors: string[] = [];
    const warnings: string[] = [];
    const incomplete: Record<string, unknown> = {};
    const omit = (key: string, message: string) => { incomplete[key] = values[key]; delete values[key]; warnings.push(message); };
    const read = (key: string) => cells[mapping[key]];
    for (const [key] of Object.entries(mapping)) if (text(read(key))) values[key] = text(read(key));
    if (cells.length !== header.length) errors.push(`Nombre de colonnes incorrect (${cells.length} au lieu de ${header.length})`);
    const attempt = (fn: () => void) => { try { fn(); } catch (e) { errors.push(e instanceof Error ? e.message : "Valeur invalide"); } };
    for (const f of FIELDS[kind].filter(f => f.required)) if (!text(read(f.key))) errors.push(`${f.label} manquant`);
    for (const key of ["date", "start_date", "date_of_birth"]) if (text(read(key))) {
      if (kind === "clients") { try { values[key] = parseDate(read(key)); } catch { omit(key, `${FIELDS.clients.find(f => f.key === key)?.label} à compléter`); } }
      else attempt(() => { values[key] = parseDate(read(key)); });
    }
    if (kind === "clients") {
      if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email))) omit("email", "E-mail invalide : à compléter");
      if (values.country) {
        const countries: Record<string, string> = { be: "Belgium", belgique: "Belgium", belgie: "Belgium", belgium: "Belgium", al: "Albania", albanie: "Albania", albania: "Albania" };
        values.country = countries[normalize(String(values.country))] ?? values.country;
      }
      if (values.company_number) values.company_number = String(values.company_number).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      if (values.vat_number) {
        let vat = String(values.vat_number).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        if (/^\d{10}$/.test(vat) && (!values.country || values.country === "Belgium")) vat = `BE${vat}`;
        values.vat_number = vat;
      }
      if (!values.company_number && /^BE\d{10}$/.test(String(values.vat_number ?? ""))) values.company_number = String(values.vat_number).slice(2);
      if (/^BE\d{10}$/.test(String(values.company_number ?? ""))) values.company_number = String(values.company_number).slice(2);
      const maps: Record<string, Record<string, string>> = {
        client_type: { business: "business", company: "business", societe: "business", entreprise: "business", physicalperson: "physical_person", personnephysique: "physical_person", particulier: "physical_person", personne: "physical_person", particulierpersonnephysique: "physical_person", rechtspersoon: "business", vennootschap: "business", natuurlijkpersoon: "physical_person" },
        vat_frequency: { monthly: "monthly", mensuel: "monthly", mensuelle: "monthly", maandelijks: "monthly", quarterly: "quarterly", trimestriel: "quarterly", trimestrielle: "quarterly", driemaandelijks: "quarterly" },
        preferred_language: { fr: "fr", francais: "fr", french: "fr", nl: "nl", nederlands: "nl", neerlandais: "nl", en: "en", english: "en", anglais: "en" },
      };
      for (const [key, map] of Object.entries(maps)) if (values[key]) { const mapped = map[normalize(String(values[key]))]; if (mapped) values[key] = mapped; else omit(key, `${FIELDS.clients.find(f => f.key === key)?.label} non reconnu : à compléter`); }
      for (const key of ["payment_delay_days", "ago_month"]) if (values[key]) {
        let n = parseNumber(read(key));
        if (key === "ago_month" && normalize(text(header[mapping[key]])) === normalize("Prochaine Assemblée Générale")) {
          try { n = Number(parseDate(read(key)).slice(5, 7)); } catch { n = NaN; }
        }
        if (!Number.isInteger(n) || n < (key === "ago_month" ? 1 : 0) || n > (key === "ago_month" ? 12 : 365)) omit(key, `${key === "ago_month" ? "Mois AGO" : "Délai de paiement"} invalide : à compléter`);
        else values[key] = key === "ago_month" ? String(n) : n;
      }
      for (const fiscalKind of ["vat", "va"] as const) {
        const ref = resolveFiscalOgm(fiscalKind, values);
        if (ref) values[fiscalKind === "vat" ? "vat_payment_reference" : "va_payment_reference"] = ogmDigits(ref);
      }
      if (Object.keys(incomplete).length) values.adminpulse_incomplete_fields = incomplete;
      if (values.nace_codes) values.nace_codes = String(values.nace_codes).split(/[;,|]/).map(s => s.trim()).filter(Boolean);
    }
    if (kind === "time") {
      attempt(() => { values.duration_minutes = parseDuration(read("duration"), options.unit); });
      attempt(() => { values.billable = parseBoolean(read("billable"), true); });
      attempt(() => { values.invoiced = parseBoolean(read("invoiced"), false); });
      if (values.hourly_rate) { const rate = parseNumber(read("hourly_rate")); if (!Number.isFinite(rate) || rate < 0) errors.push("Tarif horaire invalide"); else values.hourly_rate = rate; }
      values.approval_status = "draft"; // Import never bypasses partner approval.
    }
    const source_key = values.source_id ? `${kind}:id:${values.source_id}` : `${kind}:file:${options.hash}:${options.sheet}:${record}`;
    if (seen.has(source_key)) errors.push("Identifiant AdminPulse répété dans ce fichier");
    seen.add(source_key);
    const sourceId = String(values.client_ref ?? (kind === "clients" ? values.source_id ?? "" : ""));
    const known = options.sourceClients?.[sourceId];
    const matches = known ? options.clients.filter(c => c.id === known) : matchClient(values, options.clients);
    let action = kind === "clients" ? (matches.length ? options.update ? "Mettre à jour" : "Conserver" : "Créer") : "Importer";
    if (matches.length > 1) errors.push("Plusieurs clients correspondent : utilisez un identifiant AdminPulse unique");
    if (kind !== "clients" && matches.length !== 1) errors.push("Client introuvable : importez d’abord sa fiche client");
    if (matches.length === 1) {
      values.client_id = matches[0].id;
      // A later client import must not replace an official payment reference.
      if (kind === "clients") {
        delete values.vat_payment_reference;
        delete values.va_payment_reference;
      }
    }
    if (errors.length) action = "Ignorer";
    return [{ record, values, errors, warnings, action, source_key }];
  });
  if (rows.length > MAX_ROWS) throw new Error("Maximum 10 000 lignes par import.");
  return rows;
}
