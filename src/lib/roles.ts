/**
 * Rôles de l'application. Le propriétaire gère tout lui-même (pas de gérant).
 * Le super-administrateur de la plateforme n'est pas un rôle d'organisation : voir `isSuperAdmin` dans session.ts.
 */
export type AppRole = "owner";

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: "Propriétaire",
};
