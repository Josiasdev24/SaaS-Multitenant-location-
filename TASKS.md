# TASKS — SaaS immobilier

## Phase 1 — Inspection et plan : FAIT
## Phase 2 — Base de données : FAIT (173/173 tests)

## Phase 3 — Authentification, inscription, abonnement (PROCHAINE)
- [ ] Nettoyer `src/` : supprimer les références aux modules scolaires restants (`nav.ts`, `roles.ts`, `session.ts`, `active-school.ts`, `app-settings.ts`, `app-shell.tsx`, `routes/_authenticated/*` restants, `backup.ts`, `platform.functions.ts`, `routeTree.gen.ts`).
- [ ] Rôles et navigation simplifiés (propriétaire, super-admin).
- [ ] Session : `my_organizations`, organisation et abonnement de l'utilisateur (`my_subscription`).
- [ ] Écran d'inscription (e-mail, mot de passe), connexion, mot de passe oublié.
- [ ] Création d'organisation (`create_organization`) juste après l'inscription.
- [ ] Écran « Abonnement » : état, date d'expiration, déclaration d'un paiement (`submit_subscription_payment`), historique.
- [ ] Bandeau « lecture seule » quand l'abonnement est pending / expired / suspended.
- [ ] Régénérer `types.ts` depuis le nouveau projet Supabase.
- [ ] Faire passer `bun run build`.

## Phase 4 — Cœur : tableau de bord, propriétés, logements, locataires, baux
- [ ] Fonction SQL du tableau de bord (propriétés, logements, occupés, vacants, locataires, loyer attendu, encaissé, impayés, dépenses, transactions récentes, échéances, maintenance).
- [ ] Propriétés (CRUD, photos multiples, suppression avec garde-fous), logements, locataires, baux.

## Phase 5 — Finances
- [ ] Factures (génération mensuelle), paiements partiels et complets, annulation, reçus imprimables.
- [ ] Charges, dépenses.

## Phase 6 — Opérations
- [ ] Maintenance, documents (fichiers privés), notifications (`pg_cron`), rapports.

## Phase 7 — Administration plateforme
- [ ] Tableau de bord super-admin, vérification des paiements, organisations, suspension.

## Phase 8 — Qualité
- [ ] Tests RLS sur un vrai projet Supabase de test, responsive, gestion d'erreurs, build de production, déploiement Vercel (cible de build à régler).
