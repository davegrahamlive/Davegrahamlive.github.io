# DGL Control Center (development)

This directory is a separate development surface for a remote-first Dave Graham Live operations workspace.

## Current prototype

- Reuses the existing Supabase project and `dgl_marketing_queue` / `dgl_marketing_activity` tables.
- Uses Supabase Auth magic-link sign-in and checks membership in `admin_users`.
- Supports drafting content, media upload, approval requests, queue review, and approval.
- Does not publish to any social platform. It does not call Metricool, Cloudflare, TinyFish, or the iMac Media Bridge.
- The page is intentionally not linked from the public site.

## Next engineering steps

1. Verify the existing RLS policies and storage bucket policies for every operation used by this page.
2. Replace the copied sign-in callback URL with the final authenticated route once the hosting path is chosen.
3. Add a server-side publishing adapter interface. Never put social tokens, Supabase secret/service-role keys, or provider credentials in this static page or Git history.
4. Implement and test one platform adapter at a time, beginning with the best-supported official publishing API.
5. Add signed, idempotent job dispatch and delivery receipts for the iMac bridge only if a platform needs browser-based publishing.
6. Add audit events, retry/backoff, and explicit approval gates before enabling any live publishing.
7. Run security and mobile usability tests before opening a pull request for production.

## Deployment

This branch is not merged to `main`; GitHub Pages will not publish it as the production site. Do not merge or enable a Pages preview until authentication redirect URLs and access policies are reviewed.
