drop policy if exists "Public can read active songs" on public.songs;
create policy "Public can read active songs"
on public.songs for select to anon, authenticated
using (active = true);
