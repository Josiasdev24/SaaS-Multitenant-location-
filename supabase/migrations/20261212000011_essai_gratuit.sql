-- =====================================================================
-- 0011 — Essai gratuit + période de lancement + accès permanent du super-admin.
--  * platform_settings : réglages de la plateforme (aucune politique : lecture/écriture uniquement via fonctions internes).
--  * billing_enabled = false  -> tout le monde peut écrire (période de lancement gratuite).
--  * billing_enabled = true   -> les nouvelles organisations reçoivent un essai de trial_days jours, puis lecture seule jusqu'au paiement.
--  * Le propriétaire d'une organisation qui est aussi super-admin a toujours l'état « active ».
-- =====================================================================
create table public.platform_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;

insert into public.platform_settings (key, value) values ('billing_enabled', 'false'), ('trial_days', '5');

create function public._billing_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true' from public.platform_settings where key = 'billing_enabled'), false);
$$;

create function public._trial_days() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select value::int from public.platform_settings where key = 'trial_days'), 5);
$$;

revoke execute on function public._billing_enabled() from public, anon, authenticated;
revoke execute on function public._trial_days()      from public, anon, authenticated;

create or replace function public._sub_state(org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.subscriptions s where s.organization_id = org and s.status = 'suspended') then 'suspended'
    when exists (select 1 from public.organizations o join public.super_admins sa on sa.user_id = o.owner_id where o.id = org) then 'active'
    when not public._billing_enabled() then 'active'
    else coalesce((
      select case
        when s.status = 'pending'   then 'pending'
        when s.status = 'expired'   then 'expired'
        when s.expires_at is null   then 'pending'
        when now() <= s.expires_at  then 'active'
        when now() <= s.expires_at + make_interval(days => s.grace_days) then 'grace'
        else 'expired'
      end
      from public.subscriptions s where s.organization_id = org), 'pending')
  end;
$$;

create or replace function public.create_organization(p_name text, p_phone text default null, p_email text default null, p_address text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); org uuid;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if p_name is null or length(btrim(p_name)) = 0 then raise exception 'Le nom est obligatoire'; end if;
  if exists (select 1 from public.organization_members where user_id = uid) then
    raise exception 'Ce compte possède déjà une organisation';
  end if;

  insert into public.organizations (name, owner_id, phone, email, address)
  values (btrim(p_name), uid, nullif(btrim(p_phone), ''), nullif(btrim(p_email), ''), nullif(btrim(p_address), ''))
  returning id into org;

  insert into public.organization_members (organization_id, user_id, role) values (org, uid, 'owner');

  if public._billing_enabled() then
    -- essai gratuit : pas de période de grâce, lecture seule dès la fin
    insert into public.subscriptions (organization_id, status, starts_at, expires_at, grace_days)
    values (org, 'active', now(), now() + make_interval(days => public._trial_days()), 0);
  else
    insert into public.subscriptions (organization_id) values (org);
  end if;

  insert into public.audit_log (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (org, uid, 'CREATE_ORGANIZATION', 'organizations', org, jsonb_build_object('name', btrim(p_name)));
  return org;
end $$;

-- Un premier paiement vérifié rend la période de grâce normale (7 jours) même après un essai sans grâce.
create or replace function public.admin_verify_subscription_payment(p_payment uuid, p_approve boolean, p_reason text default null)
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
         grace_days = 7,
         expires_at = greatest(coalesce(expires_at, now()), now()) + make_interval(months => months)
   where id = s.id;
end $$;

revoke execute on function public.create_organization(text, text, text, text) from public, anon;
grant  execute on function public.create_organization(text, text, text, text) to authenticated;
revoke execute on function public.admin_verify_subscription_payment(uuid, boolean, text) from public, anon;
grant  execute on function public.admin_verify_subscription_payment(uuid, boolean, text) to authenticated;
