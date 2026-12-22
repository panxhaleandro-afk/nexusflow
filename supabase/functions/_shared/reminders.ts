export type ReminderType = "due_date" | "7_days_overdue";
const DAY = 86_400_000;

/** The second reminder is a formal notice that refers to the first: it only follows a first one sent a week earlier. */
export function nextReminder(dueDate: string, sent: readonly { reminder_type: string; sent_at: string }[], today: string): ReminderType | null {
  if (dueDate > today) return null;
  const first = sent.find((r) => r.reminder_type === "due_date");
  if (!first) return "due_date";
  if (sent.some((r) => r.reminder_type === "7_days_overdue")) return null;
  const since = (date: string) => (Date.parse(today) - Date.parse(date.slice(0, 10))) / DAY;
  return since(dueDate) >= 7 && since(first.sent_at) >= 7 ? "7_days_overdue" : null;
}

const euro = (n: number) => `€${n.toFixed(2).replace(".", ",")}`;

export function reminderMail(type: ReminderType, d: {
  invoiceNumber: string; dueDate: string; total: number; remaining: number;
  company: { company_name?: string | null; email?: string | null; phone?: string | null; iban?: string | null; bic?: string | null };
}): { subject: string; body: string } {
  const due = d.dueDate.split("-").reverse().join("/");
  const partial = d.remaining < d.total;
  const about = partial
    ? `le solde de ${euro(d.remaining)} de la facture n° ${d.invoiceNumber} (sur un total de ${euro(d.total)}, paiements et notes de crédit déduits)`
    : `la facture n° ${d.invoiceNumber} d'un montant de ${euro(d.total)}`;
  const iban = d.company.iban ? `\n\nIBAN : ${d.company.iban}${d.company.bic ? ` — BIC : ${d.company.bic}` : ""}` : "";
  const signature = [d.company.company_name || "Votre comptable", d.company.email, d.company.phone].filter(Boolean).join("\n");

  if (type === "due_date") {
    return {
      subject: `Rappel : Facture ${d.invoiceNumber} arrivée à échéance`,
      body: `Madame, Monsieur,

Nous nous permettons de vous rappeler que ${about} est ${partial ? "arrivé" : "arrivée"} à échéance le ${due}.

Sauf erreur ou omission de notre part, nous n'avons pas encore reçu le règlement correspondant.

Nous vous prions de bien vouloir procéder au paiement dans les meilleurs délais.${iban}

En cas de paiement déjà effectué, veuillez considérer ce rappel comme sans objet.

Cordialement,
${signature}`,
    };
  }
  return {
    subject: `SECOND RAPPEL : Facture ${d.invoiceNumber} — paiement en souffrance`,
    body: `Madame, Monsieur,

Malgré notre précédent rappel, nous constatons que ${about}, ${partial ? "échu" : "échue"} depuis le ${due}, demeure ${partial ? "impayé" : "impayée"} à ce jour.

Nous vous mettons en demeure de procéder au règlement intégral de cette somme dans un délai de 7 jours à compter de la réception du présent courrier.

À défaut de paiement dans le délai imparti, nous nous verrons dans l'obligation d'appliquer les intérêts de retard et l'indemnité forfaitaire prévus par la loi du 2 août 2002 relative à la lutte contre le retard de paiement dans les transactions commerciales, ainsi que de confier le recouvrement de cette créance à notre conseil juridique.${iban}

En cas de paiement effectué entre-temps, nous vous prions de ne pas tenir compte du présent rappel.

Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.

${signature}`,
  };
}

/** The same reminder always gets the same id, so a repeated attempt is recognised by the mail service. */
export const reminderMailId = (invoiceId: string, type: ReminderType) => stableId(`${invoiceId}:${type}`);

/** The same text always gives the same UUID. */
export async function stableId(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}
