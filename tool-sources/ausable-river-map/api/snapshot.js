// Same-origin proxy: reads the phenology site's server-rendered data and
// returns a compact JSON snapshot with CORS enabled. No changes to the
// phenology app itself; this just surfaces its already-computed values.
module.exports = async function (req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
  try {
    const r = await fetch('https://phenology.chrisizworski.com/', {
      headers: { 'user-agent': 'ausable-field-map/1.0' }
    });
    const html = await r.text();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) return res.status(502).json({ error: 'no_data' });
    const pp = (JSON.parse(m[1]).props || {}).pageProps || {};

    const num = (x) => (typeof x === 'number' ? x : null);
    const gh = pp.gddHistory || {};
    const fc = pp.forecast || {};
    const si = pp.springIndex || {};
    const riv = Array.isArray(pp.rivers) ? pp.rivers.find(x => x.id === 'ausable') : null;

    const out = {
      dateStr: pp.dateStr || null,
      generatedAt: pp.generatedAt || null,
      season: pp.season || null,
      gdd: {
        cur: num(gh.cur),
        normal: num(gh.mean),
        rank: num(gh.rank),
        count: num(gh.count),
        agddAnom: num(si.agddAnom)
      },
      river: riv ? {
        flow: num(riv.flow),
        tempF: (typeof riv.temp === 'number' ? Math.round(riv.temp * 9 / 5 + 32) : null),
        trend: riv.trend || null
      } : null,
      soilF: num(fc.soilF),
      daylightH: num(fc.daylightH),
      daylightDeltaMin: num(fc.daylightDeltaMin),
      sunrise: fc.sunrise || null,
      sunset: fc.sunset || null,
      frost: Array.isArray(fc.frost) ? fc.frost : [],
      drought: (pp.drought && pp.drought.label) || null,
      birds: Array.isArray(pp.birds) ? pp.birds.slice(0, 4).map(b => ({
        name: b.comName, n: b.howMany, loc: b.locName, when: b.obsDt
      })) : [],
      sightings: Array.isArray(pp.inat) ? pp.inat.slice(0, 5).map(o => ({
        name: o.name, group: o.group, date: o.date
      })) : []
    };
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: String(e && e.message || e) });
  }
};
