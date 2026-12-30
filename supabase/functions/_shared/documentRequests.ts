// Asking a client for documents: standard lists, e-mail texts and reminder dates. Shared by the app, the server and Vitest.
import { addDays } from "./recurrence.ts";

export type Lang = "fr" | "nl" | "en";
export const asLang = (value: string | null | undefined): Lang => value === "nl" || value === "en" ? value : "fr";
/** The link stops this many days after the date of the request. */
export const LINK_DAYS = 60;
export const MAX_REMINDERS = 4;

type Text = Record<Lang, string>;
const t = (fr: string, nl: string, en: string): Text => ({ fr, nl, en });

/** Proposals only: the user ticks, removes or adds lines in every request. */
export const DOCUMENT_LISTS: Record<"vat_return" | "income_tax" | "corporate_tax" | "annual_accounts", { name: string; items: Text[] }> = {
  vat_return: { name: "TVA", items: [
    t("Factures d'achat et notes de crédit reçues", "Aankoopfacturen en ontvangen creditnota's", "Purchase invoices and credit notes received"),
    t("Factures de vente et notes de crédit émises", "Verkoopfacturen en uitgereikte creditnota's", "Sales invoices and credit notes issued"),
    t("Extraits de compte bancaire de la période", "Rekeninguittreksels van de periode", "Bank statements for the period"),
    t("Livre de caisse ou journal de recettes", "Kasboek of dagontvangstenboek", "Cash book or daily receipts"),
  ] },
  income_tax: { name: "Impôt des personnes physiques", items: [
    t("Fiches de rémunération, de pension ou d'allocations", "Loonfiches, pensioenfiches of fiches van uitkeringen", "Salary, pension or benefit tax slips"),
    t("Attestations fiscales du prêt hypothécaire", "Fiscale attesten van de hypothecaire lening", "Mortgage loan tax certificates"),
    t("Attestations d'épargne-pension et d'assurance-vie", "Attesten van pensioensparen en levensverzekering", "Pension savings and life insurance certificates"),
    t("Attestations de garde d'enfants et de dons", "Attesten van kinderopvang en giften", "Childcare and donation certificates"),
    t("Preuves des versements anticipés", "Bewijzen van voorafbetalingen", "Proof of advance tax payments"),
    t("Revenus et comptes à l'étranger", "Buitenlandse inkomsten en rekeningen", "Foreign income and accounts"),
  ] },
  corporate_tax: { name: "Impôt des sociétés", items: [
    t("Balance définitive de l'exercice", "Definitieve balans van het boekjaar", "Final trial balance for the financial year"),
    t("Procès-verbal de l'assemblée générale", "Notulen van de algemene vergadering", "Minutes of the general meeting"),
    t("Preuves des versements anticipés", "Bewijzen van voorafbetalingen", "Proof of advance tax payments"),
    t("Dernier avertissement-extrait de rôle", "Laatste aanslagbiljet", "Latest tax assessment notice"),
  ] },
  annual_accounts: { name: "Comptes annuels", items: [
    t("Extraits de compte au dernier jour de l'exercice", "Rekeninguittreksels op de laatste dag van het boekjaar", "Bank statements at the last day of the financial year"),
    t("Inventaire des stocks", "Inventaris van de voorraden", "Stock inventory"),
    t("Liste des créances et des dettes ouvertes", "Lijst van openstaande vorderingen en schulden", "List of open receivables and payables"),
    t("Relevés des emprunts et des leasings", "Overzichten van leningen en leasings", "Loan and lease statements"),
  ] },
};

const LOCALE = { fr: "fr-BE", nl: "nl-BE", en: "en-GB" };
export const formatDay = (day: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(/^1 /, lang === "fr" ? "1er " : "1 ");
/** The day in Belgium; the server itself runs in UTC. */
export const brusselsDay = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels" }).format(now);

/** The key stays behind the "#", which a browser never sends to a server, so it does not end up in access logs. */
/** The live site, for links in e-mails when SITE_URL is not set. */
export const DEFAULT_SITE = "https://nexusflow.b-entelechy.eu";
export const uploadLink = (site: string, token: string) => `${site.replace(/\/$/, "")}/depot#${token}`;
export function newToken(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const linkExpiry = (due: string, today: string) => addDays(due > today ? due : today, LINK_DAYS);

export interface RequestMail { lang: Lang; firm: string; due: string; url: string; items: { label: string; note?: string | null }[] }
const TEXTS = {
  fr: {
    hello: "Bonjour,", request: "Documents à nous transmettre", reminder: "Rappel : documents à nous transmettre",
    ask: (d: string) => `Pour avancer dans votre dossier, nous avons besoin des documents suivants, au plus tard le ${d} :`,
    again: (d: string) => `Sauf erreur de notre part, nous n'avons pas encore reçu les documents suivants, demandés pour le ${d} :`,
    redo: "Pourriez-vous nous renvoyer les documents suivants ? La raison est indiquée à côté de chaque document :",
    link: "Vous pouvez les déposer ici, sans créer de compte :", rest: "Ce lien vous est personnel. Si vous n'avez pas un document, vous pouvez aussi l'indiquer sur cette page.", bye: "Bien à vous,",
  },
  nl: {
    hello: "Dag,", request: "Documenten die we van u nodig hebben", reminder: "Herinnering: documenten die we van u nodig hebben",
    ask: (d: string) => `Om verder te werken aan uw dossier hebben we de volgende documenten nodig, uiterlijk op ${d}:`,
    again: (d: string) => `Als we ons niet vergissen, hebben we de volgende documenten, gevraagd tegen ${d}, nog niet ontvangen:`,
    redo: "Kunt u ons de volgende documenten opnieuw bezorgen? De reden staat naast elk document:",
    link: "U kunt ze hier opladen, zonder account:", rest: "Deze link is persoonlijk. Hebt u een document niet, dan kunt u dat ook op die pagina aangeven.", bye: "Met vriendelijke groeten,",
  },
  en: {
    hello: "Hello,", request: "Documents we need from you", reminder: "Reminder: documents we need from you",
    ask: (d: string) => `To continue working on your file, we need the following documents by ${d}:`,
    again: (d: string) => `Unless we are mistaken, we have not yet received the following documents, requested by ${d}:`,
    redo: "Could you send us the following documents again? The reason is next to each document:",
    link: "You can upload them here, without an account:", rest: "This link is personal. If you do not have a document, you can also say so on that page.", bye: "Kind regards,",
  },
};
function mail(p: RequestMail, reminder: boolean) {
  const w = TEXTS[p.lang], day = formatDay(p.due, p.lang);
  const list = p.items.map((i) => `- ${i.label}${i.note ? ` (${i.note})` : ""}`).join("\n");
  return { subject: reminder ? w.reminder : w.request, body: [w.hello, !reminder ? w.ask(day) : p.items.every((i) => i.note) ? w.redo : w.again(day), list, `${w.link}\n${p.url}`, w.rest, `${w.bye}\n${p.firm}`].join("\n\n") };
}
export const requestMail = (p: RequestMail) => mail(p, false);
export const reminderMail = (p: RequestMail) => mail(p, true);

export interface FollowUpRequest {
  status: string; reminders: boolean; sent_at: string | null; due_date: string; last_contact_on: string | null;
  /** Every mail about the request counts, the first one included. */
  mails_sent: number;
}
/** Three days before the date, on the date, then every seven days. After four reminders it is time to call. */
export function followUp(r: FollowUpRequest, missing: boolean, today: string): { kind: "reminder" | "call"; day: string } | null {
  if (r.status !== "open" || !r.reminders || !r.sent_at || !r.last_contact_on || !missing) return null;
  const last = r.last_contact_on, early = addDays(r.due_date, -3);
  const weeks = Math.floor((Date.parse(last) - Date.parse(r.due_date)) / (7 * 86_400_000)) + 1;
  const day = last < early ? early : last < r.due_date ? r.due_date : addDays(r.due_date, 7 * weeks);
  return day > today ? null : { kind: r.mails_sent > MAX_REMINDERS ? "call" : "reminder", day };
}
