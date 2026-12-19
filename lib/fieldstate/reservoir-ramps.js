'use strict';

// FieldState Reservoir & Boat-Ramp Concrete-End Usability Physics Engine.
// Every USGS site code & parameter code below was live-probed against waterservices.usgs.gov/nwis/iv/.

const { gaugeSeries } = require('./gauge-series');
const { computeAgeMinutes } = require('./alerts-and-age');

const BOAT_DRAFTS = {
  kayak: { id: 'kayak', label: 'Kayak / PWC / Jon Boat', clearanceFt: 1.0 },
  bass: { id: 'bass', label: '18–20 ft Bass / Bowrider', clearanceFt: 2.5 },
  cruiser: { id: 'cruiser', label: '22–28 ft Wake / Pontoon / Cruiser', clearanceFt: 4.0 },
};

const RESERVOIRS = [
  {
    id: 'lake-powell',
    name: 'Lake Powell',
    state: 'UT / AZ',
    usgsSite: '09379900',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 3700.0,
    lowHazardFt: 3570.0,
    authorityUrl: 'https://www.nps.gov/glca/learn/changing-lake-levels.htm',
    authorityName: 'NPS Glen Canyon National Recreation Area',
    ramps: [
      { facility: 'stateline-aux', name: 'Stateline Auxiliary Ramp (Wahweap)', concreteEndFt: 3520.0, lanes: 4, note: 'Deepest south-lake public launch; check NPS daily lane status.' },
      { facility: 'wahweap-main', name: 'Wahweap Main Ramp', concreteEndFt: 3546.0, lanes: 6, note: 'Primary Wahweap ramp; narrows rapidly below 3,555 ft.' },
      { facility: 'bullfrog-north', name: 'Bullfrog North Ramp', concreteEndFt: 3529.0, lanes: 4, note: 'North-lake lifeline launch for motorized craft.' },
      { facility: 'antelope-public', name: 'Antelope Point Public Ramp', concreteEndFt: 3540.0, lanes: 4, note: 'Exposed concrete end below 3,544 ft.' },
      { facility: 'halls-crossing', name: 'Halls Crossing Ramp', concreteEndFt: 3556.0, lanes: 2, note: 'High-and-dry during multi-year drawdown.' },
    ],
  },
  {
    id: 'lake-travis',
    name: 'Lake Travis',
    state: 'TX (Austin)',
    usgsSite: '08154500',
    paramCd: '00062',
    datumOffsetFt: 0,
    fullPoolFt: 681.0,
    lowHazardFt: 650.0,
    authorityUrl: 'https://hydromet.lcra.org/',
    authorityName: 'LCRA Hydromet / Travis County Parks',
    ramps: [
      { name: 'Mansfield Dam Park (Deep Ramp)', concreteEndFt: 626.0, lanes: 4, note: 'Deepest public county launch on Lake Travis.' },
      { name: 'Pace Bend Park (Tourniquet / Collier)', concreteEndFt: 645.0, lanes: 2, note: 'Mid-lake peninsula ramp; exposed limestone shelves below 650 ft.' },
      { name: 'Cypress Creek Park', concreteEndFt: 659.0, lanes: 2, note: 'Upper cove launch; shallow sediment bar below 662 ft.' },
      { name: 'Jones Brothers Park (Jonestown)', concreteEndFt: 654.0, lanes: 3, note: 'North shore ramp; check Jonestown ramp closure boards.' },
      { name: 'Bob Wentz / Windy Point Access', concreteEndFt: 660.0, lanes: 1, note: 'Sailboat & carry-in shoreline; steep walk below 664 ft.' },
    ],
  },
  {
    id: 'lake-lanier',
    name: 'Lake Lanier',
    state: 'GA (Atlanta)',
    usgsSite: '02334400',
    paramCd: '00062',
    datumOffsetFt: 0,
    fullPoolFt: 1071.0,
    lowHazardFt: 1063.0,
    authorityUrl: 'https://www.sam.usace.army.mil/Missions/Civil-Works/Recreation/Lake-Sidney-Lanier/',
    authorityName: 'USACE Lake Sidney Lanier',
    ramps: [
      { name: 'Buford Dam Park / West Bank', concreteEndFt: 1054.0, lanes: 4, note: 'Deep concrete ramp in the southern basin.' },
      { name: 'Little Hall Park', concreteEndFt: 1058.0, lanes: 4, note: 'Popular tournament launch; watch shallow shoals west of ramp.' },
      { name: 'Balus Creek Boat Ramp', concreteEndFt: 1060.0, lanes: 3, note: 'Mid-lake ramp; short dock transition below 1,064 ft.' },
      { name: 'Laurel Park (Gainesville)', concreteEndFt: 1059.0, lanes: 4, note: 'North-central deep concrete apron.' },
      { name: 'Toto Creek Park', concreteEndFt: 1064.5, lanes: 2, note: 'Upper Chestatee arm. Check winter drawdown access.' },
    ],
  },
  {
    id: 'lake-murray',
    name: 'Lake Murray',
    state: 'SC (Columbia)',
    usgsSite: '02168500',
    paramCd: '00062',
    datumOffsetFt: 0,
    fullPoolFt: 358.0,
    lowHazardFt: 352.0,
    authorityUrl: 'https://www.lakemurray.com/',
    authorityName: 'Dominion Energy Lake Murray',
    ramps: [
      { name: 'Dreher Island State Park', concreteEndFt: 346.0, lanes: 4, note: 'Deepest central-lake public ramp; winter drawdown resilient.' },
      { name: 'SCE&G / Dominion Public Site #2 (Dam)', concreteEndFt: 348.0, lanes: 4, note: 'Deep lower-lake dam ramp.' },
      { name: 'Billy Dreher / Hilton Landing', concreteEndFt: 350.0, lanes: 2, note: 'Check courtesy dock clearance during winter drawdown.' },
      { name: 'Big Mans / Little River Upper', concreteEndFt: 353.0, lanes: 2, note: 'Shallow upper-river flats below 355 ft.' },
    ],
  },
  {
    id: 'lake-allatoona',
    name: 'Lake Allatoona',
    state: 'GA (Acworth / Cartersville)',
    usgsSite: '02393500',
    paramCd: '00062',
    datumOffsetFt: 0,
    fullPoolFt: 840.0,
    lowHazardFt: 828.0,
    authorityUrl: 'https://www.sam.usace.army.mil/Missions/Civil-Works/Recreation/Allatoona-Lake/',
    authorityName: 'USACE Allatoona Lake',
    ramps: [
      { name: 'Blockhouse / Gatewood Main', concreteEndFt: 821.0, lanes: 4, note: 'Extended concrete ramp for winter drawdown.' },
      { name: 'Red Top Mountain State Park', concreteEndFt: 824.0, lanes: 3, note: 'Central peninsula launch; watch submerged roadbeds below 828 ft.' },
      { name: 'Galts Ferry Day Use', concreteEndFt: 826.0, lanes: 2, note: 'Tight turnaround and shallow end in winter pool (~823 ft).' },
      { name: 'Kellogg Creek Ramp', concreteEndFt: 830.0, lanes: 2, note: 'Seasonal summer ramp. Verify winter access.' },
    ],
  },
  {
    id: 'lake-fork',
    name: 'Lake Fork Reservoir',
    state: 'TX (East Texas)',
    usgsSite: '08018800',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 403.0,
    lowHazardFt: 398.0,
    authorityUrl: 'https://www.sratx.org/',
    authorityName: 'Sabine River Authority of Texas',
    ramps: [
      { name: 'SRA Public Boat Ramp #1 (Hwy 154)', concreteEndFt: 393.0, lanes: 4, note: 'Deepest public ramp; stay strictly inside marked boat lanes for timber.' },
      { name: 'SRA Public Boat Ramp #2 (Hwy 515 E)', concreteEndFt: 395.0, lanes: 3, note: 'Good central bass launch; submerged stumps outside channel.' },
      { name: 'SRA Public Boat Ramp #3 (Hwy 515 W)', concreteEndFt: 396.5, lanes: 2, note: 'Upper cove launch; shallow timber hazard below 398 ft.' },
    ],
  },
  {
    id: 'lake-conroe',
    name: 'Lake Conroe',
    state: 'TX (Houston)',
    usgsSite: '08067600',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 201.0,
    lowHazardFt: 197.5,
    authorityUrl: 'https://www.sjra.net/lakeconroe/',
    authorityName: 'San Jacinto River Authority',
    ramps: [
      { name: 'Lake Conroe Park / Dam Ramp', concreteEndFt: 194.0, lanes: 4, note: 'Deep southern basin access.' },
      { name: 'Scott’s Ridge (USFS)', concreteEndFt: 196.0, lanes: 2, note: 'Mid-lake National Forest launch.' },
      { name: 'Stubblefield / Cagle Recreation', concreteEndFt: 197.5, lanes: 2, note: 'North-end timbered creek arms; watch stumps below 198.5 ft.' },
    ],
  },
  {
    id: 'lake-ray-hubbard',
    name: 'Lake Ray Hubbard',
    state: 'TX (Dallas)',
    usgsSite: '08061550',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 435.5,
    lowHazardFt: 430.5,
    authorityUrl: 'https://waterdatafortexas.org/reservoirs/individual/ray-hubbard',
    authorityName: 'TWDB / City of Dallas',
    ramps: [
      { name: 'John Paul Jones Park', concreteEndFt: 426.0, lanes: 4, note: 'Deep lower-lake concrete launch.' },
      { name: 'Robertson Park (I-30)', concreteEndFt: 428.0, lanes: 3, note: 'Watch wind fetch and submerged bridge riprap.' },
      { name: 'Paul Jones / Paddle Point', concreteEndFt: 430.0, lanes: 2, note: 'Shallow north flats below 431.5 ft.' },
    ],
  },
  {
    id: 'lake-buchanan',
    name: 'Lake Buchanan',
    state: 'TX (Hill Country)',
    usgsSite: '08148000',
    paramCd: '00062',
    datumOffsetFt: 0,
    fullPoolFt: 1020.0,
    lowHazardFt: 1002.0,
    authorityUrl: 'https://hydromet.lcra.org/',
    authorityName: 'LCRA Highland Lakes',
    ramps: [
      { name: 'Black Rock Park Deep Launch', concreteEndFt: 993.0, lanes: 2, note: 'Primary low-water granite-shore ramp.' },
      { name: 'Cedar Point Recreation Area', concreteEndFt: 1001.0, lanes: 2, note: 'Mid-lake launch; granite boulders exposed below 1,004 ft.' },
      { name: 'Shaw Island / Burnet County Park', concreteEndFt: 1008.0, lanes: 2, note: 'Check access during Highland Lakes droughts.' },
    ],
  },
  {
    id: 'canyon-lake-tx',
    name: 'Canyon Lake',
    state: 'TX (New Braunfels)',
    usgsSite: '08167700',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 909.0,
    lowHazardFt: 895.0,
    authorityUrl: 'https://www.swf-wc.usace.army.mil/canyon/',
    authorityName: 'USACE Canyon Lake',
    ramps: [
      { name: 'Boat Ramp #18 (North Park / Dam)', concreteEndFt: 882.0, lanes: 4, note: 'Deepest USACE concrete ramp near dam.' },
      { name: 'Boat Ramp #1 (Comal Park)', concreteEndFt: 890.0, lanes: 3, note: 'South-shore favorite; check USACE closure alerts below 893 ft.' },
      { name: 'Boat Ramp #6 (Jacobs Creek)', concreteEndFt: 894.0, lanes: 2, note: 'Mid-lake ramp; shallow gravel shelf below 897 ft.' },
      { name: 'Boat Ramp #11 (Potters Creek)', concreteEndFt: 899.0, lanes: 2, note: 'Upper arm ramp. Check drought restrictions.' },
    ],
  },
  {
    id: 'lewisville-lake',
    name: 'Lewisville Lake',
    state: 'TX (DFW)',
    usgsSite: '08052800',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 522.0,
    lowHazardFt: 516.0,
    authorityUrl: 'https://www.swf-wc.usace.army.mil/lewisville/',
    authorityName: 'USACE Lewisville Lake',
    ramps: [
      { name: 'Lewisville Lake Park (Main)', concreteEndFt: 511.0, lanes: 4, note: 'Deep concrete ramp near southern basin.' },
      { name: 'Westlake Park (Hickory Creek)', concreteEndFt: 513.5, lanes: 3, note: 'Good central ramp; check wind swell.' },
      { name: 'Little Elm Park Ramp', concreteEndFt: 516.0, lanes: 2, note: 'Upper east arm; shallow sandbar below 517.5 ft.' },
    ],
  },
  {
    id: 'sam-rayburn',
    name: 'Sam Rayburn Reservoir',
    state: 'TX (Jasper)',
    usgsSite: '08039300',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 164.4,
    lowHazardFt: 156.0,
    authorityUrl: 'https://www.swf-wc.usace.army.mil/samrayburn/',
    authorityName: 'USACE Sam Rayburn',
    ramps: [
      { name: 'Umphrey Family Pavilion (Dam)', concreteEndFt: 148.0, lanes: 6, note: 'Deep tournament ramp near the dam.' },
      { name: 'Cassels Boykin Park', concreteEndFt: 151.0, lanes: 4, note: 'Mid-lake launch; watch timber outside marked lanes.' },
      { name: 'San Augustine Park', concreteEndFt: 155.0, lanes: 3, note: 'North-side ramp; tight clearance below 157 ft.' },
    ],
  },
  {
    id: 'possum-kingdom',
    name: 'Possum Kingdom Lake',
    state: 'TX (Brazos)',
    usgsSite: '08088500',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 1000.0,
    lowHazardFt: 991.0,
    authorityUrl: 'https://www.brazos.org/',
    authorityName: 'Brazos River Authority',
    ramps: [
      { name: 'Possum Kingdom State Park Ramp', concreteEndFt: 985.0, lanes: 4, note: 'Deep rocky-cove public ramp.' },
      { name: 'North D&D / Sandy Beach Public', concreteEndFt: 990.0, lanes: 2, note: 'Mid-lake ramp; watch rock ledges below 992 ft.' },
      { name: 'Bug Beach / Upper Brazos', concreteEndFt: 994.0, lanes: 2, note: 'Shallow upper river arm.' },
    ],
  },
  {
    id: 'lake-whitney',
    name: 'Lake Whitney',
    state: 'TX (Central TX)',
    usgsSite: '08092500',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 533.0,
    lowHazardFt: 525.0,
    authorityUrl: 'https://www.swf-wc.usace.army.mil/whitney/',
    authorityName: 'USACE Lake Whitney',
    ramps: [
      { name: 'Lofer’s Bend East (Dam)', concreteEndFt: 519.0, lanes: 4, note: 'Deep lower-lake concrete apron.' },
      { name: 'Lake Whitney State Park', concreteEndFt: 523.0, lanes: 3, note: 'Limestone shore launch; good mid-water clearance.' },
      { name: 'Plowman Creek / Kimball Bend', concreteEndFt: 527.0, lanes: 2, note: 'Upper river arm. Check access during drawdowns.' },
    ],
  },
  {
    id: 'lake-champlain',
    name: 'Lake Champlain',
    state: 'VT / NY (Burlington)',
    usgsSite: '04294500',
    paramCd: '62614',
    datumOffsetFt: 0,
    fullPoolFt: 95.5,
    lowHazardFt: 93.8,
    authorityUrl: 'https://vtfishandwildlife.com/fish/boating-in-vermont',
    authorityName: 'VT Fish & Wildlife / NYSDEC',
    ramps: [
      { name: 'Burlington Perkins Pier / Community', concreteEndFt: 91.5, lanes: 3, note: 'Deep main-lake concrete ramp.' },
      { name: 'Malletts Bay (Colchester)', concreteEndFt: 92.2, lanes: 2, note: 'Watch shallow sand shelf below 94.0 ft.' },
      { name: 'Port Henry / Crown Point (NY)', concreteEndFt: 92.8, lanes: 2, note: 'South-lake narrowing; check spring flood debris above 99 ft.' },
    ],
  },
  {
    id: 'lake-tahoe',
    name: 'Lake Tahoe',
    state: 'CA / NV',
    usgsSite: '10337000',
    paramCd: '00065',
    datumOffsetFt: 6223.0, // USGS 10337000 reports feet above Tahoe natural rim (6,223.00 ft)
    fullPoolFt: 6229.1,
    lowHazardFt: 6224.2,
    authorityUrl: 'https://tahoeboating.org/',
    authorityName: 'TRPA Tahoe Boating',
    ramps: [
      { name: 'Cave Rock Boat Launch (NV)', concreteEndFt: 6221.5, lanes: 2, note: "Concrete extends below Tahoe's natural rim." },
      { name: 'Sand Harbor Boat Launch (NV)', concreteEndFt: 6222.8, lanes: 2, note: 'Fills by early morning; check aquatic inspection seal.' },
      { name: 'Lake Forest Boat Ramp (Tahoe City)', concreteEndFt: 6223.4, lanes: 2, note: 'North Shore concrete ramp; shallow boulders below 6,224.5 ft.' },
      { name: 'El Dorado Beach Ramp (South Lake)', concreteEndFt: 6224.0, lanes: 1, note: 'Shallow south shelf; cruisers need >= 6,226 ft.' },
    ],
  },
];

function evaluateReservoirRamps(reservoir, { elevationFt, trend7dFt = 0, trend30dFt = null, boatDraft = 'bass', observedAt = null, nowMs = Date.now() }) {
  const draft = BOAT_DRAFTS[boatDraft] || BOAT_DRAFTS.bass;
  const elev = Number(elevationFt);
  if (elevationFt == null || String(elevationFt).trim() === '' || !Number.isFinite(elev)) {
    return { status: 'UNAVAILABLE', headline: 'Live USGS elevation unavailable', ramps: [] };
  }
  const ageMin = computeAgeMinutes(observedAt, nowMs);
  const isStale = ageMin !== null && ageMin > 240;
  const unverified = isStale || ageMin === null;
  const diffFromFull = Math.round((elev - reservoir.fullPoolFt) * 100) / 100;
  const floodAlert = diffFromFull >= 4.0;
  const lowAlert = elev <= reservoir.lowHazardFt;

  // Daily drawdown rate (prefer 30d slope when available, else 7d slope)
  const dailyRateFt = Number.isFinite(trend30dFt)
    ? Math.round((trend30dFt / 30) * 1000) / 1000
    : Math.round((trend7dFt / 7) * 1000) / 1000;

  const ramps = reservoir.ramps.map((r) => {
    const waterOverEndFt = Math.round((elev - r.concreteEndFt) * 100) / 100;
    const marginFt = Math.round((waterOverEndFt - draft.clearanceFt) * 100) / 100;
    // Standard 12% concrete ramp grade -> submerged usable concrete run ≈ waterOverEndFt / 0.12
    const submergedConcreteFt = waterOverEndFt > 0 ? Math.round((waterOverEndFt / 0.12) * 10) / 10 : 0;
    const daysToClosure = !unverified && dailyRateFt < -0.02 && marginFt > 0
      ? Math.max(1, Math.round(marginFt / Math.abs(dailyRateFt)))
      : null;
    // OPEN and CLOSED are legacy depth codes. Only the operator can confirm access.
    let verdict = 'OPEN';
    let badge = 'Meets depth';
    if (unverified) {
      verdict = 'CAUTION';
      badge = 'Check current level';
    } else if (floodAlert) {
      verdict = 'CAUTION';
      badge = 'High water';
    } else if (waterOverEndFt < draft.clearanceFt) {
      verdict = 'CLOSED';
      badge = waterOverEndFt <= 0 ? 'High & Dry (Above Water)' : 'Too Shallow for Trailer';
    } else if (marginFt < 2.0) {
      verdict = 'CAUTION';
      badge = 'Low Concrete Margin';
    }
    return {
      ...r,
      waterOverEndFt,
      marginFt,
      submergedConcreteFt,
      daysToClosure,
      verdict,
      badge,
    };
  });

  const openCount = ramps.filter((r) => r.verdict === 'OPEN').length;
  const cautionCount = ramps.filter((r) => r.verdict === 'CAUTION').length;
  const closedCount = ramps.filter((r) => r.verdict === 'CLOSED').length;

  let status = 'GO';
  let headline = `${openCount} of ${ramps.length} tracked ramps ${openCount === 1 ? 'meets' : 'meet'} the depth estimate`;
  if (unverified) {
    status = 'CAUTION';
    headline = ageMin === null ? 'Gauge time unverified. Confirm current ramp conditions.'
      : `Stale USGS reading (${Math.round(ageMin / 60)}h old) — confirm local ramp status before trailering`;
  } else if (floodAlert) {
    status = 'CAUTION';
    headline = `High water (${diffFromFull.toFixed(1)} ft above full pool). Check with the operator for submerged docks.`;
  } else if (openCount === 0 && cautionCount > 0) {
    status = 'CAUTION';
    headline = `Limited depth margin at ${cautionCount} of ${ramps.length} ramps. Check local conditions.`;
  } else if (openCount === 0) {
    status = 'NO-GO';
    headline = 'None of the tracked concrete ramps have enough water for this boat';
  } else if (closedCount > 0 || lowAlert) {
    status = 'CAUTION';
    headline = (lowAlert ? 'Low water. ' : '') + headline;
  }

  const trendDir = Math.abs(trend7dFt) < 0.08 ? 'Steady' : trend7dFt > 0 ? 'Rising' : 'Falling';
  return {
    reservoirId: reservoir.id,
    name: reservoir.name,
    state: reservoir.state,
    usgsSite: reservoir.usgsSite,
    observedAt,
    dataAgeMinutes: ageMin,
    isStale,
    elevationFt: Math.round(elev * 100) / 100,
    fullPoolFt: reservoir.fullPoolFt,
    diffFromFullFt: diffFromFull,
    trend7dFt: Math.round(trend7dFt * 100) / 100,
    trend30dFt: Number.isFinite(trend30dFt) ? Math.round(trend30dFt * 100) / 100 : null,
    dailyRateFt,
    trendDir,
    boatDraft: draft.id,
    boatLabel: draft.label,
    requiredClearanceFt: draft.clearanceFt,
    status,
    headline,
    openCount,
    cautionCount,
    closedCount,
    authorityUrl: reservoir.authorityUrl,
    authorityName: reservoir.authorityName,
    ramps,
  };
}

async function fetchLiveReservoir(reservoirId, boatDraft = 'bass', fetchImpl = global.fetch) {
  const res = RESERVOIRS.find((r) => r.id === reservoirId);
  if (!res) throw new Error('Unknown reservoir');
  const ivUrl = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${res.usgsSite}&parameterCd=${res.paramCd}&period=P7D`;
  const dvUrl = `https://waterservices.usgs.gov/nwis/dv/?format=json&sites=${res.usgsSite}&parameterCd=${res.paramCd}&period=P30D`;
  const [resp, dvResp] = await Promise.all([
    fetchImpl(ivUrl, { headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2' } }),
    fetchImpl(dvUrl, { headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2' } }).catch(() => ({ ok: false })),
  ]);
  if (!resp.ok) throw new Error(`USGS HTTP ${resp.status}`);
  const data = await resp.json();
  const rawVals = gaugeSeries(data, res.usgsSite, res.paramCd);
  if (!rawVals.length) throw new Error(`No live elevation values for USGS ${res.usgsSite}`);

  const latest = rawVals[rawVals.length - 1];
  const earliest7d = rawVals[0];
  const elev = latest.v + res.datumOffsetFt;
  const trend7dFt = latest.v - earliest7d.v;

  let trend30dFt = null;
  if (dvResp.ok) {
    try {
      const dvData = await dvResp.json();
      const dvSeries = dvData.value?.timeSeries?.[0]?.values?.[0]?.value || [];
      const dvVals = dvSeries.map((v) => Number(v.value)).filter((n) => Number.isFinite(n) && n > -9999);
      if (dvVals.length >= 10) trend30dFt = latest.v - dvVals[0];
    } catch {}
  }

  const step = Math.max(1, Math.floor(rawVals.length / 28));
  const history = [];
  for (let i = 0; i < rawVals.length; i += step) {
    history.push({ t: rawVals[i].t, elevFt: Math.round((rawVals[i].v + res.datumOffsetFt) * 100) / 100 });
  }
  if (history[history.length - 1]?.t !== latest.t) {
    history.push({ t: latest.t, elevFt: Math.round(elev * 100) / 100 });
  }

  return {
    ...evaluateReservoirRamps(res, { elevationFt: elev, trend7dFt, trend30dFt, boatDraft, observedAt: latest.t }),
    history,
  };
}

module.exports = { BOAT_DRAFTS, RESERVOIRS, evaluateReservoirRamps, fetchLiveReservoir };
