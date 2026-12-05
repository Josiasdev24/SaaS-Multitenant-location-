# SaaS immobilier — gestion locative multi-propriétaires

Application web pour propriétaires : propriétés, logements, locataires, baux, loyers, charges, dépenses,
maintenance, documents, rapports. Un seul code, une seule base Supabase, un espace privé par propriétaire.
Abonnement : 10 000 FCFA par mois, vérification manuelle des paiements (Mobile Money à brancher plus tard).

Le code part du SaaS scolaire (même noyau multi-organisations, même sécurité par RLS), adapté à l'immobilier.

## État
Voir `PROJECT_STATUS.md` (ce qui est fait, ce qui reste) et `TASKS.md` (prochaines tâches).
**Base de données : terminée et testée (190 vérifications). Écrans des Phases 3 à 7 : écrits, mais jamais compilés (pas de réseau là où ils ont été écrits). Premier geste : `bun install && bun run build`.**

## Organisation du dépôt
- `supabase/migrations/` : schéma, sécurité (RLS), logique financière, abonnement, administration. À appliquer dans l'ordre.
- `supabase/tests/` : simulation de Supabase pour tests locaux (`00_supabase_stub.sql`), tests d'isolation (`isolation.sql`), lanceur (`run_local.sh`).
- `supabase/bootstrap/` : création du premier super-administrateur.
- `src/` : application TanStack Start + React.
- `docs/QA.md` : scénario de recette à dérouler après le premier build.
- `vercel.json` : commandes de build pour Vercel.
- `.env.example` : variables à définir dans Vercel (jamais de clé secrète dans le dépôt).

## Mise en route (nouveau projet Supabase VIDE, dédié à l'immobilier)
Voir `supabase/README.md`.

## Déploiement (ordre à suivre)
1. **Supabase** : créer un projet dédié, appliquer les migrations dans l'ordre (`supabase db push` ou SQL Editor), puis créer votre compte sur l'app et exécuter `supabase/bootstrap/first_super_admin.sql` avec votre e-mail. Dans Authentication, régler l'URL du site et les URL de redirection sur le domaine Vercel, décider si la confirmation par e-mail est exigée.
2. **Types** : `supabase gen types typescript --project-id <id> > src/integrations/supabase/types.ts` (le fichier actuel vient de la base locale de test), puis `bun run build`.
3. **Vercel** : importer le dépôt ; variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_PAYMENT_INSTRUCTIONS` (numéro Mobile Money, etc.) ; `SUPABASE_SERVICE_ROLE_KEY` seulement si une fonction serveur en a besoin (jamais dans le navigateur).
4. **Cible de build** : `build:vercel` demande à Nitro le préréglage Vercel (`NITRO_PRESET=vercel`). Le paquet `@lovable.dev/vite-tanstack-config` utilise Cloudflare par défaut : si le déploiement échoue ou produit une sortie Cloudflare, régler la cible dans `vite.config.ts`.
5. **Facultatif** : activer l'extension `pg_cron` (Database > Extensions) avant d'appliquer la migration 0009 pour la tâche quotidienne de notifications.
