# National Park Timed Entry & Permit Window Calculator: build record (2026-12-10)

Owner-authorized growth expansion (`G-058`) toward the $300/day target. Play: **EXPAND** in high-RPM national U.S. travel planning.

## Why a National Park Timed Entry & Permit Calculator
- High-intent national travel queries ("which national parks require reservations 2027", "arches timed entry", "rocky mountain timed entry", "yosemite reservation 2027", "glacier timed entry") spike every winter through summer as travelers book flights and lodging months ahead.
- Several flagship parks (Arches, Yosemite, Glacier, Mount Rainier) dropped or discontinued broad vehicle timed-entry pilots while others (Rocky Mountain, Acadia Cadillac Summit, Haleakala Sunrise, Shenandoah Old Rag, Muir Woods, Carlsbad Caverns) retain mandatory Recreation.gov reservations, and Zion / Great Smoky Mountains use separate shuttle, lottery, or parking-tag systems.
- Connects directly into Chris Izworski's existing owned national park road/condition tools (`/national-tools/going-to-the-sun-road-status/`, `/national-tools/cadillac-mountain-sunrise/`, `/national-tools/haleakala-sunrise/`, `/national-tools/tioga-road-status/`, `/national-tools/mount-rainier-road-status/`, `/national-tools/zion-narrows-conditions/`, `/national-tools/grand-canyon-access/`, `/national-tools/yellowstone-road-status/`), increasing pages per visit across U.S. travel traffic.

## Visitor decision
"For the National Park I want to visit on my 2027 trip date, do I need a timed-entry reservation, exactly what day and hour does Recreation.gov release my permit, what will fees cost, and when can I enter without a reservation?"

## Concepts considered
1. **Chosen: Trip-Date & Permit Window Calculator + `.ics` calendar alarm + My 2027 Park Trip saved list (`CizMemory`) + full 16-park crawlable reference table.** Static HTML answers searchers immediately; interactive calculator computes the exact release date for any 2027 visit date and generates a one-click `.ics` booking reminder with zero backend cost.
2. **Static blog table only.** Rejected: forces visitors to do 60-day/90-day/1st-of-month calendar math by hand and gives no return/alarm utility.
3. **Map-first pin explorer.** Rejected: the visitor decision is a booking-rule and calendar-release question, not a geographic clustering question.

## Data, cost, and truthfulness
- Verified against official NPS (`nps.gov`) and Recreation.gov (`recreation.gov`) published rules.
- Clearly separates general vehicle timed entry from special-area permits (Half Dome, Angels Landing, Old Rag, backcountry) and clearly notes where 2027 exact seasonal dates await annual NPS confirmation.
- **Cost:** 100% static HTML/CSS/JS + JSON data; **0 new Vercel functions, 0 crons, 0 databases, 0 dependencies**.
- **90-day kill rule (`2027-03-10`):** Review Search Console impressions, organic clicks, and engagement; consolidate or retire if independent search/visitor traction fails to materialize.
