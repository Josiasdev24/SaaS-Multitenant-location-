-- =====================================================================
-- 0005 — RÈGLES RLS (l'isolation est imposée par la base)
-- Principe : toute politique commence par « organization_id est une de MES organisations ».
-- Lecture  : toujours possible pour le propriétaire (même abonnement expiré : jamais de données « prises en otage »).
-- Écriture : seulement si l'abonnement est actif ou en période de grâce (can_write).
-- Le super-administrateur n'a AUCUN accès aux tables de données (propriétés, locataires,
-- baux, loyers, documents…) : seulement organisations, abonnements et paiements d'abonnement.
-- =====================================================================

-- ---------- Activer la RLS sur toutes les tables ----------
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('alter table public.%I enable row level security', t.relname);
  end loop;
end $$;

-- ---------- Un organization_id ne change jamais ----------
create function public.forbid_organization_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'Une ligne ne peut pas changer d''organisation';
  end if;
  return new;
end $$;

do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
    where c.relkind = 'r' and c.relname <> 'audit_log'
  loop
    execute format('create trigger trg_org_immutable before update on public.%I
                    for each row execute function public.forbid_organization_change()', t.relname);
  end loop;
end $$;

-- ---------- organization_id se remplit tout seul (organisation unique du compte) ----------
do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
    where c.relkind = 'r'
      and c.relname not in ('organization_members', 'audit_log', 'subscriptions', 'subscription_payments',
                            'receipt_counters', 'notifications', 'receipts')
  loop
    execute format('alter table public.%I alter column organization_id set default public.default_organization_id()', t.relname);
  end loop;
end $$;

-- Index (organization_id, …) sur toute table qui n'en a pas encore un en tête.
do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
    where c.relkind = 'r'
      and not exists (select 1 from pg_index i where i.indrelid = c.oid and i.indkey[0] = a.attnum)
  loop
    execute format('create index %I on public.%I (organization_id)', t.relname || '_org_idx', t.relname);
  end loop;
end $$;

-- ---------- Noyau ----------
create policy organizations_select on public.organizations for select to authenticated
  using (id in (select public.my_organizations()) or public.is_super_admin());
create policy organizations_update on public.organizations for update to authenticated
  using (id in (select public.my_organizations()) and public.is_owner(id))
  with check (id in (select public.my_organizations()) and public.is_owner(id));
-- Pas d'INSERT ni de DELETE direct : création par create_organization().

create policy members_select on public.organization_members for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy audit_select on public.audit_log for select to authenticated
  using (organization_id in (select public.my_organizations()));

-- ---------- Abonnements : lecture seule en direct ----------
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (organization_id in (select public.my_organizations()) or public.is_super_admin());
create policy subscription_payments_select on public.subscription_payments for select to authenticated
  using (organization_id in (select public.my_organizations()) or public.is_super_admin());

-- ---------- Tables métier simples : lecture / écriture ----------
do $$
declare t text;
begin
  foreach t in array array['properties', 'units', 'property_images', 'tenants', 'leases', 'lease_documents',
                           'charges', 'expenses', 'maintenance_requests', 'maintenance_expenses', 'documents']
  loop
    execute format('create policy %I on public.%I for select to authenticated
                      using (organization_id in (select public.my_organizations()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated
                      with check (organization_id in (select public.my_organizations()) and public.can_write(organization_id))',
                   t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
                      using (organization_id in (select public.my_organizations()) and public.can_write(organization_id))
                      with check (organization_id in (select public.my_organizations()) and public.can_write(organization_id))',
                   t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
                      using (organization_id in (select public.my_organizations()) and public.can_write(organization_id))',
                   t || '_delete', t);
  end loop;
end $$;

-- ---------- Loyers ----------
create policy rent_invoices_select on public.rent_invoices for select to authenticated
  using (organization_id in (select public.my_organizations()));
create policy rent_invoices_insert on public.rent_invoices for insert to authenticated
  with check (organization_id in (select public.my_organizations()) and public.can_write(organization_id));
create policy rent_invoices_update on public.rent_invoices for update to authenticated
  using (organization_id in (select public.my_organizations()) and public.can_write(organization_id))
  with check (organization_id in (select public.my_organizations()) and public.can_write(organization_id));
-- Suppression : uniquement une facture sans aucun paiement.
create policy rent_invoices_delete on public.rent_invoices for delete to authenticated
  using (organization_id in (select public.my_organizations()) and public.can_write(organization_id)
         and amount_paid = 0 and status in ('unpaid', 'cancelled'));

-- Paiements : lecture et ajout seulement. Aucune politique UPDATE/DELETE (historique non modifiable).
create policy rent_payments_select on public.rent_payments for select to authenticated
  using (organization_id in (select public.my_organizations()));
create policy rent_payments_insert on public.rent_payments for insert to authenticated
  with check (organization_id in (select public.my_organizations()) and public.can_write(organization_id));

-- Reçus : lecture seule (émis par la base à chaque paiement).
create policy receipts_select on public.receipts for select to authenticated
  using (organization_id in (select public.my_organizations()));

-- ---------- Notifications : chacun les siennes ----------
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid() and organization_id in (select public.my_organizations()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid() and organization_id in (select public.my_organizations()))
  with check (user_id = auth.uid() and organization_id in (select public.my_organizations()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid() and organization_id in (select public.my_organizations()));

-- receipt_counters et super_admins : RLS active, aucune politique = inaccessibles en direct.
