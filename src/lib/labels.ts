/** Libellés français des valeurs stockées en base (les valeurs techniques restent en anglais). */
export type Option = { value: string; label: string };

export const PROPERTY_TYPES: Option[] = [
  { value: "building", label: "Immeuble" },
  { value: "house", label: "Maison" },
  { value: "villa", label: "Villa" },
  { value: "compound", label: "Concession / cour commune" },
  { value: "commercial", label: "Local commercial" },
  { value: "land", label: "Terrain" },
  { value: "other", label: "Autre" },
];

export const UNIT_TYPES: Option[] = [
  { value: "apartment", label: "Appartement" },
  { value: "room", label: "Chambre" },
  { value: "studio", label: "Studio" },
  { value: "house", label: "Maison" },
  { value: "shop", label: "Boutique" },
  { value: "office", label: "Bureau" },
  { value: "warehouse", label: "Entrepôt" },
  { value: "other", label: "Autre" },
];

export const UNIT_STATUSES: Option[] = [
  { value: "available", label: "Disponible" },
  { value: "maintenance", label: "En travaux" },
  { value: "inactive", label: "Inactif" },
];

export const LEASE_STATUSES: Option[] = [
  { value: "active", label: "En cours" },
  { value: "expired", label: "Expiré" },
  { value: "terminated", label: "Résilié" },
];

export const PAYMENT_FREQUENCIES: Option[] = [
  { value: "monthly", label: "Mensuel" },
  { value: "quarterly", label: "Trimestriel" },
  { value: "semiannual", label: "Semestriel" },
  { value: "annual", label: "Annuel" },
];

export const ID_TYPES: Option[] = [
  { value: "national_id", label: "Carte d'identité nationale" },
  { value: "passport", label: "Passeport" },
  { value: "driver_license", label: "Permis de conduire" },
  { value: "voter_card", label: "Carte d'électeur" },
  { value: "other", label: "Autre" },
];

export function labelOf(options: Option[], value: string | null | undefined): string {
  if (!value) return "—";
  return options.find((o) => o.value === value)?.label ?? value;
}

export const RENT_METHODS: Option[] = [
  { value: "cash", label: "Espèces" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "bank_transfer", label: "Virement bancaire" },
  { value: "check", label: "Chèque" },
  { value: "other", label: "Autre" },
];

export const INVOICE_STATUSES: Option[] = [
  { value: "unpaid", label: "Impayée" },
  { value: "partial", label: "Partielle" },
  { value: "paid", label: "Payée" },
  { value: "cancelled", label: "Annulée" },
];

export const CHARGE_CATEGORIES: Option[] = [
  { value: "water", label: "Eau" },
  { value: "electricity", label: "Électricité" },
  { value: "internet", label: "Internet" },
  { value: "waste", label: "Ordures" },
  { value: "building_maintenance", label: "Entretien de l'immeuble" },
  { value: "common", label: "Parties communes" },
  { value: "other", label: "Autre" },
];

export const CHARGE_FREQUENCIES: Option[] = [
  { value: "one_time", label: "Ponctuelle" },
  { value: "monthly", label: "Mensuelle" },
  { value: "quarterly", label: "Trimestrielle" },
  { value: "annual", label: "Annuelle" },
];

export const CHARGE_STATUSES: Option[] = [
  { value: "pending", label: "À payer" },
  { value: "paid", label: "Payée" },
  { value: "cancelled", label: "Annulée" },
];

/** Catégories de dépenses proposées (la base accepte toute catégorie non vide). */
export const EXPENSE_CATEGORIES: string[] = [
  "Réparation",
  "Entretien",
  "Taxe / impôt",
  "Assurance",
  "Gardiennage",
  "Eau / électricité",
  "Frais de gestion",
  "Autre",
];

export const MAINT_PRIORITIES: Option[] = [
  { value: "low", label: "Basse" },
  { value: "medium", label: "Moyenne" },
  { value: "high", label: "Haute" },
  { value: "urgent", label: "Urgente" },
];

export const MAINT_STATUSES: Option[] = [
  { value: "open", label: "Ouverte" },
  { value: "in_progress", label: "En cours" },
  { value: "resolved", label: "Résolue" },
  { value: "cancelled", label: "Annulée" },
];

export const DOCUMENT_TYPES: Option[] = [
  { value: "lease", label: "Contrat de bail" },
  { value: "inventory", label: "État des lieux" },
  { value: "identity", label: "Pièce d'identité" },
  { value: "insurance", label: "Assurance" },
  { value: "tax", label: "Taxe / impôt" },
  { value: "invoice", label: "Facture / devis" },
  { value: "other", label: "Autre" },
];

export const NOTIFICATION_TYPES: Option[] = [
  { value: "rent_due", label: "Loyer à venir" },
  { value: "rent_overdue", label: "Loyer en retard" },
  { value: "lease_expiring", label: "Bail" },
  { value: "maintenance_update", label: "Maintenance" },
  { value: "subscription_expiring", label: "Abonnement" },
  { value: "system", label: "Information" },
];
