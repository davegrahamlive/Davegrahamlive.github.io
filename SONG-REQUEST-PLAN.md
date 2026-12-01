# Dave Graham Live — Song Request System

## Goal
Add a mobile-first song request experience to the existing catalog at `/songs/`. Keep the public website on GitHub Pages and keep all development on `feature/song-request-system` until Dave explicitly approves release.

## Existing site facts
- The song catalog is currently a self-contained `songs/index.html` with an inline JavaScript song array (379 entries at initial inspection).
- Existing catalog search and filters should be preserved.
- The contact page's Formspree event inquiry and MailerLite signup are separate workflows and must not be repurposed for song requests.

## Guest experience
1. Browse and search the catalog.
2. Select songs into a request list.
3. Enter a first name and review the request.
4. Up to three songs: contribution optional. Four or more: a $20+ cash tip must already have been placed in the tip jar; Dave verifies in person.
5. Requests are not guarantees; Dave decides whether and when to play them.
6. Venmo is deferred as a future convenience.

## Dave's stage workflow
- Private dashboard, not linked publicly or exposed without authentication.
- Show incoming requests in near-real time.
- Include guest name, selected songs, submission time, contribution method/claim, and status.
- Statuses: New, Accepted, Played, Unable.
- Show Mode is a server-controlled ON/OFF switch in the Admin dashboard. It defaults to OFF; guests can browse while OFF, but the server rejects new submissions.
- Turning Show Mode OFF never deletes or clears the Requests history. Existing requests and their contribution records remain available.
- Cash-tip declarations are recorded as claims for Dave to verify. Venmo is deferred.
- Do not represent Venmo as automatically verified unless a payment-provider integration is implemented and tested.

## Initial technical direction
- Preserve the existing catalog data and UI; avoid a broad catalog rewrite.
- Use a server-side submission endpoint backed by Google Sheets / Google Apps Script if that remains the simplest low-cost option.
- Keep secrets and dashboard authorization out of public client-side code.
- Validate request size, name, song IDs, and contribution choice on the server; do not trust client-side checks alone.
- Add rate limiting / spam protection appropriate to the chosen endpoint.
- Treat a guest's cash-tip selection as an attestation/claim for Dave to verify at the venue, not as an automatically verified payment.

## Build and release safeguards
- All implementation commits go only to `feature/song-request-system`.
- Never modify `main` or merge/deploy without Dave's explicit approval.
- Test the guest flow, backend submission, dashboard access, and mobile layout before requesting review.
- Do not expose a public dashboard or embed private credentials in website JavaScript.

## Current checkpoint (2026-11-30)

- Branch: `feature/song-request-system`; no merge to `main` or live deployment.
- Apps Script architecture: a private `Songs` tab is the canonical catalog, with a separate `Requests` tab.
- The initial 379-song catalog is packaged in `CatalogSeed.gs` for one-time import.
- The Admin dashboard contains Song Catalog and Requests sections; catalog actions are password-protected.
- The public Song List uses a read-only JSONP feed from Apps Script when `APP_SCRIPT_URL` is configured, and retains its bundled list as a fallback until then.
- Venmo is out of scope for this build. Up to three songs are contribution-free; four or more require a $20+ cash tip already placed in the tip jar.
- Dave must authorize Apps Script setup and deployment. No live site changes have been published.

- Added server-controlled Show Mode: OFF by default; the Admin dashboard can turn submissions ON/OFF, the public page reflects the state, and the server checks the state again at submission time. Turning it OFF does not delete existing request records.
