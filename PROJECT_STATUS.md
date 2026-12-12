# PROJECT_STATUS — SaaS immobilier

Dernière mise à jour : 2026-12-05 — Phases 1 à 8 écrites. Build + contrôle TypeScript PASSENT sur Vercel (premier déploiement en ligne, projet Supabase de test `immo-test` avec les 10 migrations). La recette manuelle (`docs/QA.md`) n'a PAS encore été faite : aucun écran n'a été essayé dans un navigateur.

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

## Phase 3 — écrite, non vérifiée par un build
Écrans : connexion / inscription / mot de passe oublié (`/auth`), création de l'espace (`/onboarding`), abonnement avec déclaration de paiement et historique (`/abonnement`), paramètres de l'organisation (`/parametres`), espace plateforme minimal (`/plateforme` : paiements à vérifier avec validation ou refus motivé, suspension / réactivation d'abonnement, blocage de compte, statistiques ; c'est un morceau de la Phase 7, nécessaire pour vérifier les paiements). Bandeau de lecture seule selon l'état d'abonnement. `/` redirige vers `/abonnement` (pas de faux tableau de bord).
**Build** : l'environnement de travail n'a pas de réseau (`bun install` impossible). Le build a donc été lancé par Vercel (2026-12-05) : `vite build` OK avec la cible Nitro `vercel`, et la vérification TypeScript a d'abord signalé ~15 erreurs (propriété `requireProperty` absente, `exactOptionalPropertyTypes`, import manquant, chemins de menu), toutes corrigées ; le dernier déploiement est READY. `routeTree.gen.ts` reste écrit à la main (le build passe avec).
Logo de l'organisation : ajouté dans Paramètres (non testé en conditions réelles). Reste : test avec un vrai projet Supabase.

## Phase 4 — écrite, non vérifiée par un build
- Base : migration 0008 `dashboard_summary()` (chiffres réels : propriétés, logements, occupation, locataires, loyers attendus / encaissés du mois, impayés, dépenses, maintenance ouverte, baux finissant sous 60 jours, échéances, derniers paiements) ; 6 tests ajoutés. Total : 179 vérifications, 0 échec.
- Écrans : tableau de bord, propriétés (liste, recherche, ajout), fiche propriété (modifier, archiver, supprimer protégé, logements ajout / modification / suppression protégée, photos multiples avec photo principale), locataires, baux (création avec contrôle de chevauchement par la base, résiliation).
- Les suppressions refusées par la base (liens avec baux, paiements) affichent un message français. Écriture désactivée en lecture seule.
- Non fait : documents du bail, photos par logement (le schéma le permet), pagination côté serveur (client seulement).

## Phase 5 — écrite, non vérifiée par un build
- Loyers : génération des factures du mois (fonction SQL existante), liste par mois ou impayés en retard, totaux, encaissement (partiel ou total, jamais au-delà du solde, imposé par la base), annulation / rétablissement d'une facture sans paiement.
- Paiements : historique, recherche, annulation avec motif obligatoire (aucune modification ni suppression), reçu numéroté imprimable (marqué « annulé » si le paiement l'est).
- Charges et dépenses : liste, ajout, modification, suppression ; rattachement optionnel à une propriété / un logement.
- Aucune migration nouvelle : la base de la Phase 2 couvrait déjà ces règles.
- Non fait : charges refacturées aux locataires, envoi du reçu par message, rapports (Phase 6).

## Phase 6 — écrite, non vérifiée par un build
- Base : migration 0009. `refresh_my_notifications()` (appelée à l'ouverture de l'app : expire les baux terminés de l'organisation de l'appelant et crée les notifications du jour sans doublon : loyer à venir sous 3 jours, loyer en retard, bail finissant sous 30 jours, abonnement bientôt expiré / expiré), `generate_all_notifications()` (tâche quotidienne, inaccessible aux connectés, planifiée à 6 h seulement si l'extension `pg_cron` est activée sur le projet Supabase), `report_financial(du, au)`. 11 tests ajoutés : 190 vérifications, 0 échec.
- Écrans : maintenance (demandes, priorité, statut, coûts par demande), documents (fichiers privés PDF / images 10 Mo max, ouverture par lien temporaire de 2 minutes, suppression du fichier et de la ligne), notifications (cloche avec compteur de non lues), rapports (période d'un an maximum, résultat par propriété, impayés, export CSV pour Excel, impression).
- Non fait : notification de mise à jour de maintenance, facturation automatique des loyers par tâche planifiée (le bouton « Générer les factures du mois » reste manuel), rapport Excel natif (CSV à la place : la bibliothèque `xlsx` a une faille connue).

## Phase 7 — écrite, non vérifiée par un build
- Espace plateforme (`/plateforme`, lien « Espace plateforme » dans le menu pour le super-admin) : statistiques complètes par état d'abonnement, paiements à vérifier (valider / refuser avec motif), historique des paiements vérifiés et refusés, organisations avec recherche, suspension / réactivation d'abonnement et blocage de compte, dernières inscriptions, activité récente des comptes.
- Le super-admin ne voit jamais les données métier : les fonctions `admin_*` ne renvoient que des informations de compte et d'abonnement (testé en Phase 2). Aucune migration nouvelle.
- Non fait : création du premier super-admin depuis l'interface (volontaire : script `supabase/bootstrap/first_super_admin.sql`), prolongation manuelle d'un abonnement sans paiement.

## Phase 8 — partielle
Fait ici : contrôle statique des imports / exports, `vercel.json` et script `build:vercel` (cible Nitro à confirmer au premier déploiement), guide de déploiement dans `README.md`, scénario de recette `docs/QA.md`, dépendance `xlsx` retirée.
Fait : build Vercel OK (cible Nitro confirmée), migrations 0001 à 0010 appliquées sur le projet Supabase de test, variables `VITE_*` posées sur Vercel.
**Reste : recette manuelle sur ce déploiement (`docs/QA.md`, 2 propriétaires + super-admin), premier super-admin (`supabase/bootstrap/first_super_admin.sql`), projet Supabase de production séparé.**

## En attente
- Notifications automatiques (échéances, retards, baux qui expirent, rappels d'abonnement) : tâche planifiée `pg_cron` à écrire (Phase 6). Aujourd'hui, `notifications` est prête mais personne ne la remplit.
- Tableau de bord et rapports : fonctions SQL à écrire (Phases 4 à 6), calculées depuis les vraies données.
- Avant production : politique de mots de passe Supabase, limitation de débit sur l'inscription, relecture finale de sécurité.

## Base de données — modifications par rapport au prompt
Voir `supabase/README.md` (section « Écarts par rapport au prompt maître »).

## Bugs connus
- Aucun connu dans la base de données. Limite : `generate_rent_invoice` ne calcule pas de prorata pour un premier mois partiel (facture au loyer plein).

## Sécurité
- Testée sur PostgreSQL local avec une simulation de Supabase : 190 vérifications, 0 échec (migrations 0001 à 0010). Sur le vrai projet de test : migrations appliquées, 23 tables toutes avec RLS, 62 politiques, 3 buckets privés ; les conseils de sécurité Supabase ne signalent que les fonctions volontairement appelables (chacune revérifie l'appelant). Les tests d'isolation n'ont pas été rejoués sur le vrai projet.
- Concurrence : verrou sur la facture à chaque paiement et compteur de reçus verrouillé ; non testés en parallèle réel.

## Déploiement
- Vercel : projet `immo-saas` (équipe josias15), relié au dépôt GitHub ; chaque push sur `main` redéploie. Variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` posées.
- Supabase : projet de test `immo-test` (`ashiawbcbrkeddvhfjkz`, eu-west-3). Pas encore de projet de production. Le projet scolaire n'a pas été touché.
- À vérifier : protection de déploiement Vercel (accès par connexion Vercel) ; à désactiver pour que de vrais clients puissent ouvrir l'application.

## Prochaine tâche
Recette manuelle (`docs/QA.md`) sur le déploiement de test, création du premier super-admin, puis projet Supabase de production et mise en vente. Voir TASKS.md.

## Refonte UI/UX (2026-12-06)
- Fait : design system (`design-system/MASTER.md`, tokens dans `src/styles.css`), kit partagé (`components/kit.tsx`), menu latéral clair groupé avec icônes et carte d'abonnement (`app-shell.tsx`, `lib/nav.ts`), tableau de bord (taux d'encaissement, anneau d'occupation, alerte impayés, listes avec avatars, parcours de démarrage), page de connexion, onboarding, liste des propriétés (barre d'occupation), bandeau d'abonnement. Build Vercel OK.
- Aucune migration, aucune règle RLS ni logique métier modifiée.
- Reste : balayage visuel des autres pages (elles héritent des tokens et du kit), intégration des références de design du propriétaire, vérification visuelle par le propriétaire (pas de navigateur côté assistant).

### Mise à jour (2026-12-06, soir)
- Fait : écran d'erreur de diagnostic retiré ; liste des propriétés en galerie avec photo de couverture ; fiche propriété refaite (photo, indicateurs, logements en cartes) ; locataires en cartes (Appeler, WhatsApp si numéro international) ; menu mobile et états vides corrigés. Build Vercel OK.
- Reste : baux, loyers, paiements, charges, dépenses, maintenance, documents, rapports en cartes sur mobile ; pages Conditions/Confidentialité ; limitation des tentatives de connexion ; projet Supabase de production ; réglages e-mail Supabase (tableau de bord) ; recette de bout en bout.
- 2026-12-06 : pages publiques `/conditions` et `/confidentialite` (texte général, À FAIRE RELIRE par un juriste avant ouverture commerciale ; la page Abonnement doit afficher le contact pour demandes de suppression) ; blocage de 30 s après 5 échecs de connexion (confort uniquement : la vraie limite reste celle de Supabase Auth, à vérifier/régler dans le tableau de bord). Tous les tableaux deviennent des fiches sur mobile (`.responsive-table`).

## Projet Supabase de production (2026-12-07)
- Projet `immo-prod` : id `wuqtkiuwzmarkwjabrzl`, région eu-west-3, URL https://wuqtkiuwzmarkwjabrzl.supabase.co.
- Migrations 0001 à 0010 appliquées (dans l'ordre, sans modification). Advisor sécurité : aucune alerte bloquante.
  - INFO `receipt_counters` et `super_admins` : RLS activée sans politique = voulu (accès uniquement via fonctions).
  - WARN « fonctions SECURITY DEFINER exécutables par authenticated » : voulu, ce sont les RPC de l'application ; chacune revérifie l'appelant. Les fonctions internes sont déjà retirées à `authenticated`.
- Vercel (projet renommé `loyera`, adresse https://loyera.vercel.app) pointe encore sur le projet de TEST (`ashiawbcbrkeddvhfjkz`) : bascule volontairement différée.
- Reste avant la bascule : dans le tableau de bord Supabase de prod, régler Auth (Site URL, URL de redirection, « Confirm email », SMTP), puis changer VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_PROJECT_ID (cible production seulement), redéployer, créer le compte puis l'inscrire dans `super_admins`.

## Essai gratuit et lancement (2026-12-12)
- Migration 0011 appliquée sur immo-prod (PAS sur immo-test) : table `platform_settings` (RLS, aucune politique), fonctions internes `_billing_enabled` / `_trial_days`, `_sub_state` modifiée, `create_organization` et `admin_verify_subscription_payment` mises à jour.
- Réglages actuels : `billing_enabled = false` -> tout le monde écrit librement (lancement gratuit). `trial_days = 5`.
- Le super-admin propriétaire d'une organisation a toujours l'état « active » (accès complet).
- Pour LANCER la facturation (sur demande du propriétaire du produit) : mettre `billing_enabled = 'true'`, puis donner à chaque organisation n'ayant jamais payé un essai de 5 jours à partir de ce moment (`status='active'`, `starts_at=now()`, `expires_at=now()+5 jours`, `grace_days=0`). Les nouvelles inscriptions reçoivent ensuite l'essai automatiquement.
- À faire : ajouter un test d'isolation pour `platform_settings` (inaccessible à `authenticated`) et régénérer `types.ts`.
