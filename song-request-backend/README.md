# Dave Graham Live — Song Request and Catalog Admin

This folder contains source for a separate Google Apps Script web app. It is not executed by GitHub Pages. Keep the Apps Script project and spreadsheet private.

## What it does

- Stores the canonical song catalog in a private Google Sheet tab named `Songs`.
- Seeds that tab with the existing 379-song catalog on first setup.
- Provides a password-protected Admin area with **Live Show Controls**, **Song Catalog**, and **Requests** sections.
- Show Mode defaults to OFF. Dave can switch it ON for a performance and OFF afterward; the server enforces the setting, not just the public page.
- Lets Dave add, edit, and remove songs without editing GitHub files.
- Publishes a read-only catalog feed for the public Song List page.
- Stores guest requests in a separate `Requests` tab, including the guest's email address for Dave's private request dashboard, and tracks New, Accepted, Played, or Unable.
- The guest newsletter checkbox submits the same email to the same MailerLite account and signup form used on the Contact page. It is optional and is triggered only by explicit consent; leaving it unchecked does not subscribe the guest.
- Existing request sheets gain an `Email` column automatically when the Admin request list is opened or a new request is submitted; older records remain intact and have a blank email.
- Turning Show Mode OFF closes new submissions but does not delete prior request records or contribution details.
- Allows up to three songs without a contribution. Four or more require a $20+ cash tip already placed in the tip jar; the guest's declaration is recorded for Dave to verify.
- Validates all editable catalog text against spreadsheet-formula prefixes and serializes catalog removals and request-status updates to avoid overlapping writes.

Venmo is intentionally out of the current workflow. The contribution field is kept extensible for a future payment option.

## One-time setup (Dave must authorize)

1. Sign in to the Google account that should own the spreadsheet and Apps Script.
2. Create a project at [script.google.com](https://script.google.com/).
3. Replace the default `Code.gs` with this folder's `Code.gs`.
4. Add an HTML file named exactly `Dashboard` and paste this folder's `Dashboard.html`.
5. Add a script file named `CatalogSeed` and paste this folder's `CatalogSeed.gs`.
6. In **Project Settings → Script Properties**, add `DASHBOARD_PASSWORD` with a strong, unique password of at least 16 characters. Setup will stop if it is missing or shorter.
7. Before deploying, run `setupRequestSystem` once and approve Google's authorization prompt. It creates the private spreadsheet, a `Requests` tab, and a `Songs` tab seeded with the existing catalog. Setup seeds only an empty `Songs` tab and does not overwrite existing request or catalog rows.
8. Select **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy and copy the web-app URL ending in `/exec`.

The public website uses the endpoint to read the public song catalog, display whether Show Mode is open, and submit requests only while Show Mode is ON. The spreadsheet and Admin functions remain private behind the password.

## Connect the feature-branch website

In `songs/index.html`, `APP_SCRIPT_URL` is currently prefilled with a Google Apps Script `/exec` URL. That URL has not yet been verified against the active deployment. Before launch, Dave must confirm it is the correct current deployment URL; if a new deployment is created, replace the value in `APP_SCRIPT_URL`. This enables the public catalog feed, request submissions, and the small Admin link at the bottom of the Song List page.

## Admin access

Open the deployed URL with `?view=dashboard` appended. Bookmark it on the stage iPad if useful. Keep the URL and password private.

The dashboard checks for new requests approximately every 15 seconds while the page is open and visible. On the iPad, open the dashboard, sign in, tap **Sound alerts: OFF** to enable and test the chime, and keep the dashboard on screen with the device awake during the show. This is an in-page polling and sound alert, not an operating-system push notification; backgrounded or sleeping tabs may pause checks.

## Pre-launch test checklist

After setup and deployment, but before enabling requests at a real show:

1. Confirm the spreadsheet contains the expected catalog and separate Requests tab.
2. Open the public Song List and verify the live catalog feed loads.
3. Confirm Show Mode is OFF by default and the guest submit control is unavailable.
4. Turn Show Mode ON in Admin; refresh the public Song List and verify requests become available.
5. Submit a request with the newsletter box unchecked; confirm the request appears with the guest email in the private dashboard and no newsletter signup is triggered.
6. Submit a test request with the newsletter box checked; confirm the email is sent through the same MailerLite signup form used on the Contact page.
7. Submit one request with one song and one with three songs; confirm both appear in Requests.
8. Submit four songs without selecting the cash-tip claim and confirm the public form blocks it; select the claim and confirm the record is clearly marked for Dave to verify.
9. Try a duplicate submission and confirm the duplicate guard responds.
10. Change a request through New, Accepted, Played, and Unable; refresh and confirm the saved status persists.
11. Add, edit, and remove a test catalog entry; confirm removal is an inactive flag and does not erase history.
12. Turn Show Mode OFF; verify new submissions are rejected server-side and prior requests remain.
13. On the iPad, sign in to Admin, enable the sound alert, lock/unlock only during a controlled test, and confirm new requests are detected while the dashboard remains open and visible.

Do not use real guest data during these tests. Use clearly labeled test names and remove test catalog entries afterward. Keep the dashboard password private.

## Payment scope

Venmo is deferred. Up to three songs are contribution-free; four or more require a $20+ cash tip already placed in the tip jar. The system records the guest's claim, not independent proof of payment.

## Release boundary

All implementation stays on `feature/song-request-system`. Do not merge to `main`, publish the GitHub Pages changes, or announce the feature until Dave has reviewed and explicitly approved it. Apps Script deployment and website publication are separate steps.
