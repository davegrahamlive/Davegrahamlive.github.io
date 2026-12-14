# Video Streaming Page — Product & Implementation Spec

**Repository:** davegrahamlive/Davegrahamlive.github.io  
**Working branch:** `feature/video-streaming-page`  
**Status:** Design agreed; implementation not started.

## Goal

Add a video-streaming experience that feels like a natural second panel/page connected to the existing Song List. Visitors should be able to move between browsing/requesting songs and watching Dave Graham Live without losing the live performance.

## Capture and streaming setup

- Primary camera: Zoom Q2n-4K.
- Computer: Lenovo laptop, believed to be running Windows 11 (verify during setup).
- Two-camera capability is desired: primary Q2n-4K plus a second camera, with OBS Studio as the planned production/streaming software.
- OBS should support switching between camera angles and, if useful, a picture-in-picture layout. The second camera model and connection method are not yet selected.
- Source format: landscape 16:9.
- Destination: YouTube livestream.
- Target presentation: responsive video that uses the available screen well on desktop, laptop, and mobile.
- On phones, landscape orientation is recommended for the largest viewing area, but do not force rotation or make portrait viewing unusable.
- Confirm Q2n-4K webcam/capture mode, second-camera compatibility, audio routing, resolution/frame rate, synchronization, and upload bandwidth before finalizing setup instructions.
- Avoid buying additional hardware until the Q2n-4K and laptop have been tested.

## Site-wide WATCH link and LIVE NOW sticker in the navigation

- Add a permanent **WATCH** link to the shared main navigation on every page, placed immediately beside **SONG LIST**. WATCH opens the Streaming page.
- Keep **SONG LIST** unchanged and clearly separate; it continues to open the song catalog.
- The Streaming page is always discoverable through WATCH, whether Dave is live or offline. It displays the active YouTube livestream when live and the designated promotional video when offline.
- When Dave's YouTube livestream is confirmed active, show a small, noticeable **LIVE NOW** sticker-style button in the shared header/navigation, positioned directly above **WATCH**.
- Use the extra vertical space in the header created by the LOGO3 logo being taller than the navigation text; do not increase the overall header height or push page content down if the existing layout allows.
- The LIVE NOW treatment should feel like a playful, slightly tilted, hand-drawn/shaky sticker rather than a conventional nav link or a large pop-up. Keep it legible and consistent with the site's dark, gold/yellow, and blue visual identity.
- Activating the LIVE NOW sticker also takes the visitor directly to the Streaming page.
- When no livestream is active, remove the LIVE NOW sticker entirely; WATCH remains in the navigation with no empty sticker space or inactive placeholder.
- Show/hide state must use the same reliable live-status detection as the Streaming page, rather than a separate or inconsistent check.
- When the livestream ends, remove the sticker automatically. The Streaming page then displays the designated promotional video.
- Make the link and sticker accessible and usable on desktop and mobile. On narrow mobile layouts, adapt their placement within the responsive header/menu so WATCH remains easy to find without crowding, wrapping, or breaking navigation.
- Do not use a homepage pop-up; the site-wide navigation link and conditional sticker are the site-wide discovery mechanism.

## Navigation and page relationship

- The streaming experience should be reachable by swiping from the Song List page.
- Provide a visible navigation affordance as well; swipe must not be the only way to discover or reach the page.
- Provide an obvious way to return to the Song List.
- Preserve the visitor's place, search, filters, and in-progress song-request workflow when moving between the two pages.
- The transition should feel like two connected areas of the same Dave Graham Live site, not an unrelated external destination.
- The embedded YouTube player should remain within the website experience.

## Playback rules — important distinction

The behavior depends on whether the displayed content is a current livestream or the between-stream promotional video.

### Current livestream

1. The visitor enters the streaming page. Do not autoplay; show the player and let the visitor press Play.
2. Once started, the livestream plays with sound.
3. If the visitor swipes to the Song List to browse or request a song, the livestream must continue playing with sound.
4. Do not pause, mute, unload, or otherwise interrupt the livestream when navigating to the Song List.
5. The visitor can return to the streaming page and continue watching the same live broadcast.
6. No Engage button, Return to Live audio control, or automatic mute behavior is wanted.

**Reason:** A viewer may want to keep watching and listening to the performance while browsing the catalog and submitting a song request.

### Between-stream promotional video

1. When no livestream is active, show Dave's own edited promotional video, approximately 15–20 minutes long.
2. This polished promo replaces the previous idea of showing the latest archived performance livestream.
3. Do not autoplay; require the visitor to press Play.
4. If the visitor leaves the streaming page for the Song List while the promo is playing, pause it.
5. When the visitor returns to the streaming page, leave the promo paused. Do not automatically resume it.
6. The visitor must press Play to continue.
7. The promo should be hosted/embedded in a reliable way that supports the desired player controls and full-screen playback.

### Playback behavior summary

| Visitor action | Current livestream | Between-stream promo |
|---|---|---|
| Enter streaming page | Wait for Play | Wait for Play |
| Press Play | Play with sound | Play |
| Navigate to Song List | Continue with sound | Pause |
| Return to streaming page | Continue same live stream | Remain paused |
| Extra Engage / unmute button | Not wanted | Not needed |

## Live-versus-promo selection

- The page should show the active YouTube livestream when one is currently running.
- When no livestream is active, show Dave's designated 15–20-minute promotional video.
- Do not automatically select the latest YouTube upload; the offline content is a specific promotional video chosen by Dave.
- Prefer an automated live/offline transition so Dave does not have to edit the website after each show.
- Confirm the safest reliable method for detecting the active stream and switching the page between the live player and the designated promo.
- If YouTube API access or channel configuration is required, document the required credentials/settings securely; never commit API secrets to the repository.
- Account for startup/ending transition delays and avoid displaying a broken or empty player while the live state changes.

## Player and responsive presentation

- Use the YouTube embedded player within the streaming page for the live broadcast. The promo may also use YouTube if that is the most reliable hosting choice.
- Support normal player controls and full-screen playback.
- Keep the player responsive and landscape-oriented (16:9 presentation where appropriate).
- Do not autoplay either live or promotional content on page entry.
- Ensure navigation away from the page does not accidentally destroy an active livestream player.
- Promo pause behavior must be tied to page visibility/navigation state, not merely hiding the player visually.
- Test YouTube browser autoplay/audio restrictions and mobile Safari behavior. User-initiated Play is the expected start action.

## Design direction

- Match the existing Dave Graham Live visual identity and site styling.
- Keep the video prominent and the surrounding interface uncluttered.
- Make the live-versus-promo state clear with a small status label (for example, LIVE or PROMO).
- Keep navigation back to the Song List easy to find.
- Do not add an Engage button or any control that mutes/pauses an active livestream when the visitor goes to request a song.

## Acceptance tests

1. A visitor can swipe from Song List to the streaming page and can also find a visible navigation control.
2. Neither a live stream nor the promotional video starts until the visitor presses Play.
3. Start a livestream, swipe to Song List, browse and submit a request: live audio continues uninterrupted.
4. Return to the streaming page: the same live broadcast is still playing.
5. With the promotional video playing, swipe to Song List: the promo pauses.
6. Return to the streaming page: the promo remains paused until Play is pressed again.
7. The page selects an active livestream when available.
8. When offline, the page displays Dave's designated promotional video, not a recent livestream archive or unrelated upload.
9. Song List state and an in-progress request are preserved when navigating between pages.
10. Layout and playback are usable on desktop, laptop, tablet, and mobile Safari, including phone landscape mode.
11. OBS can receive both camera feeds and switch views without disrupting the YouTube stream.
12. Camera audio/video synchronization and stream upload stability are verified in a real test.
13. WATCH appears permanently beside SONG LIST in the shared navigation on every page and opens the Streaming page in both live and offline states. During a confirmed livestream, the LIVE NOW sticker appears directly above WATCH, opens the same page, and disappears automatically when the stream ends. The header does not push page content down, and mobile navigation remains usable.

## Open technical checks before implementation

- Confirm Lenovo is running Windows 11.
- Test the Zoom Q2n-4K as a USB webcam/capture source.
- Select the second camera and verify it works alongside the Q2n-4K in OBS.
- Confirm how performance audio will reach the laptop/stream and how synchronization will be checked.
- Confirm YouTube channel/live-stream settings and the best way to detect the active livestream.
- Decide where the designated promotional video will be hosted and how its URL/ID will be configured.
- Inspect the existing site navigation and Song List implementation before choosing the swipe/navigation integration point.
