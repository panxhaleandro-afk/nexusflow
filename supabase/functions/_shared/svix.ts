// Signature of the delivery reports: https://docs.svix.com/receiving/verifying-payloads/how-manual
const TOLERANCE_MS = 5 * 60_000;

export async function verifySvix(secret: string, h: { id: string | null; timestamp: string | null; signature: string | null }, body: string, now = new Date()): Promise<boolean> {
  if (!h.id || !h.timestamp || !h.signature) return false;
  const age = Math.abs(now.getTime() - Number(h.timestamp) * 1000);
  if (!(age <= TOLERANCE_MS)) return false;
  const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  try {
    const key = await crypto.subtle.importKey("raw", bytes(secret.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const signed = new TextEncoder().encode(`${h.id}.${h.timestamp}.${body}`);
    for (const part of h.signature.split(" ")) {
      const [version, value] = part.split(",");
      if (version === "v1" && value && await crypto.subtle.verify("HMAC", key, bytes(value), signed)) return true;
    }
  } catch { /* not base64: refused below */ }
  return false;
}
