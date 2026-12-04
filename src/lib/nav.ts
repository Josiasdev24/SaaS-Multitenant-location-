/**
 * Menu du propriétaire. Chaque écran ajouté dans une phase suivante s'ajoute ici
 * (Phase 4 : tableau de bord, propriétés, logements, locataires, baux ; Phase 5 : loyers, charges, dépenses…).
 */
export type NavPath = "/abonnement" | "/parametres";

export type NavItem = {
  label: string;
  to: NavPath;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Abonnement", to: "/abonnement" },
  { label: "Paramètres", to: "/parametres" },
];
