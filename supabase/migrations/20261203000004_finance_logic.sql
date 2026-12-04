-- =====================================================================
-- 0004 — LOGIQUE FINANCIÈRE (dans la base, pas dans le navigateur)
--   * Numéro de reçu : compteur par organisation, verrouillé (pas de doublon possible).
--   * Paiement : ne peut pas dépasser le solde ; met à jour la facture ; crée le reçu.
--   * Historique non modifiable : aucune modification, aucune suppression ; annulation tracée.
--   * Factures : génération par bail et période, jamais de doublon.
--   * Baux : le logement et le locataire ne changent plus une fois des factures émises.
-- =====================================================================

-- ---------- Numéro de reçu ----------
create function public.next_receipt_number(org uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  insert into public.receipt_counters (organization_id, last_number) values (org, 1)
  on conflict (organization_id) do update set last_number = public.receipt_counters.last_number + 1
  returning last_number into n;
  return lpad(n::text, 7, '0');
end $$;

-- ---------- Factures ----------
-- À la création : tenant/unit viennent du bail, la facture démarre impayée.
create function public.rent_invoices_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  select * into l from public.leases where id = new.lease_id and organization_id = new.organization_id;
  if not found then raise exception 'Bail introuvable'; end if;
  new.tenant_id   := l.tenant_id;
  new.unit_id     := l.unit_id;
  new.amount_paid := 0;
  new.status      := 'unpaid';
  return new;
end $$;
create trigger trg_invoices_before_insert before insert on public.rent_invoices
  for each row execute function public.rent_invoices_before_insert();

-- Modifications directes (profondeur 1) : amount_paid, bail, locataire, logement et période sont intouchables ;
-- seul « annuler une facture sans paiement » (et la remettre) est permis. Le déclencheur des paiements (profondeur 2) passe.
create function public.rent_invoices_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and pg_trigger_depth() = 1 then
    if new.amount_paid is distinct from old.amount_paid
       or new.lease_id is distinct from old.lease_id
       or new.tenant_id is distinct from old.tenant_id
       or new.unit_id is distinct from old.unit_id
       or new.billing_period is distinct from old.billing_period then
      raise exception 'Ce champ de la facture ne peut pas être modifié';
    end if;
    if new.status is distinct from old.status then
      if not ((old.status = 'unpaid' and new.status = 'cancelled' and old.amount_paid = 0)
              or (old.status = 'cancelled' and new.status = 'unpaid')) then
        raise exception 'Le statut d''une facture est géré automatiquement par les paiements';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger trg_invoices_guard before update on public.rent_invoices
  for each row execute function public.rent_invoices_guard();

-- Une facture déjà payée en partie ou en totalité ne se supprime pas (la clé étrangère l'empêche aussi).
-- ---------- Paiements ----------
create function public.rent_payments_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv record;
begin
  -- Verrou sur la facture : deux paiements simultanés ne peuvent pas dépasser le solde ensemble.
  select * into inv from public.rent_invoices
   where id = new.rent_invoice_id and organization_id = new.organization_id for update;
  if not found then raise exception 'Facture introuvable'; end if;
  if inv.status = 'cancelled' then raise exception 'Cette facture est annulée'; end if;
  if new.amount > inv.amount_due - inv.amount_paid then
    raise exception 'Le paiement (%) dépasse le solde restant de la facture (%)',
      new.amount, inv.amount_due - inv.amount_paid;
  end if;
  new.lease_id      := inv.lease_id;
  new.tenant_id     := inv.tenant_id;
  new.status        := 'valid';
  new.cancelled_at  := null;
  new.cancelled_by  := null;
  new.cancel_reason := null;
  new.recorded_by   := coalesce(auth.uid(), new.recorded_by);
  return new;
end $$;
create trigger trg_payments_before_insert before insert on public.rent_payments
  for each row execute function public.rent_payments_before_insert();

-- Après un paiement (ou son annulation) : recalcul de la facture ; à la création : émission du reçu.
create function public.rent_payments_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.rent_invoices i
     set amount_paid = p.total,
         status = case when i.status = 'cancelled' then 'cancelled'
                       when p.total = 0 then 'unpaid'
                       when p.total < i.amount_due then 'partial'
                       else 'paid' end
    from (select coalesce(sum(amount), 0) as total
            from public.rent_payments
           where rent_invoice_id = new.rent_invoice_id and status = 'valid') p
   where i.id = new.rent_invoice_id;

  if tg_op = 'INSERT' then
    insert into public.receipts (organization_id, rent_payment_id, receipt_number)
    values (new.organization_id, new.id, public.next_receipt_number(new.organization_id));
  end if;
  return new;
end $$;
create trigger trg_payments_after after insert or update on public.rent_payments
  for each row execute function public.rent_payments_after();

-- Historique non modifiable : seule l'annulation (statut + trace) est possible ; jamais de suppression directe.
create function public.rent_payments_immutable() returns trigger
language plpgsql set search_path = '' as $$
declare keep text[] := array['status', 'cancelled_at', 'cancelled_by', 'cancel_reason'];
        o jsonb; n jsonb; k text;
begin
  if tg_op = 'DELETE' then
    -- Profondeur 1 = suppression directe. Plus profond = cascade de suppression d'une organisation.
    if pg_trigger_depth() = 1 then
      raise exception 'Un paiement ne peut pas être supprimé : il s''annule (cancel_rent_payment)';
    end if;
    return old;
  end if;

  if old.status = 'cancelled' then raise exception 'Ce paiement est déjà annulé'; end if;
  o := to_jsonb(old); n := to_jsonb(new);
  foreach k in array keep loop o := o - k; n := n - k; end loop;
  if o is distinct from n then raise exception 'Un paiement enregistré ne peut pas être modifié'; end if;
  if new.status <> 'cancelled' then raise exception 'Seule l''annulation d''un paiement est permise'; end if;
  if new.cancel_reason is null or length(btrim(new.cancel_reason)) = 0 then
    raise exception 'Le motif d''annulation est obligatoire';
  end if;
  return new;
end $$;
create trigger trg_payments_immutable before update or delete on public.rent_payments
  for each row execute function public.rent_payments_immutable();

-- Annulation d'un paiement : garde la ligne, le motif, l'auteur et l'heure.
create function public.cancel_rent_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select organization_id into org from public.rent_payments where id = p_payment;
  if org is null or org not in (select public.my_organizations()) then
    raise exception 'Paiement introuvable';
  end if;
  if not public.can_write(org) then raise exception 'Abonnement inactif : lecture seule'; end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'Le motif d''annulation est obligatoire'; end if;

  update public.rent_payments
     set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(p_reason)
   where id = p_payment and status = 'valid';
  if not found then raise exception 'Ce paiement est déjà annulé'; end if;
end $$;

-- ---------- Baux ----------
-- Le logement et le locataire d'un bail ne changent plus une fois des factures émises.
create function public.leases_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.unit_id is distinct from old.unit_id or new.tenant_id is distinct from old.tenant_id)
     and exists (select 1 from public.rent_invoices where lease_id = old.id) then
    raise exception 'Le logement ou le locataire ne peut plus changer : des factures existent pour ce bail';
  end if;
  return new;
end $$;
create trigger trg_leases_guard before update on public.leases
  for each row execute function public.leases_guard();

-- Passe en « expiré » les baux actifs dont la date de fin est dépassée (droits de l'appelant : sa propre organisation).
create function public.refresh_lease_statuses() returns integer
language plpgsql set search_path = '' as $$
declare n integer;
begin
  update public.leases set status = 'expired'
   where status = 'active' and end_date is not null and end_date < current_date;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Génération des factures de loyer (droits de l'appelant : la RLS s'applique) ----------
-- Facture d'un bail pour une période (premier jour du mois d'échéance).
-- Montant = loyer mensuel × nombre de mois de la fréquence (1, 3, 6 ou 12).
-- Renvoie l'id de la facture, ou null si elle existait déjà.
create function public.generate_rent_invoice(p_lease uuid, p_period date) returns uuid
language plpgsql set search_path = '' as $$
declare l record; per date := date_trunc('month', p_period)::date; step int; gap int; inv uuid;
begin
  select * into l from public.leases where id = p_lease;
  if not found then raise exception 'Bail introuvable'; end if;
  if l.status <> 'active' then raise exception 'Le bail n''est pas actif'; end if;
  if l.monthly_rent <= 0 then raise exception 'Le loyer du bail doit être supérieur à zéro'; end if;

  step := case l.payment_frequency when 'monthly' then 1 when 'quarterly' then 3 when 'semiannual' then 6 else 12 end;
  if per < date_trunc('month', l.start_date)::date or (l.end_date is not null and per > l.end_date) then
    raise exception 'Période hors de la durée du bail';
  end if;
  gap := (extract(year from per)::int * 12 + extract(month from per)::int)
       - (extract(year from l.start_date)::int * 12 + extract(month from l.start_date)::int);
  if gap % step <> 0 then raise exception 'Cette période ne correspond pas à une échéance de ce bail'; end if;

  insert into public.rent_invoices (organization_id, lease_id, tenant_id, unit_id, amount_due, due_date, billing_period)
  values (l.organization_id, l.id, l.tenant_id, l.unit_id, l.monthly_rent * step,
          per + (l.payment_due_day - 1), per)
  on conflict (lease_id, billing_period) do nothing
  returning id into inv;
  return inv;
end $$;

-- Toutes les factures du mois pour les baux actifs de l'organisation de l'appelant. Renvoie le nombre créé.
create function public.generate_due_invoices(p_month date default current_date) returns integer
language plpgsql set search_path = '' as $$
declare per date := date_trunc('month', p_month)::date; l record; step int; gap int; created int := 0;
begin
  for l in
    select * from public.leases
     where status = 'active' and monthly_rent > 0
       and date_trunc('month', start_date)::date <= per
       and (end_date is null or end_date >= per)
  loop
    step := case l.payment_frequency when 'monthly' then 1 when 'quarterly' then 3 when 'semiannual' then 6 else 12 end;
    gap := (extract(year from per)::int * 12 + extract(month from per)::int)
         - (extract(year from l.start_date)::int * 12 + extract(month from l.start_date)::int);
    if gap % step = 0 and public.generate_rent_invoice(l.id, per) is not null then
      created := created + 1;
    end if;
  end loop;
  return created;
end $$;
