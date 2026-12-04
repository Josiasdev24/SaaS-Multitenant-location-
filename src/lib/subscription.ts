import type { SubscriptionState } from "@/lib/session";

/** Libellés français des états d'abonnement (calculés par la base : pending, active, grace, expired, suspended). */
export const STATE_LABELS: Record<SubscriptionState, string> = {
  pending: "En attente de paiement",
  active: "Actif",
  grace: "Période de grâce",
  expired: "Expiré",
  suspended: "Suspendu",
};

/** Phrase d'explication affichée au propriétaire. */
export const STATE_HELP: Record<SubscriptionState, string> = {
  pending:
    "Votre espace est en lecture seule tant que votre premier paiement n'a pas été vérifié par la plateforme.",
  active: "Votre abonnement est actif : vous pouvez tout consulter et modifier.",
  grace:
    "Votre abonnement a expiré mais vous êtes en période de grâce : vous pouvez encore tout modifier. Renouvelez avant la fin de la grâce.",
  expired:
    "Votre abonnement a expiré : votre espace est en lecture seule. Vos données sont conservées. Renouvelez pour modifier de nouveau.",
  suspended:
    "Votre abonnement est suspendu par la plateforme : votre espace est en lecture seule. Contactez la plateforme.",
};

export const PAYMENT_METHODS = [
  { value: "mobile_money", label: "Mobile Money" },
  { value: "bank_transfer", label: "Virement bancaire" },
  { value: "cash", label: "Espèces" },
  { value: "other", label: "Autre" },
] as const;

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "En attente de vérification",
  verified: "Vérifié",
  rejected: "Refusé",
};

/** Consignes de paiement (numéro Mobile Money, etc.), à définir par la plateforme dans VITE_PAYMENT_INSTRUCTIONS. */
export function paymentInstructions(): string | null {
  const value = import.meta.env["VITE_PAYMENT_INSTRUCTIONS"];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
