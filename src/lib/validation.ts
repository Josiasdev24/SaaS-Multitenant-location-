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

/* ------------------------------------------------------ biens et locataires */

const optText = (max: number) => z.string().trim().max(max).optional();
const optNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce
    .number({ invalid_type_error: "Nombre invalide." })
    .min(0, "La valeur ne peut pas être négative.")
    .optional(),
);

export const propertySchema = z.object({
  name: z.string().trim().min(1, requiredMsg("Le nom")).max(200),
  property_type: z.string().trim().min(1, requiredMsg("Le type")),
  address: optText(300),
  neighborhood: optText(200),
  city: optText(200),
  description: optText(2000),
});

export const unitSchema = z.object({
  unit_number: z.string().trim().min(1, requiredMsg("Le numéro du logement")).max(100),
  unit_type: z.string().trim().min(1, requiredMsg("Le type")),
  monthly_rent: z.coerce
    .number({ invalid_type_error: "Loyer invalide." })
    .min(0, "Le loyer ne peut pas être négatif."),
  bedrooms: optNumber,
  bathrooms: optNumber,
  surface_area: optNumber,
  status: z.string().trim().min(1),
  description: optText(2000),
});

export const tenantSchema = z.object({
  full_name: z.string().trim().min(1, requiredMsg("Le nom")).max(200),
  phone: optText(50),
  email: z
    .union([z.literal(""), z.string().trim().email("Adresse e-mail invalide.").max(200)])
    .optional(),
  address: optText(300),
  identification_type: optText(50),
  identification_number: optText(100),
  emergency_contact: optText(300),
  notes: optText(2000),
});

export const leaseSchema = z
  .object({
    unit_id: z.string().uuid("Choisissez un logement."),
    tenant_id: z.string().uuid("Choisissez un locataire."),
    start_date: z.string().min(1, requiredMsg("La date de début")),
    end_date: z.string().optional(),
    monthly_rent: z.coerce
      .number({ invalid_type_error: "Loyer invalide." })
      .min(0, "Le loyer ne peut pas être négatif."),
    deposit_amount: z.coerce
      .number({ invalid_type_error: "Caution invalide." })
      .min(0, "La caution ne peut pas être négative."),
    payment_due_day: z.coerce
      .number()
      .int()
      .min(1, "Jour d'échéance entre 1 et 28.")
      .max(28, "Jour d'échéance entre 1 et 28."),
    payment_frequency: z.string().min(1),
    notes: optText(2000),
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, {
    message: "La date de fin doit être après la date de début.",
    path: ["end_date"],
  });

/** Transforme les champs texte vides en null pour la base. */
type OptionalKeys<T> = { [K in keyof T]-?: object extends Pick<T, K> ? K : never }[keyof T];

/** Champs facultatifs : toujours présents, `null` si vides. Champs obligatoires : inchangés. */
export type NullifiedOptionals<T> = { [K in Exclude<keyof T, OptionalKeys<T>>]: T[K] } & {
  [K in OptionalKeys<T>]-?: Exclude<T[K], undefined | ""> | null;
};

export function emptyToNull<T extends Record<string, unknown>>(values: T): NullifiedOptionals<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) out[k] = v === "" || v === undefined ? null : v;
  return out as NullifiedOptionals<T>;
}

/** Lit un FormData en objet simple de chaînes. */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  form.forEach((v, k) => {
    if (typeof v === "string") out[k] = v;
  });
  return out;
}

/* ------------------------------------------------------ finances */

export const rentPaymentSchema = z.object({
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide." })
    .positive("Le montant doit être supérieur à zéro."),
  payment_date: z.string().min(1, requiredMsg("La date du paiement")),
  payment_method: z.string().min(1, requiredMsg("Le mode de paiement")),
  transaction_reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const cancelReasonSchema = z.object({
  reason: z.string().trim().min(1, requiredMsg("Le motif d'annulation")).max(500),
});

export const chargeSchema = z.object({
  name: z.string().trim().min(1, requiredMsg("Le libellé")).max(200),
  category: z.string().min(1),
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide." })
    .min(0, "Le montant ne peut pas être négatif."),
  frequency: z.string().min(1),
  status: z.string().min(1),
  property_id: z.string().optional(),
  unit_id: z.string().optional(),
  due_date: z.string().optional(),
  description: z.string().trim().max(2000).optional(),
});

export const expenseSchema = z.object({
  category: z.string().trim().min(1, requiredMsg("La catégorie")).max(100),
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide." })
    .positive("Le montant doit être supérieur à zéro."),
  expense_date: z.string().min(1, requiredMsg("La date")),
  payment_method: z.string().trim().max(50).optional(),
  property_id: z.string().optional(),
  unit_id: z.string().optional(),
  description: z.string().trim().max(2000).optional(),
});

/* ------------------------------------------------------ opérations */

export const maintenanceSchema = z.object({
  title: z.string().trim().min(1, requiredMsg("Le titre")).max(200),
  property_id: z.string().uuid("Choisissez une propriété."),
  unit_id: z.string().optional(),
  priority: z.string().min(1),
  status: z.string().min(1),
  description: z.string().trim().max(2000).optional(),
});

export const maintenanceCostSchema = z.object({
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide." })
    .positive("Le montant doit être supérieur à zéro."),
  expense_date: z.string().min(1, requiredMsg("La date")),
  description: z.string().trim().max(1000).optional(),
});

export const documentSchema = z.object({
  title: z.string().trim().min(1, requiredMsg("Le titre")).max(200),
  document_type: z.string().optional(),
  tenant_id: z.string().optional(),
  property_id: z.string().optional(),
  unit_id: z.string().optional(),
});
