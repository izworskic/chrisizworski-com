#!/usr/bin/env node
// Refuse to publish a snow outlook file that Michigan Snow Totals couldn't use.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const lib = require(path.join(__dirname, '../lib/snow-outlook-ecmwf.js'));
const climo = require(path.join(__dirname, '../data/michigan-snow-climatology.json'));

const file = process.argv[2];
if (!file) { console.error('usage: check-snow-outlook-file.cjs FILE.json.gz'); process.exit(2); }
const loaded = lib.parse(fs.readFileSync(file));
const { payload } = loaded;
if (!/ECMWF/.test(payload.attribution) || payload.license !== 'CC-BY-4.0') throw new Error('ECMWF attribution or license missing');
// lib.parse already refused bad run times and window end dates. Judge freshness against the real
// clock, so a future-dated or stale run is never published. SNOW_OUTLOOK_CHECK_NOW is for tests only.
const nowMs = process.env.SNOW_OUTLOOK_CHECK_NOW ? Date.parse(process.env.SNOW_OUTLOOK_CHECK_NOW) : Date.now();
if (!Number.isFinite(nowMs)) throw new Error('SNOW_OUTLOOK_CHECK_NOW is not a time');
const body = lib.view(loaded, climo.stations, nowMs);
if (!body.available) throw new Error('outlook not usable: ' + body.reason + ' (run ' + payload.run + ')');
if (body.stations.length < climo.stations.length - 2) throw new Error(`only ${body.stations.length} of ${climo.stations.length} climate stations have a land grid point`);
for (const s of body.stations) {
  for (const w of [s.d7, s.d15]) {
    if (!(w.ge1 >= 0 && w.ge1 <= payload.members && w.ge6 <= w.ge1)) throw new Error(s.name + ': bad member counts');
    if (!(w.p10 <= w.p50 && w.p50 <= w.p90)) throw new Error(s.name + ': percentiles out of order');
  }
}
const sample = body.stations.slice(0, 3).map(s => `${s.name} ${s.d7.ge1}/${payload.members} 7d, ${s.d15.ge1}/${payload.members} 15d`);
console.log(JSON.stringify({ ok: true, run: payload.run, stations: body.stations.length, sample }));
