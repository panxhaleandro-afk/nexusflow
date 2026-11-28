// Team roles. Account owners keep the historic "user" role and have full rights.
export type AppRole = "admin" | "partner" | "manager" | "user" | "collaborator";

const PRIORITY: AppRole[] = ["admin", "partner", "manager", "user", "collaborator"];

export function primaryRole(roles: string[]): AppRole {
  return PRIORITY.find((r) => roles.includes(r)) ?? "user";
}

/** Collaborators never see hourly costs or margins. */
export const canSeeCosts = (role?: string | null) => role !== "collaborator";
/** Only non-collaborators may approve time entries. */
export const canApproveTime = (role?: string | null) => role !== "collaborator";

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  partner: "Associé",
  manager: "Manager",
  user: "Utilisateur",
  collaborator: "Collaborateur",
};
