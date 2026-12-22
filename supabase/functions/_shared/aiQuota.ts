// Daily cap on paid AI and lookup calls per user. The counter lives in public.ai_usage.
export const AI_DAILY_LIMIT = 100;
export const AI_MAX_TEXT = 20_000;

export type QuotaDb = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }> };

/** Counts one call. Returns null when allowed, or the refusal to send back. Refuses when the counter is unreachable. */
export async function takeAiCall(db: QuotaDb, userId: string, limit = AI_DAILY_LIMIT): Promise<{ status: number; error: string } | null> {
  const { data, error } = await db.rpc("consume_ai_quota", { _user: userId, _limit: limit });
  if (error) {
    console.error("AI quota check failed:", error.message);
    return { status: 503, error: "Service IA momentanément indisponible. Réessayez plus tard." };
  }
  return data === true ? null : { status: 429, error: "Limite quotidienne d'utilisation de l'IA atteinte. Réessayez demain." };
}
