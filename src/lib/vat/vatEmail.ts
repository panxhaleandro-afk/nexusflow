// Builds the client e-mail for a periodic VAT declaration result.
import { formatOgm } from "./ogm";

export type VatLang = "fr" | "nl" | "en";

export interface VatPeriod { year: number; month?: number | null; quarter?: number | null }

/** Payment / filing due date: the 20th of the month following the period end. */
export function vatPaymentDueDate(p: VatPeriod): string {
  const endMonth = p.quarter ? p.quarter * 3 : (p.month ?? 12);
  let y = p.year;
  let m = endMonth + 1;
  if (m > 12) { m = 1; y += 1; }
  return `${y}-${String(m).padStart(2, "0")}-20`;
}

const MONTHS: Record<VatLang, string[]> = {
  fr: ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"],
  nl: ["januari","februari","maart","april","mei","juni","juli","augustus","september","oktober","november","december"],
  en: ["January","February","March","April","May","June","July","August","September","October","November","December"],
};

export function vatPeriodLabel(p: VatPeriod, lang: VatLang = "fr"): string {
  if (p.quarter) return lang === "nl" ? `${p.quarter}e kwartaal ${p.year}` : lang === "en" ? `Q${p.quarter} ${p.year}` : `${p.quarter}${p.quarter === 1 ? "er" : "e"} trimestre ${p.year}`;
  if (p.month) return `${MONTHS[lang][p.month - 1]} ${p.year}`;
  return String(p.year);
}

export type VatOutcome = "payable" | "refund" | "zero";
export function vatOutcome(case71: number, case72: number): VatOutcome {
  if (case71 > 0) return "payable";
  if (case72 > 0) return "refund";
  return "zero";
}

const eur = (n: number, lang: VatLang) =>
  new Intl.NumberFormat(lang === "nl" ? "nl-BE" : lang === "en" ? "en-IE" : "fr-BE", { style: "currency", currency: "EUR" }).format(n);

const fmtDate = (iso: string, lang: VatLang) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[lang][m - 1]} ${y}`;
};

const iban4 = (iban: string) => (iban || "").replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();

export interface VatEmailInput {
  lang: VatLang;
  clientName: string;
  periodLabel: string;
  case71: number;
  case72: number;
  dueDate: string;
  spfIban: string;
  spfBic: string;
  ogm?: string | null;
  firmName?: string | null;
  qrUrl?: string | null;
}

export function buildVatEmail(i: VatEmailInput): { subject: string; body: string } {
  const out = vatOutcome(i.case71, i.case72);
  const sign = i.firmName ? `\n${i.firmName}` : "";
  const ogm = i.ogm ? formatOgm(i.ogm) : null;
  const due = fmtDate(i.dueDate, i.lang);

  if (i.lang === "nl") {
    const subject = `Btw-aangifte ${i.periodLabel} – ${out === "payable" ? "te betalen" : out === "refund" ? "terug te vorderen" : "geen betaling"}`;
    let body = `Beste,\n\nDe btw-aangifte voor ${i.periodLabel} van ${i.clientName} werd ingediend.\n\n`;
    if (out === "payable") body += `Te betalen bedrag (rooster 71): ${eur(i.case71, "nl")}\nUiterste betaaldatum: ${due}\n\nRekening FOD Financiën: ${iban4(i.spfIban)}\nBIC: ${i.spfBic}\n${ogm ? `Gestructureerde mededeling: ${ogm}\n` : "Gebruik de gestructureerde mededeling van uw btw-rekening-courant.\n"}`;
    else if (out === "refund") body += `Terug te vorderen bedrag (rooster 72): ${eur(i.case72, "nl")}\nDit bedrag wordt door de FOD Financiën terugbetaald of overgedragen naar een volgende periode. U hoeft niets te betalen.\n`;
    else body += `Voor deze periode is er geen btw te betalen of terug te vorderen. U hoeft niets te doen.\n`;
    if (i.qrUrl && out === "payable") body += `\nQR-code om te betalen met uw bankapp: ${i.qrUrl}\n`;
    return { subject, body: body + `\nMet vriendelijke groeten${sign}` };
  }
  if (i.lang === "en") {
    const subject = `VAT return ${i.periodLabel} – ${out === "payable" ? "amount due" : out === "refund" ? "refund" : "nothing to pay"}`;
    let body = `Hello,\n\nThe VAT return for ${i.periodLabel} of ${i.clientName} has been filed.\n\n`;
    if (out === "payable") body += `Amount due (box 71): ${eur(i.case71, "en")}\nPayment deadline: ${due}\n\nFPS Finance account: ${iban4(i.spfIban)}\nBIC: ${i.spfBic}\n${ogm ? `Structured reference: ${ogm}\n` : "Please use the structured reference of your VAT current account.\n"}`;
    else if (out === "refund") body += `Amount to recover (box 72): ${eur(i.case72, "en")}\nThe FPS Finance will refund it or carry it forward to a later period. You have nothing to pay.\n`;
    else body += `There is no VAT to pay or recover for this period. No action is needed.\n`;
    if (i.qrUrl && out === "payable") body += `\nQR code to pay with your banking app: ${i.qrUrl}\n`;
    return { subject, body: body + `\nKind regards${sign}` };
  }
  const subject = `Déclaration TVA ${i.periodLabel} – ${out === "payable" ? "à payer" : out === "refund" ? "à récupérer" : "aucun paiement"}`;
  let body = `Bonjour,\n\nLa déclaration TVA de ${i.periodLabel} pour ${i.clientName} a été déposée.\n\n`;
  if (out === "payable") body += `Montant à payer (case 71) : ${eur(i.case71, "fr")}\nDate limite de paiement : ${due}\n\nCompte du SPF Finances : ${iban4(i.spfIban)}\nBIC : ${i.spfBic}\n${ogm ? `Communication structurée : ${ogm}\n` : "Merci d'utiliser la communication structurée de votre compte courant TVA.\n"}`;
  else if (out === "refund") body += `Montant à récupérer (case 72) : ${eur(i.case72, "fr")}\nCe montant sera remboursé par le SPF Finances ou reporté sur une période suivante. Vous n'avez rien à payer.\n`;
  else body += `Aucune TVA n'est à payer ni à récupérer pour cette période. Vous n'avez rien à faire.\n`;
  if (i.qrUrl && out === "payable") body += `\nQR code à scanner avec votre appli bancaire : ${i.qrUrl}\n`;
  return { subject, body: body + `\nCordialement${sign}` };
}

/** Advance tax payments (versements anticipés) deadlines: 10 Apr, 10 Jul, 10 Oct, 20 Dec. */
export function vaDueDate(year: number, quarter: number): string {
  return ({ 1: `${year}-04-10`, 2: `${year}-07-10`, 3: `${year}-10-10`, 4: `${year}-12-20` } as Record<number, string>)[quarter] ?? `${year}-12-20`;
}

export interface VaEmailInput { lang: VatLang; clientName: string; year: number; quarter: number; amount: number; dueDate: string; spfIban: string; spfBic: string; ogm?: string | null; firmName?: string | null; qrUrl?: string | null }

export function buildVaEmail(i: VaEmailInput): { subject: string; body: string } {
  const ogm = i.ogm ? formatOgm(i.ogm) : null;
  const due = fmtDate(i.dueDate, i.lang);
  const sign = i.firmName ? `\n${i.firmName}` : "";
  const qr = i.qrUrl ? (i.lang === "nl" ? `\nQR-code om te betalen met uw bankapp: ${i.qrUrl}\n` : i.lang === "en" ? `\nQR code to pay with your banking app: ${i.qrUrl}\n` : `\nQR code à scanner avec votre appli bancaire : ${i.qrUrl}\n`) : "";
  if (i.lang === "nl") return {
    subject: `Voorafbetaling ${i.quarter}e kwartaal ${i.year} – ${i.clientName}`,
    body: `Beste,\n\nWij raden een voorafbetaling aan voor het ${i.quarter}e kwartaal ${i.year}.\n\nBedrag: ${eur(i.amount, "nl")}\nUiterste datum: ${due}\nRekening FOD Financiën: ${iban4(i.spfIban)}\nBIC: ${i.spfBic}\n${ogm ? `Gestructureerde mededeling: ${ogm}\n` : ""}${qr}\nMet vriendelijke groeten${sign}`,
  };
  if (i.lang === "en") return {
    subject: `Advance tax payment Q${i.quarter} ${i.year} – ${i.clientName}`,
    body: `Hello,\n\nWe recommend an advance tax payment for Q${i.quarter} ${i.year}.\n\nAmount: ${eur(i.amount, "en")}\nDeadline: ${due}\nFPS Finance account: ${iban4(i.spfIban)}\nBIC: ${i.spfBic}\n${ogm ? `Structured reference: ${ogm}\n` : ""}${qr}\nKind regards${sign}`,
  };
  return {
    subject: `Versement anticipé ${i.quarter}${i.quarter === 1 ? "er" : "e"} trimestre ${i.year} – ${i.clientName}`,
    body: `Bonjour,\n\nNous vous recommandons d'effectuer un versement anticipé pour le ${i.quarter}${i.quarter === 1 ? "er" : "e"} trimestre ${i.year}.\n\nMontant : ${eur(i.amount, "fr")}\nDate limite : ${due}\nCompte du SPF Finances : ${iban4(i.spfIban)}\nBIC : ${i.spfBic}\n${ogm ? `Communication structurée : ${ogm}\n` : ""}${qr}\nCordialement${sign}`,
  };
}
