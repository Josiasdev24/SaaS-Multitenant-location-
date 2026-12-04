-- =====================================================================
-- Phase 4 : tableau de bord du propriétaire.
-- Tous les chiffres sont calculés par la base depuis les vraies données de l'organisation de l'appelant.
-- =====================================================================
create function public.dashboard_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid;
  m_start date := date_trunc('month', current_date)::date;
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select o into org from public.my_organizations() o limit 1;
  if org is null then raise exception 'Aucune organisation active'; end if;
  if not public.is_owner(org) then raise exception 'Accès refusé'; end if;

  select jsonb_build_object(
    'properties',        (select count(*) from public.properties where organization_id = org and status = 'active'),
    'units',             (select count(*) from public.units_view where organization_id = org and status <> 'inactive'),
    'occupied_units',    (select count(*) from public.units_view where organization_id = org and status <> 'inactive' and is_occupied),
    'vacant_units',      (select count(*) from public.units_view where organization_id = org and status = 'available' and not is_occupied),
    'tenants',           (select count(distinct tenant_id) from public.leases
                           where organization_id = org and status = 'active'
                             and start_date <= current_date and (end_date is null or end_date >= current_date)),
    'expected_rent',     (select coalesce(sum(amount_due), 0) from public.rent_invoices
                           where organization_id = org and billing_period = m_start and status <> 'cancelled'),
    'collected_month',   (select coalesce(sum(amount), 0) from public.rent_payments
                           where organization_id = org and status = 'valid' and payment_date >= m_start
                             and payment_date < (m_start + interval '1 month')::date),
    'overdue_amount',    (select coalesce(sum(amount_due - amount_paid), 0) from public.rent_invoices
                           where organization_id = org and status in ('unpaid', 'partial') and due_date < current_date),
    'overdue_count',     (select count(*) from public.rent_invoices
                           where organization_id = org and status in ('unpaid', 'partial') and due_date < current_date),
    'expenses_month',    (select coalesce(sum(amount), 0) from public.expenses
                           where organization_id = org and expense_date >= m_start
                             and expense_date < (m_start + interval '1 month')::date),
    'open_maintenance',  (select count(*) from public.maintenance_requests
                           where organization_id = org and status in ('open', 'in_progress')),
    'expiring_leases',   (select count(*) from public.leases
                           where organization_id = org and status = 'active'
                             and end_date between current_date and current_date + 60),
    'upcoming_dues',     coalesce((select jsonb_agg(x) from (
                           select i.id, i.due_date, (i.amount_due - i.amount_paid) as balance,
                                  t.full_name as tenant_name, u.unit_number
                           from public.rent_invoices i
                           join public.tenants t on t.organization_id = i.organization_id and t.id = i.tenant_id
                           join public.units u   on u.organization_id = i.organization_id and u.id = i.unit_id
                           where i.organization_id = org and i.status in ('unpaid', 'partial')
                             and i.due_date between current_date and current_date + 14
                           order by i.due_date limit 10) x), '[]'::jsonb),
    'recent_payments',   coalesce((select jsonb_agg(x) from (
                           select p.id, p.amount, p.payment_date, t.full_name as tenant_name
                           from public.rent_payments p
                           join public.tenants t on t.organization_id = p.organization_id and t.id = p.tenant_id
                           where p.organization_id = org and p.status = 'valid'
                           order by p.payment_date desc, p.created_at desc limit 8) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke execute on function public.dashboard_summary() from public, anon;
grant  execute on function public.dashboard_summary() to authenticated;
