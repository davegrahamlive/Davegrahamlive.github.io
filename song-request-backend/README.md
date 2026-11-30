# Song Request Service — setup and deployment

All files in this folder are source files for a separate Google Apps Script project. They are **not** executed by GitHub Pages. Keep the Apps Script project private.

## What it provides

- Public guest submission endpoint that accepts the song request form.
- Google Sheet storage, created automatically by the one-time setup function.
- Server-side checks for guest name, song data, duplicates, and the four-song contribution rule.
- A private password-protected dashboard at the web-app URL with `?view=dashboard`.
- Request status tracking: New, Accepted, Played, Unable.
- Cash-tip selections are recorded as guest claims for Dave to verify in person. Venmo is not automatically verified.

## One-time setup (Dave must authorize)

1. Sign in to the Google account that should own the request spreadsheet and Apps Script.
2. Create a new project at [script.google.com](https://script.google.com/).
3. Replace the default `Code.gs` with this folder's `Code.gs`.
4. Add an HTML file named exactly `Dashboard` and paste this folder's `Dashboard.html` into it.
5. In **Project Settings → Script Properties**, add:
   - Property: `DASHBOARD_PASSWORD`
   - Value: a strong, unique password used only for this dashboard.
6. In the editor, select and run `setupRequestSystem`. Review and approve Google's authorization prompt. This creates the private request spreadsheet and stores its ID in Script Properties.
7. Select **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy and copy the web-app URL ending in `/exec`.
8. Keep the spreadsheet private. Do not publish its sharing link.

The web app must be accessible to guests for public submissions. The dashboard still requires the separate password. Anyone who knows the web-app URL can submit a request, but cannot read the spreadsheet or dashboard without the password.

## Connect the website

In `songs/index.html`, find:

```js
const REQUEST_ENDPOINT = "";
```

Replace the empty string with the deployed `/exec` URL. Commit that change only to `feature/song-request-system`.

The song page uses the existing repository file `Venmo QR code.jpg` to display Dave's payment QR when a guest chooses Venmo. Guests must send the contribution separately; this system records their selected method but does not verify Venmo payments.

## Dashboard

Open the deployed web-app URL with `?view=dashboard` appended, for example:

```
https://script.google.com/macros/s/DEPLOYMENT_ID/exec?view=dashboard
```

Sign in with the password stored in Script Properties. Keep this URL and password private.

## Important release boundary

Do not merge this branch into `main), publish a new GitHub Pages deployment, or announce the feature until Dave has reviewed and explicitly approved it. Updating the Apps Script deployment and configuring the endpoint are separate from the public website release.
