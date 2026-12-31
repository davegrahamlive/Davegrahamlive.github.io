# DGL Marketing Agent

Cloudflare Worker for the Dave Graham Live marketing queue and publishing orchestration.

## Current behavior

- Authenticated queue API backed by the existing Supabase marketing tables.
- `GET /health` reports service and Supabase connectivity.
- `GET /api/publishing/capabilities` reports which platform credentials are present without exposing their values.
- Publishing is **not enabled** by this capability endpoint. It is a read-only readiness check.
- Every real publishing action must verify an approved queue item, retain an approval/audit record, and use an idempotency key before sending anything to a platform.

## Platform approach

| Destination | Intended adapter | Important distinction |
|---|---|---|
| Facebook personal profile | Existing iMac Media Bridge | Preserve the working bridge; the Meta Page API is not a personal-profile publisher. |
| Facebook Page | Meta Graph API | Requires a Page ID and Page access token with the relevant publishing permissions. |
| Instagram | Meta Graph API | Requires an eligible professional account and Meta publishing permissions. |
| TikTok | Content Posting API | Requires user authorization, approved scopes/app configuration, creator settings/consent, and may be limited to private posts until app audit. |
| YouTube | YouTube Data API | Requires OAuth authorization and a resumable media-upload implementation. |

## Environment configuration names

Set secrets only in the Cloudflare Worker secret store, never in GitHub or browser code:

- `AGENT_SECRET`
- `SUPABASE_SERVICE_ROLE_KEY` (or migrate the worker to the current Supabase secret-key model)
- `DGL_BRIDGE_URL`, `DGL_BRIDGE_SECRET`
- `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`, `META_IG_USER_ID`
- `TIKTOK_ACCESS_TOKEN`, `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
- `YOUTUBE_ACCESS_TOKEN`

The capability endpoint shows only whether each required value exists. It never returns secret values.

## Safety gates before enabling dispatch

1. Verify Supabase RLS and storage policies; keep credentials server-side.
2. Use per-platform OAuth tokens with least privilege and a documented refresh/revocation path.
3. Dispatch only rows with `status = approved`, a non-null `approved_at`, and a valid `approved_by`.
4. Claim each queue item atomically and use idempotency keys to prevent duplicate posts.
5. Record provider IDs, final URLs, timestamps, and failures in `dgl_marketing_activity`.
6. Never auto-publish drafts or items awaiting approval.
7. Test each provider privately / in a test account before enabling production posting.

## Current status

This branch contains a capability/readiness endpoint only. It does not yet send posts to any social platform. No live social credentials were added, no provider was contacted, and no post was published.
