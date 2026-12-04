-- =====================================================================
-- 0003 — ABONNEMENT (10 000 FCFA / mois) ET CRÉATION D'ORGANISATION
-- Règles :
--   * Une organisation a UNE ligne d'abonnement ; l'historique des paiements est dans subscription_payments.
--   * Aucune passerelle de paiement : le propriétaire DÉCLARE son paiement (Mobile Money…),
--     la plateforme le VÉRIFIE (migration 0007) et l'abonnement est prolongé.
--   * État calculé (jamais deviné par l'application) :
--       pending   : jamais payé                     -> lecture seule
--       active    : payé et non expiré              -> lecture + écriture
--       grace     : expiré depuis moins de grace_days -> lecture + écriture
--       expired   : expiré au-delà de la grâce       -> lecture seule
--       suspended : suspendu par la plateforme       -> lecture seule
--     Aucune donnée n'est jamais supprimée à l'expiration.
-- =====================================================================

create table public.subscriptions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_name       text not null default 'standard',
  amount          numeric(12,2) not null default 10000 check (amount > 0),
  currency        text not null default 'FCFA',
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly')),
  status          text not null default 'pending' check (status in ('pending', 'active', 'expired', 'suspended')),
  starts_at       timestamptz,
  expires_at      timestamptz,
  grace_days      int not null default 7 check (grace_days >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, id)
);
create trigger trg_subscriptions_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.subscription_payments (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations(id) on delete cascade,
  subscription_id       uuid not null,
  amount                numeric(12,2) not null check (amount > 0),
  currency              text not null default 'FCFA',
  payment_method        text not null check (length(btrim(payment_method)) > 0),
  transaction_reference text not null check (length(btrim(transaction_reference)) > 0),
  status                text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  paid_at               timestamptz not null default now(),
  verified_by           uuid references auth.users(id) on delete set null,
  verified_at           timestamptz,
  rejection_reason      text,
  months_granted        int check (months_granted is null or months_granted > 0),
  created_at            timestamptz not null default now(),
  foreign key (organization_id, subscription_id) references public.subscriptions (organization_id, id) on delete cascade
);
-- Une même référence de transaction ne peut pas servir deux fois (sauf si elle a été refusée).
create unique index subscription_payments_ref_unique
  on public.subscription_payments (lower(btrim(payment_method)), lower(btrim(transaction_reference)))
  where status <> 'rejected';
create index subscription_payments_org_idx on public.subscription_payments (organization_id, created_at desc);
create index subscription_payments_status_idx on public.subscription_payments (status, created_at desc);

create trigger audit_subscriptions after update on public.subscriptions
  for each row execute function public.audit_row();
create trigger audit_subscription_payments after insert or update on public.subscription_payments
  for each row execute function public.audit_row();

-- ---------- État calculé (usage interne : aucune vérification d'appelant) ----------
create function public._sub_state(org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when s.status = 'suspended' then 'suspended'
      when s.status = 'pending'   then 'pending'
      when s.status = 'expired'   then 'expired'
      when s.expires_at is null   then 'pending'
      when now() <= s.expires_at  then 'active'
      when now() <= s.expires_at + make_interval(days => s.grace_days) then 'grace'
      else 'expired'
    end
    from public.subscriptions s where s.organization_id = org), 'pending');
$$;

-- État d'abonnement affiché à l'utilisateur (sa propre organisation, ou super-admin).
create function public.subscription_state(org uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if org not in (select public.my_organizations()) and not public.is_super_admin() then
    return null;
  end if;
  return public._sub_state(org);
end $$;

-- Fiche d'abonnement complète pour l'écran « Abonnement » du propriétaire.
create function public.my_subscription()
returns table (organization_id uuid, plan_name text, amount numeric, currency text, status text,
               state text, starts_at timestamptz, expires_at timestamptz, grace_days int,
               grace_ends_at timestamptz, days_left int)
language sql stable security definer set search_path = '' as $$
  select s.organization_id, s.plan_name, s.amount, s.currency, s.status,
         public._sub_state(s.organization_id), s.starts_at, s.expires_at, s.grace_days,
         s.expires_at + make_interval(days => s.grace_days),
         case when s.expires_at is null then null
              else ceil(extract(epoch from (s.expires_at - now())) / 86400)::int end
  from public.subscriptions s
  where s.organization_id in (select public.my_organizations());
$$;

-- L'écriture de données métier est-elle permise pour cette organisation ?
-- Propriétaire + abonnement actif (ou en période de grâce). Utilisée par les politiques RLS.
create function public.can_write(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_owner(org) and public._sub_state(org) in ('active', 'grace'), false);
$$;

-- ---------- Création d'une organisation (inscription autonome du propriétaire) ----------
create function public.create_organization(
  p_name text, p_phone text default null, p_email text default null, p_address text default null)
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
  insert into public.subscriptions (organization_id) values (org);   -- pending, 10 000 FCFA / mois

  insert into public.audit_log (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (org, uid, 'CREATE_ORGANIZATION', 'organizations', org, jsonb_build_object('name', btrim(p_name)));
  return org;
end $$;

-- ---------- Le propriétaire déclare un paiement d'abonnement ----------
create function public.submit_subscription_payment(
  p_method text, p_reference text, p_amount numeric default null, p_paid_at timestamptz default now())
returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; sub record; pid uuid; pending_count int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select o into org from public.my_organizations() o limit 1;
  if org is null then raise exception 'Aucune organisation active'; end if;
  if not public.is_owner(org) then raise exception 'Accès refusé'; end if;

  select * into sub from public.subscriptions where organization_id = org;
  if p_method is null or length(btrim(p_method)) = 0 then raise exception 'Moyen de paiement obligatoire'; end if;
  if p_reference is null or length(btrim(p_reference)) = 0 then raise exception 'Référence de transaction obligatoire'; end if;
  if coalesce(p_amount, sub.amount) <= 0 then raise exception 'Montant invalide'; end if;

  select count(*) into pending_count from public.subscription_payments
   where organization_id = org and status = 'pending';
  if pending_count >= 5 then raise exception 'Trop de paiements en attente de vérification'; end if;

  insert into public.subscription_payments
    (organization_id, subscription_id, amount, currency, payment_method, transaction_reference, paid_at)
  values (org, sub.id, coalesce(p_amount, sub.amount), sub.currency, btrim(p_method), btrim(p_reference), p_paid_at)
  returning id into pid;
  return pid;
end $$;
