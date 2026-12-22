// Second-factor rule shared by the app and edge functions; the database applies the same rule in mfa_satisfied().
type Factor = { status?: string };

export function sessionAal(token: string): string {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return claims.aal === "aal2" ? "aal2" : "aal1";
  } catch {
    return "aal1";
  }
}

/** True when the user has a verified factor but this session was opened with the password only. */
export function needsSecondFactor(factors: Factor[] | null | undefined, token: string): boolean {
  return (factors ?? []).some((f) => f.status === "verified") && sessionAal(token) !== "aal2";
}
