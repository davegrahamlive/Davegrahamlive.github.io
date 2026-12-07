# Dave Graham Live — Supabase Song Request Backend

This is the replacement backend for the Song Request feature. It is being developed on the `feature/song-request-system` branch alongside the existing Google Apps Script service. Do not switch the live website or disable Apps Script until Dave approves the cutover.

## Supabase project

- Project: `dgl-song-requests`
- Project ref: `slmunjihfwabskjqrofn`
- Region: US East (Northern Virginia)
- Edge Function: `song-requests`
- Public API URL: `https://slmunjihfwabskjqrofn.supabase.co/functions/v1/song-requests`

The publishable key is intentionally used in browser code. Never place a Supabase secret/service-role key in this repository or any public page.

## Current database

- `songs`: 379 active catalog rows.
- `requests`: one row per request submission.
- `request_songs`: requested song snapshots, preserving the submitted title/artist.
- `app_settings`: Show Mode and four-hour automatic shutoff.
- `admin_users`: allowlist of authenticated dashboard users.

BPM is intentionally excluded from the schema, seed data, public Song List integration, and Admin dashboard.

All public-schema tables have Row Level Security enabled. Anonymous visitors can read active songs only. Requests, settings, and administrator membership are not publicly readable. Request submission is handled by the Edge Function, not by direct anonymous table inserts.

## Request rules

- 1–30 songs per submission.
- Four or more songs require the guest to confirm that a $20+ cash tip has already been placed in the tip jar.
- A request is not a guarantee; Dave decides whether and when to play it.
- Statuses: New, Accepted, Played, Unable.
- Email is required by the current form, but the database retains it only when the guest explicitly checks the newsletter-consent box.
- Newsletter signup continues to use the existing MailerLite embedded form (form ID `kOe1Kh`), matching the Contact page.
- Show Mode is enforced server-side and automatically expires exactly four hours after it is enabled.
- Submission keys make a retry of the same form submission idempotent.

## Admin setup still required

1. In Supabase Dashboard, open **Authentication → URL Configuration**.
2. Add `https://davegrahamlive.com/song-request-backend/admin.html` to the allowed redirect URLs.
3. Once the admin page is published for testing, Dave signs in with `Davegrahamlive@gmail.com` using the emailed magic link.
4. After the first successful sign-in creates the Auth user, add that user to the allowlist by running this once in the SQL Editor:

```sql
insert into public.admin_users (user_id)
select id
from auth.users
where lower(email) = lower('Davegrahamlive@gmail.com')
on conflict (user_id) do nothing;
```

The dashboard rejects every authenticated account that is not in `admin_users`.

## Files

- `migrations/`: database schema and idempotency migrations, matching the deployed migration versions.
- `seed.sql`: reproducible 379-song seed catalog; BPM omitted.
- `functions/song-requests/index.ts`: public catalog and request endpoint plus authenticated admin actions.
- `../song-request-backend/admin.html`: email-link Admin dashboard.
- `../songs/index.html`: branch-only public Song List integration.

## Safe rollout

The current Apps Script deployment remains live and unchanged. This branch's public page points at Supabase only when the branch is published. Test catalog loading, request submission, newsletter opt-in, request status changes, song editing, Show Mode, and the four-hour shutoff before approving a production cutover.
