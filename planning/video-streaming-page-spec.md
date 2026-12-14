# Video Streaming Page — Product & Implementation Spec

**Repository:** davegrahamlive/Davegrahamlive.github.io  
**Working branch:** `feature/video-streaming-page`  
**Status:** Design agreed; implementation not started.

## Goal

Add a video-streaming experience that feels like a natural second panel/page connected to the existing Song List. Visitors should be able to move between browsing/requesting songs and watching Dave Graham Live without losing the live performance.

## Capture and streaming setup

- Camera: Zoom Q2 series camera (exact model and supported USB/capture mode to be confirmed).
- Computer: Lenovo laptop.
- Source format: landscape 16:9.
- Destination: YouTube livestream.
- Target presentation: responsive video that uses the available screen well on desktop, laptop, and mobile.
- On phones, landscape orientation is recommended for the largest viewing area, but do not force rotation or make portrait viewing unusable.
- Confirm the exact Q2 model, capture path, audio routing, resolution/frame rate, and upload bandwidth before finalizing setup instructions.

## Navigation and page relationship

- The streaming experience should be reachable by swiping from the Song List page.
- Provide a visible navigation affordance as well; swipe must not be the only way to discover or reach the page.
- Provide an obvious way to return to the Song List.
- Preserve the visitor's place, search, filters, and in-progress song-request workflow when moving between the two pages.
- The transition should feel like two connected areas of the same Dave Graham Live site, not an unrelated external destination.
- The embedded YouTube player should remain within the website experience.

## Playback rules — important distinction

The behavior depends on whether the displayed video is a current livestream or an archived performance.

### Current livestream

1. The visitor enters the streaming page. Do not autoplay; show the player and let the visitor press Play.
2. Once started, the livestream plays with sound.
3. If the visitor swipes to the Song List to browse or request a song, the livestream must continue playing with sound.
4. Do not pause, mute, unload, or otherwise interrupt the livestream when navigating to the Song List.
5. The visitor can return to the streaming page and continue watching the same live broadcast.
6. No Engage button, Return to Live audio control, or automatic mute behavior is wanted.

**Reason:** A viewer may want to keep watching and listening to the performance while browsing the catalog and submitting a song request.

### Archived performance

1. When no livestream is active, show the most recent archived performance.
2. Do not autoplay; require the visitor to press Play.
3. If the visitor leaves the streaming page for the Song List, pause the archived video.
4. When the visitor returns to the streaming page, leave the archive paused. Do not automatically resume it.
5. The visitor must press Play to continue.

### Playback behavior summary

| Visitor action | Current livestream | Archived performance |
|---|---|---|
| Enter streaming page | Wait for Play | Wait for Play |
| Press Play | Play with sound | Play |
| Navigate to Song List | Continue with sound | Pause |
| Return to streaming page | Continue same live stream | Remain paused |
| Extra Engage / unmute button | Not wanted | Not needed |

## Live-versus-archive selection

- The page should show the active YouTube livestream when one is currently running.
- When no livestream is active, show the latest completed livestream recording/archive.
- Select the most recent *performance livestream archive*, not simply the most recently uploaded YouTube video. Promotional clips or unrelated uploads must not replace the replay.
- Prefer an automated live/offline transition so Dave does not have to edit the website after each show.
- Confirm the safest reliable method for detecting the active stream and identifying the latest completed livestream archive. If YouTube API access or channel configuration is required, document the required credentials/settings securely; never commit API secrets to the repository.
- Account for YouTube archive processing delay after a livestream ends. Until the new archive is ready, use a sensible fallback rather than displaying a broken player.

## Player and responsive presentation

- Use the YouTube embedded player within the streaming page.
- Support normal YouTube playback controls and full-screen playback.
- Keep the player responsive and landscape-oriented (16:9 presentation where appropriate).
- Do not autoplay either live or archived content on page entry.
- Ensure navigation away from the page does not accidentally destroy an active livestream player.
- Archived-player pause behavior must be tied to page visibility/navigation state, not merely hiding the player visually.
- Test YouTube browser autoplay/audio restrictions and mobile Safari behavior. User-initiated Play is the expected start action.

## Design direction

- Match the existing Dave Graham Live visual identity and site styling.
- Keep the video prominent and the surrounding interface uncluttered.
- Make the live-versus-replay state clear with a small status label (for example, LIVE or REPLAY).
- Keep navigation back to the Song List easy to find.
- Do not add an Engage button or any control that mutes/pauses an active livestream when the visitor goes to request a song.

## Acceptance tests

1. A visitor can swipe from Song List to the streaming page and can also find a visible navigation control.
2. Neither a live stream nor an archive starts until the visitor presses Play.
3. Start a livestream, swipe to Song List, browse and submit a request: live audio continues uninterrupted.
4. Return to the streaming page: the same live broadcast is still playing.
5. With an archived show playing, swipe to Song List: the archive pauses.
6. Return to the streaming page: the archive remains paused until Play is pressed again.
7. The page selects an active livestream when available.
8. When offline, the page displays the latest completed livestream archive, not an unrelated recent upload.
9. Song List state and an in-progress request are preserved when navigating between pages.
10. Layout and playback are usable on desktop, laptop, tablet, and mobile Safari, including phone landscape mode.

## Open technical checks before implementation

- Confirm exact Zoom Q2 model and capture/USB capabilities.
- Confirm Lenovo operating system and intended streaming software/capture workflow.
- Confirm how audio will reach the laptop/stream and how synchronization will be checked.
- Confirm YouTube channel/live-stream settings and archive availability.
- Choose and test a reliable method to detect the active livestream and fetch the latest livestream archive.
- Inspect the existing site navigation and Song List implementation before choosing the swipe/navigation integration point.
