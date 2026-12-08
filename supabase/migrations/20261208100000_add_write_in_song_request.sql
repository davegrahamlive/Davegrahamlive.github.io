alter table public.requests
  add column if not exists write_in_request text;

alter table public.requests
  drop constraint if exists requests_write_in_request_length_check;

alter table public.requests
  add constraint requests_write_in_request_length_check
  check (write_in_request is null or char_length(write_in_request) <= 200);
