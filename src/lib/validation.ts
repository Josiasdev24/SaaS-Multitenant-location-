import { z } from "zod";

/**
 * Schémas de validation centralisés pour les formulaires.
 * Chaque schéma reçoit un objet simple (extrait d'un FormData) et renvoie les données
 * normalisées, ou lève une erreur avec un message français lisible (à afficher dans un toast).
 */

function firstIssueMessage(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Données invalides.";
}

export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(firstIssueMessage(result.error));
  return result.data;
}

/** Convertit une valeur de FormData en chaîne « nettoyée », ou undefined si vide. */
export function optionalString(value: FormDataEntryValue | null): string | undefined {
  const s = String(value ?? "").trim();
  return s === "" ? undefined : s;
}

const requiredMsg = (field: string) => `${field} est obligatoire.`;

/* ------------------------------------------------------ inscription */

export const MIN_PASSWORD_LENGTH = 8;

export const signupSchema = z.object({
  fullName: z.string().trim().min(1, requiredMsg("Votre nom")).max(200),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(200),
  password: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
    )
    .max(200),
});

/* ------------------------------------------------------ organisation */

export const organizationSchema = z.object({
  name: z.string().trim().min(1, requiredMsg("Le nom")).max(200),
  phone: z.string().trim().max(50).optional(),
  email: z
    .union([z.literal(""), z.string().trim().email("Adresse e-mail invalide.").max(200)])
    .optional(),
  address: z.string().trim().max(300).optional(),
});

/* ------------------------------------- paiement d'abonnement */

export const subscriptionPaymentSchema = z.object({
  method: z.string().trim().min(1, requiredMsg("Le moyen de paiement")),
  reference: z.string().trim().min(1, requiredMsg("La référence de transaction")).max(200),
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide." })
    .positive("Le montant doit être supérieur à zéro."),
});

/* ------------------------------------------ administration */

export const rejectionSchema = z.object({
  reason: z.string().trim().min(1, requiredMsg("Le motif du refus")).max(500),
});
