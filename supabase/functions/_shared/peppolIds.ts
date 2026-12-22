/** Belgian enterprise number (10 digits, mod 97 checked) from a company or VAT number, else null. */
export function belgianEnterpriseNumber(value: string | null | undefined): string | null {
  const compact = (value ?? "").replace(/[\s.\-/]/g, "").toUpperCase().replace(/^BE/, "");
  if (!/^\d{9,10}$/.test(compact)) return null;
  const digits = compact.padStart(10, "0");
  return /^[01]/.test(digits) && 97 - (Number(digits.slice(0, 8)) % 97) === Number(digits.slice(8)) ? digits : null;
}

/** Peppol IDs to try for a client: the stored one is not used, so a wrong ID can be corrected. */
export function participantCandidates(client: { company_number?: string | null; vat_number?: string | null }): string[] {
  const foreignVat = /^[A-Z]{2}/i.test((client.vat_number ?? "").trim()) && !/^BE/i.test((client.vat_number ?? "").trim());
  const number = belgianEnterpriseNumber(client.company_number) ?? (foreignVat ? null : belgianEnterpriseNumber(client.vat_number));
  // Belgian companies register under their enterprise number (0208); some older registrations use the VAT number (9925).
  return number ? [`0208:${number}`, `9925:be${number}`] : [];
}
