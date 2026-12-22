import { asLang, formatDay, type Lang } from "../../supabase/functions/_shared/documentRequests";
import { addDays, belgianKey } from "../../supabase/functions/_shared/recurrence";
import { vatPeriodFromDeadline } from "@/lib/intervat/period";
import { vatPeriodLabel } from "@/lib/vat/vatEmail";
import { isDone, normalizeStatus } from "@/lib/deadlineStatus";

export interface UpdateDeadline { id: string; client_id: string | null; title: string; category: string; status: string; due_date: string; completed_at: string | null }

/** Only these obligations are ever named to a client. "other" holds the firm's own money-laundering, identity and
 *  data retention checks, which a client may not learn about, so a new category stays out until it is added here. */
const NAMES: Record<string, Record<Lang, string>> = {
  vat_return: { fr: "Déclaration TVA", nl: "Btw-aangifte", en: "VAT return" },
  income_tax: { fr: "Déclaration à l'impôt des personnes physiques", nl: "Aangifte personenbelasting", en: "Personal income tax return" },
  corporate_tax: { fr: "Déclaration à l'impôt des sociétés", nl: "Aangifte vennootschapsbelasting", en: "Corporate tax return" },
  advance_payment: { fr: "Versement anticipé", nl: "Voorafbetaling", en: "Advance tax payment" },
  annual_accounts: { fr: "Comptes annuels", nl: "Jaarrekening", en: "Annual accounts" },
  payroll: { fr: "Paie", nl: "Loonadministratie", en: "Payroll" },
  social_contributions: { fr: "Cotisations sociales", nl: "Sociale bijdragen", en: "Social contributions" },
};
export const CLIENT_CATEGORIES = Object.keys(NAMES);
const ASSESSMENT: Record<Lang, string> = { fr: ", exercice d'imposition ", nl: ", aanslagjaar ", en: ", assessment year " };
const FINANCIAL: Record<Lang, string> = { fr: ", exercice comptable ", nl: ", boekjaar ", en: ", financial year " };

/** Never the title itself: it can hold a note meant for colleagues. Null when the client may not see it. */
export function obligationLabel(d: { client_id: string | null; title: string; category: string }, lang: Lang): string | null {
  const name = NAMES[d.category]?.[lang];
  if (!name) return null;
  const [, , kind, period] = belgianKey(d.client_id, d.title)?.split(":") ?? [];
  if (kind?.startsWith("ipp")) return name + ASSESSMENT[lang] + period;
  if (kind === "isoc") return name + FINANCIAL[lang] + (Number(period) - 1);
  if (kind?.startsWith("va") && kind !== "vat") return `${name} ${kind.toUpperCase()} ${period}`;
  const p = vatPeriodFromDeadline({ title: d.title });
  if (p) return `${name} ${vatPeriodLabel({ year: p.year, ...(p.frequency === "monthly" ? { month: p.periodNumber } : { quarter: p.periodNumber }) }, lang)}`;
  const years = [...new Set(d.title.match(/\b20\d{2}\b/g) ?? [])];
  return years.length === 1 ? `${name} ${years[0]}` : name;
}

export interface ClientUpdate {
  done: string[]; inProgress: string[]; upcoming: string[]; missing: string[];
  /** Shown to the user only: late work is something to discuss, not to announce in a standard e-mail. */
  late: string[];
  empty: boolean;
}
const stage = (d: UpdateDeadline) => isDone(d.status) ? 2 : normalizeStatus(d.status) === "pending" ? 0 : 1;

export function clientUpdate(deadlines: UpdateDeadline[], missing: string[], language: Lang, p: { doneFrom: string; doneTo: string; today: string }): ClientUpdate {
  // A person has two rows for the same tax return (own filing and through the accountant): keep the most advanced, else the accountant's.
  const byLabel = new Map<string, UpdateDeadline>();
  const rank = (d: UpdateDeadline) => stage(d) * 2 + (/accountant/i.test(d.title) ? 1 : 0);
  for (const d of [...deadlines].sort((a, b) => a.due_date.localeCompare(b.due_date))) {
    const label = obligationLabel(d, language);
    if (!label) continue;
    const key = d.category === "income_tax" ? label : `${label}:${d.id}`;
    const other = byLabel.get(key);
    if (!other || rank(d) > rank(other)) byLabel.set(key, d);
  }
  const u: ClientUpdate = { done: [], inProgress: [], upcoming: [], missing, late: [], empty: false };
  for (const d of byLabel.values()) {
    const label = obligationLabel(d, language)!, late = d.due_date < p.today, dated = late ? label : `${label} (${formatDay(d.due_date, language)})`;
    const finished = d.completed_at?.slice(0, 10);
    if (stage(d) === 2) { if (finished && finished >= p.doneFrom && finished <= p.doneTo) u.done.push(label); continue; }
    if (late) u.late.push(label);
    if (stage(d) === 1) u.inProgress.push(dated);
    else if (!late && d.due_date <= addDays(p.today, 30)) u.upcoming.push(dated);
  }
  u.empty = !(u.done.length || u.inProgress.length || u.upcoming.length || u.missing.length);
  return u;
}

const WORDS = {
  fr: { subject: "Où en est votre dossier", hello: "Bonjour,", intro: "Voici où en est votre dossier.", done: "Terminé récemment :", busy: "En cours :", next: "À venir :", missing: "Documents que nous attendons encore :", link: "Vous pouvez les déposer ici :", end: "Une question ? Répondez simplement à cet e-mail.", bye: "Bien à vous," },
  nl: { subject: "Stand van zaken van uw dossier", hello: "Dag,", intro: "Hieronder vindt u de stand van zaken van uw dossier.", done: "Onlangs afgerond:", busy: "In behandeling:", next: "Binnenkort:", missing: "Documenten die we nog verwachten:", link: "U kunt ze hier opladen:", end: "Hebt u een vraag? Antwoord gewoon op deze e-mail.", bye: "Met vriendelijke groeten," },
  en: { subject: "Where your file stands", hello: "Hello,", intro: "Here is where your file stands.", done: "Recently completed:", busy: "In progress:", next: "Coming up:", missing: "Documents we are still waiting for:", link: "You can upload them here:", end: "Any questions? Just reply to this e-mail.", bye: "Kind regards," },
};
export function updateMail(u: ClientUpdate, p: { lang: Lang; firm: string; links: string[] }): { subject: string; body: string } {
  const w = WORDS[asLang(p.lang)];
  const section = (title: string, lines: string[], after = "") => lines.length ? [`${title}\n${lines.map((l) => `- ${l}`).join("\n")}${after}`] : [];
  const links = p.links.length ? `\n${w.link}\n${p.links.join("\n")}` : "";
  return { subject: w.subject, body: [w.hello, w.intro, ...section(w.done, u.done), ...section(w.busy, u.inProgress), ...section(w.next, u.upcoming), ...section(w.missing, u.missing, links), w.end, `${w.bye}\n${p.firm}`].join("\n\n") };
}
