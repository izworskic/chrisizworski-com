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
const ids = (payload.windows || []).map(w => w.id).join(',');
if (ids !== 'd7,d15') throw new Error('unexpected windows: ' + ids);
const body = lib.view(loaded, climo.stations, Date.parse(payload.run) + 3600e3);
if (!body.available) throw new Error('outlook not usable: ' + body.reason);
if (body.stations.length < climo.stations.length - 2) throw new Error(`only ${body.stations.length} of ${climo.stations.length} climate stations have a land grid point`);
for (const s of body.stations) {
  for (const w of [s.d7, s.d15]) {
    if (!(w.ge1 >= 0 && w.ge1 <= payload.members && w.ge6 <= w.ge1)) throw new Error(s.name + ': bad member counts');
    if (!(w.p10 <= w.p50 && w.p50 <= w.p90)) throw new Error(s.name + ': percentiles out of order');
  }
}
const sample = body.stations.slice(0, 3).map(s => `${s.name} ${s.d7.ge1}/${payload.members} 7d, ${s.d15.ge1}/${payload.members} 15d`);
console.log(JSON.stringify({ ok: true, run: payload.run, stations: body.stations.length, sample }));
