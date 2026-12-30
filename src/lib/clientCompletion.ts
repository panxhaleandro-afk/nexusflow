interface CompletableClient {
  id: string;
  status: string;
  client_type: string | null;
  vat_frequency: string | null;
  vat_number: string | null;
  legal_form: string | null;
  date_of_birth: string | null;
}

/** What a file already says about a client. The groups help to choose; they never fill in anything by themselves. */
export const COMPLETION_GROUPS = {
  person: "Personne sans numéro de TVA",
  self_employed: "Personne avec numéro de TVA",
  company_vat: "Société avec numéro de TVA",
  company: "Société sans numéro de TVA",
  vat_only: "Numéro de TVA seul",
  unknown: "Aucune indication",
} as const;
export type CompletionGroup = keyof typeof COMPLETION_GROUPS;

export function completionGroup(c: CompletableClient): CompletionGroup {
  if (c.legal_form) return c.vat_number ? "company_vat" : "company";
  if (c.date_of_birth) return c.vat_number ? "self_employed" : "person";
  return c.vat_number ? "vat_only" : "unknown";
}

/** A birth date without a legal form points to a person, whom a "business" type would give corporate tax deadlines. */
const typeDoubtful = (c: CompletableClient) => c.client_type !== "physical_person" && !!c.date_of_birth && !c.legal_form;

export const needsCompletion = (c: CompletableClient) => c.status === "active" && (c.vat_frequency === null || typeDoubtful(c));

/** What the preview shows and what is saved. A VAT frequency that is already filled in is kept. */
export function planCompletion(clients: Pick<CompletableClient, "id" | "client_type" | "vat_frequency">[], choice: { clientType: string; vatFrequency: string }) {
  const typeIds = choice.clientType ? clients.filter((c) => c.client_type !== choice.clientType).map((c) => c.id) : [];
  const vatIds = choice.vatFrequency ? clients.filter((c) => c.vat_frequency === null).map((c) => c.id) : [];
  return { typeIds, vatIds, changed: new Set([...typeIds, ...vatIds]).size, kept: choice.vatFrequency ? clients.length - vatIds.length : 0 };
}
