revoke all on public.requests from anon, authenticated;
revoke all on public.request_songs from anon, authenticated;
revoke all on public.app_settings from anon, authenticated;
revoke all on public.admin_users from anon, authenticated;
revoke insert, update, delete on public.songs from anon, authenticated;
grant select on public.songs to anon, authenticated;
