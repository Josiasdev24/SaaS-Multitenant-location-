/** Traduit une erreur de la base en message français lisible. Ne jamais avaler l'erreur : on l'affiche. */
type DbError = { code?: string; message: string };

export function dbMessage(error: DbError, context?: { onForeignKey?: string }): string {
  switch (error.code) {
    case "23503":
      return (
        context?.onForeignKey ??
        "Cet élément est utilisé ailleurs (logements, baux, paiements…) : il ne peut pas être supprimé."
      );
    case "23505":
      return "Cet élément existe déjà (doublon).";
    case "23P01":
      return "Ce logement a déjà un bail actif sur cette période.";
    case "23514":
      return "Une valeur saisie n'est pas acceptée.";
    case "42501":
      return "Action refusée : votre espace est en lecture seule (abonnement) ou vous n'avez pas les droits.";
    default:
      return error.message;
  }
}

/** Lève une Error portant le message français si la requête a échoué. */
export function throwIfError(error: DbError | null, context?: { onForeignKey?: string }): void {
  if (error) throw new Error(dbMessage(error, context));
}
