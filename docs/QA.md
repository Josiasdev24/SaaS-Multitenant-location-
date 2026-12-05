# Recette manuelle (à faire après `bun run build`, sur un projet Supabase de TEST)

Deux navigateurs (ou un navigateur normal + une fenêtre privée) : **Propriétaire A** et **Propriétaire B**, plus votre compte **super-admin**.

## 1. Inscription et abonnement
- [ ] A crée un compte, arrive sur « Créer mon espace », crée l'espace, atterrit sur Abonnement (état « En attente de paiement »).
- [ ] A voit le bandeau de lecture seule ; les boutons d'ajout sont désactivés partout.
- [ ] A déclare un paiement (référence obligatoire). Il apparaît « En attente de vérification ».
- [ ] Le super-admin l'ouvre dans « Espace plateforme », le valide ; A voit « Actif » et peut écrire.
- [ ] Un 2e paiement refusé sans motif est impossible ; avec motif, A voit le motif.

## 2. Cœur
- [ ] A crée une propriété, 2 logements (loyers différents), 2 locataires, un bail par logement.
- [ ] Un 2e bail actif sur le même logement et la même période est refusé avec un message clair.
- [ ] Supprimer une propriété ayant des logements est refusé (message : archiver à la place).
- [ ] Ajouter 2 photos à la propriété, définir la principale, en supprimer une.
- [ ] Le tableau de bord affiche des chiffres cohérents (occupation, locataires).

## 3. Loyers
- [ ] « Générer les factures du mois » crée une facture par bail ; relancer ne crée rien de plus.
- [ ] Encaisser un paiement partiel : facture « Partielle », solde correct. Encaisser plus que le solde : refusé.
- [ ] Le reçu s'imprime (aperçu avant impression : seul le reçu apparaît, avec l'en-tête de l'espace).
- [ ] Annuler le paiement avec motif : facture de nouveau impayée, reçu marqué « annulé », le paiement reste visible.
- [ ] Charges et dépenses : ajout, modification, suppression ; la dépense du mois apparaît au tableau de bord.

## 4. Opérations
- [ ] Maintenance : créer, démarrer, ajouter un coût, résoudre.
- [ ] Documents : ajouter un PDF et une image, les ouvrir ; un fichier > 10 Mo ou d'un autre format est refusé.
- [ ] La cloche affiche les loyers en retard ; « Tout marquer comme lu » la vide ; rouvrir l'app ne recrée rien.
- [ ] Rapports : période du mois, totaux cohérents avec Loyers/Dépenses ; export CSV ouvert dans Excel ; impression.

## 5. Isolation (le plus important)
- [ ] B crée son espace et paie. B ne voit **aucune** donnée de A (listes vides).
- [ ] B ouvre l'adresse d'une fiche de A (`/proprietes/<id de A>`) : « Propriété introuvable ».
- [ ] B ouvre le lien d'un reçu de A (`/recu/<id>`) : « Reçu introuvable ».
- [ ] Le super-admin ne voit dans l'espace plateforme que comptes, abonnements et paiements d'abonnement, jamais de biens/locataires/loyers.
- [ ] Le super-admin suspend l'abonnement de A : A passe en lecture seule. Il bloque le compte : A ne peut plus entrer.

## 6. Technique
- [ ] `bun run build` passe sans erreur TypeScript.
- [ ] Mobile (largeur 375 px) : menu, tableaux défilants, formulaires utilisables.
- [ ] Console du navigateur sans erreur rouge pendant le parcours.
- [ ] `PGHOST=… ./supabase/tests/run_local.sh` : 0 échec.
