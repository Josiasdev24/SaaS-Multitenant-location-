-- =====================================================================
-- Phase 6 : notifications générées par la base, rapport financier.
-- =====================================================================

-- Une notification n'est créée qu'une fois pour un même événement (clé de déduplication).
alter table public.notifications add column dedupe_key text;
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

-- INTERNE (non appelable par les connectés) : crée les notifications d'une organisation pour son propriétaire.
create function public._generate_notifications(org uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  n int := 0;
  c int;
  sub record;
  st text;
begin
  select o.owner_id into owner from public.organizations o where o.id = org and o.status = 'active';
  if owner is null then return 0; end if;

  insert into public.notifications (organization_id, user_id, title, message, notification_type, dedupe_key)
  select org, owner, 'Loyer bientôt dû',
         t.full_name || ' : ' || (i.amount_due - i.amount_paid)::bigint || ' FCFA avant le ' || to_char(i.due_date, 'DD/MM/YYYY'),
         'rent_due', 'rent_due:' || i.id
    from public.rent_invoices i
    join public.tenants t on t.organization_id = i.organization_id and t.id = i.tenant_id
   where i.organization_id = org and i.status in ('unpaid', 'partial')
     and i.due_date between current_date and current_date + 3
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (organization_id, user_id, title, message, notification_type, dedupe_key)
  select org, owner, 'Loyer en retard',
         t.full_name || ' : ' || (i.amount_due - i.amount_paid)::bigint || ' FCFA dus depuis le ' || to_char(i.due_date, 'DD/MM/YYYY'),
         'rent_overdue', 'rent_overdue:' || i.id
    from public.rent_invoices i
    join public.tenants t on t.organization_id = i.organization_id and t.id = i.tenant_id
   where i.organization_id = org and i.status in ('unpaid', 'partial') and i.due_date < current_date
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (organization_id, user_id, title, message, notification_type, dedupe_key)
  select org, owner, 'Bail bientôt terminé',
         t.full_name || ' : le bail se termine le ' || to_char(l.end_date, 'DD/MM/YYYY'),
         'lease_expiring', 'lease_expiring:' || l.id
    from public.leases l
    join public.tenants t on t.organization_id = l.organization_id and t.id = l.tenant_id
   where l.organization_id = org and l.status = 'active'
     and l.end_date between current_date and current_date + 30
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;

  select * into sub from public.subscriptions s where s.organization_id = org;
  if found and sub.expires_at is not null then
    st := public._sub_state(org);
    if st = 'active' and sub.expires_at <= now() + interval '7 days' then
      insert into public.notifications (organization_id, user_id, title, message, notification_type, dedupe_key)
      values (org, owner, 'Abonnement bientôt expiré',
              'Votre abonnement expire le ' || to_char(sub.expires_at, 'DD/MM/YYYY') || '. Déclarez votre paiement pour le renouveler.',
              'subscription_expiring', 'subscription_expiring:' || sub.expires_at::date)
      on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
      get diagnostics c = row_count; n := n + c;
    elsif st in ('grace', 'expired') then
      insert into public.notifications (organization_id, user_id, title, message, notification_type, dedupe_key)
      values (org, owner, 'Abonnement expiré',
              'Votre abonnement a expiré le ' || to_char(sub.expires_at, 'DD/MM/YYYY') || '. Renouvelez-le pour pouvoir modifier vos données.',
              'subscription_expiring', 'subscription_expired:' || sub.expires_at::date)
      on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
      get diagnostics c = row_count; n := n + c;
    end if;
  end if;
  return n;
end $$;

-- Appelée par l'application à l'ouverture : met à jour l'expiration des baux et les notifications
-- de l'organisation de l'appelant UNIQUEMENT. Fonctionne sans pg_cron. Renvoie le nombre créé.
create function public.refresh_my_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select o into org from public.my_organizations() o limit 1;
  if org is null then return 0; end if;
  if not public.is_owner(org) then raise exception 'Accès refusé'; end if;
  update public.leases set status = 'expired'
   where organization_id = org and status = 'active' and end_date is not null and end_date < current_date;
  return public._generate_notifications(org);
end $$;

-- Tâche quotidienne (pg_cron / service_role) : toutes les organisations actives.
create function public.generate_all_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare o record; total int := 0;
begin
  update public.leases set status = 'expired'
   where status = 'active' and end_date is not null and end_date < current_date;
  for o in select id from public.organizations where status = 'active' loop
    total := total + public._generate_notifications(o.id);
  end loop;
  return total;
end $$;

-- Rapport financier d'une période (jours inclus) pour l'organisation de l'appelant.
create function public.report_financial(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org uuid; r jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select o into org from public.my_organizations() o limit 1;
  if org is null then raise exception 'Aucune organisation active'; end if;
  if not public.is_owner(org) then raise exception 'Accès refusé'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Période invalide'; end if;
  if p_to - p_from > 366 then raise exception 'La période ne peut pas dépasser un an'; end if;

  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'invoiced', (select coalesce(sum(amount_due), 0) from public.rent_invoices
                  where organization_id = org and status <> 'cancelled'
                    and due_date between p_from and p_to),
    'collected', (select coalesce(sum(amount), 0) from public.rent_payments
                   where organization_id = org and status = 'valid' and payment_date between p_from and p_to),
    'expenses', (select coalesce(sum(amount), 0) from public.expenses
                  where organization_id = org and expense_date between p_from and p_to),
    'maintenance', (select coalesce(sum(amount), 0) from public.maintenance_expenses
                     where organization_id = org and expense_date between p_from and p_to),
    'overdue_total', (select coalesce(sum(amount_due - amount_paid), 0) from public.rent_invoices
                       where organization_id = org and status in ('unpaid', 'partial') and due_date < current_date),
    'by_property', coalesce((select jsonb_agg(x order by x.name) from (
        select p.id, p.name,
          coalesce((select sum(pay.amount)
                      from public.rent_payments pay
                      join public.rent_invoices i on i.organization_id = pay.organization_id and i.id = pay.rent_invoice_id
                      join public.units u on u.organization_id = i.organization_id and u.id = i.unit_id
                     where pay.organization_id = org and pay.status = 'valid'
                       and pay.payment_date between p_from and p_to and u.property_id = p.id), 0) as collected,
          coalesce((select sum(e.amount) from public.expenses e
                     where e.organization_id = org and e.property_id = p.id
                       and e.expense_date between p_from and p_to), 0) as expenses,
          coalesce((select sum(me.amount)
                      from public.maintenance_expenses me
                      join public.maintenance_requests mr on mr.organization_id = me.organization_id and mr.id = me.maintenance_request_id
                     where me.organization_id = org and mr.property_id = p.id
                       and me.expense_date between p_from and p_to), 0) as maintenance
        from public.properties p where p.organization_id = org) x), '[]'::jsonb),
    'overdue', coalesce((select jsonb_agg(y) from (
        select t.full_name as tenant_name, u.unit_number, i.due_date, (i.amount_due - i.amount_paid) as balance
          from public.rent_invoices i
          join public.tenants t on t.organization_id = i.organization_id and t.id = i.tenant_id
          join public.units u on u.organization_id = i.organization_id and u.id = i.unit_id
         where i.organization_id = org and i.status in ('unpaid', 'partial') and i.due_date < current_date
         order by i.due_date limit 100) y), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Droits : fonctions internes / planifiées non appelables par les connectés.
revoke execute on function public._generate_notifications(uuid)   from public, anon, authenticated;
revoke execute on function public.generate_all_notifications()    from public, anon, authenticated;
revoke execute on function public.refresh_my_notifications()      from public, anon;
revoke execute on function public.report_financial(date, date)    from public, anon;
grant  execute on function public.refresh_my_notifications()      to authenticated;
grant  execute on function public.report_financial(date, date)    to authenticated;

-- Planification quotidienne si l'extension pg_cron est activée sur le projet (sinon : refresh_my_notifications
-- à l'ouverture de l'application suffit).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('immo-notifications-quotidiennes', '0 6 * * *', 'select public.generate_all_notifications()');
  end if;
end $$;
