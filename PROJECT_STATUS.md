# PROJECT_STATUS — SaaS immobilier

Dernière mise à jour : 2026-12-04 — fin de la Phase 2 (base de données).

## Décisions prises
- Départ du code scolaire, adapté. Nouveau dépôt GitHub et nouveau projet Supabase (compte Supabase séparé).
- Pas de gérant : un seul rôle `owner`, un compte = une organisation.
- Abonnement expiré : lecture seule. Période de grâce : 7 jours (lecture + écriture). Inscription libre (le compte reste en lecture seule tant que le premier paiement n'est pas vérifié).
- Suspension plateforme : deux niveaux (abonnement suspendu = lecture seule ; compte suspendu = accès nul). Données jamais supprimées.

## Terminé
- Phase 1 : inspection du dépôt scolaire et plan (`PLAN_ADAPTATION_IMMOBILIER.md` remis à part).
- Phase 2 : base de données complète, 7 migrations, appliquées sans erreur sur PostgreSQL 16 local (simulation de Supabase).
  - 23 tables (dont `receipt_counters`), 2 vues, 39 fonctions, 62 politiques RLS, 3 buckets privés.
  - RLS activée sur les 23 tables ; lecture toujours permise au propriétaire, écriture selon l'abonnement.
  - Abonnement, création d'organisation (inscription autonome), déclaration et vérification des paiements d'abonnement, suspension.
  - Loyers : factures générées par la base, paiements non modifiables avec annulation tracée, reçus numérotés sans doublon, baux sans chevauchement.
  - Administration plateforme : liste des organisations, paiements à vérifier, statistiques, inscriptions et activité récentes.
- Tests : `supabase/tests/isolation.sql`, 173 vérifications, 0 échec. Contrôle de robustesse : 4 sabotages volontaires (lecture ouverte, abonnement ignoré, historique modifiable, baux qui se chevauchent) sont tous détectés.
- Nettoyage : routes, composants et libs scolaires supprimés ; identifiants du projet scolaire retirés (config, .env.example, bootstrap) ; script de build corrigé (`&&`).

## En attente
- Application (écrans) : pas encore adaptée. **Le projet ne compile pas encore** : il reste des références aux modules scolaires dans `src/` (voir TASKS.md, Phase 3).
- Génération des types Supabase (`src/integrations/supabase/types.ts` est encore celui de l'école).
- Notifications automatiques (échéances, retards, baux qui expirent, rappels d'abonnement) : tâche planifiée `pg_cron` à écrire (Phase 6). Aujourd'hui, `notifications` est prête mais personne ne la remplit.
- Tableau de bord et rapports : fonctions SQL à écrire (Phases 4 à 6), calculées depuis les vraies données.
- Cible de déploiement : `vite.config.ts` passe par `@lovable.dev/vite-tanstack-config` (cible Cloudflare par défaut) ; à régler pour Vercel au premier déploiement.
- Dépendance `xlsx` 0.18.5 : version ancienne avec des failles connues ; à remplacer ou mettre à jour.
- Avant production : politique de mots de passe Supabase, limitation de débit sur l'inscription, relecture finale de sécurité.

## Base de données — modifications par rapport au prompt
Voir `supabase/README.md` (section « Écarts par rapport au prompt maître »).

## Bugs connus
- Aucun connu dans la base de données. Limite : `generate_rent_invoice` ne calcule pas de prorata pour un premier mois partiel (facture au loyer plein).

## Sécurité
- Testée sur PostgreSQL local avec une simulation de Supabase (rôles, auth.uid(), storage). Pas encore testée sur un vrai projet Supabase : à faire dès qu'il existe (appliquer les migrations puis rejouer les tests sur une base de test).
- Concurrence : verrou sur la facture à chaque paiement et compteur de reçus verrouillé ; non testés en parallèle réel.

## Déploiement
- Rien de déployé. Dépôt GitHub et projet Supabase à créer.

## Prochaine tâche
Phase 3 : authentification et inscription (connexion, inscription, mot de passe oublié, création d'organisation, écran d'abonnement avec déclaration de paiement). Voir TASKS.md.
