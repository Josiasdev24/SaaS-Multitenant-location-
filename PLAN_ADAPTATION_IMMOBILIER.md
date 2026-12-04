# Plan d'adaptation : SaaS scolaire vers SaaS immobilier (Phase 1)

Base de départ : le dépôt `SaaS-Multitenant--main` (gestion scolaire).
Cible : le prompt maître immobilier, sans rôle gérant (le propriétaire gère tout).
Nouveau dépôt GitHub et nouveau projet Supabase, séparés de l'école.

## 1. Ce que le code scolaire fait déjà (inspecté)

- Stack : TanStack Start + React 19, Tailwind 4, shadcn/ui, Supabase (supabase-js), react-query, zod.
- Isolation : `school_id` sur chaque table, RLS partout, clés composites `(school_id, id)` pour qu'une ligne ne puisse pas pointer vers une autre école, déclencheur qui interdit de changer `school_id`.
- Fonctions d'identité en `SECURITY DEFINER` avec `search_path` vide (`my_schools`, `role_in`, `is_super_admin`), donc pas de RLS récursive.
- École active transmise par en-tête (`x-school-id` / `x-client-info`) : une école non autorisée donne un résultat vide, jamais un accès.
- Super-admin : table `super_admins` sans politique RLS, fonctions `admin_*`, aucun accès aux données métier (conforme au prompt immobilier).
- Stockage : buckets avec chemins `<school_id>/...` et politiques par dossier.
- Journal d'audit par déclencheur, sauvegarde Excel, reçus imprimables, tests d'isolation (`supabase/tests/isolation.sql`, 109 vérifications annoncées par son README).

## 2. Correspondance des tables

| Scolaire | Immobilier | Action |
|---|---|---|
| schools | organizations | renommer, ajouter owner_id, statut |
| school_members | organization_members | renommer, un seul rôle `owner` |
| profiles, super_admins, audit_log | idem | garder |
| fee_payments | rent_payments | adapter (voir règles 4.2 et 4.3) |
| expenses | expenses | adapter (property_id, unit_id) |
| students, parents, student_parents | tenants | remplacer |
| classes, education_levels | properties, units | remplacer |
| school_fees, student_fees | rent_invoices | remplacer |
| (rien) | leases, lease_documents, charges, receipts | créer |
| (rien) | maintenance_requests, maintenance_expenses | créer |
| (rien) | notifications, documents, property_images | créer |
| (rien) | subscriptions, subscription_payments | créer (absent du scolaire) |
| school_cycles, member_cycles | (rien) | supprimer |
| academic_years, terms, subjects, teachers, teacher_subjects, class_subjects, evaluations, grades, bulletin_notes, bulletin_remarks, report_cards, primary_subjects, primary_scores, attendance | (rien) | supprimer |
| fee_adjustments, fee_adjustment_effects, payment_deletions, tontine_deposits, incomes | (rien) | supprimer |

`organization_settings` du prompt : à fusionner dans `organizations.settings` (jsonb) comme le fait déjà `schools.settings`, pour éviter une table de plus. Écart documenté.

## 3. Sécurité : ce qui s'allège sans le rôle gérant

- Deux rôles seulement : `owner` (dans `organization_members`) et super-admin (table à part).
- Suppression de : `cycle_scope_ok`, `sees_class`, `sees_student`, `teaches_*`, `finance_editor/viewer`, `can_enroll`, `manage_structure`, `students_guard`, `primary_ok`, etc.
- Toute politique devient : `organization_id in (select my_organizations()) and is_owner(organization_id)`.
- La table `organization_members` est gardée, pour pouvoir ajouter plus tard un rôle sans refaire le schéma.

## 4. Changements qui ne sont pas un simple renommage

### 4.1 Inscription autonome
Le scolaire désactive les inscriptions (les comptes sont créés par le super-admin). Pour l'immobilier, un propriétaire s'inscrit seul. À faire :
- activer l'inscription dans Supabase ;
- fonction `create_organization(name, ...)` appelable par un compte connecté : crée l'organisation, le membre `owner` et l'abonnement `pending` ;
- le déclencheur `handle_new_user` reste inchangé (il ne donne aucun accès).

### 4.2 Abonnement (module nouveau)
- Tables `subscriptions` et `subscription_payments`, statuts : pending, active, expired, suspended.
- Fonctions : `subscription_state(org)`, `submit_subscription_payment(...)` (le propriétaire déclare son paiement Mobile Money), `admin_verify_payment(...)`, `admin_suspend/reactivate(...)`.
- Application dans la base, pas seulement dans l'écran : après expiration (et fin de la période de grâce), les écritures sont refusées par les politiques RLS ; la lecture et l'export restent possibles. Aucune donnée n'est supprimée.
- Pas de passerelle de paiement inventée : vérification manuelle, branchement Mobile Money plus tard.

### 4.3 Paiements de loyer non modifiables
Dans le scolaire, le fondateur peut supprimer un paiement (avec trace). Pour l'immobilier, le prompt exige un historique immuable :
- aucune politique UPDATE/DELETE sur `rent_payments` ;
- une erreur se corrige par annulation (ligne d'annulation avec motif), jamais par suppression ;
- `amount_paid` et le statut de la facture sont mis à jour par un déclencheur dans la base, pas par le navigateur ;
- un paiement ne peut pas dépasser le solde restant de la facture.

### 4.4 Numéro de reçu
Dans le scolaire, le prochain numéro est calculé côté navigateur (le plus grand + 1, dans `src/lib/receipts.ts`). Deux enregistrements simultanés peuvent viser le même numéro. Pour l'immobilier : compteur par organisation dans la base, verrouillé à la génération du reçu (unicité déjà garantie par index).

### 4.5 Baux sans chevauchement
Contrainte d'exclusion PostgreSQL (extension `btree_gist`) : un même logement ne peut avoir deux baux actifs dont les périodes se recouvrent. Test explicite dans la suite d'isolation.

### 4.6 Factures et retards
- Génération mensuelle par fonction SQL `generate_rent_invoices(lease, période)` (unique par bail et période).
- Statut en retard calculé à la lecture au départ ; notifications (échéances, retards, baux qui expirent, abonnement) par tâche planifiée `pg_cron` dans une phase ultérieure.

### 4.7 Stockage
Buckets `org-logos`, `property-images`, `documents` (privé), chemins `<organization_id>/...`, mêmes politiques par dossier que le scolaire. Le super-admin n'obtient pas d'accès aux documents privés.

## 5. Côté application (front)

Garder tel quel ou presque : `components/ui/*`, `app-shell`, `kit`, `print-*`, `global-search`, `photo-field`, `change-password-button`, `backup`, `session`, `active-school` (renommé), `auth`, `plateforme` (super-admin, étendu aux abonnements), intégration Supabase.

Supprimer : routes `eleves`, `classes`, `enseignants`, `matieres`, `notes`, `bulletins`, `primaire`, `absences`, `tontine`, `ajustements`, `parents`, et leurs composants et fichiers `lib` associés (bulletin, fiche, primaire, families, etc.).

Créer : tableau de bord, propriétés, logements, locataires, baux, loyers (factures et paiements), charges, dépenses, maintenance, documents, notifications, rapports, abonnement, inscription et création d'organisation. Réutiliser le patron de `ecolage.index.tsx` (854 lignes) pour les loyers, et le reçu `ecolage.recu.$paymentId.tsx` pour les reçus de loyer.

## 6. Risques et points à corriger dès le départ

1. Déploiement : `vite.config.ts` passe par `@lovable.dev/vite-tanstack-config`, dont la cible de build par défaut est Cloudflare. Tu déploies sur Vercel, donc la cible doit être vérifiée et réglée au premier déploiement. Je ne peux pas le tester ici.
2. Script de build : `"build": "tsc --noEmit -p . ; vite build"` continue même si TypeScript trouve des erreurs. À remplacer par `&&`.
3. Types Supabase : `src/integrations/supabase/types.ts` est généré, à régénérer après les nouvelles migrations. `ledger.ts` contourne déjà les types faute de régénération : à éviter.
4. Dépendance `xlsx` 0.18.5 (sauvegarde et import) : version ancienne de SheetJS avec des failles connues ; à mettre à jour ou remplacer.
5. Je ne peux ni installer les paquets ni lancer le build dans mon espace de travail (réseau bloqué) : le build et les tests se feront chez toi ou sur Vercel, et tu me renverras les erreurs.

## 7. Ordre de travail (reprend les 8 phases du prompt)

1. Plan (ce document), puis nouveau dépôt : copie du code, nettoyage des modules scolaires.
2. Base de données : migrations noyau, immobilier, abonnement, RLS, stockage ; tests d'isolation adaptés.
3. Inscription, connexion, création d'organisation, abonnement `pending`.
4. Propriétés, logements, locataires, baux.
5. Factures, paiements, reçus, charges, dépenses.
6. Maintenance, documents, notifications, rapports.
7. Super-admin : organisations, vérification des paiements, suspension.
8. Assurance qualité : tests RLS entre deux organisations, build de production, déploiement.

Fichiers de suivi à créer dans le nouveau dépôt : `CLAUDE.md`, `PROJECT_STATUS.md`, `TASKS.md`, `README.md`.

## 8. Décisions à confirmer avant la Phase 2

1. Après expiration de l'abonnement : lecture seule (recommandé) ou accès bloqué ?
2. Durée de la période de grâce (proposition : 7 jours).
3. Un propriétaire peut-il avoir plusieurs organisations, ou une seule (plus simple) ?
4. Inscription libre pour tout le monde, ou sur invitation du super-admin au début ?
