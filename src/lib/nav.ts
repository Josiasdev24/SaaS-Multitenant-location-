/**
 * Menu du propriétaire. Chaque écran ajouté dans une phase suivante s'ajoute ici
 * (Phase 5 : loyers, charges, dépenses ; Phase 6 : maintenance, documents, rapports).
 */
export type NavPath = "/" | "/proprietes" | "/locataires" | "/baux" | "/abonnement" | "/parametres";

export type NavItem = {
  label: string;
  to: NavPath;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Tableau de bord", to: "/" },
  { label: "Propriétés", to: "/proprietes" },
  { label: "Locataires", to: "/locataires" },
  { label: "Baux", to: "/baux" },
  { label: "Abonnement", to: "/abonnement" },
  { label: "Paramètres", to: "/parametres" },
];
