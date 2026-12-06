import {
  BadgeCheck,
  Building2,
  ChartColumn,
  FileSignature,
  FolderOpen,
  HandCoins,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

/**
 * Menu du propriétaire, regroupé par métier (voir design-system/MASTER.md).
 * Chaque nouvel écran s'ajoute ici.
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
  icon: LucideIcon;
};

export type NavGroup = {
  /** Titre de la section ; null pour les liens placés tout en haut. */
  title: string | null;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    title: null,
    items: [{ label: "Tableau de bord", to: "/", icon: LayoutDashboard }],
  },
  {
    title: "Patrimoine",
    items: [
      { label: "Propriétés", to: "/proprietes", icon: Building2 },
      { label: "Locataires", to: "/locataires", icon: Users },
      { label: "Baux", to: "/baux", icon: FileSignature },
    ],
  },
  {
    title: "Finances",
    items: [
      { label: "Loyers", to: "/loyers", icon: Receipt },
      { label: "Paiements", to: "/paiements", icon: Wallet },
      { label: "Charges", to: "/charges", icon: Zap },
      { label: "Dépenses", to: "/depenses", icon: HandCoins },
      { label: "Rapports", to: "/rapports", icon: ChartColumn },
    ],
  },
  {
    title: "Gestion",
    items: [
      { label: "Maintenance", to: "/maintenance", icon: Wrench },
      { label: "Documents", to: "/documents", icon: FolderOpen },
    ],
  },
];

/** Liens placés en bas du menu. */
export const NAV_FOOTER: NavItem[] = [
  { label: "Abonnement", to: "/abonnement", icon: BadgeCheck },
  { label: "Paramètres", to: "/parametres", icon: Settings },
];

/** Liste à plat (utile pour retrouver le titre d'une page). */
export const NAV_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), ...NAV_FOOTER];
