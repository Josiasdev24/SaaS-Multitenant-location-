# SaaS immobilier — gestion locative multi-propriétaires

Application web pour propriétaires : propriétés, logements, locataires, baux, loyers, charges, dépenses,
maintenance, documents, rapports. Un seul code, une seule base Supabase, un espace privé par propriétaire.
Abonnement : 10 000 FCFA par mois, vérification manuelle des paiements (Mobile Money à brancher plus tard).

Le code part du SaaS scolaire (même noyau multi-organisations, même sécurité par RLS), adapté à l'immobilier.

## État
Voir `PROJECT_STATUS.md` (ce qui est fait, ce qui reste) et `TASKS.md` (prochaines tâches).
**Base de données : terminée et testée (Phase 2). Application (écrans) : à adapter (Phases 3 à 7).**

## Organisation du dépôt
- `supabase/migrations/` : schéma, sécurité (RLS), logique financière, abonnement, administration. À appliquer dans l'ordre.
- `supabase/tests/` : simulation de Supabase pour tests locaux (`00_supabase_stub.sql`), tests d'isolation (`isolation.sql`), lanceur (`run_local.sh`).
- `supabase/bootstrap/` : création du premier super-administrateur.
- `src/` : application TanStack Start + React (en cours d'adaptation, voir `PROJECT_STATUS.md`).
- `.env.example` : variables à définir dans Vercel (jamais de clé secrète dans le dépôt).

## Mise en route (nouveau projet Supabase VIDE, dédié à l'immobilier)
Voir `supabase/README.md`.
