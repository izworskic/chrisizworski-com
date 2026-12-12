import fs from 'node:fs';

const PAGE = 'public/duluth-canal-park/index.html';
const CLIENT = 'public/assets/duluth-canal.js';
const TRACKER = 'public/great-lakes-freighter-tracking/index.html';
const SITEMAP = 'public/sitemap.xml';
const CANONICAL = 'https://chrisizworski.com/duluth-canal-park/';
const TITLE = 'Duluth Ship Schedule Today & Canal Cam | Chris Izworski';
const DESCRIPTION = 'Duluth ship schedule today: the next likely ship at the Aerial Lift Bridge, published arrivals and departures, and the Canal Cam live in one place.';
const SOCIAL_IMAGE = 'https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-social.jpg';
const DISCOVER_IMAGE = 'https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-discover.jpg';
const SOCIAL_IMAGE_ID = `${CANONICAL}#primaryimage`;
const SOCIAL_TITLE = 'Duluth Ship Schedule Today, Live Cams & Map';
const SOCIAL_DESCRIPTION = 'See which Duluth ship is coming next with live AIS, Aerial Lift Bridge passage windows, live cams, map and Canal Park viewing spots.';
const SOCIAL_ALT = 'Archival photograph of the lake freighter Edgar B. Speer passing beneath Duluth\'s Aerial Lift Bridge at the Duluth-Superior Harbor. Capture date unknown; not current conditions or live vessel positions.';
const IMAGE_CAPTION = 'Edgar B. Speer passing beneath Duluth\'s Aerial Lift Bridge at the Duluth-Superior Harbor. Archival photograph; capture date unknown. It does not show current conditions or live vessel positions.';
const IMAGE_DESCRIPTION = 'Archival photograph of the lake freighter Edgar B. Speer passing beneath Duluth\'s Aerial Lift Bridge at the Duluth-Superior Harbor. Capture date unknown; this is not a current harbor condition or live vessel position.';
const IMAGE_CREATOR = 'U.S. Army Corps of Engineers (photographer unknown)';
const IMAGE_CREDIT = 'U.S. EPA Great Lakes National Program Office (GLNPO) image collection; source credits the U.S. Army Corps of Engineers, photographer unknown. Public domain.';
const IMAGE_LICENSE = 'https://www.law.cornell.edu/uscode/text/17/105';
const IMAGE_SOURCE_PAGE = 'https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg';
const IMAGE_SOURCE_URL = 'https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg';
const IMAGE_COPYRIGHT = 'Public domain; credit the U.S. EPA Great Lakes National Program Office image collection.';

function replaceOnce(source, before, after, label) {
  if (source.includes(after)) return source;
  if (!source.includes(before)) throw new Error(`Duluth discovery patch: missing ${label}`);
  return source.replace(before, after);
}

function textLength(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(?:x27|39);/gi, "'")
    .length;
}

let html = fs.readFileSync(PAGE, 'utf8');

html = replaceOnce(
  html,
  '<title>Duluth Ship Schedule & Live Canal Park Map | Chris Izworski</title>',
  `<title>${TITLE}</title>`,
  'title'
);
html = replaceOnce(
  html,
  '<meta name="description" content="See the next supported ship watch at Duluth Canal Park with live AIS, anticipated passage windows, a vessel map, webcam links and Aerial Lift Bridge guidance.">',
  `<meta name="description" content="${DESCRIPTION}">`,
  'meta description'
);
if (!/<meta\s+name=["']robots["']/i.test(html)) {
  html = html.replace(
    `<meta name="description" content="${DESCRIPTION}">`,
    `<meta name="description" content="${DESCRIPTION}">\n<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">`
  );
}
html = replaceOnce(
  html,
  '<meta property="og:title" content="Duluth Ship Schedule & Live Canal Park Map">',
  '<meta property="og:title" content="Duluth Ship Schedule Today, Live Cams & Map">',
  'Open Graph title'
);
html = replaceOnce(
  html,
  '<meta property="og:description" content="Track the next supported Duluth ship watch with live AIS, mapped cameras, passage windows and Canal Park viewing spots.">',
  '<meta property="og:description" content="See which Duluth ship is coming next with live AIS, Aerial Lift Bridge passage windows, live cams, map and Canal Park viewing spots.">',
  'Open Graph description'
);
const oldSocialMeta = [
  '<meta property="og:type" content="website">',
  '<meta property="og:url" content="https://chrisizworski.com/duluth-canal-park/">',
  '<meta property="og:image" content="https://commons.wikimedia.org/wiki/Special:Redirect/file/Duluth%20Ship%20Canal-Lighthouse-1000%20footer.jpg">',
  "<meta property=\"og:image:alt\" content=\"A 1,000-foot Great Lakes freighter passing under Duluth's Aerial Lift Bridge\">",
  '<meta name="twitter:card" content="summary_large_image">'
].join('\n');
const newSocialMeta = [
  '<meta property="og:type" content="website">',
  '<meta property="og:url" content="' + CANONICAL + '">',
  '<meta property="og:site_name" content="Chris Izworski">',
  '<meta property="og:image" content="' + SOCIAL_IMAGE + '">',
  '<meta property="og:image:secure_url" content="' + SOCIAL_IMAGE + '">',
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta property="og:image:alt" content="' + SOCIAL_ALT + '">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="' + SOCIAL_TITLE + '">',
  '<meta name="twitter:description" content="' + SOCIAL_DESCRIPTION + '">',
  '<meta name="twitter:image" content="' + SOCIAL_IMAGE + '">',
  '<meta name="twitter:image:alt" content="' + SOCIAL_ALT + '">'
].join('\n');
html = replaceOnce(html, oldSocialMeta, newSocialMeta, 'social card metadata');

const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!jsonLdMatch) throw new Error('Duluth discovery patch: JSON-LD graph not found');
const jsonLd = JSON.parse(jsonLdMatch[1]);
const graph = jsonLd['@graph'];
if (!Array.isArray(graph)) throw new Error('Duluth discovery patch: JSON-LD @graph missing');
const person = graph.find(node => node?.['@type'] === 'Person' && node?.['@id'] === 'https://chrisizworski.com/#person');
const app = graph.find(node => node?.['@type'] === 'WebApplication' && node?.['@id'] === `${CANONICAL}#app`);
const place = graph.find(node => node?.['@type'] === 'TouristAttraction');
const page = graph.find(node => node?.['@type'] === 'WebPage' && node?.['@id'] === CANONICAL);
if (!person || !app || !place || !page) throw new Error('Duluth discovery patch: required JSON-LD nodes missing');
// The source page owns its content review date. A build-time snippet/social refresh
// must never roll it back to an earlier SEO experiment date.
const sourceReviewDate = String(page.dateModified || '');
if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceReviewDate)) throw new Error('Duluth discovery patch: missing valid source dateModified');
app.name = 'Duluth Ship Schedule Today, Live Cams & Map';
app.description = 'Live Duluth ship schedule built from fresh AIS with anticipated Aerial Lift Bridge passage windows, vessel map, Canal Park live cameras and viewing spots.';
app.isAccessibleForFree = true;
app.featureList = [
  'Fresh AIS vessel positions',
  'Anticipated Duluth Ship Canal passage windows',
  'Canal Park live camera network',
  'Mapped ship-watching locations'
];
let image = graph.find(node => node?.['@type'] === 'ImageObject' && node?.['@id'] === SOCIAL_IMAGE_ID);
if (!image) {
  image = { '@type': 'ImageObject', '@id': SOCIAL_IMAGE_ID };
  graph.push(image);
}
Object.assign(image, {
  url: DISCOVER_IMAGE,
  contentUrl: DISCOVER_IMAGE,
  encodingFormat: 'image/jpeg',
  width: 1200,
  height: 675,
  name: 'Duluth Canal Park Discover image',
  caption: IMAGE_CAPTION,
  description: IMAGE_DESCRIPTION,
  creator: IMAGE_CREATOR,
  creditText: IMAGE_CREDIT,
  license: IMAGE_LICENSE,
  acquireLicensePage: IMAGE_SOURCE_PAGE,
  isBasedOn: IMAGE_SOURCE_URL,
  copyrightNotice: IMAGE_COPYRIGHT,
  representativeOfPage: true
});
app.image = { '@id': SOCIAL_IMAGE_ID };
place['@id'] = `${CANONICAL}#place`;
page.name = 'Duluth Ship Schedule Today, Live Cams & Map';
page.description = 'Duluth ship schedule today with live AIS, anticipated Aerial Lift Bridge passage windows, Canal Park live cameras, vessel map and ship-watching locations.';
page.about = { '@id': `${CANONICAL}#place` };
page.primaryImageOfPage = { '@id': SOCIAL_IMAGE_ID };
page.image = { '@id': SOCIAL_IMAGE_ID };
page.dateModified = sourceReviewDate;
const updatedJsonLd = `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
html = html.replace(jsonLdMatch[0], updatedJsonLd);

html = replaceOnce(
  html,
  '<h1>Duluth ship schedule &amp; Canal Park live watch</h1>',
  '<h1>Duluth ship schedule today &amp; Canal Park live cams</h1>',
  'H1'
);
// Interpretive source copy is already query-aligned. Keep it intact in emitted HTML.
const interpretiveLede = '<p class="lede"><strong>Watch a freighter enter Duluth from Lake Superior.</strong> The Aerial Lift Bridge rises above the narrow ship canal while the vessel passes between the piers. For today’s ship schedule, check the next AIS-supported passage below, whether a ship is arriving or departing, then use the published harbor forecast for later traffic.</p>';
if (!html.includes(interpretiveLede)) throw new Error('Duluth discovery patch: missing reviewed interpretive lead');
html = replaceOnce(html, '>Boat watcher monitor</a>', '>Live ship map</a>', 'hero live map action');
html = replaceOnce(html, '>Live cameras</a>', '>Canal Park live cams</a>', 'hero camera action');
html = replaceOnce(html, '>Where to watch</a>', '>Where to watch ships</a>', 'hero viewing action');
if (!html.includes('<div class="watch-kicker">CHECKING THE NEXT SHIP</div>')) throw new Error('Duluth discovery patch: missing watch kicker');
if (!html.includes('<h2>Looking for the next freighter at the bridge…</h2>')) throw new Error('Duluth discovery patch: missing watch loading headline');
if (!html.includes('<p>Recent ship positions and course help us find a likely passage through the Duluth Ship Canal. A planning window appears when the evidence is strong enough; otherwise, check the harbor forecast beside this watch.</p>')) {
  throw new Error('Duluth discovery patch: missing honest loading guidance');
}
html = replaceOnce(html, '<h2 id="map-title">Duluth boat watcher monitor</h2>', '<h2 id="map-title">Duluth ships live map &amp; Canal Park cameras</h2>', 'map H2');
if (!html.includes('<p>Follow a ship from open Lake Superior toward the canal. The map separates likely bridge passages from other recently reported vessels and marks the cameras and public viewing areas. A ship dot alone does not mean it will pass the lift bridge.</p>')) {
  throw new Error('Duluth discovery patch: missing map interpretation');
}
html = replaceOnce(html, '<strong class="monitor-title">2 mapped live cameras</strong>', '<strong class="monitor-title">19 mapped camera feeds</strong>', 'static camera count');
html = replaceOnce(html, '>Cameras</button>', '>Camera network</button>', 'camera network button');
html = replaceOnce(html, '<h2 id="anticipated-title">Anticipated ships</h2>', '<h2 id="anticipated-title">Duluth ship arrivals &amp; departures to watch</h2>', 'anticipated H2');
if (!html.includes('<p class="section-intro">These are the ships worth watching for a possible canal passage, based on recent positions, course and route evidence.')) {
  throw new Error('Duluth discovery patch: missing supported-ship explanation');
}
html = replaceOnce(html, '<h2 id="where-title">Where to watch at Canal Park</h2>', '<h2 id="where-title">Where to watch ships at Duluth Canal Park</h2>', 'where-to-watch H2');
html = replaceOnce(html, '<h2 id="how-title">How the anticipated-ship feature works</h2>', '<h2 id="how-title">How this live Duluth ship schedule works</h2>', 'how H2');
html = replaceOnce(html, '<h2 id="visitor-title">Visitor details that matter</h2>', '<h2 id="visitor-title">Plan a Canal Park ship-watching visit</h2>', 'visitor H2');
html = replaceOnce(html, '<h2 id="faq-title">Duluth ship-watching questions</h2>', '<h2 id="faq-title">Duluth ship schedule &amp; Canal Park questions</h2>', 'FAQ H2');
html = replaceOnce(
  html,
  '<div class="source-item"><strong>Duluth Harbor Cam</strong><span>Canal Cam at the Maritime Visitor Center, mapped directly into the monitor above.</span>',
  '<div class="source-item"><strong>Duluth Harbor Cam</strong><span>Mapped camera network spanning Canal Park, the Twin Ports and the North Shore, with the primary Canal Cam beside the live ship monitor.</span>',
  'Duluth Harbor Cam source copy'
);
fs.writeFileSync(PAGE, html);

let client = fs.readFileSync(CLIENT, 'utf8');
if (!client.includes("el('div', 'LOOKING FOR A CANAL PASSAGE', 'watch-kicker')")) throw new Error('Duluth discovery patch: missing no-candidate guidance');
if (!client.includes("el('h2', 'No approaching ship confirmed for this watch yet.')")) throw new Error('Duluth discovery patch: missing honest no-candidate headline');
client = replaceOnce(client, "el('span', 'Plan around', 'arrival-label')", "el('span', 'Passage window', 'arrival-label')", 'passage window label');
client = replaceOnce(client, "button('Locate this ship', 'button compact'", "button('Track ship on live map', 'button compact'", 'primary map CTA');
client = replaceOnce(client, "button('Open live camera', 'button secondary compact'", "button('Open Canal Park live cam', 'button secondary compact'", 'primary camera CTA');
if (!client.includes("el('div', 'NEXT SHIP WORTH WATCHING', 'watch-kicker')")) throw new Error('Duluth discovery patch: missing current watch label');
if (!client.includes("empty.append(el('strong', 'No likely canal passage to list right now.')")) throw new Error('Duluth discovery patch: missing no-ship explanation');
client = replaceOnce(client, "selected ? 'NEXT WATCH' : c.direction === 'departure' ? 'Departure candidate' : 'Arrival candidate'", "selected ? 'NEXT DULUTH SHIP' : c.direction === 'departure' ? 'Duluth departure' : 'Duluth arrival'", 'candidate labels');
client = replaceOnce(client, "next.replaceChildren(el('div', 'NEXT WATCH', 'monitor-kicker'))", "next.replaceChildren(el('div', 'NEXT DULUTH SHIP', 'monitor-kicker'))", 'monitor next label');
client = replaceOnce(client, "el('strong', '2 mapped live cameras', 'monitor-title')", "el('strong', '2 primary live video views', 'monitor-title')", 'primary video copy');
client = replaceOnce(client, "el('div', 'IN PERSON', 'monitor-kicker')", "el('div', 'CANAL PARK', 'monitor-kicker')", 'in-person label');
fs.writeFileSync(CLIENT, client);

let tracker = fs.readFileSync(TRACKER, 'utf8');
tracker = replaceOnce(
  tracker,
  '<p>The harbor and lift bridge approach make vessel arrivals visible and easy to pair with a dedicated passage list.</p><button class="corridor-jump" type="button" data-freighter-view="duluth">Show Duluth traffic</button>',
  '<p>The harbor and lift bridge approach make vessel arrivals visible and easy to pair with a dedicated passage list. For Canal Park, use the <a href="/duluth-canal-park/">Duluth ship schedule, live cams and next-watch monitor</a>.</p><button class="corridor-jump" type="button" data-freighter-view="duluth">Show Duluth traffic</button>',
  'Great Lakes tracker contextual link'
);
fs.writeFileSync(TRACKER, tracker);

let sitemap = fs.readFileSync(SITEMAP, 'utf8');
const escapedCanonical = CANONICAL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const existing = new RegExp(`\\s*<url>\\s*<loc>${escapedCanonical}<\\/loc>[\\s\\S]*?<\\/url>\\s*`, 'g');
sitemap = sitemap.replace(existing, '\n');
const sitemapEntry = `  <url>\n    <loc>${CANONICAL}</loc>\n    <lastmod>${sourceReviewDate}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.9</priority>\n  </url>\n`;
if (!sitemap.includes('</urlset>')) throw new Error('Duluth discovery patch: sitemap missing </urlset>');
sitemap = sitemap.replace('</urlset>', `${sitemapEntry}</urlset>`);
fs.writeFileSync(SITEMAP, sitemap);

// Build-time verification: fail deployment if the treatment, entity graph or discovery links drift.
const finalHtml = fs.readFileSync(PAGE, 'utf8');
const finalClient = fs.readFileSync(CLIENT, 'utf8');
const finalTracker = fs.readFileSync(TRACKER, 'utf8');
const finalSitemap = fs.readFileSync(SITEMAP, 'utf8');
const checks = [
  ['query-first title', finalHtml.includes(`<title>${TITLE}</title>`)],
  ['title length', textLength(TITLE) <= 60],
  ['meta description', finalHtml.includes(`<meta name="description" content="${DESCRIPTION}">`)],
  ['meta length', textLength(DESCRIPTION) <= 158],
  ['canonical', finalHtml.includes(`<link rel="canonical" href="${CANONICAL}">`)],
  ['indexable robots', /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">/.test(finalHtml)],
  ['Open Graph site name', finalHtml.includes('<meta property="og:site_name" content="Chris Izworski">')],
  ['first-party social image', finalHtml.includes(`<meta property="og:image" content="${SOCIAL_IMAGE}">`)],
  ['social image dimensions', finalHtml.includes('<meta property="og:image:secure_url" content="' + SOCIAL_IMAGE + '">') && finalHtml.includes('<meta property="og:image:type" content="image/jpeg">') && finalHtml.includes('<meta property="og:image:width" content="1200">') && finalHtml.includes('<meta property="og:image:height" content="630">')],
  ['explicit X card title', finalHtml.includes(`<meta name="twitter:title" content="${SOCIAL_TITLE}">`)],
  ['explicit X card description', finalHtml.includes(`<meta name="twitter:description" content="${SOCIAL_DESCRIPTION}">`)],
  ['explicit X card image', finalHtml.includes(`<meta name="twitter:image" content="${SOCIAL_IMAGE}">`)],
  ['explicit X card alt', finalHtml.includes(`<meta name="twitter:image:alt" content="${SOCIAL_ALT}">`)],
  ['query-aligned H1', finalHtml.includes('<h1>Duluth ship schedule today &amp; Canal Park live cams</h1>')],
  ['crawlable direct answer', finalHtml.includes('Watch a freighter enter Duluth from Lake Superior.')],
  ['Aerial Lift Bridge intent', finalHtml.includes('Aerial Lift Bridge') && finalHtml.includes('passage window')],
  ['camera intent', finalHtml.includes('Canal Park live cams')],
  ['dynamic next-ship language', finalClient.includes('NEXT SHIP WORTH WATCHING')],
  ['contextual inbound link', finalTracker.includes('href="/duluth-canal-park/"')],
  ['sitemap exactly once', (finalSitemap.match(new RegExp(escapedCanonical, 'g')) || []).length === 1],
  ['no tracking junk', !/utm_source=chatgpt\.com/i.test(finalHtml + finalClient + finalTracker)]
];
for (const [label, pass] of checks) {
  if (!pass) throw new Error(`Duluth discovery verification failed: ${label}`);
}
const verifyLdMatch = finalHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
const verifyLd = JSON.parse(verifyLdMatch[1]);
const verifyGraph = verifyLd['@graph'];
const verifyPerson = verifyGraph.find(node => node?.['@type'] === 'Person');
const verifyPage = verifyGraph.find(node => node?.['@type'] === 'WebPage' && node?.['@id'] === CANONICAL);
const verifyApp = verifyGraph.find(node => node?.['@type'] === 'WebApplication' && node?.['@id'] === `${CANONICAL}#app`);
const verifyImage = verifyGraph.find(node => node?.['@type'] === 'ImageObject' && node?.['@id'] === SOCIAL_IMAGE_ID);
if (verifyPerson?.['@id'] !== 'https://chrisizworski.com/#person') throw new Error('Duluth discovery verification failed: canonical Person entity');
if (verifyPage?.author?.['@id'] !== 'https://chrisizworski.com/#person') throw new Error('Duluth discovery verification failed: WebPage author entity');
if (verifyApp?.name !== 'Duluth Ship Schedule Today, Live Cams & Map') throw new Error('Duluth discovery verification failed: WebApplication name');
if (verifyImage?.url !== DISCOVER_IMAGE || verifyImage?.contentUrl !== DISCOVER_IMAGE || verifyImage?.encodingFormat !== 'image/jpeg' || verifyImage?.width !== 1200 || verifyImage?.height !== 675) throw new Error('Duluth discovery verification failed: Discover ImageObject');
if (verifyImage?.creator !== IMAGE_CREATOR || verifyImage?.creditText !== IMAGE_CREDIT || verifyImage?.license !== IMAGE_LICENSE || verifyImage?.acquireLicensePage !== IMAGE_SOURCE_PAGE || verifyImage?.isBasedOn !== IMAGE_SOURCE_URL) throw new Error('Duluth discovery verification failed: image rights attribution');
if (!/does not show current conditions or live vessel positions/i.test(verifyImage?.caption || '')) throw new Error('Duluth discovery verification failed: archival disclosure');
if (!finalHtml.includes('Built by <a href="/chris-izworski/">Chris Izworski</a>')) throw new Error('Duluth discovery verification failed: visible Chris attribution');
if (!finalHtml.includes('It does not show current conditions or live vessel positions')) throw new Error('Duluth discovery verification failed: visible archival disclosure');
if (!finalHtml.includes('/assets/visual-discovery/duluth-canal-park-source.webp')) throw new Error('Duluth discovery verification failed: visible working-master image');
if (verifyApp?.image?.['@id'] !== SOCIAL_IMAGE_ID) throw new Error('Duluth discovery verification failed: WebApplication image');
if (verifyPage?.primaryImageOfPage?.['@id'] !== SOCIAL_IMAGE_ID) throw new Error('Duluth discovery verification failed: WebPage primary image');
if (verifyPage?.dateModified !== sourceReviewDate) throw new Error('Duluth discovery verification failed: source dateModified was overwritten');
if (!finalSitemap.includes('<loc>' + CANONICAL + '</loc>\n    <lastmod>' + sourceReviewDate + '</lastmod>')) throw new Error('Duluth discovery verification failed: sitemap lastmod differs from source date');

console.log(`Duluth discovery treatment verified: ${TITLE} (${textLength(TITLE)} chars); meta ${textLength(DESCRIPTION)} chars; social card + X metadata + image schema verified; sitemap + inbound link present.`);
