-- =====================================================================
-- 0010 — Fonctions de déclencheur : non appelables par les connectés.
-- Elles ne servent que dans les triggers (le droit EXECUTE n'est vérifié qu'à la création du trigger).
-- =====================================================================
revoke execute on function public.rent_invoices_before_insert() from public, anon, authenticated;
revoke execute on function public.rent_payments_before_insert() from public, anon, authenticated;
revoke execute on function public.rent_payments_after()         from public, anon, authenticated;
