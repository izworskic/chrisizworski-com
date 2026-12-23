'use strict';

// FieldState River Tubing, Kayaking & Dam-Release Surge Physics Engine.
// Every USGS site code below was live-verified against waterservices.usgs.gov/nwis/iv/.

const { computeDaylight, formatHour } = require('./solar');
const { gaugeSeries } = require('./gauge-series');
const obs = require('@izworskic/national-outdoor-core/observations/v1');

// Use the USGS parameter's native cfs convention on legacy IV responses
// without unit metadata. Never join separate sensors to make a trend.
function dischargeSeries(data, site, now) {
  const streams = [];
  for (const series of data?.value?.timeSeries || []) {
    if (series?.sourceInfo?.siteCode?.[0]?.value !== site ||
        series.variable?.variableCode?.[0]?.value !== '00060') continue;
    const unit = series.variable.unit?.unitCode ?? series.variable.unit?.unitAbbreviation;
    if (unit != null && !obs.isCfs(unit)) continue;
    const rows = (series.values || []).flatMap(group => group?.value || [])
      .map(p => ({ time: p?.dateTime, value: p?.value }));
    streams.push({ points: obs.samples(rows, now, { min: 0 }) });
  }
  return obs.latestSeries(streams)?.points || [];
}
const { fetchNwsAlerts, alertEvidence, computeAgeMinutes } = require('./alerts-and-age');

const RIVERS = [
  {
    id: 'guadalupe-tx',
    name: 'Guadalupe River (Below Canyon Dam)',
    state: 'TX',
    reachName: 'Horseshoe Loop / Sattler to 4th Crossing',
    reachMiles: 4.5,
    usgsSite: '08167800',
    lat: 29.86, lon: -98.18, timeZone: 'America/Chicago',
    damControlled: true,
    refCfs: 250, refSpeedMph: 1.5,
    tubeMinCfs: 75, tubePrimeMin: 120, tubePrimeMax: 450, tubeMaxCfs: 750,
    kayakMaxCfs: 1500,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/08167800/',
    note: 'Bottom-release dam water stays cool (60s–70s°F). Below 100 cfs expect shallow rock drags; Canyon Dam releases can raise levels rapidly.',
  },
  {
    id: 'comal-tx',
    name: 'Comal River',
    state: 'TX (New Braunfels)',
    reachName: 'Prince Solms Park to Last Public Exit',
    reachMiles: 2.5,
    usgsSite: '08169000',
    lat: 29.71, lon: -98.12, timeZone: 'America/Chicago',
    damControlled: false,
    refCfs: 220, refSpeedMph: 1.3,
    tubeMinCfs: 70, tubePrimeMin: 120, tubePrimeMax: 350, tubeMaxCfs: 550,
    kayakMaxCfs: 900,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/08169000/',
    note: 'Spring-fed ~72°F year-round. Tube Chute closes during high flood surges.',
  },
  {
    id: 'san-marcos-tx',
    name: 'San Marcos River',
    state: 'TX',
    reachName: 'City Park to Rio Vista / Stokes Park',
    reachMiles: 3.0,
    usgsSite: '08170500',
    lat: 29.88, lon: -97.93, timeZone: 'America/Chicago',
    damControlled: false,
    refCfs: 140, refSpeedMph: 1.4,
    tubeMinCfs: 60, tubePrimeMin: 90, tubePrimeMax: 300, tubeMaxCfs: 550,
    kayakMaxCfs: 1100,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/08170500/',
    note: 'Crystal-clear 72°F spring run. Below 85 cfs expect slower pools.',
  },
  {
    id: 'chattahoochee-ga',
    name: 'Chattahoochee River (Shoot the Hooch)',
    state: 'GA (Atlanta)',
    reachName: 'Powers Island to Paces Mill (CRNRA)',
    reachMiles: 3.5,
    usgsSite: '02335000',
    lat: 33.99, lon: -84.20, timeZone: 'America/New_York',
    damControlled: true,
    refCfs: 1200, refSpeedMph: 1.9,
    tubeMinCfs: 550, tubePrimeMin: 750, tubePrimeMax: 2200, tubeMaxCfs: 3500,
    kayakMaxCfs: 6500,
    authorityUrl: 'https://www.nps.gov/chat/planyourvisit/conditions.htm',
    note: 'Buford Dam hydro-peaking releases send sudden cold water surges downstream—watch 6-hr rise alerts and E. coli alerts after storms.',
  },
  {
    id: 'salt-river-az',
    name: 'Lower Salt River',
    state: 'AZ (Phoenix)',
    reachName: 'Water Users to Phon D Sutton',
    reachMiles: 6.5,
    usgsSite: '09498500',
    lat: 33.62, lon: -110.92, timeZone: 'America/Phoenix',
    damControlled: true,
    refCfs: 900, refSpeedMph: 2.2,
    tubeMinCfs: 300, tubePrimeMin: 550, tubePrimeMax: 1500, tubeMaxCfs: 2200,
    kayakMaxCfs: 3800,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/09498500/',
    note: 'Tonto Pass required for vehicles. Watch Stewart Mountain Dam seasonal releases.',
  },
  {
    id: 'truckee-ca',
    name: 'Truckee River',
    state: 'CA (Tahoe City)',
    reachName: 'Tahoe City Fanny Bridge to River Ranch',
    reachMiles: 4.5,
    usgsSite: '10346000',
    lat: 39.43, lon: -120.03, timeZone: 'America/Los_Angeles',
    damControlled: true,
    refCfs: 450, refSpeedMph: 1.8,
    tubeMinCfs: 160, tubePrimeMin: 250, tubePrimeMax: 700, tubeMaxCfs: 1100,
    kayakMaxCfs: 2200,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/10346000/',
    note: 'Snowmelt cold-shock risk in spring/early summer; Tahoe City dam gates control summer float volume.',
  },
  {
    id: 'russian-river-ca',
    name: 'Russian River',
    state: 'CA (Sonoma)',
    reachName: 'Steelhead Beach to Sunset Beach / Guerneville',
    reachMiles: 4.0,
    usgsSite: '11467000',
    lat: 38.51, lon: -122.93, timeZone: 'America/Los_Angeles',
    damControlled: false,
    refCfs: 220, refSpeedMph: 1.2,
    tubeMinCfs: 90, tubePrimeMin: 130, tubePrimeMax: 500, tubeMaxCfs: 900,
    kayakMaxCfs: 2500,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/11467000/',
    note: 'Gentle Sonoma redwood float in summer; winter storm surges exceed 10,000 cfs.',
  },
  {
    id: 'shenandoah-va',
    name: 'Shenandoah River (South Fork)',
    state: 'VA (Front Royal)',
    reachName: 'Bentonville to Karo Landing',
    reachMiles: 6.0,
    usgsSite: '01631000',
    lat: 38.91, lon: -78.21, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 650, refSpeedMph: 1.8,
    tubeMinCfs: 220, tubePrimeMin: 350, tubePrimeMax: 1400, tubeMaxCfs: 2200,
    kayakMaxCfs: 4500,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/01631000/',
    note: 'Classic Blue Ridge float; below 250 cfs riffles scrape loaded canoes.',
  },
  {
    id: 'delaware-gap',
    name: 'Delaware River (Water Gap)',
    state: 'PA / NJ',
    reachName: 'Dingmans Ferry to Bushkill / Smithfield',
    reachMiles: 7.0,
    usgsSite: '01438500',
    lat: 41.31, lon: -74.80, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 2800, refSpeedMph: 2.2,
    tubeMinCfs: 1100, tubePrimeMin: 1600, tubePrimeMax: 5000, tubeMaxCfs: 7500,
    kayakMaxCfs: 12000,
    authorityUrl: 'https://www.nps.gov/dewa/planyourvisit/river-conditions.htm',
    note: 'NPS advises life jackets on all craft; above 8 ft gage / 7,500 cfs river is fast and turbid.',
  },
  {
    id: 'buffalo-ar',
    name: 'Buffalo National River',
    state: 'AR (Ozarks)',
    reachName: 'Tyler Bend to Gilbert (Middle River)',
    reachMiles: 6.0,
    usgsSite: '07056000',
    lat: 35.98, lon: -92.75, timeZone: 'America/Chicago',
    damControlled: false,
    refCfs: 350, refSpeedMph: 1.8,
    tubeMinCfs: 120, tubePrimeMin: 180, tubePrimeMax: 900, tubeMaxCfs: 1600,
    kayakMaxCfs: 3000,
    authorityUrl: 'https://www.nps.gov/buff/planyourvisit/river-levels.htm',
    note: 'Free-flowing Ozark limestone river; spikes rapidly after rainstorms.',
  },
  {
    id: 'current-mo',
    name: 'Current River (Ozark NSR)',
    state: 'MO',
    reachName: 'Pulltite to Round Spring / Van Buren',
    reachMiles: 8.0,
    usgsSite: '07067000',
    lat: 36.99, lon: -91.01, timeZone: 'America/Chicago',
    damControlled: false,
    refCfs: 1100, refSpeedMph: 2.4,
    tubeMinCfs: 400, tubePrimeMin: 600, tubePrimeMax: 2200, tubeMaxCfs: 3500,
    kayakMaxCfs: 6000,
    authorityUrl: 'https://www.nps.gov/ozar/planyourvisit/river-levels.htm',
    note: 'Spring-fed and reliably floatable even in late summer droughts.',
  },
  {
    id: 'james-va',
    name: 'James River (Richmond)',
    state: 'VA',
    reachName: 'Pony Pasture to Reedy Creek',
    reachMiles: 4.5,
    usgsSite: '02037500',
    lat: 37.56, lon: -77.54, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 3200, refSpeedMph: 2.3,
    tubeMinCfs: 1000, tubePrimeMin: 1500, tubePrimeMax: 4800, tubeMaxCfs: 6500,
    kayakMaxCfs: 10000,
    authorityUrl: 'https://jamesriverpark.org/river-safety/',
    note: 'City of Richmond requires PFDs when Westham gage exceeds 5.0 ft; Class III-IV rapids start below Reedy Creek.',
  },
  {
    id: 'french-broad-nc',
    name: 'French Broad River',
    state: 'NC (Asheville)',
    reachName: 'Hominy Creek to Carrier Park / Woodfin',
    reachMiles: 5.0,
    usgsSite: '03451500',
    lat: 35.61, lon: -82.58, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 1400, refSpeedMph: 2.0,
    tubeMinCfs: 600, tubePrimeMin: 800, tubePrimeMax: 2600, tubeMaxCfs: 4000,
    kayakMaxCfs: 7500,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/03451500/',
    note: 'Check post-storm E. coli advisories via Swim Guide before tubing.',
  },
  {
    id: 'boise-id',
    name: 'Boise River',
    state: 'ID (Boise)',
    reachName: 'Barber Park to Ann Morrison Park',
    reachMiles: 6.0,
    usgsSite: '13206000',
    lat: 43.66, lon: -116.28, timeZone: 'America/Boise',
    damControlled: true,
    refCfs: 1000, refSpeedMph: 2.4,
    tubeMinCfs: 400, tubePrimeMin: 600, tubePrimeMax: 1500, tubeMaxCfs: 1850,
    kayakMaxCfs: 3200,
    authorityUrl: 'https://www.floattheboise.org/',
    note: 'Official Barber Park float season typically opens when Lucky Peak Dam releases drop below ~1,500 cfs and snags are cleared.',
  },
  {
    id: 'provo-ut',
    name: 'Middle Provo River',
    state: 'UT (Heber Valley)',
    reachName: 'Jordanelle Tailwater to River Road / Deer Creek',
    reachMiles: 4.5,
    usgsSite: '10155200',
    lat: 40.55, lon: -111.43, timeZone: 'America/Denver',
    damControlled: true,
    refCfs: 350, refSpeedMph: 2.2,
    tubeMinCfs: 120, tubePrimeMin: 180, tubePrimeMax: 650, tubeMaxCfs: 1000,
    kayakMaxCfs: 1800,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/10155200/',
    note: 'Cold tailwater (~48–56°F) with fast bends and strainers; popular Lower Provo section runs below Deer Creek Dam.',
  },
  {
    id: 'saco-nh-me',
    name: 'Saco River',
    state: 'NH / ME (Conway / Fryeburg)',
    reachName: 'First Bridge to Swans Falls / Walker’s Bridge',
    reachMiles: 6.5,
    usgsSite: '01064500',
    lat: 43.99, lon: -71.09, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 550, refSpeedMph: 1.7,
    tubeMinCfs: 180, tubePrimeMin: 300, tubePrimeMax: 1400, tubeMaxCfs: 2500,
    kayakMaxCfs: 4500,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/01064500/',
    note: 'Sandy White Mountain beaches; rises rapidly after mountain downpours.',
  },
  {
    id: 'new-river-va',
    name: 'New River',
    state: 'VA / WV',
    reachName: 'Pembroke to Ripplemead / Glen Lyn',
    reachMiles: 6.0,
    usgsSite: '03176500',
    lat: 37.37, lon: -80.86, timeZone: 'America/New_York',
    damControlled: true,
    refCfs: 2800, refSpeedMph: 2.3,
    tubeMinCfs: 900, tubePrimeMin: 1400, tubePrimeMax: 4500, tubeMaxCfs: 6500,
    kayakMaxCfs: 11000,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/03176500/',
    note: 'Wide Appalachian river; Claytor Dam peaking pulses affect upper stretches.',
  },
  {
    id: 'potomac-dc',
    name: 'Potomac River (Little Falls / Mather Gorge)',
    state: 'MD / VA / DC',
    reachName: 'Swains Lock to Lock 10 / Carderock',
    reachMiles: 4.5,
    usgsSite: '01646500',
    lat: 38.95, lon: -77.13, timeZone: 'America/New_York',
    damControlled: false,
    refCfs: 4500, refSpeedMph: 2.1,
    tubeMinCfs: 1500, tubePrimeMin: 2000, tubePrimeMax: 6500, tubeMaxCfs: 9000,
    kayakMaxCfs: 15000,
    authorityUrl: 'https://www.nps.gov/choh/planyourvisit/conditions.htm',
    note: 'Strong hydraulic currents near Great Falls & Little Falls; check gage height safety limits (no swimming in Mather Gorge).',
  },
  {
    id: 'ausable-mi',
    name: 'Au Sable River (Grayling / Mio)',
    state: 'MI',
    reachName: 'Grayling to Stephan Bridge',
    reachMiles: 7.0,
    usgsSite: '04136500',
    lat: 44.66, lon: -84.13, timeZone: 'America/Detroit',
    damControlled: false,
    refCfs: 950, refSpeedMph: 2.2,
    tubeMinCfs: 350, tubePrimeMin: 550, tubePrimeMax: 1500, tubeMaxCfs: 2200,
    kayakMaxCfs: 3600,
    authorityUrl: 'https://waterdata.usgs.gov/monitoring-location/04136500/',
    note: 'Cold northern Michigan trout stream; links cleanly into the Michigan Trout Report.',
  },
  {
    id: 'huron-mi',
    name: 'Huron River (Argo Cascades)',
    state: 'MI (Ann Arbor)',
    reachName: 'Argo Livery Cascades to Gallup Park',
    reachMiles: 3.7,
    usgsSite: '04174500',
    lat: 42.29, lon: -83.74, timeZone: 'America/Detroit',
    damControlled: true,
    refCfs: 450, refSpeedMph: 1.8,
    tubeMinCfs: 140, tubePrimeMin: 220, tubePrimeMax: 850, tubeMaxCfs: 1200,
    kayakMaxCfs: 2000,
    authorityUrl: 'https://www.a2gov.org/departments/Parks-Recreation/parks-places/argo/',
    note: 'Ann Arbor liveries pause tubing when Wall St. gage exceeds ~1,100–1,200 cfs.',
  },
];

function evaluateRiverFloat(river, {
  cfs,
  gageFt = null,
  waterTempF = null,
  cfs6hAgo = null,
  craft = 'tube',
  customMiles = null,
  launchHourLocal = 11,
  dateStr = '2026-07-15',
  observedAt = null,
  alerts: result = null,
  nowMs = Date.now(),
}) {
  const q = Number(cfs);
  if (!Number.isFinite(q) || q <= 0) {
    return { status: 'UNAVAILABLE', headline: 'Live USGS river discharge unavailable' };
  }
  const ageMin = computeAgeMinutes(observedAt, nowMs);
  const isStale = ageMin !== null && ageMin > 240;
  const miles = Math.min(25, Math.max(0.5, Number(customMiles) || river.reachMiles));

  const speedRatio = Math.pow(q / river.refCfs, 0.34);
  const calcSpeed = (c) => (c === 'wade' ? 0 : Math.round(Math.min(5.5, Math.max(0.5, river.refSpeedMph * speedRatio * (c === 'kayak' ? 1.35 : 1.0))) * 100) / 100);
  const speedMph = calcSpeed(craft);
  const floatHours = speedMph > 0 ? Math.round((miles / speedMph) * 100) / 100 : null;
  const floatMins = floatHours !== null ? Math.round(floatHours * 60) : null;

  const surgePct = obs.percent(q, cfs6hAgo);
  let surgeFlag = 'UNKNOWN';
  if (surgePct !== null) {
    surgeFlag = 'STEADY';
    if (surgePct >= 35) surgeFlag = 'RAPID_SURGE';
    else if (surgePct >= 15) surgeFlag = 'RISING';
    else if (surgePct <= -20) surgeFlag = 'DROPPING';
  }

  const coldShock = Number.isFinite(waterTempF) && waterTempF < 60;
  const { alerts, alertStatus } = alertEvidence(result);
  const floodWarning = alerts.find((a) => /flood warning|flash flood/i.test(a.event));
  const wadeMax = Math.round(river.tubePrimeMax * 0.9);

  // Simultaneous 3-craft safety matrix
  const craftMatrix = {
    tube: floodWarning || q > river.tubeMaxCfs || surgeFlag === 'RAPID_SURGE' ? 'NO-GO'
      : (q < river.tubePrimeMin || q > river.tubePrimeMax || coldShock) ? 'CAUTION' : 'GO',
    kayak: floodWarning || q > river.kayakMaxCfs ? 'NO-GO'
      : (surgeFlag === 'RAPID_SURGE' || q < river.tubeMinCfs) ? 'CAUTION' : 'GO',
    wade: floodWarning || q > wadeMax || surgeFlag === 'RAPID_SURGE' ? 'NO-GO'
      : (q > river.tubePrimeMin * 1.4) ? 'CAUTION' : 'GO',
  };

  // Never relax a stronger restriction when evidence is missing.
  const check = ageMin === null ? 'Gauge time unverified. Check local flow before launching.'
    : isStale ? `Stale USGS gauge (${Math.round(ageMin / 60)}h old). Check local flow before launching.`
    : alertStatus === 'unavailable' ? 'Check flood alerts before choosing a launch.'
    : alertStatus === 'active' ? 'Review the active river alert before choosing a launch.'
    : surgePct === null ? 'Six-hour change unavailable. Check the gauge trend before launching.'
    : null;
  if (check) {
    for (const key of Object.keys(craftMatrix)) {
      if (craftMatrix[key] === 'GO') craftMatrix[key] = 'CAUTION';
    }
  }
  let status = craftMatrix[craft] || 'CAUTION';
  let headline = '';
  if (floodWarning) {
    status = 'NO-GO';
    headline = `Active NWS ${floodWarning.event} — stay off the river until warning expires`;
  } else if (check && status !== 'NO-GO') {
    headline = check;
  } else if (craft === 'tube') {
    if (q > river.tubeMaxCfs) headline = `Too high & fast for tubing (${Math.round(q).toLocaleString()} cfs > ${river.tubeMaxCfs.toLocaleString()} cfs limit)`;
    else if (surgeFlag === 'RAPID_SURGE') headline = `Active flow surge (+${surgePct}% in 6h) — stay off tubes until levels stabilize`;
    else if (q < river.tubeMinCfs) headline = `Very low flow (${q < 1 ? 'under 1' : Math.round(q)} cfs) — expect bottom-scraping & walking shallow shoals`;
    else if (coldShock) headline = `Floatable flow (${Math.round(q).toLocaleString()} cfs), but cold water (${waterTempF.toFixed(1)}°F) — hypothermia risk on tubes`;
    else if (q > river.tubePrimeMax) headline = `Brisk high-side tubing flow (${Math.round(q).toLocaleString()} cfs) — PFD strongly advised`;
    else if (q < river.tubePrimeMin) headline = `Slow float (${Math.round(q).toLocaleString()} cfs) — allow extra time for ${miles} mi`;
    else headline = `Prime tubing flow (${Math.round(q).toLocaleString()} cfs) — ~${Math.floor(floatMins / 60)}h ${floatMins % 60}m for ${miles} mi`;
  } else if (craft === 'kayak') {
    if (q > river.kayakMaxCfs) headline = `High-water flood danger (${Math.round(q).toLocaleString()} cfs) — strainers & fast hydraulics`;
    else if (surgeFlag === 'RAPID_SURGE') headline = `Rising surge (+${surgePct}% in 6h) — watch dam release wave & debris`;
    else if (q < river.tubeMinCfs) headline = `Shallow rock-garden flow (${Math.round(q)} cfs) — portages likely`;
    else headline = `Navigable kayak/canoe flow (${Math.round(q).toLocaleString()} cfs) — ~${Math.floor(floatMins / 60)}h ${floatMins % 60}m for ${miles} mi`;
  } else {
    if (q > wadeMax || surgeFlag === 'RAPID_SURGE') headline = surgeFlag === 'RAPID_SURGE' ? `Dangerous wading — active +${surgePct}% surge in 6 hours` : `Too heavy to wade safely (${Math.round(q).toLocaleString()} cfs > ${wadeMax.toLocaleString()} cfs)`;
    else if (q > river.tubePrimeMin * 1.4) headline = `Pushy wading (${Math.round(q).toLocaleString()} cfs) — stick to shallow edges with wading staff`;
    else headline = `Flow below the wading threshold (${Math.round(q).toLocaleString()} cfs)`;
  }

  const solar = computeDaylight({ lat: river.lat, lon: river.lon, dateStr, timeZone: river.timeZone });
  const finishHour = floatHours !== null ? Number(launchHourLocal) + floatHours : null;
  const finishesBeforeSunset = finishHour !== null && solar.sunsetH !== null ? finishHour <= (solar.sunsetH - 0.5) : true;
  const latestLaunchH = floatHours !== null && solar.sunsetH !== null ? Math.max(6, solar.sunsetH - 0.5 - floatHours) : null;

  return {
    riverId: river.id,
    name: river.name,
    state: river.state,
    reachName: river.reachName,
    defaultMiles: river.reachMiles,
    usgsSite: river.usgsSite,
    damControlled: river.damControlled,
    observedAt,
    dataAgeMinutes: ageMin,
    isStale,
    alertStatus,
    alerts,
    craft,
    craftMatrix,
    cfs: q < 0.1 ? q : Math.round(q * 10) / 10,
    gageFt: Number.isFinite(gageFt) ? Math.round(gageFt * 100) / 100 : null,
    waterTempF: Number.isFinite(waterTempF) ? Math.round(waterTempF * 10) / 10 : null,
    coldShock,
    surgePct,
    surgeFlag,
    tubePrimeMin: river.tubePrimeMin,
    tubePrimeMax: river.tubePrimeMax,
    tubeMaxCfs: river.tubeMaxCfs,
    miles,
    speedMph,
    tubeSpeedMph: calcSpeed('tube'),
    kayakSpeedMph: calcSpeed('kayak'),
    floatHours,
    floatMins,
    sunriseH: solar.sunriseH,
    sunsetH: solar.sunsetH,
    sunset: solar.sunset,
    latestLaunch: formatHour(latestLaunchH),
    finishesBeforeSunset,
    status,
    headline,
    note: river.note,
    authorityUrl: river.authorityUrl,
  };
}

async function fetchLiveRiver(riverId, { craft = 'tube', customMiles = null, launchHourLocal = 11 } = {}, fetchImpl = global.fetch) {
  const river = RIVERS.find((r) => r.id === riverId);
  if (!river) return { riverId: null, status: 'UNAVAILABLE', headline: 'Choose a listed river.' };
  const url = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${river.usgsSite}&parameterCd=00060,00065,00010&period=PT12H`;
  const [resp, alerts] = await Promise.all([
    fetchImpl(url, { headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2' } }),
    fetchNwsAlerts(river.lat, river.lon, ['flood', 'hydrologic'], fetchImpl),
  ]);
  if (!resp.ok) throw new Error(`USGS HTTP ${resp.status}`);
  const data = await resp.json();
  const nowMs = Date.now();
  const qSeries = dischargeSeries(data, river.usgsSite, nowMs);
  if (!qSeries.length) throw new Error(`No live discharge for USGS ${river.usgsSite}`);

  const latestQ = qSeries.at(-1);
  if (latestQ.value === 0) {
    const dataAgeMinutes = obs.ageMinutes(latestQ.time, nowMs);
    return { status: 'UNAVAILABLE', riverId, usgsSite: river.usgsSite, observedAt: latestQ.time,
      dataAgeMinutes, isStale: dataAgeMinutes > 240, surgePct: null, surgeFlag: 'UNKNOWN', comparedAt: null,
      cfs: 0, headline: 'USGS reported zero flow. A float estimate is unavailable.',
      ...alertEvidence(alerts) };
  }
  const anchor = obs.priorAt(qSeries, 6);
  const cfs6hAgo = anchor?.value ?? null;
  const gSeries = gaugeSeries(data, river.usgsSite, '00065', nowMs);
  const tSeries = gaugeSeries(data, river.usgsSite, '00010', nowMs);
  const gageFt = gSeries.length ? gSeries[gSeries.length - 1].v : null;
  const waterTempC = tSeries.length ? tSeries[tSeries.length - 1].v : null;
  const waterTempF = waterTempC !== null ? (waterTempC * 9) / 5 + 32 : null;

  const today = new Date().toISOString().slice(0, 10);
  const step = Math.max(1, Math.floor(qSeries.length / 24));
  const hydrograph = [];
  for (let i = 0; i < qSeries.length; i += step) {
    hydrograph.push({ t: qSeries[i].time, cfs: Math.round(qSeries[i].value) });
  }
  if (hydrograph[hydrograph.length - 1]?.t !== latestQ.time) {
    hydrograph.push({ t: latestQ.time, cfs: Math.round(latestQ.value) });
  }

  return {
    ...evaluateRiverFloat(river, {
      cfs: latestQ.value,
      gageFt,
      waterTempF,
      cfs6hAgo,
      craft,
      customMiles,
      launchHourLocal,
      dateStr: today,
      nowMs,
      observedAt: latestQ.time,
      alerts,
    }),
    comparedAt: anchor?.time ?? null,
    hydrograph,
  };
}

module.exports = { RIVERS, evaluateRiverFloat, fetchLiveRiver };
