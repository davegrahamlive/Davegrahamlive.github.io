# Dave Graham Live — Song Request and Catalog Admin

This folder contains source for a separate Google Apps Script web app. It is not executed by GitHub Pages. Keep the Apps Script project and spreadsheet private.

## What it does

- Stores the canonical song catalog in a private Google Sheet tab named `Songs`.
- Seeds that tab with the existing 379-song catalog on first setup.
- Provides a password-protected Admin area with **Live Show Controls**, **Song Catalog**, and **Requests** sections.
- Show Mode defaults to OFF. Dave can switch it ON for a performance and OFF afterward; the server enforces the setting, not just the public page.
- Lets Dave add, edit, and remove songs without editing GitHub files.
- Publishes a read-only catalog feed for the public Song List page.
- Stores guest requests in a separate `Requests` tab and tracks New, Accepted, Played, or Unable.
- Turning Show Mode OFF closes new submissions but does not delete prior request records or contribution details.
- Allows up to three songs without a contribution. Four or more require a $20+ cash tip already placed in the tip jar; the guest's declaration is recorded for Dave to verify.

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

In `songs/index.html`, find `const APP_SCRIPT_URL = "";` and place the deployed `/exec` URL between the quotes. This enables the public catalog feed, request submissions, and the small Admin link at the bottom of the Song List page.

## Admin access

Open the deployed URL with `?view=dashboard` appended. Bookmark it on the stage iPad if useful. Keep the URL and password private.

The dashboard checks for new requests approximately every 15 seconds while the page is open and visible. On the iPad, open the dashboard, sign in, tap **Sound alerts: OFF** to enable and test the chime, and keep the dashboard on screen with the device awake during the show. This is an in-page polling and sound alert, not an operating-system push notification; backgrounded or sleeping tabs may pause checks.

## Payment scope

Venmo is deferred. Up to three songs are contribution-free; four or more require a $20+ cash tip already placed in the tip jar. The system records the guest's claim, not independent proof of payment.

## Release boundary

All implementation stays on `feature/song-request-system`. Do not merge to `main`, publish the GitHub Pages changes, or announce the feature until Dave has reviewed and explicitly approved it. Apps Script deployment and website publication are separate steps.
