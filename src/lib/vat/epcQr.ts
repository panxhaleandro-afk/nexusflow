// EPC069-12 (SEPA credit transfer) QR payload. The Belgian structured communication
// goes in the remittance text, which Belgian banking apps recognise.
import { formatOgm, isValidOgm } from "./ogm";
import { isValidIban, normalizeIban } from "./spfAccounts";

export interface EpcInput { name: string; iban: string; bic?: string | null; amount: number; ogm?: string | null; text?: string | null }

export function buildEpcPayload(i: EpcInput): string | null {
  const iban = normalizeIban(i.iban);
  if (!isValidIban(iban) || !(i.amount > 0) || i.amount > 999999999.99) return null;
  const remittance = i.ogm && isValidOgm(i.ogm) ? formatOgm(i.ogm) : (i.text || "").slice(0, 140);
  return ["BCD", "002", "1", "SCT", (i.bic || "").replace(/\s/g, "").toUpperCase(), i.name.slice(0, 70), iban, `EUR${i.amount.toFixed(2)}`, "", "", remittance].join("\n");
}

export async function epcQrDataUrl(payload: string): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toDataURL(payload, { width: 240, margin: 1, errorCorrectionLevel: "M" });
}
