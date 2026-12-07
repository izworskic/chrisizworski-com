const test = require("node:test");
const assert = require("node:assert/strict");

const mackinacHandler = require("../api/mackinac");
const {
  classifyBridgeStatus,
  haversineMiles,
  mergeNwsForecast,
  normalizeMdotApproachEvents,
  parseOfficialConditions,
  parseWindSpeedMph,
  selectWindObservation,
} = require("../lib/mackinac");

function responseRecorder() {
  return {
    body: undefined,
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[String(name).toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return body;
    },
  };
}

const officialAllClear = {
  content: {
    rendered: `
      <div class="pf-content">
        <h2 class="status">Status:</h2>
        <h3 class="status">All Clear, Have a Pleasant Trip!</h3>
        <div class="date">Monday, Jul 27 - 8:49 AM</div>
        <div class="condition-description condition-1">
          <p>Currently there are no significant weather conditions to report.<br>
          Have a safe and pleasant trip!</p>
          <p>Construction SB Lane</p>
        </div>
      </div>`,
  },
};

const officialHighWind = {
  content: {
    rendered: `
      <div class="pf-content">
        <h3 class="status">High Wind Warning</h3>
        <div class="date">Monday, Jul 27 - 9:43 AM</div>
        <div class="condition-description condition-2">
          <p>Currently we are experiencing winds of sufficient force in the Straits area
          (20 - 34 mph) to issue a warning to all motorists preparing to cross the Mackinac Bridge.</p>
          <p>Motorists are instructed to reduce their speed to 20 miles per hour, turn on their
          four way flashers, and utilize the outside lane.</p>
          <p>The Mackinac Bridge Authority is monitoring wind speeds at various points along the structure.</p>
          <p>Construction SB Lane</p>
        </div>
      </div>`,
  },
};

const ndbcWind = `#YY  MM DD hh mm WDIR WSPD GST  WVHT DPD APD MWD PRES ATMP WTMP DEWP VIS PTDY TIDE
#yr  mo dy hr mn degT m/s  m/s     m sec sec degT hPa degC degC degC nmi hPa ft
2026 07 27 12 18 180  5.0  7.0    MM MM MM MM 1006.0 20.5 20.2 MM MM MM MM
2026 07 27 12 12 190  4.0  6.0    MM MM MM MM 1006.1 20.5 19.8 MM MM MM MM`;

test("official Bridge Authority HTML becomes a normalized live status", () => {
  const parsed = parseOfficialConditions(officialAllClear);
  assert.equal(parsed.available, true);
  assert.equal(parsed.level, "open");
  assert.equal(parsed.title, "All Clear, Have a Pleasant Trip!");
  assert.equal(parsed.updated_text, "Monday, Jul 27 - 8:49 AM");
  assert.equal("bridge_wind" in parsed, false);
  assert.equal(parsed.wind_related, false);
  assert.deepEqual(parsed.traffic_notes, ["Construction SB Lane"]);
  assert.match(parsed.message, /no significant weather/i);
});

test("official high-wind status remains authoritative without inventing a bridge reading", () => {
  const parsed = parseOfficialConditions(officialHighWind);
  assert.equal(parsed.level, "advisory");
  assert.equal(parsed.wind_related, true);
  assert.equal("bridge_wind" in parsed, false);
  assert.deepEqual(parsed.traffic_notes, ["Construction SB Lane"]);
});

test("status classification preserves the official restriction hierarchy", () => {
  assert.equal(classifyBridgeStatus("Partial Closure", "Closed to high-profile vehicles"), "partial");
  assert.equal(classifyBridgeStatus("Bridge Closed", "Closed to all traffic"), "closed");
  assert.equal(classifyBridgeStatus("High Wind Warning", "RVs will be escorted"), "escort");
  assert.equal(classifyBridgeStatus("High Wind Warning", "Reduce speed to 20 mph"), "advisory");
  assert.equal(classifyBridgeStatus("Fog Warning", "Use caution while crossing"), "advisory");
  assert.equal(classifyBridgeStatus("All Clear", "Have a pleasant trip"), "open");
  assert.equal(classifyBridgeStatus("All Clear", "No current closures or advisories"), "open");
});

test("NWS hourly periods gain gusts and threshold bands from grid data", () => {
  const hourly = {
    properties: {
      periods: [
        {
          startTime: "2026-07-27T08:00:00-04:00",
          endTime: "2026-07-27T09:00:00-04:00",
          isDaytime: true,
          temperature: 72,
          probabilityOfPrecipitation: { value: 37 },
          windSpeed: "18 to 22 mph",
          windDirection: "SW",
          shortForecast: "Chance Thunderstorms",
        },
      ],
    },
  };
  const grid = {
    properties: {
      windGust: {
        uom: "wmoUnit:km_h-1",
        values: [{ validTime: "2026-07-27T12:00:00+00:00/PT1H", value: 48.28 }],
      },
    },
  };

  const [period] = mergeNwsForecast(hourly, grid);
  assert.equal(period.wind_mph, 22);
  assert.equal(period.gust_mph, 30);
  assert.equal(period.threshold_band, "advisory");
  assert.equal(period.precip_probability, 37);
  assert.equal(parseWindSpeedMph("Calm"), 0);
  assert.equal(parseWindSpeedMph("Light Wind"), null);
});

test("the freshest nearby NOAA wind observation is selected and labeled as a proxy", () => {
  const observation = selectWindObservation(
    [
      {
        id: "MACM4",
        name: "Mackinaw City",
        latitude: 45.777,
        longitude: -84.721,
        text: ndbcWind,
      },
    ],
    Date.parse("2026-07-27T12:30:00Z"),
  );

  assert.equal(observation.station_id, "MACM4");
  assert.equal(observation.wind_mph, 11.2);
  assert.equal(observation.gust_mph, 15.7);
  assert.equal(observation.age_minutes, 12);
  assert.equal(observation.is_bridge_gauge, false);
  assert.equal("threshold_band" in observation, false);
});

test("nearby Mi Drive events are filtered, sorted, and direction-labeled", () => {
  const events = normalizeMdotApproachEvents(
    [
      {
        id: "incident-near",
        title: "NB I-75: Crash",
        message: "<p>Right lane blocked near St. Ignace.</p>",
        latitude: 45.84,
        longitude: -84.73,
      },
      {
        id: "incident-far",
        title: "SB I-75: Crash",
        message: "Far from the Straits",
        latitude: 44.5,
        longitude: -84.7,
      },
    ],
    [
      {
        id: "construction-near",
        title: "SB I-75: Single-Lane Closure",
        message: "Construction south of the bridge",
        active: true,
        coordinatePoints: [[-84.72, 45.76]],
      },
      {
        id: "inactive",
        title: "US-2 construction",
        message: "Inactive work",
        active: false,
        latitude: 45.85,
        longitude: -84.73,
      },
    ],
  );

  assert.equal(events.length, 2);
  assert.equal(events[0].id, "incident-near");
  assert.equal(events[0].direction, "northbound");
  assert.equal(events[1].direction, "southbound");
  assert.match(events[0].summary, /Right lane blocked/);
  assert.ok(events.every((event) => event.distance_miles <= 25));
  assert.ok(haversineMiles(45.8174, -84.7278, 45.8174, -84.7278) < 0.001);
});

test("Mackinac endpoint combines official status, NOAA wind, and NWS forecast", async () => {
  const originalFetch = global.fetch;
  const hourly = {
    properties: {
      generatedAt: "2026-07-27T12:20:00Z",
      periods: [
        {
          startTime: "2026-07-27T08:00:00-04:00",
          endTime: "2026-07-27T09:00:00-04:00",
          isDaytime: true,
          temperature: 72,
          probabilityOfPrecipitation: { value: 10 },
          windSpeed: "10 mph",
          windDirection: "W",
          shortForecast: "Mostly Sunny",
        },
      ],
    },
  };
  const grid = {
    properties: {
      windGust: {
        uom: "wmoUnit:km_h-1",
        values: [{ validTime: "2026-07-27T12:00:00+00:00/PT1H", value: 24.14 }],
      },
    },
  };
  const incidents = [
    {
      id: "incident-near",
      title: "NB I-75: Crash",
      message: "Right lane blocked",
      latitude: 45.84,
      longitude: -84.73,
    },
  ];
  const construction = [
    {
      id: "construction-near",
      title: "SB I-75: Single-Lane Closure",
      message: "Bridge approach construction",
      active: true,
      latitude: 45.76,
      longitude: -84.72,
    },
  ];

  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes("wp-json")) return new Response(JSON.stringify(officialAllClear), { status: 200 });
    if (value.includes("MACM4")) return new Response(ndbcWind, { status: 200 });
    if (value.includes("45175")) return new Response("", { status: 200 });
    if (value.endsWith("/forecast/hourly")) {
      return new Response(JSON.stringify(hourly), { status: 200 });
    }
    if (value.includes("/incidents/")) {
      return new Response(JSON.stringify(incidents), { status: 200 });
    }
    if (value.includes("/construction/")) {
      return new Response(JSON.stringify(construction), { status: 200 });
    }
    return new Response(JSON.stringify(grid), { status: 200 });
  };

  try {
    const response = responseRecorder();
    await mackinacHandler({ method: "GET" }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.degraded, false);
    assert.equal(response.body.official.level, "open");
    assert.equal("bridge_wind" in response.body.official, false);
    assert.equal(response.body.current_wind.station_id, "MACM4");
    assert.equal(response.body.forecast.hours.length, 1);
    assert.equal(response.body.forecast.hours[0].gust_mph, 15);
    assert.equal(response.body.cameras.length, 2);
    assert.deepEqual(
      response.body.cameras.map((camera) => camera.id),
      ["north", "south"],
    );
    assert.equal(
      new Set(response.body.cameras.map((camera) => camera.image_url)).size,
      2,
    );
    assert.equal(response.body.thresholds[2].level, "escort");
    assert.equal(response.body.approach_traffic.available, true);
    assert.equal(response.body.approach_traffic.complete, true);
    assert.equal(response.body.approach_traffic.events.length, 2);
    assert.match(response.body.approach_traffic.note, /not a bridge wait-time feed/i);
    assert.match(response.headers["cache-control"], /s-maxage=60/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Mackinac endpoint fails safe when the official status source is unavailable", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error("simulated source outage");
  };

  try {
    mackinacHandler.fetchOfficialConditions._resetLastGood(); // an earlier test's good read must not be held over
    const response = responseRecorder();
    await mackinacHandler({ method: "GET" }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.degraded, true);
    assert.equal(response.body.official.available, false);
    assert.equal(response.body.official.level, "unknown");
    assert.equal(response.body.current_wind, null);
    assert.deepEqual(response.body.forecast.hours, []);
    assert.equal(response.body.approach_traffic.available, false);
    assert.deepEqual(response.body.approach_traffic.events, []);
  } finally {
    global.fetch = originalFetch;
  }
});

test("lane closure notes do not become a bridge-wide closure",()=>{
  assert.equal(classifyBridgeStatus("All Clear","Southbound lane closure for construction."),"open");
  assert.equal(classifyBridgeStatus("High Wind Warning","Lane closure NB; follow signs."),"advisory");
  assert.equal(classifyBridgeStatus("All Clear","If winds increase the bridge may be closed to all traffic."),"open");
  assert.equal(classifyBridgeStatus("High Wind Warning","The bridge is closed to all traffic."),"closed");
  assert.equal(classifyBridgeStatus("Unknown condition","Construction lane closure."),"unknown");
  assert.equal(classifyBridgeStatus("Partial Closure","The bridge is closed to all traffic."),"closed");
  assert.equal(classifyBridgeStatus("Bridge Closed Due to Falling Ice",""),"closed");
});
test("missing wind, unknown units and negative readings never become calm",()=>{
  const {convertWindToMph,windThresholdBand}=require("../lib/mackinac");
  for(const v of [null,undefined,"",false,-1,NaN]) {
    assert.equal(convertWindToMph(v,"m/s"),null);
    assert.equal(windThresholdBand(v),null);
  }
  assert.equal(convertWindToMph(0,"m/s"),0);
  assert.equal(convertWindToMph(8,"unknown"),null);
  assert.equal(windThresholdBand(0).level,"normal");
  const [h]=mergeNwsForecast({properties:{periods:[{startTime:"2026-11-26T12:00:00Z",windSpeed:null,temperature:null}]}},{});
  assert.equal(h.wind_mph,null);assert.equal(h.gust_mph,null);assert.equal(h.threshold_band,null);assert.equal(h.temperature_f,null);
});
test("nearby wind change needs real same-station endpoints; future observations are ignored",()=>{
  const now=Date.parse("2026-11-26T12:00:00Z");
  const header="#YY MM DD hh mm WDIR WSPD GST";
  const station={id:"MACM4",name:"Fixture",text:header+"\n2026 11 26 12 15 90 80 90\n2026 11 26 11 40 90 4 MM\n2026 11 26 08 40 90 2 5"};
  const w=selectWindObservation([station],now);
  assert.equal(w.observed_at,"2026-11-26T11:40:00.000Z");
  assert.equal(w.gust_mph,null);assert.equal(w.observed_change.wind_mph,4.5);
  assert.equal(w.observed_change.hours,3);assert.equal(w.observed_change.gust_mph,undefined);
  assert.equal(selectWindObservation([station],now+3*3600000).observed_change,null);
  assert.equal(selectWindObservation([{...station,text:header+"\n2026 11 26 12 15 90 80 90"}],now),null);
});

test("explicit current closure overrides a contradictory heading; negation and lanes do not", () => {
  const cases = [
    ["All Clear", "The bridge is temporarily closed to all traffic.", "closed"],
    ["All Clear", "The bridge is now closed to all traffic.", "closed"],
    ["High Wind Warning", "The bridge is closed for falling ice.", "closed"],
    ["No longer closed to all traffic", "", "unknown"],
    ["Bridge Closed Due to Falling Ice", "", "closed"],
    ["All Clear", "The bridge is closed to all vehicles.", "closed"],
    ["All Clear", "The bridge is no longer closed to all traffic.", "open"],
    ["All Clear", "If winds increase the bridge may be closed to all traffic.", "open"],
    ["All Clear", "Southbound lane closure for construction.", "open"],
    ["All Clear", "RVs will be escorted.", "unknown"],
    ["High Wind Warning", "RVs will be escorted.", "escort"],
    ["Partial Closure", "Closed to all traffic.", "closed"],
  ];
  for (const [heading, body, expected] of cases) {
    assert.equal(classifyBridgeStatus(heading, body), expected, heading + " / " + body);
    const parsed = parseOfficialConditions({content:{rendered:
      '<h3 class="status">'+heading+'</h3><div class="condition-description"><p>'+body+'</p></div>'}});
    assert.equal(parsed.level, expected);
  }
});

test("hourly wind speed requires a recognized nonnegative mph value", () => {
  for (const raw of ["-5 mph", "15 kt", "unknown 25", "Light Wind", "10 to 5 mph", "10 mph gusting 20 mph", "", null, 15]) {
    assert.equal(parseWindSpeedMph(raw), null);
    const [hour] = mergeNwsForecast({properties:{periods:[{windSpeed:raw}]}}, {});
    assert.equal(hour.wind_mph, null);
    assert.equal(hour.threshold_band, null);
  }
  for (const [raw, expected] of [["Calm",0],["0 mph",0],["10 mph",10],["5 to 10 mph",10],["5 - 10 mph",10]]) {
    assert.equal(parseWindSpeedMph(raw), expected);
  }
});

test("official REST failure uses only the Authority's dated report block", async()=>{
 const original=global.fetch;
 let calls=[];
 try {
   global.fetch=async url=>{
     calls.push(String(url));
     if(String(url).includes("wp-json"))return new Response("",{status:503});
     return new Response('<aside><div class="date">Wrong date</div><span class="status">All Clear</span></aside><main>'+officialHighWind.content.rendered+'</main>');
   };
   const status=await mackinacHandler.fetchOfficialConditions();
   assert.equal(status.level,"advisory");
   assert.equal(status.retrieval,"authority-html");
   assert.equal(status.updated_text,"Monday, Jul 27 - 9:43 AM");
   assert.equal(calls.length,2);
   global.fetch=async url=>new Response(String(url).includes("wp-json")?'{"content":{"rendered":"<h3 class=\"status\">Unrecognized</h3>"}}':'<aside><span class="status">All Clear</span></aside><main>Generic page</main>');
   mackinacHandler.fetchOfficialConditions._resetLastGood();
   const unknown=await mackinacHandler.fetchOfficialConditions();
   assert.equal(unknown.level,"unknown");
   assert.equal(unknown.available,false);
   assert.equal(unknown.retrieval,"unavailable");
 }finally{global.fetch=original;}
});
test("a recognized official REST report never makes a second request", async()=>{
 const original=global.fetch;
 let count=0;
 try{
   global.fetch=async()=>{count++;return new Response(JSON.stringify(officialAllClear));};
   const status=await mackinacHandler.fetchOfficialConditions();
   assert.equal(status.retrieval,"authority-rest");
   assert.equal(status.level,"open");
   assert.equal(count,1);
 }finally{global.fetch=original;}
});

test("official reads are hedged: REST first, HTML after 2.5 s or on REST failure, 5.5 s each", async () => {
  const originalFetch = global.fetch;
  const originalTimeout = AbortSignal.timeout;
  const budgets = [];
  try {
    AbortSignal.timeout = ms => { budgets.push(ms); return originalTimeout(ms); };
    global.fetch = async url => String(url).includes("wp-json")
      ? new Response("", { status: 503 })
      : new Response("<main>" + officialHighWind.content.rendered + "</main>");
    const result = await mackinacHandler.fetchOfficialConditions();
    assert.equal(result.retrieval, "authority-html");
    assert.deepEqual(budgets.slice(0, 2), [5500, 5500]);
  } finally {
    global.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});

test("a slow Authority REST read no longer blanks the status: the HTML read wins", async () => {
  const f = mackinacHandler.fetchOfficialConditions;
  f._resetLastGood();
  const order = [];
  const slowRest = () => new Promise((_, reject) => { order.push("rest"); setTimeout(() => reject(new Error("timeout")), 200); });
  const html = async () => { order.push("html"); return { available: true, level: "escort", title: "Wind Escort", updated_text: "Monday, Dec 07 - 6:14 AM", message: "m", retrieval: "authority-html" }; };
  const started = Date.now();
  const status = await f({ rest: slowRest, html, shared: async () => null, hedgeMs: 50 });
  assert.equal(status.retrieval, "authority-html");
  assert.equal(status.level, "escort");
  assert.deepEqual(order, ["rest", "html"]);
  assert.ok(Date.now() - started < 190, "HTML hedge answered before the slow REST read gave up");
});

test("a fast REST read never starts the HTML read", async () => {
  const f = mackinacHandler.fetchOfficialConditions;
  let htmlCalls = 0;
  const rest = async () => ({ available: true, level: "open", title: "All Clear", updated_text: "t", message: "m", retrieval: "authority-rest" });
  const status = await f({ rest, html: async () => { htmlCalls++; throw new Error("no"); }, shared: async () => { htmlCalls++; return null; }, hedgeMs: 30 });
  assert.equal(status.retrieval, "authority-rest");
  await new Promise(r => setTimeout(r, 60));
  assert.equal(htmlCalls, 0);
});

test("when both reads fail, the last good report is returned for 15 minutes and labeled, then nothing", async () => {
  const f = mackinacHandler.fetchOfficialConditions;
  f._resetLastGood();
  let now = Date.parse("2026-12-07T11:14:00Z");
  const good = async () => ({ available: true, level: "escort", title: "Wind Escort", updated_text: "Monday, Dec 07 - 6:14 AM", message: "m", retrieval: "authority-rest" });
  const fail = async () => { throw new Error("down"); };
  await f({ rest: good, html: fail, shared: async () => null, hedgeMs: 10, nowMs: () => now });
  now += 10 * 60_000;
  const held = await f({ rest: fail, html: fail, shared: async () => null, hedgeMs: 10, nowMs: () => now });
  assert.equal(held.retrieval, "authority-last-good");
  assert.equal(held.level, "escort");
  assert.equal(held.updated_text, "Monday, Dec 07 - 6:14 AM");
  assert.equal(held.read_at, "2026-12-07T11:14:00.000Z");
  now += 6 * 60_000;
  const gone = await f({ rest: fail, html: fail, shared: async () => null, hedgeMs: 10, nowMs: () => now });
  assert.equal(gone.retrieval, "unavailable");
  assert.equal(gone.available, false);
  f._resetLastGood();
});

test("a cold instance falls back to the cron's stored report for 30 minutes, newest wins", async () => {
  const f = mackinacHandler.fetchOfficialConditions;
  f._resetLastGood();
  let now = Date.parse("2026-12-07T12:45:00Z");
  const fail = async () => { throw new Error("timeout"); };
  const stored = readAt => async () => ({ status: { available: true, level: "escort", title: "Wind Escort", updated_text: "Monday, Dec 07 - 7:20 AM", message: "m", retrieval: "authority-rest" }, readAt: Date.parse(readAt) });
  const a = await f({ rest: fail, html: fail, shared: stored("2026-12-07T12:25:00Z"), hedgeMs: 5, nowMs: () => now });
  assert.equal(a.retrieval, "authority-last-good");
  assert.equal(a.read_at, "2026-12-07T12:25:00.000Z");
  assert.equal(a.title, "Wind Escort");
  const old = await f({ rest: fail, html: fail, shared: stored("2026-12-07T12:10:00Z"), hedgeMs: 5, nowMs: () => now });
  assert.equal(old.retrieval, "unavailable", "older than 30 minutes is not shown");
  const future = await f({ rest: fail, html: fail, shared: stored("2026-12-07T13:30:00Z"), hedgeMs: 5, nowMs: () => now });
  assert.equal(future.retrieval, "unavailable", "a stored time in the future is not trusted");
  const broken = await f({ rest: fail, html: fail, shared: async () => { throw new Error("store down"); }, hedgeMs: 5, nowMs: () => now });
  assert.equal(broken.retrieval, "unavailable");
  // Instance memory newer than the store wins.
  await f({ rest: async () => ({ available: true, level: "open", title: "All Clear", updated_text: "t2", message: "m", retrieval: "authority-rest" }), html: fail, shared: async () => null, hedgeMs: 5, nowMs: () => now });
  now += 60_000;
  const mixed = await f({ rest: fail, html: fail, shared: stored("2026-12-07T12:25:00Z"), hedgeMs: 5, nowMs: () => now });
  assert.equal(mixed.title, "All Clear");
  f._resetLastGood();
});

test("the cron stores what the visitor endpoint reads, under the same key", () => {
  const watch = require("../lib/mackinac-watch");
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../api/mackinac.js"), "utf8");
  assert.equal(watch.KEY_LAST_GOOD, "mackinac:official:last-good");
  assert.match(src, /const SHARED_LAST_GOOD_KEY = "mackinac:official:last-good";/);
  assert.equal(watch.LAST_GOOD_TTL_S, 1800);
});

test("a failed or last-good official read is cached at the edge for 15 seconds, not minutes", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../api/mackinac.js"), "utf8");
  assert.match(src, /if \(!official\.available \|\| official\.retrieval === "authority-last-good"\) \{\n\s*res\.setHeader\("Cache-Control", "public, s-maxage=15, stale-while-revalidate=15"\)/);
  const page = require("node:fs").readFileSync(require("node:path").join(__dirname, "../public/assets/mackinac-bridge-live.js"), "utf8");
  assert.match(page, /authority-last-good/);
  assert.match(page, /Last report read .+Not current/);
  assert.match(page, /Current status unconfirmed/);
});
