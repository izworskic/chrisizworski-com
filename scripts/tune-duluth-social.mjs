import fs from 'node:fs';

const PAGE = 'public/duluth-canal-park/index.html';
const CANONICAL = 'https://chrisizworski.com/duluth-canal-park/';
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

function escapeRe(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function setProperty(html, property, content) {
  const tag = `<meta property="${property}" content="${escapeAttr(content)}">`;
  const re = new RegExp(`<meta\\s+property=["']${escapeRe(property)}["'][^>]*>`, 'i');
  if (re.test(html)) return html.replace(re, tag);
  return html.replace('</head>', `${tag}\n</head>`);
}

function setName(html, name, content) {
  const tag = `<meta name="${name}" content="${escapeAttr(content)}">`;
  const re = new RegExp(`<meta\\s+name=["']${escapeRe(name)}["'][^>]*>`, 'i');
  if (re.test(html)) return html.replace(re, tag);
  return html.replace('</head>', `${tag}\n</head>`);
}

let html = fs.readFileSync(PAGE, 'utf8');

html = setProperty(html, 'og:site_name', 'Chris Izworski');
html = setProperty(html, 'og:title', SOCIAL_TITLE);
html = setProperty(html, 'og:description', SOCIAL_DESCRIPTION);
html = setProperty(html, 'og:type', 'website');
html = setProperty(html, 'og:url', CANONICAL);
html = setProperty(html, 'og:image', SOCIAL_IMAGE);
html = setProperty(html, 'og:image:secure_url', SOCIAL_IMAGE);
html = setProperty(html, 'og:image:type', 'image/jpeg');
html = setProperty(html, 'og:image:width', '1200');
html = setProperty(html, 'og:image:height', '630');
html = setProperty(html, 'og:image:alt', SOCIAL_ALT);

html = setName(html, 'robots', 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1');
html = setName(html, 'twitter:card', 'summary_large_image');
html = setName(html, 'twitter:title', SOCIAL_TITLE);
html = setName(html, 'twitter:description', SOCIAL_DESCRIPTION);
html = setName(html, 'twitter:image', SOCIAL_IMAGE);
html = setName(html, 'twitter:image:alt', SOCIAL_ALT);

const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!jsonLdMatch) throw new Error('Duluth social tuning: JSON-LD graph not found');
const jsonLd = JSON.parse(jsonLdMatch[1]);
const graph = jsonLd['@graph'];
if (!Array.isArray(graph)) throw new Error('Duluth social tuning: JSON-LD @graph missing');

const app = graph.find((node) => node?.['@type'] === 'WebApplication' && node?.['@id'] === `${CANONICAL}#app`);
const page = graph.find((node) => node?.['@type'] === 'WebPage' && node?.['@id'] === CANONICAL);
if (!app || !page) throw new Error('Duluth social tuning: required WebApplication/WebPage nodes missing');

let image = graph.find((node) => node?.['@type'] === 'ImageObject' && node?.['@id'] === SOCIAL_IMAGE_ID);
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
page.primaryImageOfPage = { '@id': SOCIAL_IMAGE_ID };
page.image = { '@id': SOCIAL_IMAGE_ID };
// Social-card metadata is not a content revision. Keep the reviewed source date.
if (!/^\d{4}-\d{2}-\d{2}$/.test(String(page.dateModified || ''))) throw new Error('Duluth social tuning: missing valid source dateModified');

const updatedJsonLd = `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
html = html.replace(jsonLdMatch[0], updatedJsonLd);

const required = [
  ['Open Graph site name', '<meta property="og:site_name" content="Chris Izworski">'],
  ['Open Graph first-party image', `<meta property="og:image" content="${SOCIAL_IMAGE}">`],
  ['Open Graph secure image', `<meta property="og:image:secure_url" content="${SOCIAL_IMAGE}">`],
  ['Open Graph JPEG type', '<meta property="og:image:type" content="image/jpeg">'],
  ['Open Graph dimensions', '<meta property="og:image:width" content="1200">'],
  ['Open Graph height', '<meta property="og:image:height" content="630">'],
  ['Open Graph alt', `<meta property="og:image:alt" content="${escapeAttr(SOCIAL_ALT)}">`],
  ['Large image preview directive', '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">'],
  ['Twitter title', `<meta name="twitter:title" content="${escapeAttr(SOCIAL_TITLE)}">`],
  ['Twitter description', `<meta name="twitter:description" content="${escapeAttr(SOCIAL_DESCRIPTION)}">`],
  ['Twitter image', `<meta name="twitter:image" content="${SOCIAL_IMAGE}">`],
  ['Twitter alt', `<meta name="twitter:image:alt" content="${escapeAttr(SOCIAL_ALT)}">`]
];
for (const [label, needle] of required) {
  if (!html.includes(needle)) throw new Error(`Duluth social tuning verification failed: ${label}`);
}

const verifyLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
const verifyLd = JSON.parse(verifyLdMatch[1]);
const verifyGraph = verifyLd['@graph'];
const verifyImage = verifyGraph.find((node) => node?.['@id'] === SOCIAL_IMAGE_ID);
const verifyApp = verifyGraph.find((node) => node?.['@id'] === `${CANONICAL}#app`);
const verifyPage = verifyGraph.find((node) => node?.['@id'] === CANONICAL);
if (!verifyImage || verifyImage.url !== DISCOVER_IMAGE || verifyImage.contentUrl !== DISCOVER_IMAGE || verifyImage.encodingFormat !== 'image/jpeg' || verifyImage.width !== 1200 || verifyImage.height !== 675) throw new Error('Duluth social tuning verification failed: Discover ImageObject');
if (verifyImage.creator !== IMAGE_CREATOR || verifyImage.creditText !== IMAGE_CREDIT || verifyImage.license !== IMAGE_LICENSE || verifyImage.acquireLicensePage !== IMAGE_SOURCE_PAGE || verifyImage.isBasedOn !== IMAGE_SOURCE_URL) throw new Error('Duluth social tuning verification failed: image rights attribution');
if (!/does not show current conditions or live vessel positions/i.test(verifyImage.caption || '')) throw new Error('Duluth social tuning verification failed: archival disclosure');
if (verifyApp?.image?.['@id'] !== SOCIAL_IMAGE_ID) throw new Error('Duluth social tuning verification failed: WebApplication image');
if (verifyPage?.primaryImageOfPage?.['@id'] !== SOCIAL_IMAGE_ID) throw new Error('Duluth social tuning verification failed: WebPage primary image');

fs.writeFileSync(PAGE, html);
console.log('Duluth Open Graph, X card and image schema metadata synced.');
