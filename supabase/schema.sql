-- ============================================================
-- SELESTIC AUTO — schéma Supabase
-- À coller dans : Supabase > SQL Editor > New query > Run
-- ============================================================

-- 1) DEMANDES (devis, rendez-vous, simulateur) ----------------
create table if not exists public.requests (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('devis','rdv','simulateur')),
  status     text not null default 'nouveau' check (status in ('nouveau','en_cours','traite','archive')),
  nom        text not null check (char_length(nom)  between 1 and 120),
  email      text not null check (char_length(email) between 3 and 200),
  tel        text not null check (char_length(tel)   between 3 and 40),
  summary    text not null default '' check (char_length(summary) <= 6000),
  details    jsonb not null default '{}'::jsonb,
  sim        jsonb,
  photos     text[] not null default '{}' check (coalesce(array_length(photos,1),0) <= 6),
  note       text not null default ''
);
create index if not exists requests_created_idx on public.requests (created_at desc);

alter table public.requests enable row level security;

drop policy if exists "anon peut créer une demande" on public.requests;
create policy "anon peut créer une demande" on public.requests
  for insert to anon
  with check (status = 'nouveau' and note = '');

drop policy if exists "admin gère les demandes" on public.requests;
create policy "admin gère les demandes" on public.requests
  for all to authenticated using (true) with check (true);

-- 2) STOCK -----------------------------------------------------
create table if not exists public.stock (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  cat         text not null check (char_length(cat) between 1 and 60),
  nom         text not null check (char_length(nom) between 1 and 120),
  description text not null default '',
  matiere     text not null default '',
  couleur     text not null default '',
  prix        numeric(10,2),
  image_url   text not null default '',
  published   boolean not null default true,
  sort        int not null default 0
);

alter table public.stock enable row level security;

drop policy if exists "public lit le stock publié" on public.stock;
create policy "public lit le stock publié" on public.stock
  for select to anon, authenticated using (published = true);

drop policy if exists "admin gère le stock" on public.stock;
create policy "admin gère le stock" on public.stock
  for all to authenticated using (true) with check (true);

-- 3) STORAGE (photos) -----------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('request-photos', 'request-photos', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('stock',          'stock',          true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anon envoie des photos de demande" on storage.objects;
create policy "anon envoie des photos de demande" on storage.objects
  for insert to anon with check (bucket_id = 'request-photos');

drop policy if exists "admin gère les fichiers" on storage.objects;
create policy "admin gère les fichiers" on storage.objects
  for all to authenticated
  using (bucket_id in ('request-photos','stock'))
  with check (bucket_id in ('request-photos','stock'));

-- 4) E-MAIL DE NOTIFICATION (Resend) --------------------------
-- À exécuter APRÈS avoir déployé la fonction "notify-request"
-- (voir supabase/LISEZMOI.md). Remplacer <MOT_DE_PASSE_WEBHOOK>
-- par la même valeur que le secret WEBHOOK_SECRET de la fonction.
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_new_request() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url     := 'https://yvaenjhaxnpfdprscsyq.supabase.co/functions/v1/notify-request',
    headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret','<MOT_DE_PASSE_WEBHOOK>'),
    body    := jsonb_build_object('record', to_jsonb(new))
  );
  return new;
end $$;

drop trigger if exists on_request_created on public.requests;
create trigger on_request_created after insert on public.requests
  for each row execute function public.notify_new_request();

-- ============================================================
-- 5) PLANNING (jours fermés) + RÉALISATIONS (photos ajoutées par le client)
-- ============================================================
create table if not exists public.closed_days (
  day    date primary key,
  reason text not null default ''
);
alter table public.closed_days enable row level security;
drop policy if exists "public lit les jours fermés" on public.closed_days;
create policy "public lit les jours fermés" on public.closed_days for select to anon, authenticated using (true);
drop policy if exists "admin gère les jours fermés" on public.closed_days;
create policy "admin gère les jours fermés" on public.closed_days for all to authenticated using (true) with check (true);

create table if not exists public.gallery (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  cat         text not null,
  titre       text not null check (char_length(titre) between 1 and 120),
  vehicule    text not null default '',
  prestation  text not null default '',
  matieres    text not null default '',
  couleurs    text not null default '',
  temps       text not null default '',
  image_url   text not null,
  published   boolean not null default true,
  sort        int not null default 0
);
alter table public.gallery enable row level security;
drop policy if exists "public lit la galerie" on public.gallery;
create policy "public lit la galerie" on public.gallery for select to anon, authenticated using (published = true);
drop policy if exists "admin gère la galerie" on public.gallery;
create policy "admin gère la galerie" on public.gallery for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('gallery', 'gallery', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin gère les fichiers" on storage.objects;
create policy "admin gère les fichiers" on storage.objects
  for all to authenticated
  using (bucket_id in ('request-photos','stock','gallery'))
  with check (bucket_id in ('request-photos','stock','gallery'));
