create extension if not exists pgcrypto;
create table public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  original_year smallint,
  decade text,
  genre text not null default '',
  categories text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint songs_title_artist_unique unique (title, artist)
);
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  submitted_at timestamptz not null default now(),
  first_name text not null,
  contribution_type text not null default 'none' check (contribution_type in ('none','cash')),
  contribution_note text not null default 'None',
  status text not null default 'New' check (status in ('New','Accepted','Played','Unable')),
  newsletter_consent boolean not null default false,
  email text,
  submission_key uuid,
  constraint requests_email_consent_check check (
    (newsletter_consent = true and email is not null) or
    (newsletter_consent = false and email is null)
  )
);
create unique index requests_submission_key_unique on public.requests (submission_key) where submission_key is not null;
create table public.request_songs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  song_title text not null,
  artist text not null,
  sort_order smallint not null,
  created_at timestamptz not null default now(),
  constraint request_songs_order_unique unique (request_id, sort_order)
);
create table public.app_settings (
  singleton boolean primary key default true check (singleton = true),
  show_mode_enabled boolean not null default false,
  show_mode_enabled_at timestamptz,
  auto_off_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
insert into public.app_settings (singleton, show_mode_enabled, show_mode_enabled_at, auto_off_at)
values (true, false, null, null) on conflict (singleton) do nothing;
alter table public.songs enable row level security;
alter table public.requests enable row level security;
alter table public.request_songs enable row level security;
alter table public.app_settings enable row level security;
alter table public.admin_users enable row level security;
grant select on public.songs to anon, authenticated;
grant select, insert, update, delete on public.songs to authenticated;
grant select, update on public.requests to authenticated;
grant select on public.request_songs to authenticated;
grant select, update on public.app_settings to authenticated;
grant select on public.admin_users to authenticated;
create policy "Public can read active songs" on public.songs for select to anon, authenticated
using (active = true or exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can insert songs" on public.songs for insert to authenticated
with check (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can update songs" on public.songs for update to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())))
with check (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can delete songs" on public.songs for delete to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can read requests" on public.requests for select to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can update requests" on public.requests for update to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())))
with check (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can read request songs" on public.request_songs for select to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can read settings" on public.app_settings for select to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can update settings" on public.app_settings for update to authenticated
using (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())))
with check (exists (select 1 from public.admin_users au where au.user_id = (select auth.uid())));
create policy "Admins can read own admin membership" on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));
create index requests_submitted_at_idx on public.requests (submitted_at desc);
create index requests_status_idx on public.requests (status);
create index request_songs_request_id_idx on public.request_songs (request_id, sort_order);
create index songs_active_title_idx on public.songs (active, title);