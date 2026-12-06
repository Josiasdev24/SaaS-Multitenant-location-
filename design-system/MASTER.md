# Design system — SaaS de gestion locative (propriétaires)

Source de vérité du visuel. Toute couleur, police ou espacement vient de `src/styles.css` (tokens) et `src/components/kit.tsx` (composants). Jamais de couleur écrite en dur dans une page.
Direction générée avec la skill UI/UX (recherche « property management real estate landlord SaaS »), puis adaptée : la skill proposait Cinzel (capitales décoratives, esprit luxe) et du verre dépoli ; écartés pour un outil de travail quotidien chargé en chiffres.

## 1. Audit — ce qui n'allait pas (héritage de l'ancien SaaS scolaire)
| Constat | Où |
|---|---|
| Charte bleu / rouge / bleu ciel « établissement » | `styles.css` (`--brand-*`), menu, en-têtes |
| Serif éditorial (Newsreader) + Space Grotesk : ton « annuaire scolaire » | `__root.tsx`, ~40 usages de `font-serif` |
| Trait rouge sous chaque titre, bande rouge en haut du menu, filet rouge sous l'en-tête | `styles.css`, `app-shell.tsx` |
| En-têtes de tableau en bandeau bleu plein | `styles.css` |
| KPI : liseré alterné bleu / ciel / rouge sans signification | `styles.css` |
| Menu bleu saturé, 13 liens à plat, aucune icône, aucun regroupement | `app-shell.tsx`, `nav.ts` |
| Tableau de bord = 10 chiffres identiques + 2 listes : aucune hiérarchie, aucun visuel (occupation, encaissement) | `_authenticated/index.tsx` |
| États vides = une phrase grise ; chargement = « Chargement… » | `kit.tsx` |
| Page de connexion : panneau bleu uni, citation en italique | `auth.tsx` |

Le vocabulaire (propriétés, locataires, baux, loyers) est déjà immobilier : seul le visuel est à refaire.

## 2. Architecture visuelle
- **Menu latéral clair**, regroupé : *Tableau de bord* · **Patrimoine** (Propriétés, Locataires, Baux) · **Finances** (Loyers, Paiements, Charges, Dépenses, Rapports) · **Gestion** (Maintenance, Documents) · en bas : Abonnement (état + jours restants), Paramètres, profil.
- **En-tête** léger : menu mobile, cloche, impression.
- **Tableau de bord** : bonjour + date → bandeau « encaissement du mois » (barre de progression, impayés en alerte) + anneau d'occupation → tuiles à icônes → échéances et derniers paiements avec avatars → liste de démarrage (propriétaire sans bien).
- **Listes** : carte arrondie, en-tête de tableau discret, survol, pastilles de statut, états vides illustrés avec action.
- **Connexion / inscription** : écran partagé, panneau de marque avec illustration d'immeuble (SVG original) et 3 promesses ; formulaire épuré.

## 3. Tokens
Couleurs en OKLCH (valeurs hex approximatives pour référence).

| Rôle | Token | Valeur | Usage |
|---|---|---|---|
| Fond | `--background` | oklch(0.985 0.004 100) ≈ #FAFAF8 | Fond d'application (blanc chaud) |
| Surface | `--card` | blanc | Cartes, tableaux |
| Encre | `--foreground` | oklch(0.235 0.02 190) ≈ #17302E | Texte (vert très sombre, jamais noir pur) |
| Principal | `--primary` | oklch(0.47 0.09 180) ≈ #0F6B63 | Boutons, liens, élément actif (contraste 6,5:1 sur blanc) |
| Principal doux | `--secondary` / `--accent` | oklch(0.955 0.03 180) | Fond d'élément actif, survols |
| Chaleur | `--highlight` | oklch(0.68 0.15 55) ≈ #E08A3C | Un seul accent chaud : repères, pastilles d'attention |
| Texte secondaire | `--muted-foreground` | oklch(0.46 0.015 190) | ≥ 4,5:1 |
| Texte discret | `--faint` | oklch(0.55 0.015 190) | légendes (≥ 4,5:1) |
| Bordure | `--border` | oklch(0.91 0.008 100) | Filets |
| Payé / OK | `--ok` | oklch(0.52 0.13 150) | Statut payé, occupé |
| Partiel / attention | `--partial` | oklch(0.5 0.12 65) | Partiel, à renouveler |
| Retard / danger | `--late`, `--destructive` | oklch(0.52 0.19 20) | Impayé, suppression |
| Information | `--info` | oklch(0.52 0.12 240) | Neutre informatif |

Règle : une couleur de statut ne porte jamais seule le sens (toujours un libellé ou une icône).

## 4. Typographie
Une seule famille : **Plus Jakarta Sans** (400, 500, 600, 700, 800).
- Titre de page 28/34 px, 700, interlettrage −0,02 em. Titre de section 15 px, 600.
- Corps 14 px, interligne 1,5. Légendes 12 px. Jamais sous 12 px.
- Chiffres : `font-variant-numeric: tabular-nums` partout où des montants s'alignent (classe `.num`).

## 5. Espacement, formes, profondeur
- Échelle 4 px (4, 8, 12, 16, 24, 32, 48). Cartes : padding 20–24 px. Écart entre blocs : 24 px.
- Rayons : 8 px (champs, boutons), 14 px (cartes), pleine rondeur (pastilles, avatars).
- Ombres : `--shadow-card` (0 1px 2px + 0 8px 24px −16px, très douce), aucune ombre colorée.
- Cibles tactiles ≥ 40 px de haut ; bouton principal 40 px.

## 6. Composants (`kit.tsx`)
`PageHeader`, `Section`, `Panel`, `Kpi` (icône + ton), `KpiGrid`, `ProgressBar`, `Donut`, `Tag` (point + libellé), `TableWrap/Th/Td`, `EmptyRow` / `EmptyState` (icône + action), `LoadingBlock` (squelettes), `ErrorBlock`, `Avatar` (initiales), `INPUT_CLASS`, `BUTTON_CLASS`, `BUTTON_OUTLINE_CLASS`, `BUTTON_GHOST_CLASS`.

## 7. Mouvement
Subtil : apparition 300 ms (`rise`), survols 150 ms, barres de progression 600 ms. Tout est coupé sous `prefers-reduced-motion`. On n'anime jamais largeur / hauteur d'un conteneur de contenu.

## 8. Accessibilité
Contraste ≥ 4,5:1 (texte), 3:1 (composants). Anneau de focus visible 2 px sur tout élément interactif. Icônes décoratives en `aria-hidden`, boutons icône avec `aria-label`. Navigation au clavier complète. Mise en page 375 / 768 / 1024 / 1440 px sans défilement horizontal de la page (les tableaux défilent dans leur carte).

## 9. Impression
Les quittances et rapports gardent leur mise en page imprimable : fonds sans couleur, texte noir (voir bloc `@media print` de `styles.css`). Ne pas y toucher sans tester l'aperçu d'impression.

## 10. Hors périmètre de cette refonte
Mode sombre (tokens prêts à être doublés), photos des biens dans les listes, graphiques interactifs.
