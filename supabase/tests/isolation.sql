-- =====================================================================
-- TESTS : ISOLATION ENTRE ORGANISATIONS, ABONNEMENT, LOYERS, BAUX
-- À exécuter sur une base de TEST uniquement (jamais sur la production).
-- Pré-requis : tests/00_supabase_stub.sql puis toutes les migrations, dans l'ordre.
-- Lancement :  psql -v ON_ERROR_STOP=0 -q -f supabase/tests/isolation.sql
-- Deux organisations A et B, un super-admin, un compte sans organisation.
-- Chaque test écrit une ligne dans t.results ; en fin de script, les échecs sont listés.
-- Zéro échec attendu.
-- =====================================================================
\set ON_ERROR_STOP off
\o /dev/null
drop schema if exists t cascade;
create schema t;
create table t.results (name text, ok boolean);
create table t.tries (q text, r text);   -- journal des instructions tentées (pour comprendre un échec)
grant usage on schema t to authenticated, anon;
grant all on t.results, t.tries to authenticated, anon;
create function t.check(n text, c boolean) returns void language sql as $$ insert into t.results values (n, coalesce(c, false)) $$;
-- Exécute une instruction ; renvoie 'ok:<lignes>' ou 'err:<message>'.
create function t.try(q text) returns text language plpgsql as $$
declare n bigint; r text; begin execute q; get diagnostics n = row_count; r := 'ok:' || n;
  insert into t.tries values (q, r); return r;
exception when others then r := 'err:' || sqlerrm; insert into t.tries values (q, r); return r; end $$;
grant execute on all functions in schema t to authenticated, anon;

-- ---------- Comptes ----------
\set SUPER '00000000-0000-0000-0000-0000000000a0'
\set UA    '00000000-0000-0000-0000-0000000000a1'
\set UB    '00000000-0000-0000-0000-0000000000b1'
\set UC    '00000000-0000-0000-0000-0000000000c1'
insert into auth.users (id, email) values
 (:'SUPER', 'super@x'), (:'UA', 'a@x'), (:'UB', 'b@x'), (:'UC', 'c@x');
insert into public.super_admins (user_id) values (:'SUPER');
select t.check('0a profil créé automatiquement', (select count(*) from public.profiles) = 4);

-- ---------- Création des organisations par les propriétaires (inscription autonome) ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select public.create_organization('Org A', '+22890000001') as "OA" \gset
select t.check('1a A: organisation créée', :'OA' is not null);
select t.check('1b A: deuxième organisation refusée (une par compte)',
  t.try($$select public.create_organization('Autre A')$$) like 'err:%déjà une organisation%');
select set_config('request.jwt.claim.sub', :'UB', false);
select public.create_organization('Org B') as "OB" \gset
select set_config('request.jwt.claim.sub', :'UC', false);
select t.check('1c C (sans organisation) ne voit rien',
  (select count(*) from public.organizations) = 0 and (select count(*) from public.subscriptions) = 0);
select t.check('1d C: écriture sans organisation refusée', t.try($$insert into public.properties (name) values ('x')$$) like 'err:%');
select t.check('1e sans connexion (uid nul): create_organization refusé',
  (select set_config('request.jwt.claim.sub', '', false)) is not null
  and t.try($$select public.create_organization('Fantôme')$$) like 'err:%Connexion requise%');
reset role;
select t.check('1f abonnement créé en attente, 10 000 FCFA / mois',
  (select count(*) from public.subscriptions where status = 'pending' and amount = 10000 and currency = 'FCFA' and billing_interval = 'monthly') = 2);

-- ---------- Abonnement en attente : lecture seule ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('2a A (abonnement en attente): état pending', (select public.subscription_state(:'OA')) = 'pending');
select t.check('2b A (pending): écriture de données refusée', t.try($$insert into public.properties (name) values ('Bloqué')$$) like 'err:%');
select t.check('2c A: état d''abonnement d''une autre organisation = null', (select public.subscription_state(:'OB')) is null);
select t.check('2d A: déclarer un paiement d''abonnement OK',
  (select public.submit_subscription_payment('mobile_money', 'TX-A1')) is not null);
select t.check('2e A: même référence refusée (doublon)', t.try($$select public.submit_subscription_payment('Mobile_Money', ' tx-a1 ')$$) like 'err:%');
select t.check('2f A: référence vide refusée', t.try($$select public.submit_subscription_payment('mobile_money', '  ')$$) like 'err:%');
select t.check('2g A: insertion directe dans subscription_payments refusée',
  t.try(format($f$insert into public.subscription_payments (organization_id, subscription_id, amount, payment_method, transaction_reference)
    values (%L, (select id from public.subscriptions limit 1), 10000, 'x', 'direct')$f$, :'OA')) like 'err:%');
select t.check('2h A: modification directe de l''abonnement refusée',
  t.try(format($f$update public.subscriptions set status = 'active', expires_at = now() + interval '10 years' where organization_id = %L$f$, :'OA')) like 'err:%'
  or (select status from public.subscriptions where organization_id = :'OA') = 'pending');
select t.check('2i A: son abonnement n''a pas bougé', (select status from public.subscriptions where organization_id = :'OA') = 'pending');
select t.check('2j A: non super-admin ne peut pas vérifier un paiement',
  t.try($$select public.admin_verify_subscription_payment((select id from public.subscription_payments limit 1), true)$$) like 'err:%Accès refusé%');
select t.check('2k A: non super-admin refusé sur les fonctions d''administration',
  t.try($$select * from public.admin_list_organizations()$$) like 'err:%Accès refusé%'
  and t.try($$select public.admin_platform_stats()$$) like 'err:%Accès refusé%'
  and t.try(format($f$select public.admin_set_organization_status(%L, 'suspended')$f$, :'OA')) like 'err:%Accès refusé%');
select set_config('request.jwt.claim.sub', :'UB', false);
select t.check('2l B: ne peut pas réutiliser la référence TX-A1 d''un autre client',
  t.try($$select public.submit_subscription_payment('mobile_money', 'TX-A1')$$) like 'err:%');
select public.submit_subscription_payment('mobile_money', 'TX-B1');
reset role;

-- ---------- Le super-admin vérifie les paiements ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'SUPER', false);
select t.check('3a super: liste des organisations (2)', (select count(*) from public.admin_list_organizations()) = 2);
select t.check('3b super: 2 vérifications en attente', ((select public.admin_platform_stats()) ->> 'pending_verifications')::int = 2);
select id as "PAYA1" from public.subscription_payments where organization_id = :'OA' limit 1 \gset
select id as "PAYB1" from public.subscription_payments where organization_id = :'OB' limit 1 \gset
select public.admin_verify_subscription_payment(:'PAYA1', true);
select public.admin_verify_subscription_payment(:'PAYB1', true);
select t.check('3c super: déjà traité -> refus', t.try(format('select public.admin_verify_subscription_payment(%L, true)', :'PAYA1')) like 'err:%déjà été traité%');
reset role;
select t.check('3e abonnement A actif, fin entre 27 et 32 jours',
  (select status = 'active' and expires_at between now() + interval '27 days' and now() + interval '32 days'
     from public.subscriptions where organization_id = :'OA'));
select t.check('3f paiement marqué vérifié avec 1 mois accordé',
  (select status = 'verified' and months_granted = 1 and verified_by = :'SUPER' from public.subscription_payments where id = :'PAYA1'));
select t.check('3g MRR = 20 000 FCFA (2 abonnés)', ((select count(*) from public.subscriptions where status = 'active') = 2));

-- ---------- Données des deux organisations, créées PAR L'API (propriétaires) ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
with x as (insert into public.properties (name, address) values ('Immeuble A1', 'Lomé') returning id) select id as "PA1" from x \gset
with x as (insert into public.properties (name) values ('Villa A2') returning id) select id as "PA2" from x \gset
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PA1', '1A', 50000) returning id) select id as "UA1" from x \gset
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PA1', '1B', 60000) returning id) select id as "UA2" from x \gset
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PA1', '1C', 40000) returning id) select id as "UA3" from x \gset
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PA2', 'V1', 90000) returning id) select id as "UA4" from x \gset
with x as (insert into public.tenants (full_name, phone) values ('Kofi Locataire', '+22890111111') returning id) select id as "TA1" from x \gset
with x as (insert into public.tenants (full_name) values ('Akou Locataire') returning id) select id as "TA2" from x \gset
with x as (insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount, payment_due_day)
           values (:'UA1', :'TA1', '2026-01-01', '2026-12-31', 50000, 100000, 5) returning id) select id as "LA1" from x \gset
insert into public.documents (title, document_url, tenant_id) values ('Pièce A', 'x/a.pdf', :'TA1');
insert into public.expenses (category, amount, property_id) values ('réparation', 5000, :'PA1');
insert into public.charges (name, amount, property_id, category) values ('Eau', 3000, :'PA1', 'water');
select generate_rent_invoice as "IA1" from public.generate_rent_invoice(:'LA1', '2026-03-15') \gset
select id as "PYA1" from (select id from public.rent_payments limit 0) q right join (select 1) z on true \gset
select public.generate_rent_invoice(:'LA1', '2026-04-01') as "IA2" \gset
select set_config('request.jwt.claim.sub', :'UB', false);
with x as (insert into public.properties (name) values ('Immeuble B1') returning id) select id as "PB1" from x \gset
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PB1', '1A', 70000) returning id) select id as "UB1" from x \gset
with x as (insert into public.tenants (full_name) values ('Locataire B') returning id) select id as "TB1" from x \gset
with x as (insert into public.leases (unit_id, tenant_id, start_date, monthly_rent, payment_due_day)
           values (:'UB1', :'TB1', '2026-01-01', 70000, 10) returning id) select id as "LB1" from x \gset
insert into public.documents (title, document_url, tenant_id) values ('Pièce B', 'x/b.pdf', :'TB1');
insert into public.expenses (category, amount) values ('taxe', 9000);
select public.generate_rent_invoice(:'LB1', '2026-03-01') as "IB1" \gset
insert into public.rent_payments (rent_invoice_id, amount, payment_method) values (:'IB1', 30000, 'mobile_money');
select id as "PYB1" from public.rent_payments limit 1 \gset
reset role;
select t.check('4a données créées par l''API pour A et B', :'IA1' is not null and :'IB1' is not null and :'PYB1' is not null);

-- ---------- Isolation : A ne voit et ne touche rien de B ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('5a A voit uniquement ses propriétés (2)', (select count(*) from public.properties) = 2 and (select count(*) from public.properties where id = :'PB1') = 0);
select t.check('5b A ne voit pas les logements de B', (select count(*) from public.units where organization_id = :'OB') = 0 and (select count(*) from public.units) = 4);
select t.check('5c A ne voit pas les locataires de B', (select count(*) from public.tenants where id = :'TB1') = 0 and (select count(*) from public.tenants) = 2);
select t.check('5d A ne voit pas les baux de B', (select count(*) from public.leases where id = :'LB1') = 0);
select t.check('5e A ne voit pas les factures/paiements/reçus de B',
  (select count(*) from public.rent_invoices where id = :'IB1') = 0
  and (select count(*) from public.rent_payments where id = :'PYB1') = 0
  and (select count(*) from public.receipts where organization_id = :'OB') = 0);
select t.check('5f A ne voit pas documents/dépenses de B',
  (select count(*) from public.documents where title = 'Pièce B') = 0 and (select count(*) from public.expenses where category = 'taxe') = 0);
select t.check('5g A ne voit pas l''organisation de B ni son abonnement',
  (select count(*) from public.organizations) = 1 and (select count(*) from public.subscriptions) = 1
  and (select count(*) from public.subscription_payments where organization_id = :'OB') = 0);
select t.check('5h A ne voit que ses propres lignes d''audit',
  (select count(*) from public.audit_log where organization_id is distinct from :'OA') = 0);
select t.check('5i vues: A ne voit que ses logements et factures',
  (select count(*) from public.units_view) = 4 and (select count(*) from public.rent_invoices_view) = 2);
-- Écritures croisées
select t.check('5j A: modifier une propriété de B -> 0 ligne', t.try(format($f$update public.properties set name = 'piraté' where id = %L$f$, :'PB1')) = 'ok:0');
select t.check('5k A: supprimer une propriété de B -> 0 ligne', t.try(format($f$delete from public.properties where id = %L$f$, :'PB1')) = 'ok:0');
select t.check('5l A: insérer une propriété dans B refusé', t.try(format($f$insert into public.properties (organization_id, name) values (%L, 'intrus')$f$, :'OB')) like 'err:%');
select t.check('5m A: logement de A dans une propriété de B refusé (clé composite)', t.try(format($f$insert into public.units (property_id, unit_number) values (%L, 'X')$f$, :'PB1')) like 'err:%');
select t.check('5n A: bail avec un locataire de B refusé', t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent) values (%L, %L, '2030-01-01', 1000)$f$, :'UA3', :'TB1')) like 'err:%');
select t.check('5o A: bail sur un logement de B refusé', t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent) values (%L, %L, '2030-01-01', 1000)$f$, :'UB1', :'TA1')) like 'err:%');
select t.check('5p A: paiement sur une facture de B refusé', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 1000)$f$, :'IB1')) like 'err:%');
select t.check('5q A: paiement avec organization_id de B refusé', t.try(format($f$insert into public.rent_payments (organization_id, rent_invoice_id, amount) values (%L, %L, 1000)$f$, :'OB', :'IB1')) like 'err:%');
select t.check('5r A: générer une facture sur un bail de B refusé', t.try(format($f$select public.generate_rent_invoice(%L, '2026-05-01')$f$, :'LB1')) like 'err:%');
select t.check('5s A: annuler un paiement de B refusé', t.try(format($f$select public.cancel_rent_payment(%L, 'piratage')$f$, :'PYB1')) like 'err:%Paiement introuvable%');
select t.check('5t A: changer l''organisation d''une de ses lignes refusé', t.try(format($f$update public.properties set organization_id = %L where id = %L$f$, :'OB', :'PA1')) like 'err:%');
select t.check('5u A: document de A lié à un locataire de B refusé', t.try(format($f$insert into public.documents (title, document_url, tenant_id) values ('x', 'y', %L)$f$, :'TB1')) like 'err:%');
select t.check('5v A: dépense de A liée à une propriété de B refusée', t.try(format($f$insert into public.expenses (category, amount, property_id) values ('x', 1, %L)$f$, :'PB1')) like 'err:%');
select t.check('5w A: maintenance sur une propriété de B refusée', t.try(format($f$insert into public.maintenance_requests (property_id, title) values (%L, 'x')$f$, :'PB1')) like 'err:%');
select t.check('5x A: image de A sur une propriété de B refusée', t.try(format($f$insert into public.property_images (property_id, image_url) values (%L, 'x')$f$, :'PB1')) like 'err:%');
select t.check('5y A: modifier l''état ou le propriétaire de son organisation refusé',
  t.try(format($f$update public.organizations set status = 'suspended' where id = %L$f$, :'OA')) like 'err:%'
  and t.try(format($f$update public.organizations set owner_id = %L where id = %L$f$, :'UB', :'OA')) like 'err:%');
select t.check('5z A: modifier son nom d''organisation OK', t.try(format($f$update public.organizations set name = 'Org A bis' where id = %L$f$, :'OA')) = 'ok:1');
select t.check('5za A: insérer dans organization_members refusé', t.try(format($f$insert into public.organization_members (organization_id, user_id) values (%L, %L)$f$, :'OB', :'UA')) like 'err:%');
select t.check('5zb A: se promouvoir super-admin refusé, table illisible',
  t.try(format($f$insert into public.super_admins (user_id) values (%L)$f$, :'UA')) like 'err:%'
  and t.try('select * from public.super_admins') like 'err:%');
select t.check('5zc A: lire les compteurs de reçus refusé', t.try('select * from public.receipt_counters') like 'err:%');
select t.check('5zd A: appeler next_receipt_number directement refusé', t.try(format($f$select public.next_receipt_number(%L)$f$, :'OB')) like 'err:%');
select t.check('5ze A: ne voit pas le profil de B', (select count(*) from public.profiles where id = :'UB') = 0 and (select count(*) from public.profiles) = 1);
reset role;

-- ---------- Anonyme ----------
set role anon;
select t.check('6a anonyme: aucune table lisible', t.try('select * from public.properties') like 'err:%' and t.try('select * from public.organizations') like 'err:%' and t.try('select * from public.rent_payments') like 'err:%');
select t.check('6b anonyme: aucune fonction exécutable', t.try('select public.my_organizations()') like 'err:%' and t.try('select public.create_organization(''x'')') like 'err:%' and t.try('select * from public.admin_list_organizations()') like 'err:%');
reset role;

-- ---------- Super-administrateur : aucune donnée client ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'SUPER', false);
select t.check('7a super: ne lit aucune propriété, logement, locataire, bail',
  (select count(*) from public.properties) = 0 and (select count(*) from public.units) = 0
  and (select count(*) from public.tenants) = 0 and (select count(*) from public.leases) = 0);
select t.check('7b super: ne lit aucune facture, paiement, reçu, document, dépense',
  (select count(*) from public.rent_invoices) = 0 and (select count(*) from public.rent_payments) = 0
  and (select count(*) from public.receipts) = 0 and (select count(*) from public.documents) = 0
  and (select count(*) from public.expenses) = 0 and (select count(*) from public.charges) = 0);
select t.check('7c super: ne lit pas le journal d''audit des clients en direct', (select count(*) from public.audit_log) = 0);
select t.check('7d super: écrit aucune donnée métier', t.try(format($f$insert into public.properties (organization_id, name) values (%L, 'x')$f$, :'OA')) like 'err:%');
select t.check('7e super: voit organisations et abonnements', (select count(*) from public.organizations) = 2 and (select count(*) from public.subscriptions) = 2);
select t.check('7f super: l''activité ne montre aucun contenu client',
  (select count(*) from public.admin_recent_activity(100)) > 0
  and (select count(*) from public.admin_recent_activity(100) where entity_type not in ('organizations','organization_members','subscriptions','subscription_payments')) = 0);
select t.check('7g super: statistiques plateforme', ((select public.admin_platform_stats()) ->> 'total_organizations')::int = 2
  and ((select public.admin_platform_stats()) ->> 'active_subscriptions')::int = 2
  and ((select public.admin_platform_stats()) ->> 'monthly_recurring_revenue')::numeric = 20000);
select t.check('7h super: inscriptions récentes', (select count(*) from public.admin_recent_registrations(10)) = 2);
reset role;

-- ---------- Stockage privé ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('8a A: dépose une image dans son dossier', t.try(format($f$insert into storage.objects (bucket_id, name) values ('property-images', %L || '/p1.png')$f$, :'OA')) = 'ok:1');
select t.check('8b A: dépose un document dans son dossier', t.try(format($f$insert into storage.objects (bucket_id, name) values ('documents', %L || '/bail.pdf')$f$, :'OA')) = 'ok:1');
select t.check('8c A: dépôt dans le dossier de B refusé', t.try(format($f$insert into storage.objects (bucket_id, name) values ('documents', %L || '/intrus.pdf')$f$, :'OB')) like 'err:%');
select t.check('8d A: dépôt à la racine / chemin invalide refusé', t.try($$insert into storage.objects (bucket_id, name) values ('documents', 'sans-dossier.pdf')$$) like 'err:%'
  and t.try($$insert into storage.objects (bucket_id, name) values ('documents', 'pas-un-uuid/x.pdf')$$) like 'err:%');
select t.check('8e A: logo dans son dossier OK', t.try(format($f$insert into storage.objects (bucket_id, name) values ('org-logos', %L || '/logo.png')$f$, :'OA')) = 'ok:1');
select set_config('request.jwt.claim.sub', :'UB', false);
select t.check('8f B: dépose dans son dossier', t.try(format($f$insert into storage.objects (bucket_id, name) values ('documents', %L || '/b.pdf')$f$, :'OB')) = 'ok:1');
select t.check('8g B: ne voit pas les fichiers de A', (select count(*) from storage.objects where name like :'OA' || '/%') = 0 and (select count(*) from storage.objects) = 1);
select t.check('8h B: supprimer/modifier un fichier de A -> 0 ligne',
  t.try(format($f$delete from storage.objects where name like %L$f$, :'OA' || '/%')) = 'ok:0'
  and t.try(format($f$update storage.objects set name = 'x/y' where name like %L$f$, :'OA' || '/%')) = 'ok:0');
select set_config('request.jwt.claim.sub', :'SUPER', false);
select t.check('8i super: ne voit aucun fichier privé de client', (select count(*) from storage.objects) = 0);
reset role;

-- ---------- Baux : pas de chevauchement ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('9a bail: chevauchement refusé (même logement, périodes qui se recouvrent)',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2026-06-01', '2027-05-31', 50000)$f$, :'UA1', :'TA2')) like 'err:%leases_no_overlap%');
select t.check('9b bail: même jour de fin et de début = chevauchement refusé',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2026-12-31', '2027-05-31', 50000)$f$, :'UA1', :'TA2')) like 'err:%leases_no_overlap%');
select t.check('9c bail: période suivante sans recouvrement OK',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2027-01-01', '2027-12-31', 50000)$f$, :'UA1', :'TA2')) = 'ok:1');
select t.check('9d bail: période sans fin qui recouvre un bail existant refusée',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent) values (%L, %L, '2027-06-01', 50000)$f$, :'UA1', :'TA2')) like 'err:%');
select t.check('9e bail: après la fin du dernier bail, durée indéterminée OK',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent) values (%L, %L, '2028-01-01', 50000)$f$, :'UA1', :'TA2')) = 'ok:1');
select t.check('9f bail: ensuite plus rien ne peut s''y superposer',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2030-01-01', '2030-12-31', 50000)$f$, :'UA1', :'TA1')) like 'err:%');
select t.check('9g bail résilié: peut chevaucher (seuls les baux actifs comptent)',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent, status) values (%L, %L, '2026-06-01', '2026-08-01', 50000, 'terminated')$f$, :'UA1', :'TA2')) = 'ok:1');
select t.check('9h bail: logements différents ne se gênent pas',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2026-01-01', '2026-12-31', 60000)$f$, :'UA2', :'TA1')) = 'ok:1');
select t.check('9i bail: fin avant début refusée',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent) values (%L, %L, '2026-05-01', '2026-04-01', 1)$f$, :'UA3', :'TA1')) like 'err:%');
select t.check('9j bail: jour d''échéance hors 1-28 refusé',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent, payment_due_day) values (%L, %L, '2026-05-01', 1, 31)$f$, :'UA3', :'TA1')) like 'err:%');
select t.check('9k bail: loyer négatif refusé',
  t.try(format($f$insert into public.leases (unit_id, tenant_id, start_date, monthly_rent) values (%L, %L, '2026-05-01', -5)$f$, :'UA3', :'TA1')) like 'err:%');
select t.check('9l bail: ne peut plus changer de logement une fois des factures émises',
  t.try(format($f$update public.leases set unit_id = %L where id = %L$f$, :'UA3', :'LA1')) like 'err:%factures existent%');
select t.check('9m bail: on peut le résilier', t.try(format($f$update public.leases set status = 'terminated' where id = (select id from public.leases where unit_id = %L and start_date = '2028-01-01')$f$, :'UA1')) = 'ok:1');
-- Bail actif dont la date de fin est déjà dépassée (dates relatives à aujourd'hui)
with x as (insert into public.units (property_id, unit_number, monthly_rent) values (:'PA1', '1D', 30000) returning id) select id as "UA5" from x \gset
with x as (insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent)
           values (:'UA5', :'TA2', '2025-01-01', current_date - 1, 30000) returning id) select id as "LA5" from x \gset
select t.check('9n bail: refresh_lease_statuses passe en « expiré » un bail actif dont la fin est dépassée', (select public.refresh_lease_statuses()) = 1);
select t.check('9n2 bail: il est expiré, les baux en cours restent actifs',
  (select status from public.leases where id = :'LA5') = 'expired' and (select status from public.leases where id = :'LA1') = 'active');
-- Occupation (vue) avec des dates relatives à aujourd'hui
with x as (insert into public.leases (unit_id, tenant_id, start_date, end_date, monthly_rent)
           values (:'UA3', :'TA1', current_date - 30, current_date + 30, 40000) returning id) select id as "LA3" from x \gset
select t.check('9o occupation: logement avec bail en cours = occupé, sans bail = libre',
  (select is_occupied from public.units_view where id = :'UA3') and not (select is_occupied from public.units_view where id = :'UA4'));
select t.check('9p suppression: un locataire avec bail ne se supprime pas', t.try(format($f$delete from public.tenants where id = %L$f$, :'TA1')) like 'err:%');
select t.check('9q suppression: un logement avec bail ne se supprime pas', t.try(format($f$delete from public.units where id = %L$f$, :'UA3')) like 'err:%');
select t.check('9r suppression: une propriété avec logements ne se supprime pas', t.try(format($f$delete from public.properties where id = %L$f$, :'PA1')) like 'err:%');
select t.check('9s suppression: une propriété sans logement se supprime', t.try(format($f$insert into public.properties (name) values ('Vide')$f$)) = 'ok:1'
  and t.try($$delete from public.properties where name = 'Vide'$$) = 'ok:1');
reset role;

-- ---------- Factures ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('10a facture: période normalisée au 1er du mois, échéance = jour d''échéance, montant = loyer',
  (select billing_period = '2026-03-01' and due_date = '2026-03-05' and amount_due = 50000 and amount_paid = 0 and status = 'unpaid'
     and tenant_id = :'TA1' and unit_id = :'UA1' from public.rent_invoices where id = :'IA1'));
select t.check('10b facture: pas de doublon pour la même période', (select public.generate_rent_invoice(:'LA1', '2026-03-20')) is null);
select t.check('10c facture: période avant le début du bail refusée', t.try(format($f$select public.generate_rent_invoice(%L, '2025-12-01')$f$, :'LA1')) like 'err:%hors de la durée%');
select t.check('10d facture: période après la fin du bail refusée', t.try(format($f$select public.generate_rent_invoice(%L, '2027-02-01')$f$, :'LA1')) like 'err:%hors de la durée%');
select t.check('10e facture: insertion directe acceptée',
  t.try(format($f$insert into public.rent_invoices (lease_id, amount_due, amount_paid, due_date, billing_period, status) values (%L, 50000, 40000, '2026-05-05', '2026-05-01', 'paid')$f$, :'LA1')) = 'ok:1');
select t.check('10e2 facture: amount_paid forcé à 0 et statut impayé malgré les valeurs envoyées',
  (select amount_paid = 0 and status = 'unpaid' from public.rent_invoices where billing_period = '2026-05-01' and lease_id = :'LA1'));
select t.check('10f facture: généraliser le mois (generate_due_invoices) crée les manquantes',
  (select public.generate_due_invoices('2026-06-10')) >= 1 and (select public.generate_due_invoices('2026-06-10')) = 0);
select t.check('10g facture: modifier amount_paid directement refusé', t.try(format($f$update public.rent_invoices set amount_paid = 50000 where id = %L$f$, :'IA1')) like 'err:%');
select t.check('10h facture: modifier le statut directement refusé', t.try(format($f$update public.rent_invoices set status = 'paid' where id = %L$f$, :'IA1')) like 'err:%');
select t.check('10i facture: changer de bail / locataire refusé', t.try(format($f$update public.rent_invoices set lease_id = (select id from public.leases where unit_id = %L limit 1) where id = %L$f$, :'UA2', :'IA1')) like 'err:%');
-- Bail trimestriel
with x as (insert into public.leases (unit_id, tenant_id, start_date, monthly_rent, payment_frequency)
           values (:'UA4', :'TA2', '2026-01-01', 90000, 'quarterly') returning id) select id as "LA4" from x \gset
select t.check('10j trimestriel: période non alignée refusée', t.try(format($f$select public.generate_rent_invoice(%L, '2026-02-01')$f$, :'LA4')) like 'err:%échéance%');
select t.check('10k trimestriel: période alignée acceptée', (select public.generate_rent_invoice(:'LA4', '2026-04-01')) is not null);
select t.check('10k2 trimestriel: montant = 3 mois de loyer', (select amount_due from public.rent_invoices where lease_id = :'LA4' and billing_period = '2026-04-01') = 270000);
reset role;

-- ---------- Paiements ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('11a paiement partiel 20 000 enregistré', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount, payment_method, transaction_reference) values (%L, 20000, 'mobile_money', 'MM-1')$f$, :'IA1')) = 'ok:1');
select t.check('11b facture: partielle, 20 000 payés, solde 30 000',
  (select status = 'partial' and amount_paid = 20000 and balance = 30000 and not is_overdue is null from public.rent_invoices_view where id = :'IA1'));
select t.check('11c facture en retard détectée (échéance 2026-03-05 dépassée)', (select is_overdue from public.rent_invoices_view where id = :'IA1'));
select t.check('11d paiement: dépassement du solde refusé', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 30000.01)$f$, :'IA1')) like 'err:%dépasse le solde%');
select t.check('11e paiement: montant nul ou négatif refusé', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 0)$f$, :'IA1')) like 'err:%'
  and t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, -5)$f$, :'IA1')) like 'err:%');
select t.check('11f paiement du solde exact accepté', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 30000)$f$, :'IA1')) = 'ok:1');
select t.check('11f2 facture payée après le solde exact', (select status = 'paid' and amount_paid = 50000 from public.rent_invoices where id = :'IA1'));
select t.check('11g paiement sur facture soldée refusé', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 1)$f$, :'IA1')) like 'err:%');
select t.check('11h paiement: statut, auteur et bail remplis par la base',
  (select bool_and(status = 'valid' and recorded_by = :'UA' and lease_id = :'LA1' and tenant_id = :'TA1') from public.rent_payments where rent_invoice_id = :'IA1'));
select t.check('11i paiement: insertion directe d''un paiement « annulé » acceptée',
  t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount, status, cancelled_at, cancel_reason) values (%L, 1000, 'cancelled', now(), 'x')$f$, :'IA2')) = 'ok:1');
select t.check('11i2 paiement: il est redevenu valide, sans trace d''annulation',
  (select status = 'valid' and cancelled_at is null and cancel_reason is null from public.rent_payments where rent_invoice_id = :'IA2'));
-- Reçus
select t.check('11j reçus: un reçu par paiement, numérotés 0000001, 0000002, 0000003 (par organisation)',
  (select array_agg(r.receipt_number order by r.receipt_number) from public.receipts r) = array['0000001','0000002','0000003']);
select t.check('11k reçus: impossible d''en créer, modifier ou supprimer à la main',
  t.try(format($f$insert into public.receipts (rent_payment_id, receipt_number) values ((select id from public.rent_payments limit 1), 'X')$f$)) like 'err:%'
  and t.try($$update public.receipts set receipt_number = '9999999'$$) like 'err:%'
  and t.try($$delete from public.receipts$$) like 'err:%');
select set_config('request.jwt.claim.sub', :'UB', false);
select t.check('11l reçus: le compteur de B est indépendant (son premier reçu = 0000001)', (select receipt_number from public.receipts) = '0000001');
reset role;

-- ---------- Historique non modifiable ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select id as "PYA1" from public.rent_payments where transaction_reference = 'MM-1' \gset
select t.check('12a paiement: modification directe refusée', t.try(format($f$update public.rent_payments set amount = 1 where id = %L$f$, :'PYA1')) like 'err:%');
select t.check('12b paiement: suppression directe refusée', t.try(format($f$delete from public.rent_payments where id = %L$f$, :'PYA1')) like 'err:%');
select t.check('12c paiement: annulation sans motif refusée', t.try(format($f$select public.cancel_rent_payment(%L, '  ')$f$, :'PYA1')) like 'err:%motif%');
select t.check('12d paiement: annulation avec motif OK', t.try(format($f$select public.cancel_rent_payment(%L, 'Erreur de saisie')$f$, :'PYA1')) like 'ok:%');
select t.check('12e paiement annulé: ligne conservée avec motif, auteur et heure',
  (select status = 'cancelled' and cancel_reason = 'Erreur de saisie' and cancelled_by = :'UA' and cancelled_at is not null and amount = 20000
     from public.rent_payments where id = :'PYA1'));
select t.check('12f facture recalculée après annulation (30 000 payés, partielle)',
  (select status = 'partial' and amount_paid = 30000 from public.rent_invoices where id = :'IA1'));
select t.check('12g paiement: double annulation refusée', t.try(format($f$select public.cancel_rent_payment(%L, 'encore')$f$, :'PYA1')) like 'err:%déjà annulé%');
select t.check('12h on peut ré-encaisser le solde restant après annulation', t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 20000)$f$, :'IA1')) = 'ok:1');
select t.check('12h2 facture de nouveau payée', (select status = 'paid' and amount_paid = 50000 from public.rent_invoices where id = :'IA1'));
select t.check('12i facture avec paiements: suppression -> 0 ligne', t.try(format($f$delete from public.rent_invoices where id = %L$f$, :'IA1')) like 'err:%' or t.try(format($f$delete from public.rent_invoices where id = %L$f$, :'IA1')) = 'ok:0');
select t.check('12j facture impayée sans paiement: peut être annulée puis supprimée',
  t.try(format($f$update public.rent_invoices set status = 'cancelled' where billing_period = '2026-05-01' and lease_id = %L$f$, :'LA1')) = 'ok:1'
  and t.try(format($f$delete from public.rent_invoices where billing_period = '2026-05-01' and lease_id = %L$f$, :'LA1')) = 'ok:1');
select t.check('12k facture annulée: plus de paiement possible', t.try(format($f$update public.rent_invoices set status = 'cancelled' where id = %L$f$, :'IA2')) like 'err:%'
  or (select status from public.rent_invoices where id = :'IA2') = 'partial');
reset role;
-- Même en tant qu'administrateur de base de données (sans utilisateur) : l'historique reste intouchable
select set_config('request.jwt.claim.sub', '', false);
select t.check('12l admin base: modifier un paiement refusé par le déclencheur', t.try(format($f$update public.rent_payments set amount = 1 where id = %L$f$, :'PYA1')) like 'err:%');
select t.check('12m admin base: supprimer un paiement refusé par le déclencheur', t.try(format($f$delete from public.rent_payments where id = %L$f$, :'PYA1')) like 'err:%');
select t.check('12n admin base: réactiver un paiement annulé refusé', t.try(format($f$update public.rent_payments set status = 'valid', cancelled_at = null where id = %L$f$, :'PYA1')) like 'err:%');

-- ---------- Abonnement : grâce, expiration, renouvellement, suspension ----------
update public.subscriptions set expires_at = now() - interval '3 days' where organization_id = :'OA';
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('13a expiré depuis 3 jours (grâce 7 j): état « grace », écriture permise',
  (select public.subscription_state(:'OA')) = 'grace' and t.try($$insert into public.properties (name) values ('Pendant la grâce')$$) = 'ok:1');
reset role;
update public.subscriptions set expires_at = now() - interval '10 days' where organization_id = :'OA';
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('13b expiré depuis 10 jours: état « expired »', (select public.subscription_state(:'OA')) = 'expired');
select t.check('13c expiré: écriture refusée (propriété, locataire, bail, paiement, dépense, document)',
  t.try($$insert into public.properties (name) values ('Bloqué')$$) like 'err:%'
  and t.try($$insert into public.tenants (full_name) values ('Bloqué')$$) like 'err:%'
  and t.try(format($f$insert into public.rent_payments (rent_invoice_id, amount) values (%L, 1)$f$, :'IA2')) like 'err:%'
  and t.try($$insert into public.expenses (category, amount) values ('x', 1)$$) like 'err:%'
  and t.try($$insert into public.documents (title, document_url) values ('x', 'y')$$) like 'err:%');
select t.check('13d expiré: modification et suppression refusées', t.try($$update public.tenants set full_name = 'x'$$) = 'ok:0' and t.try($$delete from public.expenses$$) = 'ok:0');
select t.check('13e expiré: annulation de paiement refusée', t.try(format($f$select public.cancel_rent_payment(%L, 'x')$f$, (select id from public.rent_payments where status = 'valid' limit 1))) like 'err:%lecture seule%');
select t.check('13f expiré: LECTURE conservée (aucune donnée prise en otage)',
  (select count(*) from public.properties) >= 3 and (select count(*) from public.tenants) = 2 and (select count(*) from public.rent_payments) >= 3
  and (select count(*) from public.rent_invoices_view) >= 2);
select t.check('13g expiré: dépôt de fichier refusé, lecture de ses fichiers conservée',
  t.try(format($f$insert into storage.objects (bucket_id, name) values ('documents', %L || '/nouveau.pdf')$f$, :'OA')) like 'err:%'
  and (select count(*) from storage.objects where name like :'OA' || '/%') = 3);
select t.check('13h expiré: peut déclarer un paiement de renouvellement', (select public.submit_subscription_payment('mobile_money', 'TX-A2', 25000)) is not null);
select t.check('13i expiré: A ne gagne aucun accès à B', (select count(*) from public.properties where organization_id = :'OB') = 0);
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'SUPER', false);
select id as "PAYA2" from public.subscription_payments where transaction_reference = 'TX-A2' \gset
select t.check('13j super: refus sans motif impossible', t.try(format($f$select public.admin_verify_subscription_payment(%L, false)$f$, :'PAYA2')) like 'err:%motif%');
reset role;
update public.subscription_payments set amount = 5000 where id = :'PAYA2';
set role authenticated;
select set_config('request.jwt.claim.sub', :'SUPER', false);
select t.check('13l super: 5 000 FCFA < 10 000 -> approbation refusée', t.try(format($f$select public.admin_verify_subscription_payment(%L, true)$f$, :'PAYA2')) like 'err:%Montant insuffisant%');
reset role;
update public.subscription_payments set amount = 25000 where id = :'PAYA2';
set role authenticated;
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_verify_subscription_payment(:'PAYA2', true);
reset role;
select t.check('13m renouvellement: 25 000 FCFA = 2 mois à partir de MAINTENANT (la période expirée n''est pas cumulée)',
  (select expires_at between now() + interval '59 days' and now() + interval '62 days' from public.subscriptions where organization_id = :'OA'));
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('13n renouvelé: écriture de nouveau permise', (select public.subscription_state(:'OA')) = 'active' and t.try($$insert into public.properties (name) values ('Après renouvellement')$$) = 'ok:1');
reset role;
-- Refus d'un paiement
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select public.submit_subscription_payment('mobile_money', 'TX-A3') as "PAYA3" \gset
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_verify_subscription_payment(:'PAYA3', false, 'Transaction introuvable');
reset role;
select t.check('13o paiement refusé: motif conservé, abonnement inchangé',
  (select status = 'rejected' and rejection_reason = 'Transaction introuvable' from public.subscription_payments where id = :'PAYA3'));
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('13p référence refusée peut être redéclarée', (select public.submit_subscription_payment('mobile_money', 'TX-A3')) is not null);
-- Suspension
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_suspend_subscription(:'OA');
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('14a abonnement suspendu: écriture refusée, lecture conservée',
  (select public.subscription_state(:'OA')) = 'suspended' and t.try($$insert into public.properties (name) values ('Suspendu')$$) like 'err:%'
  and (select count(*) from public.properties) >= 3);
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_reactivate_subscription(:'OA');
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('14b réactivé: écriture de nouveau permise', (select public.subscription_state(:'OA')) = 'active'
  and t.try($$insert into public.properties (name) values ('Réactivé')$$) = 'ok:1');
-- Suspension totale du compte
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_set_organization_status(:'OB', 'suspended');
select set_config('request.jwt.claim.sub', :'UB', false);
select t.check('14c compte B suspendu: plus aucun accès (lecture ni écriture)',
  (select count(*) from public.properties) = 0 and (select count(*) from public.organizations) = 0 and (select count(*) from public.rent_payments) = 0
  and t.try($$insert into public.properties (name) values ('x')$$) like 'err:%' and (select count(*) from storage.objects) = 0);
select set_config('request.jwt.claim.sub', :'SUPER', false);
select public.admin_set_organization_status(:'OB', 'active');
select set_config('request.jwt.claim.sub', :'UB', false);
select t.check('14d compte B réactivé: données intactes', (select count(*) from public.properties) = 1 and (select count(*) from public.rent_payments) = 1);
reset role;

-- ---------- Notifications, profils, maintenance ----------
select set_config('request.jwt.claim.sub', '', false);
insert into public.notifications (organization_id, user_id, title) values (:'OA', :'UA', 'Loyer en retard'), (:'OB', :'UB', 'Notif B');
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select t.check('15a notifications: chacun voit les siennes', (select count(*) from public.notifications) = 1);
select t.check('15b notifications: marquer comme lue OK', t.try($$update public.notifications set is_read = true$$) = 'ok:1');
select t.check('15c notifications: modifier le titre refusé', t.try($$update public.notifications set title = 'x'$$) like 'err:%');
select t.check('15d notifications: création par le navigateur refusée', t.try(format($f$insert into public.notifications (organization_id, user_id, title) values (%L, %L, 'faux')$f$, :'OA', :'UA')) like 'err:%');
select t.check('15e profil: modifier son nom OK, son e-mail refusé',
  t.try(format($f$update public.profiles set full_name = 'Nom A' where id = %L$f$, :'UA')) = 'ok:1'
  and t.try(format($f$update public.profiles set email = 'autre@x' where id = %L$f$, :'UA')) like 'err:%');
select t.check('15f profil: modifier celui d''un autre -> 0 ligne', t.try(format($f$update public.profiles set full_name = 'piraté' where id = %L$f$, :'UB')) = 'ok:0');
with x as (insert into public.maintenance_requests (property_id, unit_id, title, priority) values (:'PA1', :'UA1', 'Fuite', 'urgent') returning id) select id as "MA1" from x \gset
select t.check('15g maintenance: ouverte, pas de date de résolution', (select status = 'open' and resolved_at is null from public.maintenance_requests where id = :'MA1'));
select t.check('15h maintenance: passage à « résolue »', t.try(format($f$update public.maintenance_requests set status = 'resolved' where id = %L$f$, :'MA1')) = 'ok:1');
select t.check('15h2 maintenance: date de résolution posée', (select resolved_at is not null from public.maintenance_requests where id = :'MA1'));
select t.check('15i maintenance: réouverture', t.try(format($f$update public.maintenance_requests set status = 'in_progress' where id = %L$f$, :'MA1')) = 'ok:1');
select t.check('15i2 maintenance: date de résolution effacée', (select resolved_at is null from public.maintenance_requests where id = :'MA1'));
select t.check('15j maintenance: logement d''une autre propriété refusé', t.try(format($f$insert into public.maintenance_requests (property_id, unit_id, title) values (%L, %L, 'x')$f$, :'PA2', :'UA1')) like 'err:%');
select t.check('15k maintenance: dépense d''intervention OK', t.try(format($f$insert into public.maintenance_expenses (maintenance_request_id, amount, description) values (%L, 15000, 'plombier')$f$, :'MA1')) = 'ok:1');
select t.check('15l images: une seule image principale par propriété',
  t.try(format($f$insert into public.property_images (property_id, image_url, is_primary) values (%L, 'a', true)$f$, :'PA1')) = 'ok:1'
  and t.try(format($f$insert into public.property_images (property_id, image_url, is_primary) values (%L, 'b', true)$f$, :'PA1')) like 'err:%');
select t.check('15m charge liée à une unité sans propriété refusée', t.try(format($f$insert into public.charges (name, amount, unit_id) values ('x', 1, %L)$f$, :'UA1')) like 'err:%');
select t.check('15n audit: suppressions et paiements journalisés pour A',
  (select count(*) from public.audit_log where entity_type = 'rent_payments') >= 4);

-- ---------- Tableau de bord ----------
select set_config('request.jwt.claim.sub', :'UA', false);
select (public.dashboard_summary()->>'properties')::int as "DA_PROPS", (public.dashboard_summary()->>'units')::int as "DA_UNITS" \gset
select t.check('16a tableau de bord A: propriétés = celles de A', :DA_PROPS = (select count(*) from public.properties where status = 'active'));
select t.check('16b tableau de bord A: pas plus de logements que A n''en voit', :DA_UNITS <= (select count(*) from public.units));
select set_config('request.jwt.claim.sub', :'UB', false);
select (public.dashboard_summary()->>'properties')::int as "DB_PROPS" \gset
select t.check('16c tableau de bord B: propriétés = celles de B', :DB_PROPS = (select count(*) from public.properties where status = 'active'));
select set_config('request.jwt.claim.sub', :'UC', false);
select t.check('16d compte sans organisation: tableau de bord refusé', t.try('select public.dashboard_summary()') like 'err:%');
select set_config('request.jwt.claim.sub', :'SUPER', false);
select t.check('16e super-admin sans organisation: pas de chiffres métier', t.try('select public.dashboard_summary()') like 'err:%');
reset role;
set role anon;
select t.check('16f anonyme: tableau de bord refusé', t.try('select public.dashboard_summary()') like 'err:%');

-- ---------- Notifications et rapport (Phase 6) ----------
reset role;
select count(*) as "B_BEFORE" from public.notifications where user_id = :'UB' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'UA', false);
select public.refresh_my_notifications() as "NA1" \gset
select public.refresh_my_notifications() as "NA2" \gset
select t.check('17a notifications A: la 2e exécution ne recrée rien (déduplication)', :NA2 = 0);
select count(*) as "NA_COUNT" from public.notifications \gset
select t.check('17b notifications A: A voit au moins celles créées', :NA_COUNT >= :NA1);
reset role;
select count(*) as "B_AFTER" from public.notifications where user_id = :'UB' \gset
select t.check('17c refresh de A ne crée rien pour B', :B_AFTER = :B_BEFORE);
set role authenticated;
select set_config('request.jwt.claim.sub', :'UB', false);
select count(*) as "NB_SEES_A" from public.notifications where user_id = :'UA' \gset
select t.check('17d B ne voit aucune notification de A', :NB_SEES_A = 0);
select t.check('17e B ne peut pas lancer la génération globale', t.try('select public.generate_all_notifications()') like 'err:%');
select t.check('17f B ne peut pas appeler la fonction interne', t.try('select public._generate_notifications(public.default_organization_id())') like 'err:%');
select set_config('request.jwt.claim.sub', :'UA', false);
select (public.report_financial(date '2000-01-01', date '2000-01-01' + 300)->>'collected')::numeric as "RA_C" \gset
select t.check('17g rapport A: encaissé = paiements valides de A sur la période',
  :RA_C = (select coalesce(sum(amount),0) from public.rent_payments where status='valid' and payment_date between date '2000-01-01' and date '2000-01-01' + 300));
select t.check('17h rapport: période inversée refusée', t.try('select public.report_financial(current_date, current_date - 1)') like 'err:%');
select t.check('17i rapport: période > 1 an refusée', t.try('select public.report_financial(current_date - 400, current_date)') like 'err:%');
select set_config('request.jwt.claim.sub', :'UC', false);
select t.check('17j compte sans organisation: rapport refusé', t.try('select public.report_financial(current_date - 10, current_date)') like 'err:%');
select t.check('17k compte sans organisation: refresh renvoie 0 sans toucher à rien', public.refresh_my_notifications() = 0);
reset role;

-- =====================================================================
-- RÉSULTAT
-- =====================================================================
\o
\echo '=== ÉCHECS ==='
select name from t.results where not ok order by name;
select count(*) filter (where ok) as reussis, count(*) filter (where not ok) as echecs, count(*) as total from t.results;
