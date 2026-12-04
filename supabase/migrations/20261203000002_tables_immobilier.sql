-- =====================================================================
-- 0002 — TABLES MÉTIER : propriétés, logements, locataires, baux,
-- loyers, charges, dépenses, maintenance, documents, notifications.
-- Convention : chaque table porte organization_id ; les liens entre tables
-- utilisent des clés composites (organization_id, id) : une ligne ne peut
-- JAMAIS pointer vers une ligne d'une autre organisation.
-- Les suppressions sont « NO ACTION » : on ne supprime pas une propriété
-- qui a des logements, ni un logement ou un locataire qui a des baux.
-- =====================================================================

-- Pour la contrainte d'exclusion ci-dessous (uuid + gist).
set search_path = public, extensions;

-- ---------- Propriétés ----------
-- total_units du prompt n'est PAS stocké (on ne duplique pas une donnée calculable) :
-- le nombre de logements est compté à la lecture.
create table public.properties (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (length(btrim(name)) > 0),
  property_type   text not null default 'building'
                  check (property_type in ('building', 'house', 'villa', 'compound', 'commercial', 'land', 'other')),
  description     text,
  address         text,
  city            text,
  neighborhood    text,
  country         text not null default 'TG',
  status          text not null default 'active' check (status in ('active', 'archived')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, id)
);

-- ---------- Logements (appartements, chambres, boutiques…) ----------
create table public.units (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null,
  unit_number     text not null check (length(btrim(unit_number)) > 0),
  unit_type       text not null default 'apartment'
                  check (unit_type in ('apartment', 'room', 'studio', 'house', 'shop', 'office', 'warehouse', 'other')),
  description     text,
  bedrooms        int check (bedrooms is null or bedrooms >= 0),
  bathrooms       int check (bathrooms is null or bathrooms >= 0),
  surface_area    numeric(10,2) check (surface_area is null or surface_area >= 0),
  monthly_rent    numeric(12,2) not null default 0 check (monthly_rent >= 0),
  -- L'occupation n'est pas stockée ici : elle découle des baux (vue units_view).
  status          text not null default 'available' check (status in ('available', 'maintenance', 'inactive')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, property_id, id),
  unique (property_id, unit_number),
  foreign key (organization_id, property_id) references public.properties (organization_id, id)
);

create table public.property_images (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null,
  unit_id         uuid,
  image_url       text not null,                    -- chemin dans le bucket property-images : <organization_id>/...
  caption         text,
  is_primary      boolean not null default false,
  created_at      timestamptz not null default now(),
  foreign key (organization_id, property_id) references public.properties (organization_id, id) on delete cascade,
  foreign key (organization_id, property_id, unit_id) references public.units (organization_id, property_id, id) on delete cascade
);
create unique index property_images_primary_property on public.property_images (property_id)
  where is_primary and unit_id is null;
create unique index property_images_primary_unit on public.property_images (unit_id)
  where is_primary and unit_id is not null;

-- ---------- Locataires ----------
create table public.tenants (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations(id) on delete cascade,
  full_name             text not null check (length(btrim(full_name)) > 0),
  phone                 text,
  email                 text,
  identification_type   text,
  identification_number text,
  address               text,
  emergency_contact     text,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (organization_id, id)
);

-- ---------- Baux (contrats de location) ----------
-- Un bail relie un logement, un locataire et une période.
-- payment_due_day : 1 à 28 (évite les ambiguïtés de fin de mois).
create table public.leases (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  unit_id          uuid not null,
  tenant_id        uuid not null,
  start_date       date not null,
  end_date         date,                            -- null = durée indéterminée
  monthly_rent     numeric(12,2) not null check (monthly_rent >= 0),
  deposit_amount   numeric(12,2) not null default 0 check (deposit_amount >= 0),
  payment_frequency text not null default 'monthly'
                   check (payment_frequency in ('monthly', 'quarterly', 'semiannual', 'annual')),
  payment_due_day  int not null default 5 check (payment_due_day between 1 and 28),
  status           text not null default 'active' check (status in ('active', 'expired', 'terminated')),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  unique (organization_id, id),
  foreign key (organization_id, unit_id)   references public.units   (organization_id, id),
  foreign key (organization_id, tenant_id) references public.tenants (organization_id, id),
  -- Un même logement ne peut avoir deux baux ACTIFS dont les périodes se chevauchent.
  -- end_date null = période sans fin (borne haute infinie).
  constraint leases_no_overlap exclude using gist
    (unit_id with =, daterange(start_date, end_date, '[]') with &&) where (status = 'active')
);

create table public.lease_documents (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lease_id        uuid not null,
  document_name   text not null,
  document_url    text not null,                    -- chemin dans le bucket documents : <organization_id>/...
  document_type   text,
  created_at      timestamptz not null default now(),
  foreign key (organization_id, lease_id) references public.leases (organization_id, id) on delete cascade
);

-- ---------- Factures de loyer ----------
-- amount_paid et status sont tenus à jour UNIQUEMENT par la base (déclencheur sur les paiements).
-- « En retard » n'est pas un statut stocké : voir la vue rent_invoices_view.
create table public.rent_invoices (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lease_id        uuid not null,
  tenant_id       uuid not null,                    -- rempli depuis le bail
  unit_id         uuid not null,                    -- rempli depuis le bail
  amount_due      numeric(12,2) not null check (amount_due > 0),
  amount_paid     numeric(12,2) not null default 0 check (amount_paid >= 0),
  due_date        date not null,
  billing_period  date not null check (billing_period = date_trunc('month', billing_period)::date),
  status          text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'cancelled')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (amount_paid <= amount_due),
  unique (organization_id, id),
  unique (lease_id, billing_period),
  foreign key (organization_id, lease_id)  references public.leases  (organization_id, id),
  foreign key (organization_id, tenant_id) references public.tenants (organization_id, id),
  foreign key (organization_id, unit_id)   references public.units   (organization_id, id)
);

-- ---------- Paiements de loyer (historique NON modifiable) ----------
-- Pas de modification ni de suppression : une erreur se corrige par annulation
-- (cancel_rent_payment) qui garde la ligne, le motif et l'auteur.
create table public.rent_payments (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations(id) on delete cascade,
  rent_invoice_id       uuid not null,
  lease_id              uuid not null,              -- rempli depuis la facture
  tenant_id             uuid not null,              -- rempli depuis la facture
  amount                numeric(12,2) not null check (amount > 0),
  payment_date          date not null default current_date,
  payment_method        text not null default 'cash',
  transaction_reference text,
  notes                 text,
  status                text not null default 'valid' check (status in ('valid', 'cancelled')),
  cancelled_at          timestamptz,
  cancelled_by          uuid references auth.users(id) on delete set null,
  cancel_reason         text,
  recorded_by           uuid references auth.users(id) on delete set null,
  created_at            timestamptz not null default now(),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  unique (organization_id, id),
  foreign key (organization_id, rent_invoice_id) references public.rent_invoices (organization_id, id),
  foreign key (organization_id, lease_id)        references public.leases        (organization_id, id),
  foreign key (organization_id, tenant_id)       references public.tenants       (organization_id, id)
);

-- Compteur de reçus PAR organisation. Aucune politique RLS : seule la fonction next_receipt_number y touche.
create table public.receipt_counters (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  last_number     bigint not null default 0
);

create table public.receipts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rent_payment_id uuid not null,
  receipt_number  text not null,
  document_url    text,                             -- PDF éventuel dans le bucket documents
  issued_at       timestamptz not null default now(),
  unique (organization_id, receipt_number),
  unique (rent_payment_id),
  foreign key (organization_id, rent_payment_id) references public.rent_payments (organization_id, id)
);

-- ---------- Charges (eau, électricité, internet, ordures…) ----------
-- « category » est un ajout par rapport au prompt (catégories listées dans le module Charges).
create table public.charges (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid,
  unit_id         uuid,
  category        text not null default 'other'
                  check (category in ('water', 'electricity', 'internet', 'waste', 'building_maintenance', 'common', 'other')),
  name            text not null check (length(btrim(name)) > 0),
  description     text,
  amount          numeric(12,2) not null check (amount >= 0),
  frequency       text not null default 'monthly' check (frequency in ('one_time', 'monthly', 'quarterly', 'annual')),
  due_date        date,
  status          text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  created_at      timestamptz not null default now(),
  check (unit_id is null or property_id is not null),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, unit_id) references public.units (organization_id, property_id, id)
);

-- ---------- Dépenses ----------
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid,
  unit_id         uuid,
  category        text not null check (length(btrim(category)) > 0),
  description     text,
  amount          numeric(12,2) not null check (amount > 0),
  expense_date    date not null default current_date,
  payment_method  text,
  created_at      timestamptz not null default now(),
  check (unit_id is null or property_id is not null),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, unit_id) references public.units (organization_id, property_id, id)
);

-- ---------- Maintenance ----------
create table public.maintenance_requests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null,
  unit_id         uuid,
  title           text not null check (length(btrim(title)) > 0),
  description     text,
  priority        text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status          text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'cancelled')),
  reported_at     timestamptz not null default now(),
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  check ((status = 'resolved') = (resolved_at is not null)),
  unique (organization_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, unit_id) references public.units (organization_id, property_id, id)
);

-- resolved_at suit automatiquement le statut.
create function public.maintenance_resolved_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'resolved' then
    new.resolved_at := coalesce(new.resolved_at, now());
  else
    new.resolved_at := null;
  end if;
  return new;
end $$;
create trigger trg_maintenance_resolved before insert or update on public.maintenance_requests
  for each row execute function public.maintenance_resolved_at();

create table public.maintenance_expenses (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations(id) on delete cascade,
  maintenance_request_id uuid not null,
  description            text,
  amount                 numeric(12,2) not null check (amount > 0),
  expense_date           date not null default current_date,
  created_at             timestamptz not null default now(),
  foreign key (organization_id, maintenance_request_id)
    references public.maintenance_requests (organization_id, id) on delete cascade
);

-- ---------- Documents ----------
create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid,
  unit_id         uuid,
  tenant_id       uuid,
  title           text not null check (length(btrim(title)) > 0),
  document_type   text,
  document_url    text not null,                    -- chemin dans le bucket documents : <organization_id>/...
  created_at      timestamptz not null default now(),
  check (unit_id is null or property_id is not null),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, unit_id) references public.units (organization_id, property_id, id),
  foreign key (organization_id, tenant_id) references public.tenants (organization_id, id)
);

-- ---------- Notifications ----------
-- Créées par le système (fonctions de la base), jamais par le navigateur.
create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  title             text not null,
  message           text,
  notification_type text not null default 'system'
                    check (notification_type in ('rent_due', 'rent_overdue', 'lease_expiring',
                                                 'maintenance_update', 'subscription_expiring', 'system')),
  is_read           boolean not null default false,
  created_at        timestamptz not null default now()
);

-- ---------- Horodatage ----------
create trigger trg_properties_updated before update on public.properties for each row execute function public.set_updated_at();
create trigger trg_units_updated      before update on public.units      for each row execute function public.set_updated_at();
create trigger trg_tenants_updated    before update on public.tenants    for each row execute function public.set_updated_at();
create trigger trg_leases_updated     before update on public.leases     for each row execute function public.set_updated_at();
create trigger trg_invoices_updated   before update on public.rent_invoices for each row execute function public.set_updated_at();

-- ---------- Index utiles ----------
create index leases_unit_idx          on public.leases (unit_id);
create index leases_tenant_idx        on public.leases (tenant_id);
create index leases_org_status_idx    on public.leases (organization_id, status);
create index invoices_lease_idx       on public.rent_invoices (lease_id);
create index invoices_org_due_idx     on public.rent_invoices (organization_id, due_date);
create index invoices_org_status_idx  on public.rent_invoices (organization_id, status);
create index payments_invoice_idx     on public.rent_payments (rent_invoice_id);
create index payments_org_date_idx    on public.rent_payments (organization_id, payment_date desc);
create index expenses_org_date_idx    on public.expenses (organization_id, expense_date desc);
create index maintenance_org_status_idx on public.maintenance_requests (organization_id, status);
create index notifications_user_idx   on public.notifications (user_id, is_read, created_at desc);
create index tenants_name_idx         on public.tenants (organization_id, full_name);

-- ---------- Journal d'audit ----------
create trigger audit_properties_delete after delete on public.properties for each row execute function public.audit_row();
create trigger audit_units_delete      after delete on public.units      for each row execute function public.audit_row();
create trigger audit_tenants_delete    after delete on public.tenants    for each row execute function public.audit_row();
create trigger audit_leases            after insert or update or delete on public.leases for each row execute function public.audit_row();
create trigger audit_invoices          after insert or delete on public.rent_invoices for each row execute function public.audit_row();
create trigger audit_payments          after insert or update on public.rent_payments for each row execute function public.audit_row();
create trigger audit_expenses_delete   after delete on public.expenses   for each row execute function public.audit_row();

-- ---------- Vues (droits de l'utilisateur appelant : la RLS s'applique) ----------
-- Occupation d'un logement = un bail actif couvre aujourd'hui.
create view public.units_view with (security_invoker = true) as
select u.*,
       l.id        as active_lease_id,
       l.tenant_id as active_tenant_id,
       (l.id is not null) as is_occupied
from public.units u
left join lateral (
  select ls.id, ls.tenant_id
  from public.leases ls
  where ls.unit_id = u.id and ls.status = 'active'
    and ls.start_date <= current_date
    and (ls.end_date is null or ls.end_date >= current_date)
  order by ls.start_date desc
  limit 1
) l on true;

-- Solde et retard d'une facture.
create view public.rent_invoices_view with (security_invoker = true) as
select i.*,
       (i.amount_due - i.amount_paid) as balance,
       (i.status in ('unpaid', 'partial') and i.due_date < current_date) as is_overdue
from public.rent_invoices i;

reset search_path;
