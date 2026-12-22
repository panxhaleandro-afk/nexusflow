/** The message an edge function sent back, instead of the client's generic "non-2xx status code". */
export async function functionErrorMessage(error: unknown): Promise<string> {
  const e = error as { message?: string; context?: { json?: () => Promise<{ error?: unknown } | null> } };
  const body = e?.context?.json ? await e.context.json().catch(() => null) : null;
  return typeof body?.error === "string" ? body.error : e?.message ?? "Erreur inconnue";
}
