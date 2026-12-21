import fs from 'node:fs';
import path from 'node:path';
import { addSiteNavigation } from '../lib/site-navigation.mjs';
import { REGIONS } from '../lib/snowmobile/regions.mjs';
import { metadataFor, imageFor, socialExtras, discoveryGraph, discoverySections } from '../lib/snowmobile/discovery.mjs';
import { planningFor } from '../lib/snowmobile/planning.mjs';
import { townsForRegion, townSectionsFor } from '../lib/snowmobile/town-discovery.mjs';

// Use the same DNR sponsor names and source URLs as the route export.
import sponsorSources from '../lib/snowmobile/route-club-sources.cjs';

const root = process.cwd();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const trailCss='<link rel="stylesheet" href="/assets/snowmobile-trailhead.css">';
const townKey=name=>name.toLowerCase().replaceAll(' ','-');
function trailActions(){
  const links=[
    ['#ride-plan','Plan ride','M5 18a2 2 0 1 1 0 .1M7 18h9c5 0 5-6 0-6H8C3 12 3 6 8 6h9m2 0a2 2 0 1 1 0 .1'],
    ['#parkingPlanner','Parking','M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M10 17V7h3a3 3 0 0 1 0 6h-3'],
    ['#ride-reports','Clubs','M4 5h16v12H9l-5 4V5M8 9h8m-8 4h5'],
    ['#ride-alerts','Closures','M12 3 2 20h20L12 3Zm0 6v4m0 3v.2']
  ];
  return `<nav class="trail-actions" aria-label="Plan this ride">${links.map(([href,label,d])=>`<a href="${href}"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="${d}"/></svg>${label}</a>`).join('')}</nav>`;
}
function pageFor(region) {
  const canonical = `https://chrisizworski.com/snowmobile/regions/${region.key}.html`;
  const {title,description}=metadataFor(region);
  const planning=planningFor(region.key);
  const reportBlock=`<section class="panel" aria-labelledby="local-planning-title"><h2 id="local-planning-title">Plan the local ride</h2><p>${esc(planning.note)}</p><h3>Check the local report before leaving</h3>${planning.reports.map(r=>`<p><a href="${esc(r.url)}" target="_blank" rel="noopener" data-source-name="${esc(r.name)}">${esc(r.name)}</a><br><span class="small">${esc(r.scope)}</span></p>`).join('')}<p class="small">Check each source’s report date and exact coverage. These links are for manual verification; they are not automated surface evidence for the entire region. <a href="https://misorva.org/trail-report/" target="_blank" rel="noopener">Find other club reports in the MISORVA directory</a>.</p></section>`;
  const corridorBlock = region.legacyCorridor ? `
  <section id="corridor-sections-wrap" class="panel corridor-strip"><div class="section-headline"><div><div class="eyebrow">Required corridor</div><h2>Where the route gets weaker</h2></div><span class="small">Grayling → Frederic → Waters → Gaylord</span></div><div id="corridorSections" class="corridor-sections"><div class="corridor-section">Loading corridor segments…</div></div></section>` : '';
  const cameraBlock = region.cameraId ? `
  <section class="panel visual-check" id="visual-check"><div><div class="eyebrow">Visual context</div><h2>What does the ${esc(region.shortLabel)} snowbelt look like?</h2><p>An MDOT road-weather camera near ${esc(region.hubTown)} can confirm whether the regional landscape is snow-covered. It does <strong>not</strong> show a snowmobile trail, prove grooming, or measure trail base.</p></div><div class="field-camera" data-field-camera="${esc(region.cameraId)}"><p class="camera-out">Loading the current MDOT camera image…</p></div></section>` : '';
  const cameraScript = region.cameraId ? `<script defer src="/assets/field-camera.js"></script>` : '';
  const cameraCss = region.cameraId ? `<link rel="stylesheet" href="/assets/field-camera.css">` : '';
  const isKeweenaw=region.key==='keweenaw-copper-country';
  const clubJump=region.legacyCorridor?'#reports':'#localClubDesk';
  const reports=planning.reports.slice(0,3).map(r=>`<a href="${esc(r.url)}">${esc(r.name)}</a>`).join('');
  const embed='<iframe title="Keweenaw snowmobile trail map" src="https://chrisizworski.com/embed/keweenaw/" width="100%" height="440" style="border:0" loading="lazy" referrerpolicy="no-referrer"></iframe>';
  const fieldCheck=isKeweenaw?`
  <section class="panel" id="keweenawFieldCheck" aria-labelledby="keweenaw-field-title">
    <h2 id="keweenaw-field-title"><a href="https://www.keweenawsnowmobileclub.com/trail-conditions/" data-keweenaw-action="club_report">Keweenaw Snowmobile Club report</a></h2>
    <p id="keweenawNotice" role="status">Check the club report for the lift bridge crossing and trail changes.</p>
    <div class="k-links ui"><a href="#map" data-keweenaw-action="map">Jump to trail map</a>
      <a href="https://www.keweenawsnowmobileclub.com/maps/">Print club map</a>
      <a href="#parkingPlanner" data-keweenaw-action="staging">Parking</a></div>
    <details><summary>Grooming, DNR checks &amp; staging</summary>
      <p id="keweenawGrooming" role="status">No numbered grooming observation verified yet.</p>
      <p><span id="closureVerify" role="status">Official closure coverage not checked yet.</span> ·
      <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" data-keweenaw-action="dnr_map">Official DNR map</a></p>
      <p>Check plowing and legal access at your trailer lot before towing.</p>
      <p class="small">Snow depth does not prove grooming.</p>
    </details>
  </section>
`:'';
  const mapTop=`<div class="trail-picker">
    <label for="k-town">Find a town, trail or club</label>
    <select id="k-town" disabled aria-label="Zoom to a town, trail or club">
      <option value="">${isKeweenaw?'Keweenaw':'Whole region'}</option>
      <optgroup label="Trail towns">${townsForRegion(region.key).map(t=>`<option value="${esc(townKey(t.name))}">${esc(t.name)}</option>`).join('')}</optgroup>
      ${isKeweenaw?'<option value="region">All counties</option>':''}
    </select>
    <button type="button" id="map-expand" hidden aria-haspopup="dialog">Full map</button>
  </div>
  <div id="trail-selection" aria-live="polite">
    <div id="k-selection" hidden></div>
  </div>`;
  const tools=`<div class="trail-tools">
    <button type="button" id="mapMoveToggle" aria-pressed="false" hidden>Move map</button>
    <button type="button" id="toggleSnowDepth" title="NOAA modeled snow depth" aria-pressed="false" disabled>Snow depth</button>
    <button type="button" id="map-reset" hidden>Reset</button>
    <button type="button" id="map-share" title="Copy link to the selected town, trail or club area" hidden>Share</button>
  </div>
  <div id="trail-copy" hidden><label for="trail-link">Share this map selection</label><input id="trail-link" type="url" readonly></div>
  <span id="trail-shared" role="status"></span>`;
  const share=isKeweenaw?`<details class="k-share ui" data-no-ads><summary>Put this trail map on your club website</summary>
    <p>The embed supports the Keweenaw overview, listed club areas and Ontonagon. Use the direct link for a numbered trail. The free map shows Michigan DNR trail lines and links to local reports. No ads or sign-in. Paste this code into a custom HTML block.</p>
    <textarea readonly rows="4" aria-label="Club map embed code">${esc(embed)}</textarea>
    <a href="/embed/keweenaw/">Preview the club map</a> · <a href="${canonical}#map">Use a direct link instead</a></details>`:'';
  const closureLine=isKeweenaw?'':'<p class="small" id="closureVerify">Checking the official DNR closure feed…</p>';
  const stagingBlock=region.key==='keweenaw-copper-country'?'<section class="club-staging-panel" id="clubStaging" aria-label="Keweenaw Snowmobile Club staging locations"><p>Loading club-listed trailer staging locations…</p></section>':'';
  const stagingScript=region.key==='keweenaw-copper-country'?'<script src="/assets/snowmobile-club-staging.js?v=20261113-club-1"></script>\n':'';
  const localDeskBlock=region.legacyCorridor?'':`<section class="local-club-desk ui" id="localClubDesk" aria-labelledby="localClubTitle"><h3 id="localClubTitle">From the local groomer clubs</h3><p>Read the last dated postings from clubs in different parts of this region. Old reports stay labeled old. No one club speaks for the whole region; its condition report does not override DNR closures.</p><p class="small" id="localClubStatus" role="status" aria-live="polite">Checking source dates with Michigan's snowmobile clubs…</p><div class="local-club-reports" id="localClubReports" aria-label="Dated local club reports"></div></section>`;
  const localDeskScript=region.legacyCorridor?'':`<script src="/assets/snowmobile-local-reports.js?v=${isKeweenaw?'20261217-keweenaw-notices':'20261129-freshness-1'}"></script>\n`;

  return `<!doctype html><html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${canonical}"><meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="google-adsense-account" content="ca-pub-8222782620788075"><meta name="theme-color" content="#123246"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${imageFor(region)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${imageFor(region)}">${socialExtras(region)}<link rel="stylesheet" href="/vendor/leaflet/leaflet.css"><link rel="stylesheet" href="/assets/snowmobile.css?v=${isKeweenaw?'20261203-keweenaw-brief-1':'20261123-name-1'}">${cameraCss}<link rel="stylesheet" href="/assets/snowmobile-atlas.css">${isKeweenaw?'<link rel="stylesheet" href="/assets/snowmobile-keweenaw.css">':''}${trailCss}<script async src="https://www.googletagmanager.com/gtag/js?id=G-Y5D2V2W7HN"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-Y5D2V2W7HN');</script><script async crossorigin="anonymous" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8222782620788075"></script><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Person', '@id': 'https://chrisizworski.com/#person', name: 'Chris Izworski', url: 'https://chrisizworski.com/' },
      { '@type': 'WebPage', '@id': `${canonical}#page`, url: canonical, name: `${region.label} Snowmobile Trail Conditions`, description, inLanguage: 'en-US', primaryImageOfPage: {'@id':`${canonical}#primaryimage`}, mainEntity: {'@id':`${canonical}#planner`}, isPartOf: {'@id':'https://chrisizworski.com/snowmobile/#page'}, relatedLink: REGIONS.filter(r=>r.key!==region.key).map(r=>`https://chrisizworski.com/snowmobile/regions/${r.key}.html`), dateModified: '2026-12-19', author: {'@id':'https://chrisizworski.com/#person'}, publisher: {'@id':'https://chrisizworski.com/#person'} },
      ...discoveryGraph(region),
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://chrisizworski.com/' },
        { '@type': 'ListItem', position: 2, name: 'Tools', item: 'https://chrisizworski.com/tools/' },
        { '@type': 'ListItem', position: 3, name: 'Michigan Snowmobile Trail Conditions', item: 'https://chrisizworski.com/snowmobile/' },
        { '@type': 'ListItem', position: 4, name: region.label, item: canonical }
      ] }
    ]
  })}</script></head>
<body class="trail-page">
<header class="top"><div class="topin"><a class="brand" href="/">Chris Izworski</a></div></header>
<script>window.SNOWMOBILE_REGION=${JSON.stringify(region.key)};window.SLED_MAP_TOWNS=${JSON.stringify(townsForRegion(region.key).map(({name,lat,lon,id})=>({name,lat,lon,id}))).replace(/</g,'\\u003c')};</script>
<main class="shell"${isKeweenaw?' id="keweenaw"':''}>
  <header class="trail-mast">
    <div class="trail-back"><a href="/snowmobile/">← Michigan trail map</a><a href="/snowmobile/what-you-need/">Permits &amp; rules</a></div>
    <h1>${esc(region.shortLabel)} <span>Snowmobile Trail Map &amp; Conditions</span></h1>
    ${trailActions()}
  </header>
  <section class="route-planner" id="routePlanner" aria-label="Regional map and ride planner">
    <div class="trail-board">
      ${fieldCheck}
      <div class="trail-chart">
        <div id="trail-frame" class="ui">
          ${mapTop}
          <div id="map" tabindex="0" role="region" aria-label="Snowmobile trail map"><div class="map-unavailable ui">Loading trail lines… <noscript>The interactive map requires JavaScript.</noscript> <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where">Open the official DNR map</a></div></div>
          ${tools}
          <p class="small" id="map-status" role="status" hidden></p>
          <p class="small" id="depth-key" hidden>NOAA modeled snow depth increases from gray through teal and blue to purple. Snow depth does not verify trail base or grooming.</p>
          <div id="restriction-detail" aria-live="polite" hidden></div>
          <div class="map-tools"><div class="map-legend-inline"><span><i class="lg unknown"></i>surface unknown</span><span><i class="lg excellent"></i>good/excellent</span><span><i class="lg fair"></i>fair</span><span><i class="lg marginal"></i>marginal/poor</span><span><i class="lg closure"></i>official closure</span></div></div>
        </div>
        <dialog id="trail-screen" aria-label="Expanded trail map"></dialog>
        ${share}
      </div>
      <aside class="trail-brief ui" aria-label="Before you tow">
        <section id="ride-alerts">
          <h2>Trail changes</h2><p id="trail-stamp" class="small"></p>
          <div id="segment-notices" hidden></div>
          ${closureLine}
          <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where">DNR maps &amp; closures ↗</a>
        </section>
        <section id="ride-reports">
          ${isKeweenaw?`<h2>More local reports</h2>`:`<h2>Local trail reports</h2><p>Check the report date and which trails the crew covered.</p><div class="trail-clubs">${reports}</div>`}
          <a href="${clubJump}">Grooming reports &amp; dates ↓</a>
          <a href="#snow-town-guide-title">Reports by town ↓</a>
        </section>
      </aside>
    </div>
    <div class="grid">
    <div class="panel" id="ride-plan">
      <div class="trail-return"><h2>Plan your trail route</h2><a href="#map">Back to map ↑</a></div>
      <p class="small">Tap blue junction dots or search by trail number. Add up to 12 connected stops. Choose Return to start for a loop. Unmarked crossings are not junctions.</p>
      <div class="route-toolbar"><div class="route-controls"><button type="button" id="routeModeToggle" aria-pressed="false" disabled>Plan a route</button><button type="button" id="buildRoute" disabled>Build route</button><button type="button" id="closeRouteLoop" class="secondary-btn" hidden disabled>Return to start</button><button type="button" id="undoRoute" class="secondary-btn" disabled>Undo last stop</button><button type="button" id="editRoute" class="secondary-btn" hidden>Edit stops</button><button type="button" id="clearRoute" class="secondary-btn" hidden>Clear route</button></div><p class="small ui" id="mapRouteHint" role="status" aria-live="polite">Loading trail map…</p></div><div class="junction-find"><label for="junctionSearch">Find a mapped junction by trail number or name</label><input id="junctionSearch" type="search" autocomplete="off" placeholder="Try UP 8, LP 7, or a trail name" aria-controls="junctionSearchResults" disabled><div id="junctionSearchResults" class="junction-search-results" role="status" aria-live="polite">Loading selectable junctions…</div></div><ol id="routeStops" class="route-stops" aria-label="Selected route stops" hidden></ol><details class="loop-finder ui" id="loopFinder"><summary>Find a loop of a set length</summary><p>Pick one mapped junction and how far you want to ride. The planner searches the open, mapped DNR trail in this region for rides that come back to where you started, then draws the one you choose on the map above.</p><div class="loop-form"><div class="loop-field"><label for="loopStartSearch">Start junction: trail number or name</label><input id="loopStartSearch" type="search" autocomplete="off" placeholder="Try UP 8, LP 7, or a trail name" aria-controls="loopStartResults" disabled><div id="loopStartResults" class="junction-search-results" role="status" aria-live="polite">Loading selectable junctions…</div><p class="small loop-start-chosen" id="loopStartChosen" hidden></p></div><div class="loop-field"><label for="loopMiles">Ride length in miles</label><input id="loopMiles" type="number" inputmode="numeric" min="5" max="300" step="1" value="60" disabled><div class="loop-presets" role="group" aria-label="Common ride lengths"><button type="button" class="secondary-btn" data-loop-miles="30" aria-pressed="false">30 mi</button><button type="button" class="secondary-btn" data-loop-miles="60" aria-pressed="true">60 mi</button><button type="button" class="secondary-btn" data-loop-miles="100" aria-pressed="false">100 mi</button></div></div></div><div class="loop-actions"><button type="button" id="findLoops" disabled>Find loops</button><button type="button" id="clearLoops" class="secondary-btn" hidden>Clear loop options</button></div><p class="small" id="loopStatus" role="status" aria-live="polite"></p><div id="loopOptions" class="loop-options" role="radiogroup" aria-label="Rides that return to your start" hidden></div><p class="small loop-truth">Loops are built from shortest-path legs on official DNR trail centerlines and skip segments this data marks closed. The search is not every possible circuit, and a mapped loop is not proof of snow, grooming or permission to ride. A start junction is not a parking lot.</p><noscript><p class="small">The loop finder needs JavaScript. Use the <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where">official DNR snowmobile trail map</a> to plan a loop by hand.</p></noscript></details><div id="routeResult" class="route-result" role="status" aria-live="polite" hidden></div><section class="parking-planner ui" id="parkingPlanner" aria-labelledby="parkingTitle"><div><h3 id="parkingTitle">Where can I stage near a trail?</h3><p>Find DNR-listed snowmobile parking, then check whether the DNR county trail map also identifies that location with a numbered snowmobile trail. A mapped pairing does <strong>not</strong> verify a lawful connection or plowed trailer access. Directions stop at the parking pin.</p></div>${stagingBlock}<button type="button" id="loadParking" class="parking-load">Find DNR-listed parking</button><p class="small" id="parkingStatus" role="status" aria-live="polite">Parking inventory has not been checked yet.</p><p id="parking-match" role="status" hidden></p><div id="parkingResults" role="region" class="parking-results" aria-label="DNR-listed snowmobile parking locations"></div><p class="small parking-caveat"><strong>Before towing:</strong> A parking asset is not proof that the lot is open, plowed, trailer-friendly, connected to a legal trail or accessible today. Many DNR lots require a Recreation Passport. Verify on the <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" target="_blank" rel="noopener">official DNR interactive snowmobile map</a> and confirm current restrictions. Parking pins never become route stops automatically.</p></section><p class="small route-truth">Stops use the selected mapped junction or trail end. Ride time uses an assumed average speed. This is distance planning, not turn-by-turn GPS navigation or confirmation of good trail conditions.</p><p class="small snow-note">NOAA NOHRSC snow depth is an analyzed regional snowpack layer built from observations and a snow model. It is useful context, but <strong>it is not trail base and does not prove a groomed surface.</strong></p></div>
    <aside class="panel trail-segments"><h2>Trail segment reports</h2><p>${esc(region.description)}</p><p class="small">Official Michigan DNR designated snowmobile trail geometry for ${esc(region.shortLabel)}. A neutral line means surface unknown. See the DNR for temporary closures. A mapped junction is not a parking site.</p><div id="segments">Loading official trail segments…</div></aside>
    </div>
  </section>

<link rel="stylesheet" href="/assets/winter-trip.css">
<details id="winter-trip" data-mode="sled" data-no-ads>
<summary><span><small>Michigan winter · My trip</small><strong>Check my riding region and compare a backup</strong></span></summary>
<div class="wt-body"><p>Compare snow, winter outings and drive estimates. <a href="/michigan-snow-depth/#best-snow">Open the full guide →</a></p></div>
</details>
<script type="module" src="/assets/winter-trip.js"></script>
  <section class="panel s7-region-check" aria-labelledby="s7-region-title"><div class="eyebrow">Before riding this ${esc(region.shortLabel)} corridor</div><h2 id="s7-region-title">Three checks the map cannot replace</h2>
    <div class="s7-readiness-steps">
      <div><strong>Designated route and closures</strong><p><a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" target="_blank" rel="noopener noreferrer">Inspect the official DNR trail map</a> and current closure notices. Map geometry is not proof that a route is rideable.</p></div>
      <div><strong>Club report, date and exact reach</strong><p><a href="#local-planning-title">Review local reports for ${esc(region.shortLabel)}</a> and read their original timestamps. Club reports are manual evidence, not a regionwide grooming certification.</p></div>
      <div><strong>Road and snow conditions</strong><p><a href="/michigan-snow-totals/">Observed NWS reports</a> and <a href="/lake-effect-snow/">forecast snowbands</a> are weather context, not a trail base. <a href="https://mdotjboss.state.mi.us/MiDrive/map" target="_blank" rel="noopener noreferrer">Check MiDrive before departure</a>.</p></div>
    </div>
    <p class="small">Dec. 1–Mar. 31 is the designated trail season, not a guarantee of opening or grooming. The <a href="/snowmobile/what-you-need/">2026–27 DNR permit is $65</a>. For a different kind of outing, <a href="/michigan-winter-weekends/#weekend-desk">compare winter weekend options</a>.</p>
  </section>
  <article class="decision">
    <div class="status-row"><span id="status" class="status">CHECKING…</span><span id="score" class="score-of"></span></div>
    <div class="verdict-line"><div class="eyebrow">Worth loading the sleds?</div><div id="drive">Checking route evidence…</div></div>
    <div class="key-stats">
      <div class="stat"><span>Evidence confidence</span><strong id="confidence">—</strong></div>
      <div class="stat"><span>Best riding window</span><strong id="best">Loading</strong></div>
      <div class="stat"><span>Route status</span><strong id="routeStatus">Loading</strong></div>
    </div>
    <details class="why-decision" id="whyDecision"><summary>Why this result? (surface evidence, recent snow, thaw/rain, grooming, forecast)</summary><ul id="whyList">
      <li>Main risk: <span id="risk">Loading</span></li>
      <li>Grooming: <span id="grooming">Loading</span></li>
      <li>Forecast snow: <span id="forecastSnow">Loading</span></li>
    </ul></details>
    <div class="source-strip"><span id="sourceLine">Checking evidence feeds…</span><span>Data assembled <strong id="sourceAge">—</strong></span></div>
    <section class="panel" id="trustReceipt" aria-label="Independent snowmobile evidence checks"><h2>What is actually verified?</h2><p>Live evidence has not loaded. Do not rely on this page for a riding decision until you check the <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where">official DNR map and restrictions</a> and <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/trail-reports">dated local trail reports</a>. Fetch time does not mean a trail inspection occurred.</p></section>
    <div class="origin-check">
      <div class="origin-head"><div><span>Personalize the trip</span><strong>Worth the drive from where you are?</strong></div><span class="small ui">Routes to ${esc(region.hubTown)}; trailhead travel is additional.</span></div>
      <div class="origin-controls">
        <label for="originPreset"><span>Starting city or community</span><span class="snow-city-search-wrap"><input id="originPreset" type="search" autocomplete="off" placeholder="Type a town and choose a result" aria-controls="originPresetResults"><span id="originPresetResults" class="snow-city-search-results"></span></span></label>
        <label><span>My max drive</span><select id="maxDrive"><option value="2">2 hours</option><option value="3" selected>3 hours</option><option value="4">4 hours</option><option value="6">6 hours</option><option value="10">10 hours</option></select></label>
        <button type="button" id="checkDrive">Check trip</button>
        <button type="button" id="useMyLocation" class="secondary-btn">Use my location</button>
      </div>
      <div id="personalDrive" class="personal-drive">Choose an origin or use your location to compare the drive with current region evidence.</div><p class="location-note">“Use my location” only runs after you choose it. Your coordinates are used for this route request; the snowmobile page does not save an origin profile.</p>
    </div>
  </article>
${corridorBlock}
${reportBlock}
${townSectionsFor(region)}
  <section id="seasonNote" class="panel" hidden><strong>Pre-season mode.</strong> Michigan state-designated snowmobile trails are generally open Dec. 1–Mar. 31. The product remains indexable and source-connected now, but it will not manufacture an in-season ride score outside the riding season.</section>
  <section class="panel outlook-panel" id="outlook72"><div class="section-headline"><div><div class="eyebrow">Next 72 hours</div><h2>When the weather window is most favorable</h2></div><span class="small">Weather timing only — it can downgrade or time a verified trail, but cannot create a trail-condition verdict</span></div><div id="outlookCards" class="outlook-cards"><div class="outlook-card">Loading NWS forecast periods…</div></div></section>

${cameraBlock}
  <section class="grid">
    <div class="panel"><h2>Local condition evidence</h2><div id="conflictNotice" class="conflict-notice" hidden></div><p class="small">A ride-quality score requires current local trail-surface evidence. Club/operator reports can describe surface condition and grooming, but they do not override an official closure. Old reports and old “last groomed” fields are visibly discounted instead of borrowing freshness from this page.</p><div id="reports"></div>${localDeskBlock}</div>
    <aside class="panel sources"><h2>Source contract</h2><ul id="sources"></ul><p class="small"><strong>Semantic rule:</strong> observed snowfall ≠ trail base; NOAA snow depth ≠ trail base; forecast snow ≠ accumulated snow; groomer nearby ≠ whole trail groomed; open ≠ good; missing closure data ≠ confirmed open.</p></aside>
  </section>
  <section class="panel"><h2>How the decision model works</h2><p>The model is bottleneck-aware. A weak required segment can pull a verified route down, and an official closure breaks the route instead of being averaged away. But a positive trail-quality score is issued only when there is current local trail-surface evidence. DNR legal status, snowfall, NOHRSC snow depth and favorable weather can provide context; they cannot manufacture a FAIR or GOOD trail when the surface itself is unverified. Aging positive reports are capped, stale reports become UNKNOWN, and rain/thaw observations or forecasts can downgrade otherwise favorable evidence.${region.legacyCorridor ? ' JEV is used only behind the server-side shared harness for bounded interpretation of unstructured club text. It cannot create trail facts, determine legal status, alter DNR geometry, invent grooming, or convert snow into trail base. If the harness is unavailable, deterministic parsing and scoring continue.' : ''}</p></section>
  <section class="panel companion"><div><div class="eyebrow">Winter network</div><h2>Check the evidence around the ride</h2><p>Snowfall, road-trip weather, evening aurora potential and other winter conditions can matter to the same weekend without being mixed into the trail score.</p></div><div class="companion-links"><a href="/snowmobile/">← All Michigan regions</a><a href="/mackinac-bridge-live/">Mackinac Bridge crossing conditions →</a><a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" target="_blank" rel="noopener">Official DNR trail maps →</a><a href="/michigan-snow-totals/">Michigan Snow Totals →</a><a href="/michigan-cross-country-skiing/">Michigan XC skiing →</a><a href="/michigan-ice/">Michigan ice conditions →</a><a href="/northern-lights-michigan/">Northern Lights →</a><a href="/tools/#winter-task-router">All winter tools →</a></div></section>
${region.key==='eastern-up'?'<section class="panel"><h2>Munising winter ice viewing</h2><p><a href="/michigan-ice-caves/">Check ice-cave and frozen-waterfall evidence</a> for Eben, Sand Point and Tahquamenon. Grand Island is mainland viewing only; a snowmobile trail or frozen bay does not establish access.</p></section>':''}${discoverySections(region)}
</main>
<footer class="footer">Built by <a href="/chris-izworski/">Chris Izworski</a> · Michigan Snowmobile Trail Conditions · © 2026 Chris Izworski</footer>
<script src="/vendor/leaflet/leaflet.js"></script>
<script src="/assets/snowmobile-comparison.js?v=20261217-atlas"></script>
<script src="/assets/snowmobile-route-picker.js?v=20261113-junction-search-1"></script>
<script src="/assets/snowmobile-parking.js?v=20261113-dnr-parking-1"></script>
<script src="/assets/snowmobile-access-evidence.js?v=20261113-staging-2"></script>
${stagingScript}<script src="/assets/snowmobile-route-export.js?v=20261113-gpx-1"></script>
<script src="/assets/snowmobile-loop-finder.js?v=20261115-loop-finder-1"></script>
<script src="/assets/snowmobile-city-search.js?v=20261123-name-1"></script>
<script type="application/json" id="trail-sponsors">${JSON.stringify(sponsorSources.CATALOG).replace(/</g,'\\u003c')}</script>
<script src="/assets/snowmobile-keweenaw.js?v=20261219"></script>
<script src="/assets/snowmobile-trailhead.js"></script>
<script src="/assets/snowmobile-region.js?v=20261217-atlas-20261219"></script>
<script src="/assets/snowmobile-town-evidence.js?v=20261129-freshness-1"></script>\n${localDeskScript}${cameraScript}
</body></html>`;
}

const outDir = path.join(root, 'public/snowmobile/regions');
fs.mkdirSync(outDir, { recursive: true });
for (const region of REGIONS) {
  const html = addSiteNavigation(pageFor(region).replace(/^[ \t]+$/gm,''), '/snowmobile/regions/'+region.key+'.html');
  const out = path.join(outDir, `${region.key}.html`);
  fs.writeFileSync(out, html);
  for (const needle of [region.key, region.label, 'SNOWMOBILE_REGION', '/assets/snowmobile-region.js', 'id="routePlanner"', 'id="routeModeToggle"', 'id="routeResult"', 'id="loopFinder"', '/assets/snowmobile-loop-finder.js']) {
    if (!html.includes(needle)) throw new Error(`Snowmobile region page build failed for ${region.key}: missing "${needle}"`);
  }
}
const sitemapUrls = REGIONS.map((r) => `https://chrisizworski.com/snowmobile/regions/${r.key}.html`);
console.log(`Generated and verified ${REGIONS.length} snowmobile region pages.`);
console.log(sitemapUrls.join('\n'));

// The statewide directory remains crawlable and usable when its API is unavailable.
const indexPath=path.join(root,'public/snowmobile/index.html');
let index=fs.readFileSync(indexPath,'utf8');
// A fast, crawlable route to the map, even when live summaries fail.
const townLinks=REGIONS.flatMap(r=>townsForRegion(r.key).map(t=>({
  name:t.name,href:`/snowmobile/regions/${r.key}.html?town=${encodeURIComponent(townKey(t.name))}#map`
}))).sort((a,b)=>a.name.localeCompare(b.name));
index=index.replace(/<!-- town maps -->[\s\S]*?<!-- end town maps -->/,()=>
  '<!-- town maps -->'+townLinks.map(t=>`<a href="${esc(t.href)}">${esc(t.name)}</a>`).join('')+'<!-- end town maps -->');
const choices=REGIONS.map(r=>{
  const keweenaw=r.key==='keweenaw-copper-country';
  const report=keweenaw?'https://www.keweenawsnowmobileclub.com/trail-conditions/':planningFor(r.key).reports[0].url;
  return `<option value="${r.key}" data-town="${esc(r.hubTown)}" data-lat="${r.hubLat}" data-lon="${r.hubLon}" data-report="${esc(report)}"${keweenaw?' selected':''}>${esc(r.shortLabel)}</option>`;
});
index=index.replace(/<!-- atlas options -->[\s\S]*?<!-- end atlas options -->/,()=>'<!-- atlas options -->'+choices.join('')+'<!-- end atlas options -->');
index=index.replace(/(<div class="companion-links" id="region-directory">)[\s\S]*?(<\/div>)/,(_,start,end)=>start+REGIONS.map(r=>`<a href="/snowmobile/regions/${r.key}.html">${esc(r.shortLabel)} — ${esc(r.hubTown)} hub</a>`).join('')+end);
fs.writeFileSync(indexPath,index);

const {title,description}=metadataFor();
index=fs.readFileSync(indexPath,'utf8').replace(/<title>[\s\S]*?<\/title>/,`<title>${esc(title)}</title>`);
for (const [attr,key,value] of [['name','description',description],['property','og:title',title],['property','og:description',description],['name','twitter:title',title],['name','twitter:description',description],['property','og:image',imageFor()],['name','twitter:image',imageFor()]]) {
  index=index.replace(new RegExp(`<meta ${attr}="${key}"[^>]*>`),`<meta ${attr}="${key}" content="${esc(value)}">`);
}
index=index.replace(/<!-- snowmobile social start -->[\s\S]*?<!-- snowmobile social end -->/,'');
index=index.replace('</head>',`<!-- snowmobile social start -->${socialExtras()}<!-- snowmobile social end --></head>`);
index=index.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/,(_,raw)=>{
  const graph=JSON.parse(raw);
  graph['@graph']=graph['@graph'].filter(n=>n['@type']!=='WebApplication' && !['https://chrisizworski.com/snowmobile/#planner','https://chrisizworski.com/snowmobile/#primaryimage','https://chrisizworski.com/snowmobile/#regions'].includes(n['@id']));
  const page=graph['@graph'].find(n=>n['@type']==='WebPage');
  Object.assign(page,{description,inLanguage:'en-US',primaryImageOfPage:{'@id':'https://chrisizworski.com/snowmobile/#primaryimage'},mainEntity:{'@id':'https://chrisizworski.com/snowmobile/#planner'}});
  graph['@graph'].push(...discoveryGraph());
  return `<script type="application/ld+json">${JSON.stringify(graph)}</script>`;
});
index=index.replace(/<!-- snowmobile discovery start -->[\s\S]*?<!-- snowmobile discovery end -->/,'');
index=index.replace('</main>',`<!-- snowmobile discovery start -->${discoverySections()}<!-- snowmobile discovery end --></main>`);
fs.writeFileSync(indexPath,index);
