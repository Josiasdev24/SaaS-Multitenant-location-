# Base de données immobilière — mode d'emploi

## Appliquer (nouveau projet Supabase VIDE uniquement, jamais celui de l'école)
Dans Supabase > SQL Editor, coller et exécuter dans cet ordre, un fichier à la fois :
1. `migrations/20261203000001_core.sql` : organisations, membres, profils, super-admins, audit, identité
2. `migrations/20261203000002_tables_immobilier.sql` : propriétés, logements, locataires, baux, loyers, charges, dépenses, maintenance, documents, notifications
3. `migrations/20261203000003_subscriptions.sql` : abonnement, création d'organisation
4. `migrations/20261203000004_finance_logic.sql` : paiements, reçus, factures, baux
5. `migrations/20261203000005_rls.sql` : sécurité par ligne
6. `migrations/20261203000006_storage_grants.sql` : fichiers privés, droits
7. `migrations/20261203000007_platform_admin.sql` : administration de la plateforme
8. Créer votre compte (Authentication > Users > Add user), puis `bootstrap/first_super_admin.sql` (avec votre e-mail).

## Réglages Supabase à faire
- Authentication > Providers > Email : **activer** l'inscription (« Allow new users to sign up ») : les propriétaires s'inscrivent seuls.
  La sécurité ne dépend pas de ce réglage : un compte sans organisation n'a accès à aucune donnée.
- Authentication > Providers > Email : activer la confirmation d'e-mail (recommandé).
- Ne jamais copier la clé `service_role` dans le code ni dans le dépôt : uniquement dans les variables d'environnement de Vercel.
- Après les migrations, régénérer `src/integrations/supabase/types.ts` (Supabase CLI : `supabase gen types typescript`).

## Écarts par rapport au prompt maître (documentés)
- `organization_settings` n'est pas une table : les réglages sont dans `organizations.settings` (jsonb).
- `properties.total_units` n'est pas stocké (il se calcule en comptant les logements).
- `units.status` ne contient que available / maintenance / inactive : l'occupation découle des baux (vue `units_view`).
- Ajouts : `receipt_counters` (numéro de reçu par organisation), `charges.category`, `subscription_payments.months_granted / verified_at / rejection_reason`, `subscriptions.grace_days`, `rent_payments.status / cancelled_*`, vues `units_view` et `rent_invoices_view`.
- « En retard » n'est pas un statut stocké : voir `rent_invoices_view.is_overdue`.

## Règles de sécurité clés
- Chaque table a `organization_id` ; la RLS limite chaque compte à son organisation ; liens entre tables en clés composites (une ligne ne peut pas pointer vers une autre organisation) ; `organization_id` ne change jamais.
- Un compte = une organisation = un rôle `owner`. Pas de gérant.
- Super-admin : gère organisations, abonnements et paiements d'abonnement ; ne lit AUCUNE donnée métier ni aucun fichier privé des clients.
- Abonnement : `active` et `grace` (7 jours après l'échéance) = lecture et écriture ; `pending`, `expired`, `suspended` = lecture seule. Imposé par la base (`can_write`), pas par l'écran. Aucune donnée n'est supprimée.
- Suspension totale d'un compte (`admin_set_organization_status`) : accès nul, données conservées.
- Paiements de loyer : jamais modifiés ni supprimés ; une erreur s'annule (`cancel_rent_payment`) avec motif, auteur, date.
- Facture : `amount_paid` et statut sont calculés par la base ; un paiement ne peut pas dépasser le solde ; deux paiements simultanés ne peuvent pas dépasser le solde ensemble (verrou).
- Reçus : numérotés par organisation par un compteur verrouillé ; émis automatiquement à chaque paiement.
- Baux : un logement ne peut pas avoir deux baux actifs qui se chevauchent (contrainte d'exclusion PostgreSQL).
- Fichiers : buckets privés `org-logos`, `property-images`, `documents`, chemin `<organization_id>/…`.

## Tests
`tests/isolation.sql` : 173 vérifications (deux organisations, super-admin, anonyme, abonnement, baux, loyers, reçus, stockage).
Sur un PostgreSQL local : `PGHOST=/tmp PGPORT=5544 PGUSER=postgres ./supabase/tests/run_local.sh`
À lancer sur une base de TEST, jamais sur la production. Résultat attendu : 0 échec.
