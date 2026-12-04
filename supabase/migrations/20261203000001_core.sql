-- =====================================================================
-- 0001 — NOYAU MULTI-ORGANISATIONS
-- Organisations (un espace privé par propriétaire), membres, profils,
-- super-administrateurs, journal d'audit, fonctions d'identité.
-- Nouveau projet Supabase : aucune dépendance avec la base scolaire.
-- Règle de ce projet : un propriétaire gère tout lui-même (pas de gérant).
-- =====================================================================

-- Extension pour la contrainte « pas de baux qui se chevauchent » (migration 0002).
create extension if not exists btree_gist with schema extensions;

-- ---------- Types ----------
-- Un seul rôle aujourd'hui. L'enum permet d'en ajouter un plus tard sans refaire le schéma.
create type public.org_role as enum ('owner');

-- ---------- Utilitaire ----------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- Organisations ----------
-- Une ligne par propriétaire/client. Les réglages (devise, fuseau, langue,
-- préférences de notification) sont dans « settings » : pas de table
-- organization_settings séparée (écart documenté par rapport au prompt).
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) > 0),
  owner_id   uuid not null references auth.users(id) on delete restrict,
  phone      text,
  email      text,
  address    text,
  logo_url   text,                                  -- chemin dans le bucket org-logos : <organization_id>/...
  status     text not null default 'active' check (status in ('active', 'suspended')),
  settings   jsonb not null default
             '{"currency":"FCFA","timezone":"Africa/Lome","language":"fr","notification_preferences":{}}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index organizations_owner_unique on public.organizations (owner_id);  -- une organisation par propriétaire
create trigger trg_organizations_updated before update on public.organizations
  for each row execute function public.set_updated_at();

-- ---------- Profils (un par compte) ----------
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  email      text,
  phone      text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- Membres : un rôle par organisation ----------
create table public.organization_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            public.org_role not null default 'owner',
  status          text not null default 'active' check (status in ('active', 'disabled')),
  created_at      timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, user_id),
  unique (user_id)                                  -- un compte = une organisation
);

-- ---------- Super-administrateurs (la plateforme) ----------
-- Aucune politique RLS : la table n'est lisible que par les fonctions ci-dessous.
create table public.super_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- Journal d'audit ----------
create table public.audit_log (
  id              bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete set null,
  user_id         uuid,
  action          text not null,
  entity_type     text not null,
  entity_id       uuid,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index audit_log_org_idx on public.audit_log (organization_id, created_at desc);

-- ---------- Fonctions d'identité (SECURITY DEFINER, search_path vide) ----------
create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.super_admins where user_id = auth.uid());
$$;

-- Organisations actives auxquelles appartient l'utilisateur connecté.
-- Une organisation suspendue par la plateforme disparaît : accès nul.
create function public.my_organizations() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = auth.uid() and m.status = 'active' and o.status = 'active';
$$;

-- Rôle de l'utilisateur dans une organisation (null s'il n'en est pas membre actif).
create function public.role_in(org uuid) returns public.org_role
language sql stable security definer set search_path = '' as $$
  select m.role
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.organization_id = org and m.user_id = auth.uid()
    and m.status = 'active' and o.status = 'active'
  limit 1;
$$;

create function public.is_owner(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.role_in(org) = 'owner', false);
$$;

-- Organisation par défaut des nouvelles lignes (le compte n'en a qu'une).
create function public.default_organization_id() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare o uuid;
begin
  select x into o from public.my_organizations() x limit 1;
  if o is null then raise exception 'Aucune organisation active pour ce compte'; end if;
  return o;
end $$;

-- Profil automatique à la création d'un compte. N'accorde AUCUN accès.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Écriture dans le journal depuis les déclencheurs.
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  oid_ uuid;
begin
  oid_ := case when tg_table_name = 'organizations' then (r ->> 'id')::uuid
               else (r ->> 'organization_id')::uuid end;
  insert into public.audit_log (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (oid_, auth.uid(), tg_op, tg_table_name, (r ->> 'id')::uuid,
          case tg_op when 'DELETE' then r
                     when 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
                     else r end);
  return coalesce(new, old);
end $$;

create trigger audit_organizations after update on public.organizations
  for each row execute function public.audit_row();
create trigger audit_members after insert or update or delete on public.organization_members
  for each row execute function public.audit_row();

-- Le propriétaire ne peut changer ni l'état (actif/suspendu) ni le propriétaire de son organisation :
-- seul le super-administrateur (ou une opération sans utilisateur : migration, serveur) le peut.
create function public.organizations_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or public.is_super_admin() then return new; end if;
  if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id then
    raise exception 'Seule la plateforme peut modifier l''état ou le propriétaire d''une organisation';
  end if;
  return new;
end $$;
create trigger trg_organizations_guard before update on public.organizations
  for each row execute function public.organizations_guard();
