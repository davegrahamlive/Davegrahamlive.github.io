-- DGL marketing agent foundation: isolated queue, activity log, and media bucket.
create table if not exists public.dgl_marketing_queue (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text not null default '',
  platforms text[] not null default '{}',
  content_type text not null default 'post' check (content_type in ('post','reel','story','short','video','text')),
  media_path text,
  media_url text,
  scheduled_at timestamptz,
  timezone text not null default 'America/New_York',
  status text not null default 'draft' check (status in ('draft','awaiting_approval','approved','scheduled','published','failed','archived')),
  approval_requested_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  metricool_post_id text,
  campaign text,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dgl_marketing_queue_status_date_idx on public.dgl_marketing_queue(status, scheduled_at);
create index if not exists dgl_marketing_queue_created_idx on public.dgl_marketing_queue(created_at desc);

create table if not exists public.dgl_marketing_activity (
  id bigint generated always as identity primary key,
  queue_id uuid references public.dgl_marketing_queue(id) on delete cascade,
  event text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists dgl_marketing_activity_queue_idx on public.dgl_marketing_activity(queue_id, created_at desc);

alter table public.dgl_marketing_queue enable row level security;
alter table public.dgl_marketing_activity enable row level security;

drop policy if exists "DGL admin manages marketing queue" on public.dgl_marketing_queue;
create policy "DGL admin manages marketing queue" on public.dgl_marketing_queue for all to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "DGL admin reads marketing activity" on public.dgl_marketing_activity;
create policy "DGL admin reads marketing activity" on public.dgl_marketing_activity for select to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "DGL admin writes marketing activity" on public.dgl_marketing_activity;
create policy "DGL admin writes marketing activity" on public.dgl_marketing_activity for insert to authenticated
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dgl-marketing-media', 'dgl-marketing-media', true, 52428800,
  array['video/mp4','video/quicktime','video/webm','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "DGL admin uploads marketing media" on storage.objects;
create policy "DGL admin uploads marketing media" on storage.objects for insert to authenticated
with check (bucket_id = 'dgl-marketing-media' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "DGL admin updates marketing media" on storage.objects;
create policy "DGL admin updates marketing media" on storage.objects for update to authenticated
using (bucket_id = 'dgl-marketing-media' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (bucket_id = 'dgl-marketing-media' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "DGL admin deletes marketing media" on storage.objects;
create policy "DGL admin deletes marketing media" on storage.objects for delete to authenticated
using (bucket_id = 'dgl-marketing-media' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
