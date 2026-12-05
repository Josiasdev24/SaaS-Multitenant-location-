/**
 * Menu du propriétaire. Chaque écran ajouté dans une phase suivante s'ajoute ici
 * (Phase 6 : maintenance, documents, rapports).
 */
export type NavPath =
  | "/"
  | "/proprietes"
  | "/locataires"
  | "/baux"
  | "/loyers"
  | "/paiements"
  | "/charges"
  | "/depenses"
  | "/maintenance"
  | "/documents"
  | "/rapports"
  | "/abonnement"
  | "/parametres";

export type NavItem = {
  label: string;
  to: NavPath;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Tableau de bord", to: "/" },
  { label: "Propriétés", to: "/proprietes" },
  { label: "Locataires", to: "/locataires" },
  { label: "Baux", to: "/baux" },
  { label: "Loyers", to: "/loyers" },
  { label: "Paiements", to: "/paiements" },
  { label: "Charges", to: "/charges" },
  { label: "Dépenses", to: "/depenses" },
  { label: "Maintenance", to: "/maintenance" },
  { label: "Documents", to: "/documents" },
  { label: "Rapports", to: "/rapports" },
  { label: "Abonnement", to: "/abonnement" },
  { label: "Paramètres", to: "/parametres" },
];
