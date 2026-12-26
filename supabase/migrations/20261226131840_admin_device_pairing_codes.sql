create table public.admin_device_pairing_codes (
  code_hash text primary key check (length(code_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.admin_device_pairing_codes enable row level security;
revoke all on table public.admin_device_pairing_codes from public, anon, authenticated;
grant all on table public.admin_device_pairing_codes to service_role;
create index admin_device_pairing_codes_pending_expiry_idx
  on public.admin_device_pairing_codes (expires_at)
  where used_at is null;

comment on table public.admin_device_pairing_codes is
  'Short-lived, single-use device pairing credentials; accessible only to the service role.';
