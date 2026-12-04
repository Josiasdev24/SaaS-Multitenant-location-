-- =====================================================================
-- 0006 — STOCKAGE PRIVÉ ET DROITS D'ACCÈS
-- Buckets privés ; chemin = <organization_id>/<fichier>. Lecture : propriétaire de l'organisation.
-- Écriture : propriétaire avec abonnement actif (logos : propriétaire seul).
-- Le super-administrateur n'a aucun accès aux fichiers privés des clients.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('org-logos',       'org-logos',       false,  2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('property-images', 'property-images', false,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('documents',       'documents',       false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

-- Convertit un texte en uuid, ou renvoie null (jamais d'erreur).
create function public.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

do $$
declare b text;
begin
  foreach b in array array['org-logos', 'property-images', 'documents']
  loop
    execute format('create policy %I on storage.objects for select to authenticated
      using (bucket_id = %L and public.try_uuid((storage.foldername(name))[1]) in (select public.my_organizations()))',
      b || '_read', b);
    execute format('create policy %I on storage.objects for insert to authenticated
      with check (bucket_id = %L and public.%s(public.try_uuid((storage.foldername(name))[1])))',
      b || '_insert', b, case when b = 'org-logos' then 'is_owner' else 'can_write' end);
    execute format('create policy %I on storage.objects for update to authenticated
      using (bucket_id = %L and public.%s(public.try_uuid((storage.foldername(name))[1])))
      with check (bucket_id = %L and public.%s(public.try_uuid((storage.foldername(name))[1])))',
      b || '_update', b, case when b = 'org-logos' then 'is_owner' else 'can_write' end,
      b, case when b = 'org-logos' then 'is_owner' else 'can_write' end);
    execute format('create policy %I on storage.objects for delete to authenticated
      using (bucket_id = %L and public.%s(public.try_uuid((storage.foldername(name))[1])))',
      b || '_delete', b, case when b = 'org-logos' then 'is_owner' else 'can_write' end);
  end loop;
end $$;

-- ---------- Droits sur les tables ----------
-- Anonyme : rien. Connecté : seulement ce qu'il faut ; les écritures sensibles passent par des fonctions.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on public.organization_members      from authenticated;
revoke insert, update, delete, truncate on public.subscriptions             from authenticated;
revoke insert, update, delete, truncate on public.subscription_payments     from authenticated;
revoke insert, update, delete, truncate on public.receipts                  from authenticated;
revoke insert, update, delete, truncate on public.audit_log                 from authenticated;
revoke all on public.receipt_counters from authenticated;
revoke all on public.super_admins     from authenticated;
revoke insert, delete, truncate on public.organizations from authenticated;
revoke update, delete, truncate on public.rent_payments from authenticated;     -- défense en plus de la RLS
revoke insert, truncate on public.notifications from authenticated;
-- Profil : seulement ces colonnes (l'e-mail suit le compte d'authentification).
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
-- Notification : seul « lu / non lu » se modifie.
revoke update on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

-- ---------- Droits sur les fonctions ----------
-- Tout est refusé à l'anonyme ; les connectés peuvent appeler les fonctions publiques
-- (chacune revérifie l'appelant). Les fonctions internes ne sont appelables par personne
-- (elles tournent dans les déclencheurs et les autres fonctions).
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;

revoke execute on function public.next_receipt_number(uuid) from authenticated;
revoke execute on function public._sub_state(uuid)          from authenticated;
revoke execute on function public.handle_new_user()         from authenticated;
revoke execute on function public.audit_row()               from authenticated;

-- Les fonctions créées plus tard ne sont jamais appelables par l'anonyme par défaut.
alter default privileges in schema public revoke execute on functions from public, anon;
