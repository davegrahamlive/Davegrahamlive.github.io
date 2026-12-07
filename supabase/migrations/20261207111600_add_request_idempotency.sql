alter table public.requests add column submission_key uuid;
create unique index requests_submission_key_unique on public.requests (submission_key) where submission_key is not null;
