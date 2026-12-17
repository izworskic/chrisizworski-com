# My Winter · December 17, 2026

At /my-winter/ a saved town opens to a new 24-hour forecast, a nearby station reading and daylight. The first town is Traverse City unless the visitor has saved another or followed a link. The five direct links cover Traverse City, South Lake Tahoe, Boise, Lake Placid and Spokane. Elsewhere use the existing U.S. town or ZIP lookup. The source of truth for the five IDs is public/assets/my-winter-core.js. The contract from city guides is /my-winter/#place=traverse-city-mi. The link chooses a town without changing the recipient’s saved town.

## Decision and design

Experience OS 2.1.0. Compared a storm chronology, a daily report and a multi-town comparison. The daily report keeps the measured depth distinct while letting a family see the next school morning. A timeline alone buries the depth. A comparison makes one-town visitors choose several places before seeing an answer. On phones three-hour periods wrap into two rows. Read left to right. The forest is an illustration. The arc tracks the fraction of daylight elapsed when the sun is up. Lead with snow amount, label uncertain time ranges, identify the station before explaining methodology. Give a next action even on quiet days.

The existing snow timeline is the detailed storm view. The holiday city guide owns Christmas odds. [NWS Gaylord](https://www.weather.gov/apx/snow) separates new snow from depth. [NOHRSC](https://www.nohrsc.noaa.gov/nsa/) separates observations from spatial analysis. This page keeps those distinctions in the primary answer.

Use the NWS grid through the existing snow timeline trip profile, RCC-independent NOAA station data from the existing national snow endpoint (catalog nohrsc-snow), and the existing local solar core. No new model, cron, geolocation prompt, paid feed or runtime dependency. The NWS grid is prorated by the timeline engine. Show unknown for missing hours, stale issues or a location mismatch. Accept only nearby measured depth, never liquid equivalent. Time and distance cutoffs are product display choices. The school action opens a separate estimate, never a school decision. Native HTML and browser JavaScript serve this task. A second backend in Python, Rust, C++ or Java would repeat proven work.

## Reuse the distribution code

Load /assets/tool-share-v1.js as a deferred script. ToolShareV1.url('/tool/', {item: publicId}) returns a first-party link with fragment state. Pass only public, allowlisted identifiers. The receiving tool must validate and resolve each identifier, ignore unrelated fields and show current evidence. Never supply a full query, coordinates, account data or storage. Invoke send({title,url}, textarea) from a user gesture. Use copy(value, textarea) for explicit copy. Cancellation never triggers a share. The readonly textarea is the fallback for denied clipboard access. Render user strings as text.

For a dated local picture, call card({label,title,answer,detail,dated,footer,paint}) with a canvas painter and download(canvas, filename). For external publishing, embed('/embed/tool/', {item: publicId}, title, height) returns iframe markup. Each tool owns its narrow noindex document, visible source time, missing-data fallback and link back. Use the existing noindex rule for ad eligibility. Exclude only that precise frame from analytics injection and verify the generated HTML and framing on deployment. No partner receives a message or saved state. The pilot widget always reports the first 24 hours. It has no independent storage. The full report uses normal site settings.

Preview manifest for https://chrisizworski.com/my-winter/ — /assets/my-winter-social.jpg, 1200 × 630 JPEG, original solar calculation and illustration for Traverse City on Dec 17, 2026. Regenerate with node scripts/render-my-winter-social.cjs in a Playwright authoring environment. Static preview labeled as an example. No current weather is baked in. The downloaded snapshot instead dates the selected report. No dynamic social endpoint.

## Check and reverse

Check 7, 28 and 56 complete days separately. Watch aggregate winter_report_ready, winter_town_saved, winter_copy, winter_native, winter_picture and winter_embed events, voluntary visits from the widget and existing specialist pages. Copy events measure intent only. Compare unchanged holiday guides and weather context. Search and AdSense outcomes are separate and unmeasured at release. Review stale cases and errors before expansion. Remove the five cross-site links before reverting the destination. No migrations.
