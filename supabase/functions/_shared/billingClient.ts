export interface BillingClient {
  id: string;
  company_name: string;
  client_type?: string;
  billing_client_id?: string | null;
}

// Explicit, one-hop routing. A CRM link alone never changes the debtor.
export function billingClientId(sourceId: string, clients: readonly BillingClient[]): string {
  const source = clients.find((c) => c.id === sourceId);
  if (!source?.billing_client_id) return sourceId;
  const target = clients.find((c) => c.id === source.billing_client_id);
  if (!target || target.id === sourceId || target.client_type !== "business" || target.billing_client_id) {
    throw new Error("La société de facturation est inaccessible ou sa liaison est invalide.");
  }
  return target.id;
}

export function sourceDescription(description: string, sourceId: string, targetId: string, clients: readonly BillingClient[]): string {
  if (sourceId === targetId) return description;
  const source = clients.find((c) => c.id === sourceId);
  if (!source) throw new Error("Dossier d’origine inaccessible.");
  return `${source.company_name} — ${description}`;
}