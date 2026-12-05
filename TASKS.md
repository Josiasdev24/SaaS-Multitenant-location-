# TASKS — SaaS immobilier

## Phase 1 — Inspection et plan : FAIT
## Phase 2 — Base de données : FAIT (173/173 tests)

## Phase 3 — Authentification, inscription, abonnement : ÉCRITE, build à valider
- [x] Nettoyage de `src/` (références scolaires supprimées), rôles / navigation / session / abonnement.
- [x] Inscription, connexion, mot de passe oublié, création d'organisation, écran Abonnement, bandeau lecture seule, paramètres.
- [x] Espace plateforme minimal (vérification des paiements, suspension) — anticipe la Phase 7.
- [x] Types générés depuis la base locale.
- [ ] **`bun install && bun run build` à lancer avec le réseau et à faire passer (non exécuté dans l'environnement de travail).**
- [ ] Régénérer `types.ts` depuis le vrai projet Supabase ; tester l'inscription de bout en bout.
- [ ] Logo de l'organisation (téléversement).

## Phase 4 — Cœur : ÉCRITE, build à valider
- [x] Fonction SQL du tableau de bord + tests.
- [x] Propriétés (CRUD, photos multiples, archivage, suppression avec garde-fous), logements, locataires, baux.
- [ ] `bun run build` (non exécuté faute de réseau) et test sur un vrai projet Supabase.
- [ ] Documents du bail, photos par logement.

## Phase 5 — Finances : ÉCRITE, build à valider
- [x] Factures (génération mensuelle), paiements partiels et complets, annulation, reçus imprimables.
- [x] Charges, dépenses.
- [ ] `bun run build` et test sur un vrai projet Supabase.

## Phase 6 — Opérations : ÉCRITE, build à valider
- [x] Maintenance (demandes et coûts), documents privés, notifications (base + cloche), rapports (écran, CSV, impression).
- [ ] Activer `pg_cron` sur le projet Supabase pour la tâche quotidienne (facultatif : l'app rafraîchit déjà à l'ouverture).
- [ ] `bun run build` et test sur un vrai projet Supabase.

## Phase 7 — Administration plateforme : ÉCRITE, build à valider
- [x] Tableau de bord super-admin, vérification des paiements, historique, organisations, suspension, activité.
- [ ] `bun run build` et test sur un vrai projet Supabase.

## Phase 8 — Qualité
- [x] Contrôle statique : tous les imports et exports du code applicatif se résolvent ; props des composants vérifiées.
- [x] Configuration Vercel (`vercel.json`, script `build:vercel`) — non éprouvée.
- [x] Scénario de recette manuel : `docs/QA.md`.
- [ ] `bun install && bun run build` ; corriger les erreurs TypeScript.
- [ ] Recette `docs/QA.md` sur un projet Supabase de test ; régénérer `types.ts` depuis ce projet.
- [ ] Déploiement Vercel (cible Nitro à confirmer), puis test en production avec deux comptes.
- [x] Dépendance `xlsx` retirée (inutilisée, faille connue) ; `bun.lock` se mettra à jour au premier `bun install`.
- [ ] Limitation de débit sur l'inscription (réglages Supabase Auth).
