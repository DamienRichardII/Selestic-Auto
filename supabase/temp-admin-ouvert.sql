-- ============================================================
-- MODE TEMPORAIRE : admin.html sans connexion
-- ATTENTION : tant que ce script est actif, N'IMPORTE QUI connaissant l'adresse du site peut
-- lire, modifier et supprimer les demandes clients et le stock. À n'utiliser que sans données réelles,
-- et à désactiver (bloc "RETOUR À LA NORMALE" ci-dessous) avant la mise en ligne.
-- ============================================================

-- ACTIVER
create policy "TEMP anon lit les demandes"      on public.requests for select to anon using (true);
create policy "TEMP anon modifie les demandes"  on public.requests for update to anon using (true) with check (true);
create policy "TEMP anon supprime les demandes" on public.requests for delete to anon using (true);
create policy "TEMP anon gère le stock"         on public.stock    for all    to anon using (true) with check (true);
create policy "TEMP anon envoie images stock"   on storage.objects for insert to anon with check (bucket_id = 'stock');

-- RETOUR À LA NORMALE (à exécuter ensuite, + remettre window.ADMIN_OPEN = false dans admin.html)
-- drop policy "TEMP anon lit les demandes"      on public.requests;
-- drop policy "TEMP anon modifie les demandes"  on public.requests;
-- drop policy "TEMP anon supprime les demandes" on public.requests;
-- drop policy "TEMP anon gère le stock"         on public.stock;
-- drop policy "TEMP anon envoie images stock"   on storage.objects;
