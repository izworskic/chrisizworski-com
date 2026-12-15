# Return Contract: Epic vs Ikon Pass 2026–27 Blackout Checker (`/epic-ikon-pass/`)

## Why a Skier Returns
- Skiers planning holiday, MLK, Presidents' Day, and spring trips compare multiple pass tiers, destination resorts, and candidate ski dates (for example, `Epic Local · Vail · Dec 31` vs. `Epic Local · Vail · Jan 1` vs. `Ikon Base · Snowmass · Jan 12` vs. `Ikon Pass · Jackson Hole · Jan 12`) across sessions before committing to nonrefundable flights or lodging.
- Saving up to 5 validated pass checks on-device lets returning visitors switch between candidate plans in one tap, preserve optional day-bank and reservation inputs (plus Vail consecutive end-date checks), and immediately re-verify deterministic 2026–27 published policy verdicts without accounts, logins, email capture, or push notifications.

## Storage Schema (`CizMemory`)
- **Key:** `ciz:epic-ikon-pass:plans:v1` (`MAX_SAVED_PLANS = 5`)
- **Opt-in only:** Zero `localStorage` writes occur on initial page load; storage is written only when the visitor explicitly clicks `#save-plan`, `Forget check`, or `Clear all`.
- **Canonical ID:** `pass|resort|date|endDate` (validated against `PassDecoder.PASS_NAMES`, `PassDecoder.byId` brand match, valid Northern Hemisphere season calendar date `2026-11-01`..`2027-05-31`, and optional Vail consecutive `endDate` up to 14 days).
- **Baseline fields:** `usedDays`, `reservationMade`, `epicDayTotal`, `epicPeak`, `sessionTotal`, `intent`, `release` (`PassDecoder.RELEASE`), and `status`. Incomplete `UNKNOWN` configurations are rejected before saving.

## Honesty & Fail-Closed Rules
1. **No fake live delta claims:** Because `/epic-ikon-pass/` evaluates curated, versioned 2026–27 published pass rules (`PassDecoder.RELEASE`) rather than a live lift, weather, account-balance, or reservation-inventory feed, the saved-checks bar never claims live operational changes or open lifts.
2. **Always re-evaluated against active policy:** Saved pills compute their badge (`YES`, `NO`, `CHECK`, `ACTION`) fresh from `PassDecoder` (and `EpicIkonV3.projectTripDates` for Vail multi-day spans) on every render. If `PassDecoder.RELEASE` advances and changes a saved check's status, a factual policy-revision note is displayed.
3. **URL parameters take precedence:** Any explicit plan query parameter (`pass`, `resort`, `date`, `used`, `reservation`, `days`, `peak`, `session`, `intent`, `origin`, `ability`, `arrival`, `last`) overrides auto-restore on initial load.
4. **Storage failures fail closed:** When browser storage rejects writes (private mode or quota blocked), `#save-plan-note` directs the visitor to `Copy this plan` rather than claiming the check was saved.
