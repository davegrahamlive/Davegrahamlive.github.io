# Dave Graham Live — Song Request System

## Goal
Add a mobile-first song request experience to the existing catalog at `/songs/`. Keep the public website on GitHub Pages and keep all development on `feature/song-request-system` until Dave explicitly approves release.

## Existing site facts
- The song catalog is currently a self-contained `songs/index.html` with an inline JavaScript song array (379 entries at initial inspection).
- Existing catalog search and filters should be preserved.
- The contact page's Formspree event inquiry and MailerLite signup are separate workflows and must not be repurposed for song requests.

## Guest experience
1. Browse and search the existing catalog.
2. Select songs into a request list.
3. Enter a first name and review the request before submitting.
4. Show clear contribution rules before submission:
   - Up to three songs: contribution optional.
   - Four or more songs: $20 minimum contribution.
   - A guest who has already placed at least $20 in Dave's physical tip jar can choose the cash-tip option instead of paying through Venmo again.
5. Explain that requests are not guarantees; Dave decides whether and when to play them.
6. After submission, show a confirmation and links back into Dave Graham Live: upcoming events, promo video, reviews, mailing list, and merchandise.

## Dave's stage workflow
- Private dashboard, not linked publicly or exposed without authentication.
- Show incoming requests in near-real time.
- Include guest name, selected songs, submission time, contribution method/claim, and status.
- Statuses: New, Accepted, Played, Unable.
- Cash and Venmo contributions must be recorded distinctly.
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

## Current checkpoint
Branch created from `main`; the existing catalog and related pages inspected. No application code or backend has been changed yet.
