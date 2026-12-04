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
