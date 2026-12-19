'use strict';

// FieldState Coastal Hydro Engine (NOAA CO-OPS real-time water levels, surge anomaly,
// harmonic tide derivative slack-water windows, daylight minus-tide exposure, and 4x4 beach-driving cutoffs).
// Every NOAA CO-OPS station ID below was live-probed against api.tidesandcurrents.noaa.gov.

const { computeDaylight, formatHour } = require('./solar');
const { fetchNwsAlerts, alertEvidence } = require('./alerts-and-age');

const TIDEPOOL_SPOTS = [
  { id: 'acadia-bar-island', name: 'Acadia — Bar Island Land Bridge', state: 'ME', station: '8413320', lat: 44.39, lon: -68.20, timeZone: 'America/New_York', exposeFt: 2.8, primeFt: 0.8, trapRisk: true, note: 'Gravel bar exposes ~1.5h before to ~1.5h after low tide; crossing late strands cars & hikers.', authorityUrl: 'https://www.nps.gov/acad/planyourvisit/bar-island.htm' },
  { id: 'la-jolla-cove', name: 'La Jolla Tide Pools (Shell Beach / Dike Rock)', state: 'CA', station: '9410230', lat: 32.85, lon: -117.27, timeZone: 'America/Los_Angeles', exposeFt: 0.8, primeFt: 0.0, trapRisk: false, note: 'Best sea stars, octopuses, and anemones appear below +0.5 ft MLLW.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9410230' },
  { id: 'crystal-cove', name: 'Crystal Cove & Laguna Beach Reefs', state: 'CA', station: '9410660', lat: 33.57, lon: -117.84, timeZone: 'America/Los_Angeles', exposeFt: 0.8, primeFt: -0.2, trapRisk: false, note: 'Rocky Reef Point & Treasure Island pools shine during negative daytime tides.', authorityUrl: 'https://www.crystalcovestatepark.org/tidepool-etiquette/' },
  { id: 'fitzgerald-marine', name: 'Fitzgerald Marine Reserve (Moss Beach)', state: 'CA', station: '9414290', lat: 37.52, lon: -122.52, timeZone: 'America/Los_Angeles', exposeFt: 1.0, primeFt: 0.0, trapRisk: false, note: 'Wide shale reef; watch sneaker waves and harbor seal haul-out buffer.', authorityUrl: 'https://www.smcgov.org/parks/fitzgerald-marine-reserve' },
  { id: 'natural-bridges', name: 'Natural Bridges & Point Pinos (Monterey Bay)', state: 'CA', station: '9413450', lat: 36.95, lon: -122.06, timeZone: 'America/Los_Angeles', exposeFt: 0.9, primeFt: 0.0, trapRisk: false, note: 'Exposed mudstone shelf with sea urchins and anemones at minus tides.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9413450' },
  { id: 'morro-bay-cayucos', name: 'Cayucos & Montaña de Oro Tidepools', state: 'CA', station: '9412110', lat: 35.27, lon: -120.89, timeZone: 'America/Los_Angeles', exposeFt: 0.9, primeFt: -0.2, trapRisk: false, note: 'Corallina Cove pools expose cleanly below +0.8 ft MLLW.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9412110' },
  { id: 'cannon-beach-haystack', name: 'Cannon Beach — Haystack Rock', state: 'OR', station: '9437540', lat: 45.88, lon: -123.97, timeZone: 'America/Los_Angeles', exposeFt: 1.2, primeFt: 0.0, trapRisk: true, note: 'Walk out to base of Haystack Rock safely below +1.0 ft MLLW; avoid surge channels.', authorityUrl: 'https://www.ci.cannon-beach.or.us/hrap' },
  { id: 'cape-perpetua-thors-well', name: 'Cape Perpetua — Thor’s Well & Devil’s Churn', state: 'OR', station: '9435380', lat: 44.28, lon: -124.11, timeZone: 'America/Los_Angeles', exposeFt: 1.5, primeFt: 0.2, trapRisk: true, note: 'Basalt tidepools expose at low tide; Thor’s Well spouts best ~1 hour before high tide (stay well back from sneaker waves).', authorityUrl: 'https://www.fs.usda.gov/recarea/siuslaw/recarea/?recid=42265' },
  { id: 'sunset-bay-coos', name: 'Shore Acres / Sunset Bay (Coos Bay)', state: 'OR', station: '9432780', lat: 43.33, lon: -124.37, timeZone: 'America/Los_Angeles', exposeFt: 1.2, primeFt: 0.0, trapRisk: false, note: 'Sheltered sandstone tidepools inside Sunset Bay cove.', authorityUrl: 'https://stateparks.oregon.gov/' },
  { id: 'ruby-beach-olympic', name: 'Olympic NP — Ruby Beach & Rialto Hole-in-the-Wall', state: 'WA', station: '9442396', lat: 47.71, lon: -124.41, timeZone: 'America/Los_Angeles', exposeFt: 2.0, primeFt: 0.5, trapRisk: true, note: 'Hole-in-the-Wall arch is passable only below ~+2.0 ft MLLW; headlands cut off hikers on incoming tide.', authorityUrl: 'https://www.nps.gov/olym/planyourvisit/tide-charts.htm' },
  { id: 'shi-shi-neah', name: 'Shi Shi Beach & Cape Flattery Reefs', state: 'WA', station: '9443090', lat: 48.27, lon: -124.69, timeZone: 'America/Los_Angeles', exposeFt: 1.5, primeFt: 0.0, trapRisk: true, note: 'Point of the Arches sea stacks expose dramatically at minus tides; Makah Recreation Permit required.', authorityUrl: 'https://www.nps.gov/olym/planyourvisit/shi-shi-beach.htm' },
  { id: 'puget-sound-edmonds', name: 'Puget Sound — Edmonds / Mukilteo / Alki', state: 'WA', station: '9447130', lat: 47.60, lon: -122.34, timeZone: 'America/Los_Angeles', exposeFt: 0.5, primeFt: -1.5, trapRisk: false, note: 'Large Puget Sound tidal swing (>12 ft) produces dramatic spring/summer -2 to -3 ft midday minus tides.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9447130' },
  { id: 'mendocino-glass', name: 'Mendocino Coast & Glass Beach', state: 'CA', station: '9416841', lat: 39.45, lon: -123.81, timeZone: 'America/Los_Angeles', exposeFt: 1.0, primeFt: 0.0, trapRisk: false, note: 'Sea-glass coves and kelp-ringed basalt pools expose below +1.0 ft MLLW.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9416841' },
  { id: 'brewster-flats', name: 'Cape Cod — Brewster Flats', state: 'MA', station: '8447435', lat: 41.76, lon: -70.08, timeZone: 'America/New_York', exposeFt: 1.8, primeFt: 0.4, trapRisk: true, note: 'Largest tidal flats in North America expose up to 1.5 miles offshore; tide rushes back fast.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=8447435' },
  { id: 'cape-disappointment', name: 'Cape Disappointment & Waikiki Beach', state: 'WA', station: '9439040', lat: 46.28, lon: -124.05, timeZone: 'America/Los_Angeles', exposeFt: 1.5, primeFt: 0.0, trapRisk: true, note: 'Columbia River bar swells amplify onshore surge—watch live anomaly.', authorityUrl: 'https://parks.wa.gov/' },
  { id: 'seward-resurrection', name: 'Seward — Tonsina & Resurrection Bay Flats', state: 'AK', station: '9455090', lat: 60.12, lon: -149.43, timeZone: 'America/Anchorage', exposeFt: 1.5, primeFt: -1.0, trapRisk: true, note: 'Massive Alaskan tidal range (>11 ft) exposes glacial mudflats rapidly.', authorityUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9455090' },
];

const SHELLFISH_SPOTS = [
  { id: 'newport-yaquina-or', name: 'Newport — Yaquina Bay (OR)', state: 'OR', station: '9435380', lat: 44.62, lon: -124.04, timeZone: 'America/Los_Angeles', target: 'Dungeness Crab & Gaper Clams', clamFlatFt: 0.5, warmMinF: 44, primeMinF: 48, biotoxinUrl: 'https://www.oregon.gov/oda/programs/FoodSafety/Shellfish/Pages/ShellfishClosures.aspx' },
  { id: 'tillamook-garibaldi-or', name: 'Tillamook / Garibaldi Bay (OR)', state: 'OR', station: '9437540', lat: 45.55, lon: -123.92, timeZone: 'America/Los_Angeles', target: 'Dungeness Crab & Cockle Clams', clamFlatFt: 0.5, warmMinF: 44, primeMinF: 48, biotoxinUrl: 'https://www.oregon.gov/oda/programs/FoodSafety/Shellfish/Pages/ShellfishClosures.aspx' },
  { id: 'coos-bay-or', name: 'Coos Bay — Charleston Pier (OR)', state: 'OR', station: '9432780', lat: 43.35, lon: -124.32, timeZone: 'America/Los_Angeles', target: 'Dungeness & Red Rock Crab', clamFlatFt: 0.5, warmMinF: 44, primeMinF: 48, biotoxinUrl: 'https://www.oregon.gov/oda/programs/FoodSafety/Shellfish/Pages/ShellfishClosures.aspx' },
  { id: 'puget-sound-wa', name: 'Puget Sound / Hood Canal (WA)', state: 'WA', station: '9447130', lat: 47.60, lon: -122.34, timeZone: 'America/Los_Angeles', target: 'Dungeness Crab, Manila & Geoduck Clams', clamFlatFt: 0.0, warmMinF: 44, primeMinF: 48, biotoxinUrl: 'https://fortress.wa.gov/doh/biotoxin/biotoxin.html' },
  { id: 'long-beach-wa', name: 'Long Beach & Willapa Bay (WA)', state: 'WA', station: '9440910', lat: 46.71, lon: -123.97, timeZone: 'America/Los_Angeles', target: 'Pacific Razor Clams (Approved Digs Only)', clamFlatFt: 0.2, warmMinF: 44, primeMinF: 48, biotoxinUrl: 'https://wdfw.wa.gov/fishing/shellfishing-regulations/razor-clams' },
  { id: 'humboldt-bay-ca', name: 'Humboldt Bay & Trinidad (CA)', state: 'CA', station: '9418767', lat: 40.77, lon: -124.22, timeZone: 'America/Los_Angeles', target: 'Dungeness Crab & Horseneck Clams', clamFlatFt: 0.2, warmMinF: 46, primeMinF: 50, biotoxinUrl: 'https://wildlife.ca.gov/Fishing/Ocean/Health-Advisories' },
  { id: 'chesapeake-annapolis-md', name: 'Chesapeake Bay — Annapolis / Kent Island (MD)', state: 'MD', station: '8575512', lat: 38.98, lon: -76.48, timeZone: 'America/New_York', target: 'Blue Crab (Trotline & Handline)', clamFlatFt: 0.3, warmMinF: 55, primeMinF: 64, biotoxinUrl: 'https://dnr.maryland.gov/fisheries/pages/blue-crab/index.aspx' },
  { id: 'delaware-bay-lewes-de', name: 'Delaware Bay — Lewes / Cape Henlopen (DE)', state: 'DE', station: '8557380', lat: 38.78, lon: -75.12, timeZone: 'America/New_York', target: 'Blue Crab & Hard Clams', clamFlatFt: 0.4, warmMinF: 55, primeMinF: 64, biotoxinUrl: 'https://dnrec.delaware.gov/fish-wildlife/fishing/shellfish/' },
  { id: 'barnegat-nj', name: 'Jersey Shore — Barnegat & Atlantic City (NJ)', state: 'NJ', station: '8534720', lat: 39.36, lon: -74.42, timeZone: 'America/New_York', target: 'Blue Crab & Hard Clams', clamFlatFt: 0.4, warmMinF: 55, primeMinF: 64, biotoxinUrl: 'https://dep.nj.gov/njfw/fishing/marine/crabbing-and-clamming/' },
  { id: 'outer-banks-nc', name: 'Outer Banks — Oregon Inlet / Pamlico (NC)', state: 'NC', station: '8652587', lat: 35.79, lon: -75.55, timeZone: 'America/New_York', target: 'Blue Crab & Sound Clams', clamFlatFt: 0.4, warmMinF: 56, primeMinF: 65, biotoxinUrl: 'https://www.deq.nc.gov/about/divisions/marine-fisheries/shellfish-sanitation-and-recreational-water-quality' },
  { id: 'charleston-sc', name: 'Charleston / Folly Creek (SC)', state: 'SC', station: '8665530', lat: 32.78, lon: -79.92, timeZone: 'America/New_York', target: 'Blue Crab & Oysters (Season)', clamFlatFt: 0.6, warmMinF: 58, primeMinF: 66, biotoxinUrl: 'https://www.dnr.sc.gov/marine/shellfish/' },
  { id: 'tybee-savannah-ga', name: 'Tybee Island / Savannah Marshes (GA)', state: 'GA', station: '8670870', lat: 32.03, lon: -80.90, timeZone: 'America/New_York', target: 'Blue Crab (High-Slack Marsh Creeks)', clamFlatFt: 0.6, warmMinF: 58, primeMinF: 66, biotoxinUrl: 'https://coastalgadnr.org/RecreationalShellfish' },
  { id: 'galveston-tx', name: 'Galveston Bay & Rollover Pass (TX)', state: 'TX', station: '8771450', lat: 29.31, lon: -94.79, timeZone: 'America/Chicago', target: 'Gulf Blue Crab', clamFlatFt: 0.3, warmMinF: 58, primeMinF: 66, biotoxinUrl: 'https://tpwd.texas.gov/regulations/outdoor-annual/fishing/shellfish-regulations/' },
  { id: 'casco-bay-me', name: 'Maine — Casco Bay / Portland (ME)', state: 'ME', station: '8418150', lat: 43.66, lon: -70.25, timeZone: 'America/New_York', target: 'Soft-Shell Clams & Jonah/Green Crab', clamFlatFt: 1.0, warmMinF: 40, primeMinF: 46, biotoxinUrl: 'https://www.maine.gov/dmr/fisheries/shellfish/closures' },
];

const BEACH_DRIVING_SPOTS = [
  { id: 'daytona-new-smyrna', name: 'Daytona & New Smyrna Beach (FL)', state: 'FL', station: '8721604', lat: 29.15, lon: -80.96, timeZone: 'America/New_York', safeMaxFt: 2.6, pinchMaxFt: 3.7, psiSpec: '2WD OK on packed sand; 18–20 PSI in soft ramps', permitNote: 'Volusia County beach toll pass; beach gates close during high-tide overwash.', authorityUrl: 'https://www.volusia.org/services/public-protection/beach-safety/' },
  { id: 'obx-corolla-4x4', name: 'Outer Banks — Corolla / Carova 4x4 Beach (NC)', state: 'NC', station: '8651370', lat: 36.38, lon: -75.83, timeZone: 'America/New_York', safeMaxFt: 2.4, pinchMaxFt: 3.4, psiSpec: '4WD Mandatory · Air down to 15–18 PSI', permitNote: 'Currituck County seasonal beach parking permit required; stay off dunes.', authorityUrl: 'https://currituckcountync.gov/beach-parking/' },
  { id: 'obx-cape-hatteras', name: 'Cape Hatteras National Seashore ORV (NC)', state: 'NC', station: '8652587', lat: 35.25, lon: -75.53, timeZone: 'America/New_York', safeMaxFt: 1.4, pinchMaxFt: 2.2, psiSpec: '4WD Mandatory · Air down to 15–18 PSI', permitNote: 'NPS ORV Permit required; ramps close for overwash and bird/turtle nesting.', authorityUrl: 'https://www.nps.gov/caha/planyourvisit/orv-routes.htm' },
  { id: 'fort-fisher-freeman-nc', name: 'Fort Fisher & Freeman Park (NC)', state: 'NC', station: '8658163', lat: 33.97, lon: -77.92, timeZone: 'America/New_York', safeMaxFt: 2.8, pinchMaxFt: 4.0, psiSpec: '4WD Mandatory · Air down to 15–18 PSI', permitNote: 'State Park / Carolina Beach daily 4x4 pass; deep loose sand near ramp entrances.', authorityUrl: 'https://www.ncparks.gov/state-parks/fort-fisher-state-recreation-area' },
  { id: 'assateague-osv', name: 'Assateague Island National Seashore OSV (MD/VA)', state: 'MD / VA', station: '8570283', lat: 38.20, lon: -75.15, timeZone: 'America/New_York', safeMaxFt: 1.8, pinchMaxFt: 2.7, psiSpec: '4WD + Shovel/Jack/Tow Strap · 15 PSI', permitNote: 'NPS OSV permit; strict 145-vehicle active beach cap on MD side.', authorityUrl: 'https://www.nps.gov/asis/planyourvisit/osv.htm' },
  { id: 'cape-cod-race-point', name: 'Cape Cod National Seashore — Race Point ORV (MA)', state: 'MA', station: '8443970', lat: 42.07, lon: -70.21, timeZone: 'America/New_York', safeMaxFt: 7.5, pinchMaxFt: 9.5, psiSpec: '4WD Mandatory · Air down to 12–15 PSI', permitNote: 'NPS ORV corridor; massive 10-ft tidal swing pinches upper beach sharply at spring high.', authorityUrl: 'https://www.nps.gov/caco/planyourvisit/oversand-beach-driving.htm' },
  { id: 'island-beach-nj', name: 'Island Beach State Park 4x4 (NJ)', state: 'NJ', station: '8531680', lat: 39.82, lon: -74.09, timeZone: 'America/New_York', safeMaxFt: 3.4, pinchMaxFt: 4.7, psiSpec: '4WD + Active Fishing Gear · 15–18 PSI', permitNote: 'NJ Mobile Sportfishing Vehicle Permit required.', authorityUrl: 'https://www.nj.gov/dep/parksandforests/parks/islandbeachstatepark.html' },
  { id: 'amelia-huguenot-fl', name: 'Amelia Island & Huguenot Park (FL)', state: 'FL', station: '8720218', lat: 30.65, lon: -81.44, timeZone: 'America/New_York', safeMaxFt: 3.2, pinchMaxFt: 4.6, psiSpec: '4WD Strongly Advised · 18–20 PSI', permitNote: 'Nassau County / Jacksonville park entry; northern flats flood rapidly on incoming spring tide.', authorityUrl: 'https://www.nassaucountyfl.com/' },
  { id: 'padre-island-tx', name: 'Padre Island National Seashore & Port Aransas (TX)', state: 'TX', station: '8775870', lat: 27.43, lon: -97.29, timeZone: 'America/Chicago', safeMaxFt: 1.5, pinchMaxFt: 2.3, psiSpec: '4WD Past Mile 5 (Big Shell) · 18 PSI', permitNote: 'Gulf wind setup regularly adds +0.8 to +1.5 ft above astronomical tide.', authorityUrl: 'https://www.nps.gov/pais/planyourvisit/driving-on-the-beach.htm' },
  { id: 'crystal-beach-galveston-tx', name: 'Crystal Beach / Bolivar Peninsula (TX)', state: 'TX', station: '8771450', lat: 29.45, lon: -94.64, timeZone: 'America/Chicago', safeMaxFt: 1.8, pinchMaxFt: 2.6, psiSpec: '2WD/4WD · Watch Soft Drift Pockets', permitNote: 'Bolivar Beach Parking Sticker required; south winds push water right up to dunes.', authorityUrl: 'https://www.galvestoncountytx.gov/' },
  { id: 'oceano-pismo-ca', name: 'Oceano Dunes SVRA / Pismo Beach (CA)', state: 'CA', station: '9412110', lat: 35.09, lon: -120.63, timeZone: 'America/Los_Angeles', safeMaxFt: 3.8, pinchMaxFt: 5.2, psiSpec: '4WD Recommended · 15–18 PSI Past Mile 1', permitNote: 'CA State Parks day-use entry; Arroyo Grande Creek crossing deepens at high tide.', authorityUrl: 'https://ohv.parks.ca.gov/?page_id=1207' },
  { id: 'long-beach-peninsula-wa', name: 'Long Beach Peninsula State Highway Beach (WA)', state: 'WA', station: '9440910', lat: 46.35, lon: -124.06, timeZone: 'America/Los_Angeles', safeMaxFt: 6.5, pinchMaxFt: 8.3, psiSpec: '25 MPH State Highway · Stay Above Wet Clams', permitNote: 'Official WA State Highway; huge Pacific tides & sneaker logs at high water.', authorityUrl: 'https://parks.wa.gov/' },
];

function parseNoaaHour(tStr) {
  // Format "YYYY-MM-DD HH:MM"
  const [d, hm] = String(tStr).split(' ');
  const [hh, mm] = (hm || '00:00').split(':').map(Number);
  return { date: d, hour: hh + mm / 60 };
}

function analyzeTidepoolSpot(spot, { hourly = [], hilo = [], observedFt = null, observedTime = null, waterTempF = null }) {
  if (!hourly.length) return { status: 'UNAVAILABLE', headline: 'Live NOAA tide predictions unavailable' };

  // Match nearest hourly prediction to observed time to compute live surge anomaly
  let anomalyFt = 0;
  if (Number.isFinite(observedFt) && observedTime) {
    const obsDate = observedTime.slice(0, 13); // YYYY-MM-DD HH
    const match = hourly.find((p) => p.t.startsWith(obsDate)) || hourly[0];
    if (match) anomalyFt = Math.round((observedFt - Number(match.v)) * 100) / 100;
  }

  const todayDate = hourly[0].t.slice(0, 10);
  const solarToday = computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: todayDate, timeZone: spot.timeZone });

  // Build adjusted hourly curve for next 48 hours
  const curve = hourly.slice(0, 48).map((p) => {
    const { date, hour } = parseNoaaHour(p.t);
    const sol = date === todayDate ? solarToday : computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: date, timeZone: spot.timeZone });
    const predFt = Math.round(Number(p.v) * 100) / 100;
    const adjFt = Math.round((predFt + anomalyFt) * 100) / 100;
    const isDaylight = sol.civilDawnH !== null && hour >= sol.civilDawnH && hour <= sol.civilDuskH;
    const exposed = adjFt <= spot.exposeFt;
    const prime = adjFt <= spot.primeFt;
    return { t: p.t, date, hour, predFt, adjFt, isDaylight, exposed, prime };
  });

  // Find daylight exposed windows over the 48h curve
  const windows = [];
  let cur = null;
  for (const pt of curve) {
    if (pt.isDaylight && pt.exposed) {
      if (!cur) cur = { date: pt.date, startT: pt.t, startH: pt.hour, endT: pt.t, endH: pt.hour, minFt: pt.adjFt, prime: pt.prime };
      else {
        cur.endT = pt.t;
        cur.endH = pt.hour;
        cur.minFt = Math.min(cur.minFt, pt.adjFt);
        if (pt.prime) cur.prime = true;
      }
    } else if (cur) {
      windows.push(cur);
      cur = null;
    }
  }
  if (cur) windows.push(cur);

  // 14-day prime daylight low-tide calendar from hilo predictions
  const calendar = [];
  for (const item of hilo) {
    if (item.type !== 'L') continue;
    const { date, hour } = parseNoaaHour(item.t);
    const sol = computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: date, timeZone: spot.timeZone });
    const ft = Math.round(Number(item.v) * 100) / 100;
    const isDaylight = sol.civilDawnH !== null && hour >= sol.civilDawnH && hour <= sol.civilDuskH;
    if (isDaylight && ft <= spot.exposeFt) {
      calendar.push({
        date,
        time: formatHour(hour),
        predictedFt: ft,
        tier: ft <= spot.primeFt ? 'PRIME MINUS' : 'EXPOSED',
      });
    }
  }

  const nowPt = curve.find((p) => observedTime && p.t.startsWith(observedTime.slice(0, 13))) || curve[0];
  const futureWindows = windows.filter((w) => !observedTime || w.endT >= observedTime.slice(0, 16));
  const nextWin = futureWindows[0] || windows[0] || null;
  let status = 'CAUTION';
  let headline = 'No daylight exposure window in the next 48 hours';
  if (nowPt.isDaylight && nowPt.exposed) {
    status = 'GO';
    headline = `Exposed RIGHT NOW (${nowPt.adjFt.toFixed(1)} ft adjusted MLLW) — turn back before ${formatHour(nextWin ? nextWin.endH : nowPt.hour + 1)}`;
  } else if (nextWin) {
    status = nextWin.prime ? 'GO' : 'CAUTION';
    headline = `${nextWin.prime ? 'Prime' : 'Good'} daylight window ${nextWin.date === todayDate ? 'today' : nextWin.date}: ${formatHour(nextWin.startH)} – ${formatHour(nextWin.endH)} (low ${nextWin.minFt.toFixed(1)} ft)`;
  } else {
    status = 'NO-GO';
  }

  const maxRangeFt = Math.round((Math.max(...curve.map((p) => p.predFt)) - Math.min(...curve.map((p) => p.predFt))) * 100) / 100;
  const minPredFt = Math.min(...curve.map((p) => p.predFt));
  const tideClass = minPredFt <= -1.2 || maxRangeFt >= 11.5 ? 'KING / SPRING TIDE'
    : minPredFt <= -0.3 ? 'SPRING MINUS TIDE'
      : minPredFt <= 0.6 ? 'MODERATE LOW' : 'NEAP TIDE';

  return {
    spotId: spot.id,
    name: spot.name,
    state: spot.state,
    station: spot.station,
    observedAt: observedTime,
    observedFt: Number.isFinite(observedFt) ? Math.round(observedFt * 100) / 100 : null,
    anomalyFt,
    waterTempF: Number.isFinite(waterTempF) ? Math.round(waterTempF * 10) / 10 : null,
    exposeFt: spot.exposeFt,
    primeFt: spot.primeFt,
    trapRisk: spot.trapRisk,
    maxRangeFt,
    tideClass,
    sunrise: solarToday.sunrise,
    sunset: solarToday.sunset,
    status,
    headline,
    nextWindow: nextWin ? {
      date: nextWin.date,
      start: formatHour(nextWin.startH),
      turnBackBy: formatHour(nextWin.endH),
      startT: nextWin.startT,
      endT: nextWin.endT,
      minAdjFt: nextWin.minFt,
      prime: nextWin.prime,
    } : null,
    calendar: calendar.slice(0, 12),
    curve,
    note: spot.note,
    authorityUrl: spot.authorityUrl,
  };
}

function analyzeShellfishSpot(spot, { hourly = [], hilo = [], observedFt = null, observedTime = null, waterTempF = null }) {
  if (!hourly.length) return { status: 'UNAVAILABLE', headline: 'Live NOAA tide predictions unavailable' };

  let anomalyFt = 0;
  if (Number.isFinite(observedFt) && observedTime) {
    const match = hourly.find((p) => p.t.startsWith(observedTime.slice(0, 13))) || hourly[0];
    if (match) anomalyFt = Math.round((observedFt - Number(match.v)) * 100) / 100;
  }

  const todayDate = hourly[0].t.slice(0, 10);
  const solarToday = computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: todayDate, timeZone: spot.timeZone });

  // Compute hourly tide velocity proxy |dh/dt| (ft/hr) -> Slack Water <= 0.35 ft/hr (or <= 0.20 in low-range Gulf/Chesapeake)
  const rangeFt = Math.max(...hourly.slice(0, 24).map((p) => Number(p.v))) - Math.min(...hourly.slice(0, 24).map((p) => Number(p.v)));
  const slackThresh = Math.max(0.15, Math.min(0.45, Math.round(rangeFt * 0.08 * 100) / 100));

  const curve = hourly.slice(0, 48).map((p, idx, arr) => {
    const prev = arr[Math.max(0, idx - 1)];
    const next = arr[Math.min(arr.length - 1, idx + 1)];
    const dt = idx === 0 || idx === arr.length - 1 ? 1 : 2;
    const rateFtHr = Math.round(((Number(next.v) - Number(prev.v)) / dt) * 100) / 100;
    const absRate = Math.abs(rateFtHr);
    const { date, hour } = parseNoaaHour(p.t);
    const sol = date === todayDate ? solarToday : computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: date, timeZone: spot.timeZone });
    const adjFt = Math.round((Number(p.v) + anomalyFt) * 100) / 100;
    const isDaylight = sol.civilDawnH !== null && hour >= sol.civilDawnH && hour <= sol.civilDuskH;
    const isSlack = absRate <= slackThresh;
    const clamExposed = isDaylight && adjFt <= spot.clamFlatFt;
    return { t: p.t, date, hour, adjFt, rateFtHr, absRate, isSlack, isDaylight, clamExposed };
  });

  // Identify upcoming high-slack and low-slack crabbing windows from hilo (preferring >= observedTime)
  const upcomingHilo = hilo.filter((item) => !observedTime || item.t >= observedTime.slice(0, 16));
  const slackWindows = (upcomingHilo.length ? upcomingHilo : hilo).slice(0, 8).map((item) => {
    const { date, hour } = parseNoaaHour(item.t);
    const startH = Math.max(0, hour - 1.0);
    const endH = Math.min(23.9, hour + 1.0);
    const adjFt = Math.round((Number(item.v) + anomalyFt) * 100) / 100;
    return {
      date,
      kind: item.type === 'H' ? 'High Slack (Best Crabbing)' : 'Low Slack (Clamming + Crabbing)',
      type: item.type,
      peakTime: formatHour(hour),
      peakT: item.t,
      window: `${formatHour(startH)} – ${formatHour(endH)}`,
      adjFt,
    };
  });

  // Water temperature activity tier
  let tempTier = 'Temp sensor offline';
  let tempOk = true;
  if (Number.isFinite(waterTempF)) {
    if (waterTempF < spot.warmMinF) {
      tempTier = `Cold water (${waterTempF.toFixed(1)}°F) — crabs sluggish / dormant`;
      tempOk = false;
    } else if (waterTempF < spot.primeMinF) {
      tempTier = `Cool water (${waterTempF.toFixed(1)}°F) — moderate activity`;
    } else {
      tempTier = `Active water (${waterTempF.toFixed(1)}°F) — prime foraging temp`;
    }
  }

  const nowPt = curve.find((p) => observedTime && p.t.startsWith(observedTime.slice(0, 13))) || curve[0];
  const nextSlack = slackWindows[0] || null;
  const status = !tempOk ? 'CAUTION' : nowPt.isSlack ? 'GO' : 'GO';
  const headline = nowPt.isSlack
    ? `Slack water RIGHT NOW (${nowPt.rateFtHr >= 0 ? '+' : ''}${nowPt.rateFtHr.toFixed(2)} ft/hr) — drop crab pots/lines now`
    : nextSlack
      ? `Next ${nextSlack.kind.split(' ')[0].toLowerCase()}-slack window: ${nextSlack.window} (${nextSlack.date === todayDate ? 'today' : nextSlack.date})`
      : 'Check slack tide table below';

  const slackFactor = nowPt.isSlack ? 45 : Math.max(10, Math.round(40 - (nowPt.absRate / Math.max(0.2, slackThresh)) * 18));
  const tempFactor = !Number.isFinite(waterTempF) ? 28 : waterTempF >= spot.primeMinF ? 40 : waterTempF >= spot.warmMinF ? 25 : 8;
  const daylightFactor = nowPt.isDaylight ? 15 : 8;
  const dropScore = Math.max(15, Math.min(100, slackFactor + tempFactor + daylightFactor));

  return {
    spotId: spot.id,
    name: spot.name,
    state: spot.state,
    station: spot.station,
    target: spot.target,
    observedAt: observedTime,
    observedFt: Number.isFinite(observedFt) ? Math.round(observedFt * 100) / 100 : null,
    anomalyFt,
    waterTempF: Number.isFinite(waterTempF) ? Math.round(waterTempF * 10) / 10 : null,
    tempTier,
    dropScore,
    slackThreshFtHr: slackThresh,
    currentRateFtHr: nowPt.rateFtHr,
    clamFlatFt: spot.clamFlatFt,
    warmMinF: spot.warmMinF,
    primeMinF: spot.primeMinF,
    sunrise: solarToday.sunrise,
    sunset: solarToday.sunset,
    status,
    headline,
    slackWindows,
    curve,
    biotoxinUrl: spot.biotoxinUrl,
  };
}

function analyzeBeachDrivingSpot(spot, { hourly = [], observedFt = null, observedTime = null, waterTempF = null, alerts: result = null }) {
  if (!hourly.length) return { status: 'UNAVAILABLE', headline: 'Live NOAA water level unavailable' };

  let anomalyFt = 0;
  if (Number.isFinite(observedFt) && observedTime) {
    const match = hourly.find((p) => p.t.startsWith(observedTime.slice(0, 13))) || hourly[0];
    if (match) anomalyFt = Math.round((observedFt - Number(match.v)) * 100) / 100;
  }

  const todayDate = hourly[0].t.slice(0, 10);
  const solarToday = computeDaylight({ lat: spot.lat, lon: spot.lon, dateStr: todayDate, timeZone: spot.timeZone });

  const curve = hourly.slice(0, 48).map((p) => {
    const { date, hour } = parseNoaaHour(p.t);
    const predFt = Math.round(Number(p.v) * 100) / 100;
    const adjFt = Math.round((predFt + anomalyFt) * 100) / 100;
    let state = 'PASSABLE';
    if (adjFt >= spot.pinchMaxFt) state = 'OVERWASH';
    else if (adjFt >= spot.safeMaxFt) state = 'PINCH';
    // Estimated usable driving bench width (ft) between dune toe and active swash
    const ratio = (spot.pinchMaxFt - adjFt) / Math.max(0.5, spot.pinchMaxFt - (spot.safeMaxFt - 1.5));
    const usableSandFt = Math.max(0, Math.min(95, Math.round(ratio * 75)));
    return { t: p.t, date, hour, predFt, adjFt, state, usableSandFt };
  });

  const nowIdx = Math.max(0, curve.findIndex((p) => observedTime && p.t.startsWith(observedTime.slice(0, 13))));
  const nowPt = curve[nowIdx] || curve[0];
  const nextCutoff = curve.slice(nowIdx).find((p) => p.state === 'OVERWASH' || p.state === 'PINCH');
  const nextClear = curve.slice(nowIdx).find((p) => p.state === 'PASSABLE');

  const { alertStatus, alerts } = alertEvidence(result);
  const coastalWarn = alerts.find((a) => /coastal flood warning|high surf warning|storm surge/i.test(a.event));
  const coastalAdv = alerts.find((a) => /coastal flood|high surf|rip current/i.test(a.event));

  let status = 'GO';
  let headline = '';
  if (coastalWarn) {
    status = 'NO-GO';
    headline = `Active NWS ${coastalWarn.event} — stay off beach corridors until surf & surge subside`;
  } else if (nowPt.state === 'OVERWASH') {
    status = 'NO-GO';
    headline = `High-tide overwash risk (${nowPt.adjFt.toFixed(1)} ft adj. MLLW) — DO NOT DRIVE; clears near ${nextClear ? formatHour(nextClear.hour) : 'next ebb'}`;
  } else if (nowPt.state === 'PINCH' || coastalAdv) {
    status = 'CAUTION';
    headline = coastalAdv
      ? `NWS ${coastalAdv.event} active (${nowPt.adjFt.toFixed(1)} ft adj. MLLW) — watch wave runup`
      : `Soft-sand pinch zone (${nowPt.adjFt.toFixed(1)} ft adj. MLLW${anomalyFt >= 0.4 ? `, +${anomalyFt.toFixed(1)} ft live surge` : ''}) — 4WD aired down only`;
  } else if (alertStatus !== 'none') {
    status = 'CAUTION';
    headline = alertStatus === 'unavailable'
      ? 'Check coastal alerts before driving onto the beach'
      : 'Review the active coastal alert before driving';
  } else {
    status = 'GO';
    headline = nextCutoff
      ? `Wide hard-pack beach passable now (~${nowPt.usableSandFt} ft bench) — exit narrow corridors by ${formatHour(nextCutoff.hour)}`
      : `Passable now (~${nowPt.usableSandFt} ft hard-pack bench) — no overwash pinch in next 48h`;
  }

  return {
    spotId: spot.id,
    name: spot.name,
    state: spot.state,
    station: spot.station,
    observedAt: observedTime,
    observedFt: Number.isFinite(observedFt) ? Math.round(observedFt * 100) / 100 : null,
    anomalyFt,
    waterTempF: Number.isFinite(waterTempF) ? Math.round(waterTempF * 10) / 10 : null,
    alertStatus,
    alerts,
    safeMaxFt: spot.safeMaxFt,
    pinchMaxFt: spot.pinchMaxFt,
    usableSandFt: nowPt.usableSandFt,
    mustExitBy: nextCutoff ? `${nextCutoff.date === todayDate ? 'Today' : nextCutoff.date} ${formatHour(nextCutoff.hour)}` : 'No tide cutoff in the forecast',
    mustExitT: nextCutoff ? nextCutoff.t : null,
    psiSpec: spot.psiSpec,
    permitNote: spot.permitNote,
    sunrise: solarToday.sunrise,
    sunset: solarToday.sunset,
    status,
    headline,
    curve,
    authorityUrl: spot.authorityUrl,
  };
}

async function fetchNoaaStation(stationId, daysHilo = 14, fetchImpl = global.fetch) {
  const base = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=${stationId}&units=english&format=json&time_zone=lst_ldt`;
  const [hourlyResp, hiloResp, obsResp, wtResp] = await Promise.all([
    fetchImpl(`${base}&date=today&range=48&product=predictions&datum=MLLW&interval=h`),
    fetchImpl(`${base}&date=today&range=${daysHilo * 24}&product=predictions&datum=MLLW&interval=hilo`),
    fetchImpl(`${base}&date=latest&product=water_level&datum=MLLW`),
    fetchImpl(`${base}&date=latest&product=water_temperature`),
  ]);
  const [hourlyJ, hiloJ, obsJ, wtJ] = await Promise.all([
    hourlyResp.ok ? hourlyResp.json().catch(() => ({})) : {},
    hiloResp.ok ? hiloResp.json().catch(() => ({})) : {},
    obsResp.ok ? obsResp.json().catch(() => ({})) : {},
    wtResp.ok ? wtResp.json().catch(() => ({})) : {},
  ]);
  const obsRow = obsJ.data?.[0];
  const wtRow = wtJ.data?.[0];
  return {
    hourly: hourlyJ.predictions || [],
    hilo: hiloJ.predictions || [],
    observedFt: obsRow ? Number(obsRow.v) : null,
    observedTime: obsRow ? obsRow.t : null,
    waterTempF: wtRow ? Number(wtRow.v) : null,
  };
}

async function fetchLiveCoastal(mode, spotId, fetchImpl = global.fetch) {
  if (mode === 'tidepool') {
    const spot = TIDEPOOL_SPOTS.find((s) => s.id === spotId) || TIDEPOOL_SPOTS[0];
    const noaa = await fetchNoaaStation(spot.station, 14, fetchImpl);
    return analyzeTidepoolSpot(spot, noaa);
  }
  if (mode === 'shellfish') {
    const spot = SHELLFISH_SPOTS.find((s) => s.id === spotId) || SHELLFISH_SPOTS[0];
    const noaa = await fetchNoaaStation(spot.station, 4, fetchImpl);
    return analyzeShellfishSpot(spot, noaa);
  }
  const spot = BEACH_DRIVING_SPOTS.find((s) => s.id === spotId);
  if (!spot) throw new Error('Unknown beach');
  const [noaa, alerts] = await Promise.all([
    fetchNoaaStation(spot.station, 3, fetchImpl),
    fetchNwsAlerts(spot.lat, spot.lon, ['coastal flood', 'high surf', 'storm surge', 'rip current'], fetchImpl),
  ]);
  return analyzeBeachDrivingSpot(spot, { ...noaa, alerts });
}

module.exports = {
  TIDEPOOL_SPOTS,
  SHELLFISH_SPOTS,
  BEACH_DRIVING_SPOTS,
  analyzeTidepoolSpot,
  analyzeShellfishSpot,
  analyzeBeachDrivingSpot,
  fetchLiveCoastal,
};
