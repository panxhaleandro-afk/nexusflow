const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

/** Every reference a provider callback may carry, most reliable first. The callback's own `id` is an event, not a message. */
export function providerReferences(payload: Record<string, unknown>): string[] {
  const values = ["message_id", "peppol_message_id", "document_id", "transmission_id", "transmission_reference", "reference"]
    .map((key) => payload?.[key])
    .filter((v) => (typeof v === "string" && v.trim()) || typeof v === "number")
    .map((v) => String(v).trim());
  return [...new Set(values)];
}

export function pickTransmission<T extends { id: string; message_id: string | null }>(rows: readonly T[], references: readonly string[]): T | undefined {
  for (const ref of references) { const row = rows.find((r) => r.message_id === ref); if (row) return row; }
  for (const ref of references) { const row = rows.find((r) => r.id === ref); if (row) return row; }
  return undefined;
}
