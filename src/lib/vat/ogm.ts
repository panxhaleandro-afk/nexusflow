// Belgian structured communication (OGM/VCS): 10 digits + 2-digit mod-97 check.

export function ogmDigits(input: string): string {
  return (input || "").replace(/[^0-9]/g, "");
}

export function ogmCheck(base10: string): string {
  const r = Number(BigInt(base10) % BigInt(97));
  return String(r === 0 ? 97 : r).padStart(2, "0");
}

/** Build a full OGM from a 10-digit base. */
export function buildOgm(base10: string): string {
  const d = ogmDigits(base10);
  if (d.length !== 10) throw new Error("La base doit contenir 10 chiffres");
  return formatOgm(d + ogmCheck(d));
}

/** SPF calculator: https://finances.belgium.be/fr/communication-structuree */
export function fiscalOgm(vatOrCompanyNumber: string | null | undefined): string | null {
  const number = (vatOrCompanyNumber ?? "").replace(/[\s.\-/]/g, "").toUpperCase().replace(/^BE/, "");
  if (!/^\d{10}$/.test(number)) return null;
  if (97 - Number(BigInt(number.slice(0, 8)) % 97n) !== Number(number.slice(8))) return null;
  return buildOgm(number);
}

export function resolveFiscalOgm(kind: "vat" | "va", client: {
  vat_number?: string | null; company_number?: string | null; client_type?: string | null;
  vat_payment_reference?: string | null; va_payment_reference?: string | null;
}, documentReference?: string | null): string | null {
  if (documentReference) return formatOgm(documentReference);
  const saved = kind === "va" ? client.va_payment_reference : client.vat_payment_reference;
  if (saved && isValidOgm(saved)) return formatOgm(saved);
  // Individuals use a personal VA reference, not their enterprise reference.
  if (kind === "va" && client.client_type === "physical_person") return null;
  return fiscalOgm(client.vat_number) ?? fiscalOgm(client.company_number);
}

export function isValidOgm(input: string): boolean {
  const d = ogmDigits(input);
  if (d.length !== 12) return false;
  return ogmCheck(d.slice(0, 10)) === d.slice(10);
}

/** +++123/4567/89012+++ */
export function formatOgm(input: string): string {
  const d = ogmDigits(input);
  if (d.length !== 12) return input;
  return `+++${d.slice(0, 3)}/${d.slice(3, 7)}/${d.slice(7)}+++`;
}
