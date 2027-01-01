# Dave Graham Live Marketing Agent

Cloudflare Worker for the private, chat-oriented publishing workflow.

## API

All `/api/*` routes require a bearer token. The existing `AGENT_SECRET` is accepted for the private agent route; the existing signed-in admin session remains accepted for dashboard compatibility.

- `GET /health` — public health and Supabase connectivity check.
- `GET /api/status` — configuration status.
- `POST /api/media` — upload raw image/video bytes. Set `Content-Type` to one of the supported media types and `X-Filename` to the original filename. The endpoint returns `media_path` and a public `media_url`.
- `POST /api/posts` — create a post awaiting approval. JSON fields: `title`, `caption`, `platforms`, optional `content_type`, `media_path`, `media_url`, `scheduled_at`, `campaign`, `notes`.
- `GET /api/posts` — list posts; optional `?status=...`.
- `POST /api/posts/:id/approve` — approve an awaiting-approval post. With agent-secret auth, the JSON body must include `{"approval_confirmed":true}`.
- `POST /api/posts/:id/archive` — archive an unpublished post.
- `POST /api/posts/:id/publish` — deliberately returns a disabled response until a destination integration is implemented and tested.

## Media limits and safety

- Bucket: `dgl-marketing-media`.
- Accepted types: MP4, QuickTime/MOV, WebM, JPEG, PNG, WebP.
- Current per-file limit: 50 MiB (matches the existing Supabase bucket setting).
- The API does not delete media. Cleanup must only be added after confirmed successful publication.
- Publishing is disabled. Approval does not publish anything.
- The existing dashboard endpoints (`/api/queue`, `/api/status`, and legacy queue actions) remain available for backward compatibility.

## Deployment and verification

The source is in `src/index.js`; deploy through the existing Cloudflare Worker deployment configuration. After deployment, verify `GET /health`, then use an authenticated client to test upload, post creation, approval, archive, and the intentionally disabled publish response. Do not test by publishing to a real social account until the destination workflow is explicitly enabled.
