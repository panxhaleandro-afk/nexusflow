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
