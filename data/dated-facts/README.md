# Dated facts

`facts.json` is the one place for figures on hub tool pages that change on a known date or need a periodic re-check against an official source: toll rates, fines, transponder coverage. Pages and tool engines read from it; nothing else should hard-code these figures.

## What each fact holds

- `schedule`: one entry per rate period, `{ "from": "YYYY-MM-DD", "value": ... }`. The entry in force on a day is the latest one whose `from` is on or before that day in the fact's `timeZone`. Agencies often publish several years ahead (BATA through 2030); enter every published year so pages switch on the right day without anyone touching them.
- `source`: the agency's own page or PDF. No third-party summaries.
- `lastVerified`: the day someone read the value on that source. `reviewEveryDays` sets how long it can go before the weekly watch asks for a re-check.
- `watch.expect`: exact strings the source should still show. The weekly watch opens an issue if one disappears.
- `showEffective: false`: hide "In effect since" when the agency gives no start date.

## How pages use it

- Body figures: `<span data-fact="ID" data-fact-key="KEY" data-fact-format="usd">$8.50</span>`. Keys are paths into `value`; `year` and `from` give the entry's effective year and date. Formats: `usd`, `usd0`, `states`, `codes`, or none.
- Source line: `<p class="fact-asof" data-fact-asof="ID"></p>`.
- Titles, meta tags and JSON-LD cannot hold markup, so list them under `pages[path].phrases` with `{{ID.KEY|format}}` tokens. Baking swaps any scheduled rendering of a phrase for the one in force.
- Pages load `/assets/dated-facts-data.js` and `/assets/dated-facts.js` before their tool engine. In the browser the engine refreshes every marked figure for the visitor's day.

## Commands

```
node scripts/dated-facts.mjs sync          # after editing facts.json: regenerate public/assets/dated-facts-data.js
node scripts/dated-facts.mjs bake          # re-render marked figures for today (also runs at the start of build:site)
node scripts/dated-facts.mjs bake --check  # confirm pages match a bake for the day stamped in each page
node scripts/dated-facts.mjs audit         # facts overdue for review, and scheduled changes in the next 45 days
node scripts/dated-facts.mjs watch         # confirm each source still shows the expected figures
```

`.github/workflows/dated-facts-watch.yml` runs `audit` and `watch` every Monday and keeps one issue labeled `dated-facts` open while anything needs a person.

## Updating a figure

1. Read the new value on the official source.
2. Add a schedule entry with its effective date (keep the old entries), update `lastVerified` and `watch.expect`.
3. `node scripts/dated-facts.mjs sync && node scripts/dated-facts.mjs bake`, then run `node --test tests/dated-facts.test.js` and the tool's own test.
