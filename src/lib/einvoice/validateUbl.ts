import type { UblInvoiceData } from "./types";

export interface UblValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validates UBL invoice data against EN 16931 / Peppol BIS 3.0 required fields.
 * Returns errors (blocking) and warnings (non-blocking).
 */
export function validateUblData(data: UblInvoiceData): UblValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Invoice header
  if (!data.invoiceNumber) errors.push("Numéro de facture manquant");
  if (!data.issueDate) errors.push("Date d'émission manquante");

  // Supplier (BG-4)
  if (!data.supplier.name) errors.push("Nom du fournisseur manquant");
  if (!data.supplier.vatNumber) errors.push("Numéro TVA fournisseur manquant (obligatoire EN 16931)");
  if (!data.supplier.address) warnings.push("Adresse fournisseur manquante");
  if (!data.supplier.city) warnings.push("Ville fournisseur manquante");
  if (!data.supplier.postalCode) warnings.push("Code postal fournisseur manquant");

  // Customer (BG-7)
  if (!data.customer.name) errors.push("Nom du client manquant");
  if (!data.customer.vatNumber) warnings.push("Numéro TVA client manquant — requis pour les transactions B2B intra-UE");
  if (!data.customer.address) warnings.push("Adresse client manquante");
  if (!data.customer.city) warnings.push("Ville client manquante");

  // Lines (BG-25)
  if (!data.lines || data.lines.length === 0) {
    errors.push("Au moins une ligne de facture est requise");
  } else {
    for (let i = 0; i < data.lines.length; i++) {
      const l = data.lines[i];
      if (!l.description) errors.push(`Ligne ${i + 1}: description manquante`);
      if (l.quantity <= 0) errors.push(`Ligne ${i + 1}: quantité doit être > 0`);
      if (l.unitPrice < 0) errors.push(`Ligne ${i + 1}: prix unitaire négatif`);
      if (l.lineTotal < 0) warnings.push(`Ligne ${i + 1}: montant total négatif`);
    }
  }

  // Monetary totals (BG-22)
  if (data.subtotal < 0) errors.push("Sous-total négatif");
  if (data.total <= 0) warnings.push("Total facture ≤ 0");

  // Payment info
  if (!data.paymentIban) warnings.push("IBAN manquant — recommandé pour Peppol");
  if (!data.dueDate) warnings.push("Date d'échéance manquante — recommandé");

  // Peppol endpoint
  if (!data.customer.peppolEndpointId) {
    warnings.push("Endpoint Peppol client non renseigné — nécessaire pour l'envoi via Peppol");
  }

  return { valid: errors.length === 0, errors, warnings };
}
