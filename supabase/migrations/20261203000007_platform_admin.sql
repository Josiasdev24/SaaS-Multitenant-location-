-- =====================================================================
-- 0007 — ADMINISTRATION DE LA PLATEFORME (super-administrateur uniquement)
-- Le super-admin voit les organisations, les abonnements et les paiements d'abonnement.
-- Il ne lit JAMAIS les propriétés, locataires, baux, loyers, documents ou fichiers des clients.
-- Chaque fonction revérifie is_super_admin().
-- =====================================================================

create function public._require_super_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Accès refusé'; end if;
end $$;

-- ---------- Lecture ----------
create function public.admin_list_organizations()
returns table (id uuid, name text, owner_name text, owner_email text, phone text, status text,
               subscription_status text, subscription_state text, expires_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  return query
    select o.id, o.name, p.full_name, p.email, o.phone, o.status,
           s.status, public._sub_state(o.id), s.expires_at, o.created_at
    from public.organizations o
    left join public.profiles p on p.id = o.owner_id
    left join public.subscriptions s on s.organization_id = o.id
    order by o.created_at desc;
end $$;

create function public.admin_list_subscription_payments(p_status text default null, p_limit int default 100)
returns table (id uuid, organization_id uuid, organization_name text, amount numeric, currency text,
               payment_method text, transaction_reference text, status text, paid_at timestamptz,
               verified_at timestamptz, rejection_reason text, months_granted int, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  return query
    select sp.id, sp.organization_id, o.name, sp.amount, sp.currency, sp.payment_method,
           sp.transaction_reference, sp.status, sp.paid_at, sp.verified_at, sp.rejection_reason,
           sp.months_granted, sp.created_at
    from public.subscription_payments sp
    join public.organizations o on o.id = sp.organization_id
    where p_status is null or sp.status = p_status
    order by sp.created_at desc
    limit least(greatest(p_limit, 1), 500);
end $$;

create function public.admin_platform_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._require_super_admin();
  select jsonb_build_object(
    'total_organizations',      (select count(*) from public.organizations),
    'active_subscriptions',     (select count(*) from public.subscriptions s where public._sub_state(s.organization_id) = 'active'),
    'grace_subscriptions',      (select count(*) from public.subscriptions s where public._sub_state(s.organization_id) = 'grace'),
    'expired_subscriptions',    (select count(*) from public.subscriptions s where public._sub_state(s.organization_id) = 'expired'),
    'pending_subscriptions',    (select count(*) from public.subscriptions s where public._sub_state(s.organization_id) = 'pending'),
    'suspended_subscriptions',  (select count(*) from public.subscriptions s where public._sub_state(s.organization_id) = 'suspended'),
    'pending_verifications',    (select count(*) from public.subscription_payments where status = 'pending'),
    'monthly_recurring_revenue',(select coalesce(sum(s.amount), 0) from public.subscriptions s
                                  where public._sub_state(s.organization_id) in ('active', 'grace'))
  ) into r;
  return r;
end $$;

create function public.admin_recent_registrations(p_limit int default 10)
returns table (id uuid, name text, owner_email text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  return query
    select o.id, o.name, p.email, o.created_at
    from public.organizations o left join public.profiles p on p.id = o.owner_id
    order by o.created_at desc limit least(greatest(p_limit, 1), 100);
end $$;

-- Activité de la plateforme : jamais le contenu (metadata) des actions des clients.
create function public.admin_recent_activity(p_limit int default 50)
returns table (created_at timestamptz, organization_name text, action text, entity_type text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  return query
    select a.created_at, o.name, a.action, a.entity_type
    from public.audit_log a left join public.organizations o on o.id = a.organization_id
    where a.entity_type in ('organizations', 'organization_members', 'subscriptions', 'subscription_payments')
    order by a.created_at desc limit least(greatest(p_limit, 1), 200);
end $$;

-- ---------- Actions ----------
-- Vérifie (ou refuse) un paiement d'abonnement. Approuvé : l'abonnement est prolongé d'autant de mois
-- que le montant couvre (1 mois = prix du plan), à partir de la fin actuelle si elle n'est pas dépassée.
create function public.admin_verify_subscription_payment(p_payment uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare p record; s record; months int;
begin
  perform public._require_super_admin();
  select * into p from public.subscription_payments where id = p_payment for update;
  if not found then raise exception 'Paiement introuvable'; end if;
  if p.status <> 'pending' then raise exception 'Ce paiement a déjà été traité'; end if;

  if not p_approve then
    if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'Le motif du refus est obligatoire'; end if;
    update public.subscription_payments
       set status = 'rejected', verified_by = auth.uid(), verified_at = now(), rejection_reason = btrim(p_reason)
     where id = p.id;
    return;
  end if;

  select * into s from public.subscriptions where id = p.subscription_id for update;
  months := floor(p.amount / s.amount)::int;
  if months < 1 then raise exception 'Montant insuffisant (minimum % %)', s.amount, s.currency; end if;

  update public.subscription_payments
     set status = 'verified', verified_by = auth.uid(), verified_at = now(), months_granted = months
   where id = p.id;

  update public.subscriptions
     set status = case when status = 'suspended' then 'suspended' else 'active' end,
         starts_at = coalesce(starts_at, now()),
         expires_at = greatest(coalesce(expires_at, now()), now()) + make_interval(months => months)
   where id = s.id;
end $$;

create function public.admin_suspend_subscription(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  update public.subscriptions set status = 'suspended' where organization_id = p_org;
  if not found then raise exception 'Abonnement introuvable'; end if;
end $$;

create function public.admin_reactivate_subscription(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  update public.subscriptions
     set status = case when expires_at is null then 'pending' else 'active' end
   where organization_id = p_org and status = 'suspended';
  if not found then raise exception 'Aucun abonnement suspendu pour cette organisation'; end if;
end $$;

-- Suspension TOTALE du compte (abus, fraude) : l'organisation disparaît de my_organizations() -> accès nul.
create function public.admin_set_organization_status(p_org uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_super_admin();
  if p_status not in ('active', 'suspended') then raise exception 'Statut invalide'; end if;
  update public.organizations set status = p_status where id = p_org;
  if not found then raise exception 'Organisation introuvable'; end if;
end $$;

-- Droits : fonctions internes non appelables ; les autres le sont par les connectés (chacune revérifie).
revoke execute on function public._require_super_admin() from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
revoke execute on function public.next_receipt_number(uuid) from authenticated;
revoke execute on function public._sub_state(uuid)          from authenticated;
revoke execute on function public._require_super_admin()    from authenticated;
revoke execute on function public.handle_new_user()         from authenticated;
revoke execute on function public.audit_row()               from authenticated;
