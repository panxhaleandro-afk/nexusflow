import type { Json } from "@/integrations/supabase/types";

export const MAIL_STATUS = {
  recorded: { label: "Enregistré", hint: "Ancien e-mail : l'application ne sait pas s'il a été envoyé.", tone: "muted" },
  opened: { label: "Ouvert dans la messagerie", hint: "Confirmez une fois l'e-mail envoyé depuis votre messagerie.", tone: "muted" },
  confirmed: { label: "Envoyé (confirmé)", hint: "", tone: "good" },
  sending: { label: "Résultat inconnu", hint: "Le service e-mail n'a pas répondu. Réessayer n'enverra pas l'e-mail deux fois.", tone: "warn" },
  sent: { label: "Envoyé", hint: "", tone: "good" },
  delivered: { label: "Remis", hint: "", tone: "good" },
  bounced: { label: "Non remis", hint: "Vérifiez l'adresse du client.", tone: "bad" },
  complained: { label: "Signalé comme indésirable", hint: "", tone: "bad" },
  failed: { label: "Échec", hint: "", tone: "bad" },
} as const;
export type MailStatus = keyof typeof MAIL_STATUS;

/** Only mails sent by the server can be repeated; the server keeps a repeat from arriving twice. */
export const canRetry = (m: { status: string; request_id: string | null }) => !!m.request_id && (m.status === "failed" || m.status === "sending");

export interface DnsRecord { type: string; name: string; value: string; priority?: number; status?: string }
export function dnsRecords(records: Json | null | undefined): DnsRecord[] {
  return Array.isArray(records) ? (records as unknown as DnsRecord[]).filter((r) => r && typeof r.value === "string") : [];
}
