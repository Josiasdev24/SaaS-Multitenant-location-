# CLAUDE.md — règles du projet SaaS immobilier

Produit commercial, pas un prototype. Langue de l'application : français. Devise par défaut : FCFA.
Le propriétaire gère tout lui-même (pas de gérant). Un compte = une organisation.

## Méthode
- Travailler par phases (voir TASKS.md), tester chaque phase avant la suivante.
- Mettre à jour PROJECT_STATUS.md après chaque étape importante (fait, reste, base de données, bugs connus, sécurité, déploiement, prochaine tâche).
- Ne jamais déclarer terminé ce qui ne l'est pas. Ne jamais avaler une erreur de base de données.
- Pas de fausses données de production, pas de statistiques écrites en dur, pas de bouton qui ne fait rien.

## Sécurité (non négociable)
- L'isolation est imposée par la base (RLS), jamais seulement par l'écran.
- Toute nouvelle table : `organization_id`, clés composites `(organization_id, id)`, RLS activée, politiques lecture / écriture (écriture via `can_write`), index, test dans `supabase/tests/isolation.sql`.
- Fonctions SQL : `security definer` + `set search_path = ''` + noms qualifiés ; revérifier l'appelant dans la fonction. Fonctions internes : retirer l'exécution à `authenticated` (voir fin de la migration 0007).
- Le super-admin ne lit jamais les données métier ni les fichiers privés des clients.
- Clé `service_role` : uniquement côté serveur (variables Vercel). Jamais dans le navigateur ni dans le dépôt.
- Paiements de loyer : jamais de UPDATE ni de DELETE ; annulation tracée uniquement.

## Base de données
- Les migrations sont numérotées ; ne jamais modifier une migration déjà appliquée sur un projet : en ajouter une nouvelle.
- Après chaque migration : relancer `supabase/tests/run_local.sh` (0 échec attendu), puis régénérer `src/integrations/supabase/types.ts`.
- Un test d'isolation ne doit pas lire l'état de la base dans la même instruction `SELECT` que l'action testée (le résultat serait lu avant l'action) : séparer en deux vérifications.

## Application
- Pile : TanStack Start, React 19, Tailwind 4, shadcn/ui, Supabase, react-query, zod. Ne pas ajouter de dépendance sans raison.
- Réutiliser `components/ui/*`, `app-shell`, `kit`, `print-*`. Un écran = une route dans `src/routes/_authenticated/`.
- Build : `bun run build` doit passer (les erreurs TypeScript bloquent).
