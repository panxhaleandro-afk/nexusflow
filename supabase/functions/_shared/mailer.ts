// The only place that calls the mail service (Resend). Plain text, no open or click tracking.
export type Http = (url: string, init?: RequestInit) => Promise<Response>;
/** A template field nobody filled in, such as {{deadline_title}}. */
export const UNFILLED_FIELD = /\{\{[^{}]*\}\}/;

export interface Mail {
  from: string; to: string; replyTo?: string | null; subject: string; text: string;
  /** Row in client_correspondence: delivery reports are matched on it. */
  correspondenceId?: string;
  attachment?: { filename: string; content: string };
}
/** "unknown": the service may have accepted the mail, so only the same key and content may be sent again. */
export type MailResult = { status: "sent"; id: string | null } | { status: "failed" | "unknown"; error: string };

const API = "https://api.resend.com";
const REASONS: Record<string, string> = {
  daily_quota_exceeded: "Limite quotidienne du service e-mail atteinte. Réessayez demain.",
  monthly_quota_exceeded: "Limite mensuelle du service e-mail atteinte.",
  rate_limit_exceeded: "Trop d'e-mails en même temps. Réessayez dans un instant.",
};

export async function resend(http: Http, apiKey: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await http(API + path, {
    method,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) console.error("Resend", method, path.split("/")[1], response.status, data?.name, String(data?.message ?? "").slice(0, 200));
  return { ok: response.ok, status: response.status, data };
}

/** A name with quotes or line breaks could add headers or addresses. */
export function sender(name: string | null | undefined, email: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = (name ?? "").replace(/[\u0000-\u001f"\\<>]/g, "").trim().slice(0, 100);
  return clean ? `"${clean}" <${email}>` : email;
}

export async function sendMail(http: Http, apiKey: string | undefined, key: string, mail: Mail): Promise<MailResult> {
  if (!apiKey) return { status: "failed", error: "Service e-mail non configuré" };
  try {
    const { ok, status, data } = await resend(http, apiKey, "POST", "/emails", {
      from: mail.from, to: [mail.to], subject: mail.subject, text: mail.text,
      ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      ...(mail.correspondenceId ? { tags: [{ name: "correspondence", value: mail.correspondenceId }] } : {}),
      ...(mail.attachment ? { attachments: [mail.attachment] } : {}),
    }, { "Idempotency-Key": key });
    if (ok) return { status: "sent", id: typeof data?.id === "string" ? data.id : null };
    // 409: the same key is still being handled, or was used before. Neither proves that nothing was sent.
    if (status >= 500 || status === 409) return { status: "unknown", error: `Réponse incertaine du service e-mail (${status})` };
    return { status: "failed", error: REASONS[String(data?.name)] ?? `Refusé par le service e-mail (${status})${data?.message ? ` : ${String(data.message).slice(0, 200)}` : ""}` };
  } catch {
    return { status: "unknown", error: "Pas de réponse du service e-mail" };
  }
}
