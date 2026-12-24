import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {RESORTS}=require('../lib/michigan-ski/resorts');
const {placeSearch}=require('../public/assets/visitor-map-links.js');
const {SOURCES}=require('../lib/michigan-ski/official-reports');
const {hubTitle,titleCanClaimOpen}=require('../lib/michigan-ski/title-gate');
const base='https://chrisizworski.com/michigan-ski-hills/';
const P='https://chrisizworski.com/#person';
const HUB_VISUAL_DISCOVERY=Object.freeze({
 socialUrl:'https://chrisizworski.com/assets/visual-discovery/michigan-ski-hills-social.jpg',
 discoverUrl:'https://chrisizworski.com/assets/visual-discovery/michigan-ski-hills-discover.jpg',
 alt:'Snow-covered ski runs and chairlifts at The Highlands at Harbor Springs, Michigan. Historical photograph from January 13, 2012.',
 name:'The Highlands at Harbor Springs, Michigan — historical ski-area photograph',
 description:'Historical photograph of snow-covered ski runs and chairlift infrastructure at The Highlands at Harbor Springs, Michigan. It does not represent current snow depth, lift status or resort operations.',
 caption:'The Highlands at Harbor Springs ski runs and chairlifts (January 13, 2012). Historical photograph, not current conditions.',
 creator:'Mr Swordfish2',
 license:'https://creativecommons.org/licenses/by-sa/4.0/',
 sourcePage:'https://commons.wikimedia.org/wiki/File:HighlandsAtHarborSptings.jpg',
 dateCreated:'2012-01-13',
 creditText:'Photo by Mr Swordfish2 via Wikimedia Commons, CC BY-SA 4.0.'
});
const liftUpdate='2026-12-20';
const today='2026-12-10'; // Editorial update: natural-snow verdict layer added to the hub and all resort pages.
// Search-title promise is gated on approved operator report connections.
const officialSourceCount=RESORTS.filter(r=>r.kind==='downhill'&&SOURCES[r.slug]).length;
const canTitleOpen=titleCanClaimOpen(officialSourceCount);

// Curated geographically verified archival photography, NOT live conditions or forecasts.
// License + authors verified against each Wikimedia Commons file's source page on 2026-10-15.
// Do not replace images with generic stock or an unlicensed resort marketing photo.
const PHOTO_LIBRARY=Object.freeze({
 'boyne-mountain':{url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Boyne_Mountain.JPG/1280px-Boyne_Mountain.JPG',
  source:'https://commons.wikimedia.org/wiki/File:Boyne_Mountain.JPG',
  credit:'American Eagle',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',
  place:'Boyne Mountain',subject:'Six-person chairlift at Boyne Mountain',year:2009,width:640,height:480},
 'crystal-mountain':{url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Crystal_Mountain_-_Cheers_Chair.jpg/1280px-Crystal_Mountain_-_Cheers_Chair.jpg',
  source:'https://commons.wikimedia.org/wiki/File:Crystal_Mountain_-_Cheers_Chair.jpg',
  credit:'Jhansonxi',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',
  place:'Crystal Mountain',subject:'Cheers chairlift and ski trails at Crystal Mountain, Michigan',year:2010,width:640,height:480},
 'caberfae-peaks':{url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Caberfae_Peaks.jpg/1280px-Caberfae_Peaks.jpg',
  source:'https://commons.wikimedia.org/wiki/File:Caberfae_Peaks.jpg',
  credit:'RomanKahler',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
  place:'Caberfae Peaks',subject:'Aerial view of Caberfae Peaks ski resort in Michigan',year:2017,width:640,height:360},
 'mt-bohemia':{url:'https://upload.wikimedia.org/wikipedia/commons/e/e0/Looking_over_Lac_La_Belle.jpg',
  source:'https://commons.wikimedia.org/wiki/File:Looking_over_Lac_La_Belle.jpg',
  credit:'Archimedo',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',
  place:'Mount Bohemia',subject:'Lac La Belle as seen from Mount Bohemia chairlift',year:2008,width:604,height:404}
});
function photoFigure(slug,context='detail'){
 const p=PHOTO_LIBRARY[slug];if(!p)return '';
 return '<figure class="verified-photo '+(context==='detail'?'resort-context-photo':'verified-photo-card')+'">'+
 '<a class="verified-photo-image" href="/michigan-ski-hills/'+slug+'/">'+
 '<img src="'+p.url+'" width="'+p.width+'" height="'+p.height+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="'+esc(p.subject)+'"></a>'+
 '<figcaption><strong>'+esc(p.place)+'</strong><span>'+esc(p.subject)+' ('+p.year+')</span>'+
 '<small>Photo: <a href="'+p.source+'" target="_blank" rel="noopener noreferrer">'+esc(p.credit)+'</a> · '+
 '<a href="'+p.licenseUrl+'" target="_blank" rel="noopener noreferrer">'+esc(p.license)+'</a> · Historical, not live</small></figcaption></figure>';
}

const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function dataTag(objects){return '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':objects}).replace(/</g,'\\u003c')+'</script>';}
function person(){return {'@type':'Person','@id':P,name:'Chris Izworski',url:'https://chrisizworski.com/'};}
const HUB_FAQ=[
 {q:'Which Michigan ski resorts are open today?',a:"Michigan ski areas open on different schedules from late November into December depending on sustained cold temperatures for snowmaking, wind conditions, and natural snowfall. Because resort operating schedules change from day to day, only a lift count published on an official mountain report dated within 36 hours confirms that chairlifts are running. Undated web tables, preseason opening targets, and National Weather Service snowfall forecasts do not establish current lift operations. Even when a mountain publishes an anticipated opening date, warm temperatures, high winds, or mechanical issues can delay lifts or restrict terrain to a single beginner surface lift. Before driving to any hill in southern Michigan, northern Lower Michigan, or the Upper Peninsula, always verify current lift counts, open run counts, scheduled day or night session hours, rental availability, and online lift-ticket capacity directly with the resort operator before making the drive."},
 {q:'Where is Michigan getting lake-effect snow right now?',a:"Active lake-effect snow corridors in Michigan are tracked across two distinct National Weather Service evidence layers. Official NWS Lake Effect Snow Warnings, Winter Weather Advisories, and Winter Storm Warnings mark counties and forecast zones where hazardous snowbands, reduced visibility, or blowing snow are occurring or imminent downwind of Lake Superior and Lake Michigan. Actual ground accumulation is recorded separately through timestamped NWS Local Storm Reports filed by trained spotters, CoCoRaHS observers, and local NWS forecast offices. Because lake-effect bands can be only a few miles wide and shift rapidly with subtle wind changes, an active county warning or a spotter report in a neighboring town does not confirm measurable accumulation on a ski slope. On-mountain base depth, groomed surface conditions, and open chairlifts still require checking the resort's own dated mountain report alongside Michigan Department of Transportation MiDrive highway travel conditions before heading north."},
 {q:'Which Michigan ski resort has the most new snow?',a:"No single public government API measures 24-hour snowfall across every Michigan ski resort, so official resort snow claims cannot be ranked identically from one standardized feed. Instead, reliable comparisons keep three measurements separate: resort-published mountain snow reports, nearby NWS Local Storm Reports within 35 miles, and NWS digital point forecasts covering Friday-to-Saturday and Saturday-to-Sunday 4 PM-to-4 PM local-time windows. Nearby spotter and CoCoRaHS observations list their exact distance from the hill and original reporting time, because observer intervals and snow-board measurement practices differ across reporting locations. A multi-day storm total or a distant regional airport weather measurement should never be relabeled as fresh 24-hour groomed powder on a specific ski run. When comparing hills for a weekend ski trip, always verify each resort's dated morning snow report alongside nearby NWS storm reports and active winter travel warnings before deciding where to ski."},
 {q:'Does every Michigan ski hill benefit from Lake Michigan or Lake Superior snow?',a:"No. Whether a Michigan ski hill receives heavy lake-effect snow depends on wind direction across open water, the temperature difference between the lake surface and air around 850 millibars, shoreline geometry, and inland elevation gain. According to NWS Gaylord snowbelt climatology, northwest flow tends to favor Mancelona and Shanty Creek, west-northwest flow favors the Boyne Falls corridor, and west-southwest flow favors Harbor Springs hills such as Nub's Nob and The Highlands. In the Upper Peninsula, northerly and northwesterly winds across Lake Superior bring the heaviest snowbands to the Keweenaw Peninsula, Porcupine Mountains, Bessemer, Wakefield, and Marquette, while inland or southern Lower Peninsula hills such as Pine Knob, Alpine Valley, or Mt. Holly often see little lake enhancement. Even during favorable wind alignment, dry air, expanding lake ice cover, or subtle wind shifts can keep heavy snowbands offshore or away from a given ski ridge."},
 {q:'How do saved Michigan ski hills and return updates work?',a:"Saving up to five Michigan ski resorts keeps your preferred destinations in local browser storage on your own device, with no user account, login, email list, or push notifications required. When you return to the Michigan ski hills planner or an individual resort guide between 30 minutes and seven days after your previous check, the page compares current dated official operator lift and run counts plus any newer nearby NWS snowfall observations against your saved check time. If a resort report is older than 36 hours, undated, or temporarily unavailable, the comparison fails closed and directs you to the operator's official page instead of guessing open lifts. If your last check was more than seven days ago, the page notes that gap and displays the latest available resort evidence without inventing history. You can forget any single hill or clear all saved hills in one click."}
];
function shortResortName(value){
 return String(value||'').replace(/\s+\([^)]*\)/,'').replace(/\s+(Nordic Center|Winter Sports Complex|Mountain Resort|Resort|Complex)$/i,'').trim();
}
function snowVerdictSection(resort=null){
 const target=resort?' data-ski-snow-resort="'+esc(resort.slug)+'"':' data-ski-snow-hub';
 const count=resort?'1':'18';
 const heading=resort?'Natural snowpack evidence':'Compare natural snowpack';
 const intro='Natural depth is separate from resort-reported base, lifts and forecasts. This evidence does not confirm open terrain or safe travel.';
 return '<section class="panel ski-snow-verdict" data-ski-snow-verdict'+target+' aria-labelledby="ski-snow-verdict-title" aria-describedby="ski-snow-intro">'+
  '<p class="eyebrow">Natural snowpack · observed analysis, not forecast</p><h2 id="ski-snow-verdict-title">'+esc(heading)+'</h2>'+
  '<p id="ski-snow-intro" class="ski-snow-intro">'+esc(intro)+'</p><p class="ski-snow-statusline" data-ski-snow-status role="status" aria-live="polite">Loading NOHRSC snow-depth analysis and nearest NWS conditions…</p>'+
  '<div class="ski-snow-results" data-ski-snow-results data-count="'+count+'"></div><p class="ski-snow-attribution">Built by <a rel="author" href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a></p></section>';
}
const liftPanel=`<section class="panel" id="lift-window" aria-labelledby="lift-title">
<p class="eyebrow">Nub’s Nob · Today in Eastern time</p>
<h2 id="lift-title">How much daylight skiing is left?</h2>
<p id="lift-answer" role="status" aria-atomic="true">Check today’s lift report before you drive.</p>
<p class="small" id="lift-source">This estimate needs matching hours for the Green and Purple chairlifts.</p>
<details hidden id="lift-plan">
<summary>Check my arrival and trip home</summary>
<p class="small">Use today’s local times at the hill. Leave your start blank for now. Your plan stays on this page.</p>
<div class="lift-fields">
<label>Ready at the lift<input type="time" id="lift-arrival"></label>
<label>Time I want to ski<select id="lift-goal">
<option value="60">1 hour</option><option value="90">1½ hours</option><option value="120" selected>2 hours</option>
<option value="180">3 hours</option><option value="240">4 hours</option></select></label>
<label>Home by (optional)<input type="time" id="lift-home"></label>
<label>Last run to home (min)<input type="number" inputmode="numeric" id="lift-travel" min="0" max="999" step="1"></label>
</div>
<p class="small">Include time to pack up and drive back. Leave both return fields blank to skip the trip home.</p>
<button type="button" id="lift-reset">Reset to now</button>
</details>
<a href="${SOURCES['nubs-nob'].url}" target="_blank" rel="noopener noreferrer">Read today’s resort report ↗</a>
<button hidden type="button" id="lift-retry">Check again</button>
<p class="small">Posted hours can change. Confirm last chair, tickets and any wind holds with the resort.</p>
</section>`;
function pageShell({title,description,url,h1,subtitle,content,slug=null,visualDiscovery=null}){
 if(title.length>60||description.length>158)throw Error('Search snippet length: '+title+' '+description);
 const pilot=slug==='nubs-nob';
 const webPage={'@type':'WebPage','@id':url+'#page',url,name:title,description,dateModified:today,author:{'@id':P},publisher:{'@id':P},isPartOf:{'@id':'https://chrisizworski.com/#website'}};
 if(pilot)webPage.dateModified=liftUpdate;
 if(visualDiscovery)webPage.primaryImageOfPage={'@id':url+'#primary-image'};
 const json=[
 person(),webPage,
 {'@type':'SoftwareApplication','@id':url+'#tool',name:h1,applicationCategory:'TravelApplication',operatingSystem:'Web',
 url,isAccessibleForFree:true,creator:{'@id':P},offers:{'@type':'Offer',price:0,priceCurrency:'USD'}}
 ];
 if(visualDiscovery)json.push({
  '@type':'ImageObject','@id':url+'#primary-image',
  url:visualDiscovery.discoverUrl,contentUrl:visualDiscovery.discoverUrl,
  name:visualDiscovery.name,description:visualDiscovery.description,caption:visualDiscovery.caption,
  width:1200,height:675,encodingFormat:'image/jpeg',representativeOfPage:true,
  creator:{'@type':'Person',name:visualDiscovery.creator},
  copyrightHolder:{'@type':'Person',name:visualDiscovery.creator},
  copyrightNotice:visualDiscovery.creditText,creditText:visualDiscovery.creditText,
  license:visualDiscovery.license,acquireLicensePage:visualDiscovery.sourcePage,
  dateCreated:visualDiscovery.dateCreated
 });
 if(!slug)json.push({'@type':'FAQPage','@id':url+'#faq',mainEntity:HUB_FAQ.map(({q,a})=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
 const readiness=slug&&RESORTS.find(r=>r.slug===slug);
 const readinessHtml=readiness?'<section class="panel s7-ski-readiness" aria-labelledby="s7-ski-title"><p class="eyebrow">Check the mountain before you leave</p><h2 id="s7-ski-title">Is '+esc(readiness.name)+' operating for your ski day?</h2><div class="s7-ski-steps"><div><strong>Latest operator report</strong><p><a href="'+esc(readiness.snow)+'" target="_blank" rel="noopener noreferrer">Read the official resort or trail report</a> and verify when its lift, run and grooming details were updated. A scraped status may not have a dated update.</p></div><div><strong>Tickets and sessions</strong><p><a href="'+esc(readiness.tickets)+'" target="_blank" rel="noopener noreferrer">Verify tickets at the resort</a>. Published references are not a booking quote or future lift guarantee.</p></div><div><strong>Snow and access</strong><p><a href="/michigan-snow-totals/" data-track-tool="michigan-snow-totals" data-placement="ski-readiness">NWS observed snowfall</a> and <a href="/michigan-snow-depth/">modeled snow depth</a> are not a measured ski base. Check <a href="https://mdotjboss.state.mi.us/MiDrive/map" target="_blank" rel="noopener noreferrer">MDOT travel conditions</a>.</p></div></div><p class="small">Build a <a href="/michigan-winter-weekends/#weekend-desk" data-track-tool="michigan-winter-weekends" data-placement="ski-readiness">weather-resilient winter weekend</a> instead of booking solely for a forecast.</p></section>':'';
 const p=slug?' data-resort="'+esc(slug)+'"':'';
 return [
 '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
 '<meta name="robots" content="index,follow,max-image-preview:large">',
 '<title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'">',
 '<link rel="canonical" href="'+url+'"><meta property="og:type" content="website">',
 '<meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'">',
  '<meta property=\"og:url\" content=\"'+url+'\">',
  ...(visualDiscovery?[
   '<meta property=\"og:image\" content=\"'+visualDiscovery.socialUrl+'\"><meta property=\"og:image:secure_url\" content=\"'+visualDiscovery.socialUrl+'\">',
   '<meta property=\"og:image:type\" content=\"image/jpeg\"><meta property=\"og:image:width\" content=\"1200\"><meta property=\"og:image:height\" content=\"630\">',
   '<meta property=\"og:image:alt\" content=\"'+esc(visualDiscovery.alt)+'\">',
   '<meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"twitter:image\" content=\"'+visualDiscovery.socialUrl+'\">',
   '<meta name=\"twitter:image:alt\" content=\"'+esc(visualDiscovery.alt)+'\">'
  ]:['<meta name=\"twitter:card\" content=\"summary\">']),
 '<meta name="twitter:title" content="'+esc(title)+'"><meta name="twitter:description" content="'+esc(description)+'">',
 (!slug?'<link rel="stylesheet" href="/assets/vendor/leaflet-1.9.4.css">':''),
 '<link rel="stylesheet" href="/assets/michigan-ski.css'+(!slug?'?v=carto-20261204-myhills':'')+'">',
 '<link rel="stylesheet" href="/assets/michigan-ski-snow-verdict.css?v=20261211-snow-verdict-creative">',
 ...(pilot?['<link rel="stylesheet" href="/assets/michigan-ski-window.css?v=1">','<script defer src="/assets/michigan-ski-window.js?v=1"></script>']:[]),
 dataTag(json),'</head><body data-ski-page'+p+'>',
 '<a class="skip" href="#ski-main">Skip to ski decision</a>',
 '<header class="mast"><a href="/"><strong>Chris Izworski</strong></a><nav><a href="/michigan-ski-hills/">Michigan Ski Hills</a><a href="/michigan-snow-totals/">Snow Totals</a><a href="/utah-ski-access/">Utah Ski Access</a><a href="/tools/">All Tools</a></nav></header>',
 '<main id="ski-main" class="wrap"><div class="hero"><p class="eyebrow">Michigan ski decisions · 2026–27 season · NWS sources</p>',
 '<div class="hero-copy"><h1>'+esc(h1)+'</h1><p class="lede">'+esc(subtitle)+'</p>',
 '</div>',
 '</div>',
 snowVerdictSection(readiness||null),
 ...(pilot?[liftPanel]:[]),
 slug?'<div class="ski-snow-resort-context"><p class="answer">A ski weekend is worth considering when snow, operating lifts, price, and travel fit your plans. This tool compares the evidence; it does not certify that any resort is open.</p><p class="hero-live" id="ski-hero-live" aria-live="polite">Saturday/Sunday forecasts · NWS point data</p><p class="update" id="updated" aria-live="polite">Loading the latest official signals…</p></div>':'',
 readinessHtml,
 content,
 '<footer class="foot"><p>Conditions and ski operations can change quickly. NWS forecast, nearby snow observations, active alerts and resort-reported operations are distinct sources. A warning is never a promise of powder or safe travel.</p>',
  visualDiscovery?'<p class=\"small ski-preview-credit\">Preview photograph: <a href=\"'+visualDiscovery.sourcePage+'\" target=\"_blank\" rel=\"noopener noreferrer\">The Highlands at Harbor Springs (2012), by '+esc(visualDiscovery.creator)+'</a> via Wikimedia Commons · <a href=\"'+visualDiscovery.license+'\" target=\"_blank\" rel=\"noopener noreferrer\">CC BY-SA 4.0</a>. Historical, not current conditions.</p>':'',
 '<p>Built by <a rel="author" href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a> · © 2026 Chris Izworski · <a href="/michigan-ski-hills/">Michigan Ski Hills</a> · <a href="https://www.weather.gov/">National Weather Service</a></p></footer></main>',
 '<script defer src="/assets/ciz-memory.js?v=20261204-myhills1"></script><script defer src="/assets/ciz-delta.js?v=20261204-myhills1"></script><script defer src="/assets/michigan-ski.js'+(!slug?'?v=20261204-myhills1':'')+'"></script><script defer src="/assets/michigan-ski-decision.js'+(!slug?'?v=carto-20261130-pins':'')+'"></script><script defer src="/assets/michigan-ski-snow-verdict.js?v=20261211-snow-verdict-creative"></script><script defer src="/assets/visitor-map-links.js"></script>'+(!slug?'<script defer src="/assets/leaflet-1.9.4.js"></script><script defer src="/assets/michigan-ski-map.js?v=carto-20261204-myhills1"></script>':'')+'</body></html>'
 ].join('\n');
}
const winterTrip=`<link rel="stylesheet" href="/assets/winter-trip.css">
<details id="winter-trip" data-mode="downhill" data-no-ads>
<summary><span><small>Michigan winter · My trip</small><strong>Compare snow, lift reports and drive times</strong></span></summary>
<div class="wt-body"><p>Compare snow, winter outings and drive estimates. <a href="/michigan-snow-depth/#best-snow">Open the full guide →</a></p></div>
</details>
<script type="module" src="/assets/winter-trip.js"></script>`;
function details(r){
 const label=r.kind==='nordic'?'Nordic trail conditions':'snow report';
 const displayName=shortResortName(r.name);
 const h='Is there snow on the ground at '+displayName+'?';
 const title=('Is there snow at '+displayName+' today? | Michigan Ski').slice(0,60);
 const desc='Check natural snow depth at '+r.name+' using NOAA NOHRSC analysis, NWS hourly conditions and separate resort-reported base and lift status.';
 const area=r.region.replaceAll('-',' ');
 const minutes=(m)=>Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';
 const wind=({'boyne-mountain':'Wind from the west-northwest has historically favored the Boyne Falls area.',
 'treetops':'West-northwest flow has historically favored the Gaylord snowbelt.',
 'shanty-creek':'Northwest flow has historically favored the Mancelona area.',
 'nubs-nob':'West-southwest flow has historically favored Harbor Springs.',
 'the-highlands':'West-southwest flow has historically favored Harbor Springs.',
 'mt-bohemia':'A northerly Lake Superior flow may favor the Keweenaw; local elevation can change totals.',
 'marquette-mountain':'Northerly Lake Superior flow can favor the southern shoreline; local bands vary sharply.',
 'porcupine-mountains':'Lake Superior snowbands and inland elevation can change conditions quickly.',
 'big-powderhorn':'Lake Superior snowbands vary across western Upper Michigan.',
 'snowriver':'Lake Superior snowbands vary across western Upper Michigan.'})[r.slug]||'There is no verified resort-specific wind-alignment sector in this tool; NWS forecast snowfall and local reports remain the basis.';
 const intro=r.kind==='nordic'?
 'Garland Lodge is included as an outdoor winter option, but is not ranked against downhill lift-served resorts. Confirm trail grooming and availability with the venue.':
 'This resort is evaluated by the same transparent Michigan weekend framework as other hills. Saturday and Sunday have separate NWS 4 PM-to-4 PM forecast windows, including freeze/thaw indicators. Official resort status is displayed only where a verifiable source can be parsed.';
 const html=[
 '<p class="breadcrumbs"><a href="/michigan-ski-hills/">All Michigan ski hills</a> / '+esc(r.name)+'</p>',
 '<section class="panel"><p class="eyebrow">Live resort comparison</p><h2>Is '+esc(r.name)+' worth the drive this weekend?</h2>',
 '<p>'+esc(intro)+'</p><div class="controls"><label>Compare from<select id="origin"><option value="detroit">Detroit metro</option><option value="grandRapids">Grand Rapids</option></select></label></div>',
 '<div id="myHills" class="my-hills js-only" role="group" aria-label="My ski hills, saved on this device"></div>',
 '<div id="hill-live" aria-live="polite"><p class="small">Requesting NWS snowfall grid and warning matches…</p></div></section>',
 r.kind==='nordic'?'':winterTrip,
 '<div class="details-grid"><section class="panel"><h2>Why this mountain can be different</h2>',
 photoFigure(r.slug),'<p>'+esc(r.note)+'. '+esc(wind)+'</p>',
 '<p><strong>Drive-time planning:</strong> approximately '+minutes(r.driveMinutes.detroit)+' from Detroit metro, or '+minutes(r.driveMinutes.grandRapids)+' from Grand Rapids. These are baseline estimates, not live traffic or winter road guarantees.</p>',
 '<p><strong>Ticket planning:</strong> '+(r.adultDayPrice2026.sat?'Published day-session adult weekend reference: $'+r.adultDayPrice2026.sat+' Saturday; $'+(r.adultDayPrice2026.sun||r.adultDayPrice2026.sat)+' Sunday. Verify date and availability.':'Price varies or is not independently confirmed for a specific weekend. Do not assume a fixed ticket rate.')+'</p>',
 '<div class="source-links"><a href="'+esc(r.tickets)+'" rel="noopener noreferrer" target="_blank">Official tickets ↗</a><a href="'+esc(r.snow)+'" rel="noopener noreferrer" target="_blank">Official resort / conditions ↗</a></div></section>',
 '<section class="panel"><h2>How to interpret local lake-effect snow</h2>',
 '<p>Michigan lake-effect snow depends on wind direction, lake-air temperature contrast, fetch and the terrain downwind. Bands can move miles with subtle wind shifts. Forecast snowfall for a resort is not an on-mountain measurement.</p>',
 '<p>Use NWS point forecasts for expected snow, a resort report for base depth, and NWS local storm reports only as nearby evidence. If this page says “wind aligned,” it describes climatological potential, not proof of a powder day.</p>',
 '<p class="small"><a href="https://www.weather.gov/apx/les">NWS Gaylord lake-effect science</a> · <a href="https://www.weather.gov/dlh/lakesnow">NWS Lake Superior snowbelt science</a></p></section></div>',
 '<section class="panel faq"><h2>'+esc(r.name)+' ski weekend questions</h2>',
 '<details><summary>How much snow has '+esc(r.name)+' received in the last 24 hours?</summary><p>Nearby NWS local storm reports do not establish a resort-specific 24-hour snowfall amount; intervals differ by observer. Use the current resort report for resort-measured new snow. This page shows the observation distance and original time.</p></details>',
 '<details><summary>Does a lake-effect warning mean this mountain has fresh powder?</summary><p>No. NWS warnings may cover travel corridors or broad forecast zones. Check the mountain report and exact elevation; the warning can make travel hazardous.</p></details>',
 '<details><summary>How much is a lift ticket and will the hill be open?</summary><p>Prices and lift operation depend on the selected date. Follow the official ticket and mountain-report links above; the tool deliberately does not infer open lifts from snowfall.</p></details>',
 '<details><summary>Should I drive from Detroit or Grand Rapids?</summary><p>Compare planning drive estimates, active weather alerts, weekend snowfall forecast and published tickets. Check winter road conditions before leaving; the index never certifies driving safety.</p></details>',
 '</section><section class="panel"><h2>Compare nearby Michigan alternatives</h2><p>Lake-effect snow is unusually local. A nearby hill can have different weather, available lifts and pricing. <a href="/michigan-ski-hills/">Compare all 18 monitored destinations</a> using the same NWS data and selected starting city.</p></section>'
 ].join('');
 return pageShell({title,description:desc.slice(0,158),url:base+r.slug+'/',h1:h,subtitle:r.location+' · '+area+' · NWS snow forecast, lake-effect alerts and published resort sources.',content:html,slug:r.slug});
}
// Operator opening-date announcements checked 2026-11-24. Targets are NOT actual lift status.
// No inferred date from historical patterns, ticket sales, or a year-conflicted announcement.
const openingEvidence=Object.freeze([["snowriver","Dec 5, 2026","Target","https://www.snowriver.com/mountain-info/hours-of-operation"],["caberfae-peaks","Dec 5, 2026","Target","https://caberfaepeaks.com/snow-report/"],["ski-brule","Nov 26, 2026","Target","https://skibrule.com/ski-brule-snowmaking-thanksgiving-opening-2026/"],["shanty-creek","Dec 17, 2026","Projected daily skiing","https://www.shantycreek.com/ski/lift-tickets-season-passes/"],["the-highlands","Dec 11, 2026","Slopes target","https://www.highlandsharborsprings.com/hours"],["crystal-mountain","Dec 4, 2026","First scheduled lift hours; weather permitting","https://www.crystalmountain.com/ski/our-mountain/lift-hours"]]);
function openingTable(){
 const selected=new Map(openingEvidence.map(([slug,date,qualification,url])=>[slug,{date,qualification,url}]));
 const rows=RESORTS.filter(r=>r.kind==='downhill').map(r=>{
  const source=selected.get(r.slug),url=source?.url||SOURCES[r.slug]?.url||r.snow;
  return '<tr><th scope="row">'+esc(r.name)+'</th><td>'+(source?esc(source.date)+' · '+esc(source.qualification):'Not announced')+
  '</td><td><a rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">Operator source</a></td><td>Nov 24, 2026</td></tr>';
 }).join('');
 return '<section class="panel ski-opening-evidence" aria-labelledby="ski-opening-heading"><h2 id="ski-opening-heading">2026–27 resort opening announcements</h2>'+
 '<p class="small">Operator-published plans checked Nov 24, 2026. A projected opening is weather-dependent, not a confirmation lifts are running. Not announced means no defensible 2026–27 opening date was identified in the referenced operator source.</p>'+
 '<div class="ski-table-scroll"><table><thead><tr><th>Resort</th><th>Opening date / plan</th><th>Source</th><th>Checked</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
}
function operatorPilot(){
 const cards=['caberfae-peaks','nubs-nob','ski-brule'].map(slug=>{
  const r=RESORTS.find(h=>h.slug===slug);
  return '<div data-ski-operator-pilot="'+esc(slug)+'"><strong>'+esc(r.name)+'</strong>'+
   '<p data-ski-pilot-status>Report not verified here yet.</p>'+
   '<p data-ski-pilot-counts></p><p data-ski-pilot-date></p>'+
   '<p data-ski-pilot-trip></p>'+
   '<p><a href="'+esc(SOURCES[slug].url)+'" target="_blank" rel="noopener noreferrer">Operator report</a> · '+
   '<a href="/michigan-ski-hills/'+esc(slug)+'/">Resort details</a></p></div>';
 }).join('');
 return '<section aria-labelledby="ski-operator-pilot-title"><h3 id="ski-operator-pilot-title">Three mountains: what’s spinning?</h3>'+
  '<p class="small">Compare dated lifts and runs before checking the drive and ticket price. This is a three-resort preview; the statewide list is below.</p>'+
  '<div class="s7-ski-steps">'+cards+'</div>'+
  '<p class="small">Drive times are estimates, not road conditions. Published ticket references are not checkout quotes. Recheck the operator before you leave.</p></section>';
}
function index(){
 const url=base;
 const links=RESORTS.map(r=>{
  const mapsUrl=placeSearch({role:'public-place',query:r.name+', '+r.location+', Michigan'});
  return '<li><a href="/michigan-ski-hills/'+r.slug+'/">'+esc(r.name)+'</a> — '+esc(r.location)+' ('+esc(r.region.replaceAll('-',' '))+')'+
   (mapsUrl?' · <a class="ski-directory-maps" href="'+esc(mapsUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="View '+esc(r.name)+' in Google Maps">View in Google Maps</a>':'')+'</li>';
 }).join('');
 const html=[
 '<section class="panel ski-operations-summary" aria-labelledby="ski-operations-title">'+
 '<h2 id="ski-operations-title">Which Michigan ski resorts are open today?</h2>'+
 '<p class="ski-open-count" id="ski-open-count" aria-live="polite">Open status is not yet verified. Use the resort’s official report before traveling.</p>'+
 '<p class="ski-operations-jump"><a href="#ski-operating-reports">See official lift reports and filters</a></p>'+
 '<div id="myHills" class="my-hills js-only" role="group" aria-label="My ski hills, saved on this device" hidden></div></section>',
 winterTrip,
 '<section class="panel map-section ski-map-explorer" id="ski-map" aria-labelledby="ski-map-title">'+
 '<div class="map-heading"><h2 id="ski-map-title">Explore the ski hills</h2><p class="small">Pick a pin or resort card. Numbers show forecast snowfall, not lift openings.</p></div>'+
 '<div class="ski-map-toolbar" aria-label="Map view controls"><button id="ski-map-reset" type="button" disabled>Show all matching hills</button><button id="ski-map-selected" type="button" disabled>Zoom to selected hill</button><button id="ski-map-drag" type="button" aria-pressed="false" hidden>Enable map dragging</button><button id="ski-map-retry" type="button" hidden>Retry CARTO map</button></div>'+
 '<div id="ski-point-map" class="ski-point-map" aria-label="Interactive ski resort map"><p class="small">Preparing Michigan map…</p></div>'+
 '<div class="ski-map-key"><span class="key-dot" style="background:#d3e0e5"></span> 0″ <span class="key-dot" style="background:#a1d6d4"></span> Under 1″ <span class="key-dot" style="background:#39a7ad"></span> 1–3″ <span class="key-dot" style="background:#187b9b"></span> 3–6″ <span class="key-dot" style="background:#12456d"></span> 6″+ <span class="key-dot ski-neutral-key"></span> Resort location (forecast unavailable) <span class="key-warning">◌</span> Winter warning <span class="key-dot" style="border:3px solid #176b4e;background:#fff"></span> Open per operator <span class="key-dot" style="border:2px dashed #a26532;background:#fff"></span> Closed per operator</div>'+
 '<p id="ski-map-forecast-note" class="ski-map-forecast-note" aria-live="polite">Snowfall numbers appear when forecast amounts are available. Neutral pins show resort locations.</p>'+
 '<p id="ski-map-status" class="ski-map-help" role="status">Preparing Michigan map…</p>'+
 '<div class="ski-carousel-heading"><p id="ski-carousel-status" class="small" role="status" aria-live="polite" aria-atomic="true">Resorts will appear here when data loads.</p><div class="ski-carousel-arrows"><button id="ski-carousel-prev" type="button" aria-label="Previous ski resort" aria-controls="ski-resort-carousel" disabled>Previous</button><button id="ski-carousel-next" type="button" aria-label="Next ski resort" aria-controls="ski-resort-carousel" disabled>Next</button></div></div>'+
 '<div id="ski-resort-carousel" class="ski-resort-carousel" role="region" aria-label="Michigan ski resort carousel, scroll horizontally or use previous and next" tabindex="0"><p class="small">Loading resort locations and reports…</p></div>'+
 '<p class="small">Zoom in to separate nearby hills, or select a resort card. Map pins use approximate resort coordinates, not parking entrances. If CARTO is unavailable, the fallback outline offsets overlapping pins slightly. Outline: <a href="https://github.com/PublicaMundi/MappingAPI/blob/master/data/geojson/us-states.json" target="_blank" rel="noopener noreferrer">public US state GeoJSON</a>. If the outline fails, the carousel still works.</p></section>',
 '<noscript><p data-ski-map-noscript>Interactive resort map unavailable without JavaScript. <a href="#ski-operating-reports">See operator links and resort guides</a>.</p></noscript>',
 '<section class="panel ski-operations" id="ski-operating-reports" aria-labelledby="ski-operating-reports-title">'+
 '<h2 id="ski-operating-reports-title">Official lift reports and resort filters</h2>'+
 '<div class="ski-status-controls js-only"><button id="ski-open-filter" type="button" aria-controls="ski-operating-list resort-list" aria-pressed="false" class="ski-filter-chip">Open now</button><button id="ski-plan-filter" type="button" aria-controls="ski-operating-list resort-list" aria-pressed="false" class="ski-filter-chip">Opening plans</button><label class="ski-area-label" for="region">Area <select id="region"><option value="all">All Michigan</option><option value="southern-lower">Southern Lower</option><option value="northern-lower">Northern Lower</option><option value="central-up">Central Upper</option><option value="western-up">Western Upper</option></select></label></div>'+
 operatorPilot()+
 '<p class="small" id="ski-source-coverage">Only operator reports count as opening evidence.</p>'+
 '<p class="ski-filter-result" id="ski-filter-result" role="status" aria-live="polite" aria-atomic="true"></p>'+
 '<div id="ski-operating-list" aria-live="off"><p>Checking published reports. The operator links in the resort directory remain available if reports cannot be retrieved.</p></div>'+
 '<p class="small">Checked time means we fetched the page; it does not mean the resort updated its report. “Open” requires an operator-reported lift count dated within 36 hours; weather and forecasts cannot create an open claim.</p>'+
 '<details class="ski-method"><summary>How to read the lift evidence</summary><p>Michigan ski areas open on different days. Only a resort-published lift count from a report dated within 36 hours confirms operating or closed lifts. An undated count, a forecast or an announced opening target cannot certify current operations. Always check the operator before traveling.</p></details></section>',
 '<section class="panel decision-workspace" id="ski-decision"><p class="eyebrow">01 / Powder Chase + Worth the Drive</p><h2>Find your best ski-day candidate</h2>',
 '<p class="hero-live" id="ski-hero-live" aria-live="polite">Saturday/Sunday forecasts · NWS point data</p>'+'<p class="update" id="updated" aria-live="polite">Loading the latest official signals…</p>',
 '<p>Decide whether to chase forecast snow, take the family, save on tickets or ski close to home. NWS conditions inform the shortlist; official operating status and actual checkout prices remain separate checks.</p>',
 '<div class="controls decision-filters"><label>What matters most?<select id="ski-goal"><option value="powder">Fresh snow / powder potential</option><option value="family">Family &amp; beginner terrain</option><option value="value">Ticket &amp; drive value</option><option value="local">Shortest drive</option></select></label>',
 '<label>Which day?<select id="ski-day"><option value="saturday">Saturday</option><option value="sunday">Sunday</option></select></label>',
 '<label>Leaving from<select id="origin"><option value="detroit">Detroit metro</option><option value="grandRapids">Grand Rapids</option></select></label>',
 '<details class="trip-options"><summary>Trip details (adults, kids, rentals)</summary><div class="controls cost-party"><label>Adults<select id="ski-adults"><option value="1">1</option><option value="2" selected>2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>',
 '<label>Kids age 8 and under<select id="ski-kids"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></label>',
 '<label>Rentals needed<select id="ski-rentals"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></label></div></details></div>',
 '<div id="ski-decision-results" aria-live="polite"><p class="small">Checking NWS snow windows and operating evidence…</p></div>',
 '<div class="trip-tool"><h3>Trip cost: compare two hills</h3><div id="ski-trip-cost"><p>Waiting for live source results…</p></div></div>',
 '<p class="small">Shortlist is an explanatory planning fit, not a guaranteed powder day, lift opening, road safety or ticket checkout price. Unverified price and travel inputs are never silently replaced with estimates.</p></section>',
 openingTable(),
 '<details class="panel s7-ski-readiness" aria-labelledby="s7-ski-title"><summary id="s7-ski-title">Three checks before you buy or drive</summary><div class="s7-ski-steps">',
 '<div><strong>1 · Is the hill operating?</strong><p>The NWS does not report open lifts. Use each <a href="#resort-list">hill’s official mountain report</a>, confirm the report date, then check the date you want to ski.</p></div>',
 '<div><strong>2 · What actually fell?</strong><p><a href="/michigan-snow-totals/" data-track-tool="michigan-snow-totals" data-placement="ski-readiness">Dated NWS reports</a>, <a href="/michigan-snow-depth/">modeled snowpack</a> and resort-reported base depth are different observations. None guarantees groomed terrain.</p></div>',
 '<div><strong>3 · Is the trip practical?</strong><p>Check current tickets and rentals directly with the operator and consult <a href="https://mdotjboss.state.mi.us/MiDrive/map" target="_blank" rel="noopener noreferrer">MDOT MiDrive</a>. A snow forecast is not a lift-opening announcement.</p></div>',
 '</div><p class="small">Want a weekend with a bad-weather backup? <a href="/michigan-winter-weekends/#weekend-desk" data-track-tool="michigan-winter-weekends" data-placement="ski-readiness">Choose a Michigan winter base town</a>, or compare <a href="/michigan-cross-country-skiing/" data-track-tool="xc-planning" data-placement="ski-readiness">Nordic trails and grooming sources</a>.</p></details>',
 '<section class="panel"><p class="eyebrow">02 / Lake-effect watch</p><h2>Where are the lake-effect alerts right now?</h2>',
 '<div id="lake-watch" aria-live="polite"><p class="small">Checking official NWS forecast zones and alert polygons…</p></div>',
 '<p class="note">Lake-effect alerts are an early warning of dangerous travel as well as possible snowfall. A matched alert does not prove that a resort received measurable snow. NWS forecast wind alignment is labeled separately from official warnings. <a href="/lake-effect-snow/">Compare forecast snow and nearby reported snowfall</a> for regional timing, not resort accumulation.</p>',
 '</section>',

 '<details class="panel photo-reference-panel"><summary>Historical photographs of four Michigan hills</summary><p class="small">Dated archival photographs, not current conditions.</p>',
 '<div class="ski-photo-strip">'+['caberfae-peaks','crystal-mountain','boyne-mountain','mt-bohemia'].map(k=>photoFigure(k,'strip')).join('')+'</div></details>',
'<details class="panel ski-advanced-comparison"><summary>Detailed resort rankings and forecast metrics</summary><h2>Complete Michigan hill comparison</h2>',
 '<p class="small">Composite 0–100 score is <strong>provisional</strong>: nearby storm reports (20), NWS weekend snow forecast (25), drive-time value (27), ticket value (14), and base depth if confirmed (14). An active winter warning suspends a resort’s rank instead of increasing its powder score. Saturday and Sunday snow outlooks use separate 4 PM-to-4 PM Michigan local-time intervals. Missing resort data gets no positive points; a high score is not proof of open lifts, good roads or available tickets.</p>',
 '<p class="count" id="count" aria-live="polite" aria-atomic="true">18 destinations · 17 downhill ski areas and one Nordic center</p>',
 '<div id="resort-list" class="ranking" aria-live="off"><p>Requesting NWS conditions…</p></div></details>',
 '<details class="panel ski-directory"><summary>All 18 resort and Nordic destination guides</summary><p>Browse every resort guide and its source links, even if live reports are unavailable.</p><ul>'+links+'</ul></details>',
 '<section class="panel faq"><h2>Michigan ski and lake-effect questions</h2>'+
 HUB_FAQ.map(({q,a})=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')+'</section>'
 ].join('');
 return pageShell({title:'Is there snow on Michigan ski hills today? | NOAA snow depth',description:'Compare NOAA natural snow-depth analysis, nearest NWS observations, hourly forecasts and separate operator base and lift reports for 18 Michigan destinations.',url,h1:'Is there actually snow on the ground at Michigan ski resorts today?',subtitle:'Start with observed snow-depth analysis, then compare the forecast and the resort’s separate operating report.',content:html,visualDiscovery:HUB_VISUAL_DISCOVERY});
}
const dry=process.argv.includes('--check');
function produce(file,content){
 if(dry){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==content)throw Error('Missing or outdated output: '+file);}
 else{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);}
}
produce('public/michigan-ski-hills/index.html',index());
for(const r of RESORTS)produce('public/michigan-ski-hills/'+r.slug+'/index.html',details(r));
// Keep the specialist winter map complete as well as the general page map.
// Preserve existing editorial dates; adding discovery is not a content update.
const urls=[base,...RESORTS.map(r=>base+r.slug+'/')];
for(const sitemap of ['public/sitemap.xml','public/sitemap-winter.xml']){
let xml=fs.readFileSync(sitemap,'utf8');
for(const url of urls){
 const modified=url===base+'nubs-nob/'?liftUpdate:today;
 const loc='<loc>'+url+'</loc>';let found=false;
 xml=xml.replace(/<url>[\s\S]*?<\/url>/g,block=>{
  if(!block.includes(loc))return block;found=true;
  if(/<lastmod>[^<]*<\/lastmod>/.test(block))return block.replace(/<lastmod>[^<]*<\/lastmod>/,'<lastmod>'+modified+'</lastmod>');
  return block.replace(loc,loc+'<lastmod>'+modified+'</lastmod>');
 });
 if(!found)xml=xml.replace('</urlset>','  <url><loc>'+url+'</loc><lastmod>'+modified+'</lastmod><changefreq>daily</changefreq><priority>'+ (url===base?'0.8':'0.6')+'</priority></url>\n</urlset>');
}
if(dry){if(fs.readFileSync(sitemap,'utf8')!==xml)throw Error('Sitemap out of date');}
else fs.writeFileSync(sitemap,xml);
}
console.log('Michigan ski: '+urls.length+' pages, canonical and sitemap entries '+(dry?'verified':'generated'));
