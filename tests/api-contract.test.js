const test = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");

const buoysHandler = require("../api/buoys");
const buoyDetailHandler = require("../api/buoy/[id]");
const matchmakerHandler = require("../api/matchmaker");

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

test("all dynamic endpoints retain their browser-facing JSON contracts", async () => {
  const originalFetch = global.fetch;
  const latest = `#STN LAT LON YYYY MM DD hh mm WDIR WSPD GST WVHT DPD APD MWD PRES PTDY ATMP WTMP DEWP VIS TIDE
#text units units yr mo dy hr mn degT m/s m/s m sec sec degT hPa hPa degC degC degC nmi ft
45001 48.061 -87.793 2026 07 19 12 00 240 7.0 8.0 1.0 5.0 MM 230 1015.3 MM 7.7 3.7 MM MM MM`;
  const history = `#YY  MM DD hh mm WDIR WSPD GST WVHT DPD APD MWD PRES ATMP WTMP DEWP VIS PTDY TIDE
#yr  mo dy hr mn degT m/s m/s m sec sec degT hPa degC degC degC nmi hPa ft
2026 07 19 12 00 240 7 8 1.0 5 MM 230 1015.3 7.7 3.7 MM MM MM MM`;

  global.fetch = async (url) => new Response(String(url).includes("latest_obs") ? latest : history, { status: 200 });

  try {
    const listResponse = responseRecorder();
    await buoysHandler({ method: "GET" }, listResponse);
    assert.equal(listResponse.statusCode, 200);
    assert.equal(listResponse.body.count, listResponse.body.stations.length);
    assert.ok(listResponse.body.stations.length > 100);
    const station = listResponse.body.stations.find((item) => item.id === "45001");
    assert.equal(station.wave_ht, 1);
    for (const field of ["id", "name", "lake", "lat", "lng", "obs_time", "wind_spd", "wave_ht", "water_t"]) {
      assert.ok(Object.hasOwn(station, field), `station is missing ${field}`);
    }

    global.fetch = async () => {
      throw new Error("simulated NOAA outage");
    };
    const fallbackResponse = responseRecorder();
    await buoysHandler({ method: "GET" }, fallbackResponse);
    assert.equal(fallbackResponse.statusCode, 200);
    assert.equal(fallbackResponse.headers["x-data-fallback"], "snapshot");
    assert.equal(fallbackResponse.body.count, fallbackResponse.body.stations.length);
    assert.ok(fallbackResponse.body.stations.length > 100);

    global.fetch = async () => new Response(history, { status: 200 });

    const detailResponse = responseRecorder();
    await buoyDetailHandler({ method: "GET", query: { id: "45001" } }, detailResponse);
    assert.equal(detailResponse.statusCode, 200);
    assert.equal(detailResponse.body.id, "45001");
    assert.equal(detailResponse.body.count, 1);
    assert.equal(detailResponse.body.samples[0].water_t, 3.7);

    const matchmakerResponse = responseRecorder();
    await matchmakerHandler(
      {
        method: "POST",
        body: {
          zone: "Zone 6a: Bay City, Michigan area",
          sun: "Full sun: 8+ hours",
          space: "Medium in-ground garden",
          experience: "Beginner",
          goal: "Best flavor",
        },
      },
      matchmakerResponse,
    );
    assert.equal(matchmakerResponse.statusCode, 200);
    assert.equal(matchmakerResponse.body.varieties.length, 3);
    for (const variety of matchmakerResponse.body.varieties) {
      assert.deepEqual(Object.keys(variety).sort(), ["name", "seed_saving", "type", "why"]);
    }
  } finally {
    global.fetch = originalFetch;
  }
});

test("dynamic endpoints reject unsupported or malformed requests predictably", async () => {
  const invalidStationResponse = responseRecorder();
  await buoyDetailHandler({ method: "GET", query: { id: "../bad" } }, invalidStationResponse);
  assert.equal(invalidStationResponse.statusCode, 400);

  const malformedJsonResponse = responseRecorder();
  await matchmakerHandler({ method: "POST", body: "{" }, malformedJsonResponse);
  assert.equal(malformedJsonResponse.statusCode, 400);

  const wrongMethodResponse = responseRecorder();
  await matchmakerHandler({ method: "GET" }, wrongMethodResponse);
  assert.equal(wrongMethodResponse.statusCode, 405);
});

// An edge-runtime function receives a Request and returns a Response. It has no
// `res` object, so a Node-style res.setHeader() call there is a guaranteed
// FUNCTION_INVOCATION_FAILED at runtime rather than a build error. This caught a
// real 500 on /api/ice after that route moved onto the hub and picked up the
// Node convention the other routes use.
test("edge runtime API routes never use the Node res object, and still set noindex", () => {
  const dir = path.join(__dirname, "..", "api");
  const files = [];
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) files.push(full);
    }
  })(dir);

  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const isEdge = /runtime:\s*['"]edge['"]/.test(src);
    const rel = path.relative(dir, file);
    // These handlers compose public HTML. The direct /api/ paths use platform headers.
    if (['national-tools-hub.js', 'garden-water-page.js', 'thunder-hole-page.js', 'public-tool-shell.js', 'freighter-page.js', 'tool-snapshot.js'].includes(rel)) {
      assert.ok(/text\/html/.test(src) || /public-tool-page\.js/.test(src), `${rel} must render public HTML directly or through publicToolPage`);
      // The allowlisted shell marks only unknown-tool 404 responses noindex;
      // its successful HTML response is checked behaviorally in public-tool-shell.test.js.
      if (rel !== 'public-tool-shell.js') assert.ok(!/setHeader\(['"]X-Robots-Tag['"],\s*['"]noindex/i.test(src));
      continue;
    }
    if (isEdge) {
      assert.ok(
        !/\bres\.(setHeader|status|json|send|end)\b/.test(src),
        `${rel} is an edge function and must not use the Node res object`,
      );
      assert.ok(
        /x-robots-tag/i.test(src),
        `${rel} must set x-robots-tag on the Response it returns`,
      );
    } else {
      assert.ok(
        /X-Robots-Tag/i.test(src),
        `${rel} must set the X-Robots-Tag noindex header`,
      );
    }
  }
});
