# Mackinac Ship Watch: on-demand camera carousel

Intake, December 5, 2026: checked zero open PRs when starting. Scope: the dedicated noindex Ship Watch page only. No change to the map-first order, AIS contract, parking guidance, ads, canonical, or tracker.

## Experience decision

A visitor who sees a vessel on the map can check the span from the shore without visiting five camera pages. Keep the map and parking choices above the carousel. Compared a five-image grid (rejected: duplicate long scroll and roughly ten megabytes in the sampled set) and one frame with previous/next and a named selector (chosen). Bridge View Park is the opening choice for ship viewing; the I-75 / US-2 approach is visibly labeled as an approach, not the span. Linked Riviera video remains distinct from the five official stills.

HTML, CSS and one small browser script suffice. No new route, API, proxy, polling, build dependency, storage or paid service. The existing browser workflow adds two local Chromium checks; only GitHub runner time increases. Nothing changes in the Vercel build or runtime. December 5 follow-up: zero third-party camera bytes before reaching the carousel. The first visible camera controls trigger one Bridge View Park still. Other angles and later refreshes are manual; older browsers can still choose Load this camera. Source cache key changes at most once a minute, matching the publisher cadence. The UI does not imply an image is current merely because it loaded; the publisher's timestamp remains visible and uncropped. Selection keeps keyboard focus, failure does not display a prior camera as the newly selected camera, and no-JS retains all five source links.

## Source and rights

- Official camera list and published refresh behavior: https://www.mackinacbridge.org/fares-traffic/bridge-cam/
- Authority FAQ recognizes viewing on other sites but does not state a license or grant permission for these embeds: https://www.mackinacbridge.org/ufaqs/live-camera-located-provide-different-views-bridge/
- The five exact image URLs come from the publisher's own page. All loaded and decoded during a bounded check. The site owner confirmed on December 5, 2026 that they have permission to embed the five feeds. A successful image request alone would not establish that permission. No image files have been copied into the repository or hosted by the tool. The existing crossing tool showing two feeds is a technical precedent, not a rights grant for this five-view carousel.

## QA

Compare original link-only card to candidate in Chromium. Evidence: no media request until the carousel enters view; first camera, all five choices, source anchors, keyboard wrap, failed image and normal recovery, visible timestamp and unclipped aspect, no-JS directs to publisher, and the map remains directly after the live answer. Controlled fixtures and private real-image delivery were checked separately. Independent review and full hosted gates are pending; no traffic, performance or accessibility certification beyond the actual tests.

Compared with the crossing tool’s direction-linked traffic-camera pair, the Ship Watch starts at the shore viewpoint and offers the across-water angles independently of travel direction. Compared with nearby Bay City’s on-demand single video, this is a five-view timestamped still carousel with no embedded video provider and no automatic cycling. Local viewing and source evidence are not measured engagement or traffic.
