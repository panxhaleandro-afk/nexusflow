// FPS Finance accounts, used only when the document itself shows none.
// Source: finances.belgium.be, checked December 2026.
export const SPF_VAT_IBAN = "BE41679200364210";
export const SPF_VA_IBAN = "BE61679200229117";
export const SPF_BIC = "GEBABEBB";

// Earlier built-in defaults that were wrong; saved profiles may still hold them.
const WRONG_DEFAULTS = new Set(["BE39679200229319", "BE61679200400617"]);

export const normalizeIban = (s?: string | null) => (s || "").replace(/\s/g, "").toUpperCase();

/** ISO 13616 check digits; Belgian accounts must also have 16 characters. */
export function isValidIban(raw?: string | null): boolean {
  const iban = normalizeIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith("BE") && !/^BE\d{14}$/.test(iban))) return false;
  let rest = 0;
  for (const ch of iban.slice(4) + iban.slice(0, 4)) {
    for (const d of String(parseInt(ch, 36))) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}

/** The account on the document wins, then the firm's setting, then the official default. */
export function resolveSpfIban(kind: "vat" | "va", documentIban?: string | null, profileIban?: string | null): string {
  if (isValidIban(documentIban)) return normalizeIban(documentIban);
  if (isValidIban(profileIban) && !WRONG_DEFAULTS.has(normalizeIban(profileIban))) return normalizeIban(profileIban);
  return kind === "va" ? SPF_VA_IBAN : SPF_VAT_IBAN;
}
