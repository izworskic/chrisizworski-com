const LEGACY_NIAGARA = '/national-tools/waterfalls/niagara-falls-live';
const DUPLICATE_RAINBOW_PLANNER = '/national-tools/niagara-falls-rainbow-planner';
const LIVE_RAINBOW_PREDICTOR = '/national-tools/niagara-rainbow/';
const GRAND_COULEE_PATH = '/national-tools/grand-coulee';
const GRAND_COULEE_UPSTREAM = 'https://grand-coulee-live.vercel.app';
const PLATTE_CRANE_PATH = '/national-tools/platte-crane-live';
const PLATTE_CRANE_UPSTREAM = 'https://platte-crane-migration-nebraska.vercel.app';
const FORT_MADISON_PATH = '/national-tools/fort-madison-live';
const FORT_MADISON_UPSTREAM = 'https://fort-madison-live.vercel.app';
const PRIMARY_SITE_URL = 'https://chrisizworski.com';
const PICTURED_ROCKS_HOST = 'picturedrocks.chrisizworski.com';
const NYC_CROSSING_ALIASES = new Set(['/nyc-crossing', '/nyc-crossing/', '/nyc-crossing/index.html']);
const MACKINAC_TOLL_CANONICAL_PATH = '/mackinac-bridge-tolls/';
const MACKINAC_TOLL_DUPLICATE_PATHS = new Set(['/mackinac-bridge-tolls', '/mackinac-bridge-tolls/', '/mackinac-bridge-tolls/index.html']);
const MICHIGAN_WHITE_CHRISTMAS_CANONICAL_PATH = '/white-christmas-michigan/';
const MICHIGAN_WHITE_CHRISTMAS_DUPLICATE_PATHS = new Set(['/white-christmas-michigan', '/white-christmas-michigan/', '/white-christmas-michigan/index.html']);
const WINTER_PILOT_CANONICAL_BY_ALIAS = new Map([
  ['/snowmobile/regions/keweenaw-copper-country.html', '/snowmobile/regions/keweenaw-copper-country.html'],
  ['/michigan-ski-hills', '/michigan-ski-hills/'],
  ['/michigan-ski-hills/', '/michigan-ski-hills/'],
  ['/michigan-ski-hills/index.html', '/michigan-ski-hills/'],
  ['/michigan-winter-weekends', '/michigan-winter-weekends/'],
  ['/michigan-winter-weekends/', '/michigan-winter-weekends/'],
  ['/michigan-winter-weekends/index.html', '/michigan-winter-weekends/'],
]);
const PICTURED_ROCKS_SOURCE = '/labs/pictured-rocks-planner/';
const PICTURED_ROCKS_SITE_URL = 'https://picturedrocks.chrisizworski.com/';
const PICTURED_ROCKS_SITE_NAME = 'Pictured Rocks Trip Planner';
const PICTURED_ROCKS_AUTHOR_URL = 'https://chrisizworski.com/chris-izworski/';
const PICTURED_ROCKS_INDEXABLE_ROBOTS = '<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1">';
const PICTURED_ROCKS_TITLE = 'Pictured Rocks Trip Planner 2027: Map, Itinerary & Weather | Chris Izworski';
const PICTURED_ROCKS_DESCRIPTION = 'Plan a day or two at Pictured Rocks National Lakeshore with an interactive map, weather, access and boat vs. hike options. By Chris Izworski.';
const PICTURED_ROCKS_H1 = 'Pictured Rocks National Lakeshore Trip Planner';
const PICTURED_ROCKS_SOCIAL_IMAGE = 'https://www.nps.gov/common/uploads/structured_data/683601AF-F157-7262-38F31A30A2EA6224.jpg?maxHeight=800&maxWidth=1200&quality=90';
// Only these reviewed main-site documents move off the planner. Never infer
// destinations from arbitrary paths, files or new sitemap entries at runtime.
const PICTURED_ROCKS_PROFILE_ALIASES = new Map<string, string>();
for (const canonical of [
  '/case-studies/',
  '/chris-izworski-911/',
  '/chris-izworski-ai-911/',
  '/chris-izworski-apco/',
  '/chris-izworski-author/',
  '/chris-izworski-bay-city/',
  '/chris-izworski-biography/',
  '/chris-izworski-bridge-michigan/',
  '/chris-izworski-emergency-management/',
  '/chris-izworski-freighter-view-farms/',
  '/chris-izworski-gpt-trainer-case-study/',
  '/chris-izworski-michigan-911-committee/',
  '/chris-izworski-mlive/',
  '/chris-izworski-nena-the-call/',
  '/chris-izworski-news-coverage/',
  '/chris-izworski-photos/',
  '/chris-izworski-prepared911/',
  '/chris-izworski-public-records/',
  '/chris-izworski-publications/',
  '/chris-izworski-save-our-shoreline/',
  '/chris-izworski-trout-fishing/',
  '/chris-izworski-trout-rivers/',
  '/chris-izworski-wcmu-public-radio/',
  '/chris-izworski-wnem-tv5/',
  '/chris-izworski-wsgw/',
  '/citations/',
  '/great-lakes-birding/',
  '/great-lakes-gazette/',
  '/media/',
  '/michigan-trout-streams/',
  '/outdoor-photo-journal/',
  '/press/',
  '/projects/',
  '/speaking/',
  '/timeline/',
]) {
  PICTURED_ROCKS_PROFILE_ALIASES.set(canonical, canonical);
  PICTURED_ROCKS_PROFILE_ALIASES.set(canonical.slice(0, -1), canonical);
  PICTURED_ROCKS_PROFILE_ALIASES.set(canonical + 'index.html', canonical);
}
const PICTURED_ROCKS_MAIN_SITE_PREFIXES = [
  '/upper-peninsula-waterfalls',
  '/northern-lights-michigan',
  '/soo-locks',
  '/st-lawrence-seaway',
  '/eisenhower-lock',
  '/fall-color',
  '/mackinac-bridge-live',
  '/great-lakes-beaches',
  '/great-lakes-freighter-tracking',
  '/michigan-ice',
  '/great-lakes-buoys',
  '/saginaw-bay-ecology',
  '/tools',
  '/great-lakes',
  '/up-north-michigan',
  '/michigan-border-wait-times',
  '/michigan-snow-totals',
  '/national-tools',
  '/niagara-border-crossing',
  '/peace-bridge-wait-times',
  '/rainbow-bridge-wait-times',
  '/lewiston-queenston-bridge-wait-times',
  '/whirlpool-rapids-bridge-crossing',
  '/about',
  '/chris-izworski',
  '/chris-izworski-source-guide',
  '/lake-superior-circle-tour',
  '/manistee-river-map',
  '/petoskey-wine',
  '/chris-izworski-works',
];
const PICTURED_ROCKS_SEARCH_SCHEMA = `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': 'https://picturedrocks.chrisizworski.com/#website',
      url: PICTURED_ROCKS_SITE_URL,
      name: PICTURED_ROCKS_SITE_NAME,
      alternateName: ['Pictured Rocks Planner', 'picturedrocks.chrisizworski.com'],
      inLanguage: 'en-US',
      publisher: { '@id': 'https://chrisizworski.com/#person' },
    },
    {
      '@type': 'Person',
      '@id': 'https://chrisizworski.com/#person',
      name: 'Chris Izworski',
      url: 'https://chrisizworski.com/',
    },
    {
      '@type': 'WebPage',
      '@id': 'https://picturedrocks.chrisizworski.com/#webpage',
      url: PICTURED_ROCKS_SITE_URL,
      name: PICTURED_ROCKS_TITLE,
      description: PICTURED_ROCKS_DESCRIPTION,
      keywords: 'Pictured Rocks trip planner, Pictured Rocks map, Pictured Rocks itinerary, Pictured Rocks weather, Pictured Rocks hiking, Pictured Rocks boat cruise',
      inLanguage: 'en-US',
      dateModified: '2026-12-19',
      isPartOf: { '@id': 'https://picturedrocks.chrisizworski.com/#website' },
      author: { '@id': 'https://chrisizworski.com/#person' },
      mainEntity: { '@id': 'https://picturedrocks.chrisizworski.com/#app' },
      about: { '@id': 'https://picturedrocks.chrisizworski.com/#destination' },
      breadcrumb: { '@id': 'https://picturedrocks.chrisizworski.com/#breadcrumb' },
      primaryImageOfPage: { '@id': 'https://picturedrocks.chrisizworski.com/#primaryimage' },
    },
    {
      '@type': 'ImageObject',
      '@id': 'https://picturedrocks.chrisizworski.com/#primaryimage',
      url: PICTURED_ROCKS_SOCIAL_IMAGE,
      contentUrl: PICTURED_ROCKS_SOCIAL_IMAGE,
      width: 1200, height: 676, encodingFormat: 'image/jpeg',
      caption: 'Colored sandstone cliffs rising from Lake Superior at Pictured Rocks National Lakeshore',
    },
    {
      '@type': 'TouristDestination',
      '@id': 'https://picturedrocks.chrisizworski.com/#destination',
      name: 'Pictured Rocks National Lakeshore',
      description: 'National lakeshore on Lake Superior near Munising and Grand Marais, Michigan, known for sandstone cliffs, beaches, waterfalls, dunes, hiking, boat cruises and guided kayaking.',
      url: 'https://www.nps.gov/piro/',
      sameAs: 'https://www.nps.gov/piro/',
      address: { '@type': 'PostalAddress', addressRegion: 'MI', addressCountry: 'US' },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': 'https://picturedrocks.chrisizworski.com/#breadcrumb',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Chris Izworski', item: 'https://chrisizworski.com/' },
        { '@type': 'ListItem', position: 2, name: PICTURED_ROCKS_SITE_NAME, item: PICTURED_ROCKS_SITE_URL },
      ],
    },
    {
      '@type': 'ItemList',
      '@id': 'https://picturedrocks.chrisizworski.com/#trip-modes',
      name: 'Ways to experience Pictured Rocks',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Boat cruise' },
        { '@type': 'ListItem', position: 2, name: 'Guided kayak' },
        { '@type': 'ListItem', position: 3, name: 'Chapel Loop hike' },
        { '@type': 'ListItem', position: 4, name: 'Drive and short walks' },
      ],
    },
  ],
})}</script>`;
const PICTURED_ROCKS_HEAD_META = `<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="author" href="${PICTURED_ROCKS_AUTHOR_URL}">
<meta name="author" content="Chris Izworski">
<meta name="creator" content="Chris Izworski">
<meta name="application-name" content="${PICTURED_ROCKS_SITE_NAME}">
<meta name="apple-mobile-web-app-title" content="${PICTURED_ROCKS_SITE_NAME}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_US">
<meta property="og:site_name" content="${PICTURED_ROCKS_SITE_NAME} | Chris Izworski">
<meta property="og:title" content="${PICTURED_ROCKS_TITLE}">
<meta property="og:description" content="${PICTURED_ROCKS_DESCRIPTION}">
<meta property="og:url" content="${PICTURED_ROCKS_SITE_URL}">
<meta property="og:image" content="${PICTURED_ROCKS_SOCIAL_IMAGE}">
<meta property="og:image:secure_url" content="${PICTURED_ROCKS_SOCIAL_IMAGE}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="676">
<meta property="og:image:alt" content="Colored sandstone cliffs rising from Lake Superior at Pictured Rocks National Lakeshore">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${PICTURED_ROCKS_TITLE}">
<meta name="twitter:description" content="${PICTURED_ROCKS_DESCRIPTION}">
<meta name="twitter:image" content="https://chrisizworski.com/assets/x-cards/pictured-rocks-trip-planner-2027-map-itinerar-03e6def1-chris-izworski.jpg">
<meta name="twitter:image:alt" content="Pictured Rocks Trip Planner 2027: Map, Itinerary &amp; Weather. Page by Chris Izworski.">
${PICTURED_ROCKS_SEARCH_SCHEMA}
<style data-pictured-rocks-ssr>.trip-shapes .trip-thumb{height:118px;overflow:hidden;background:#dce8e7}.trip-shapes .trip-thumb img{width:100%;height:100%;object-fit:cover;display:block}</style>`;
const NETWORK_ADS_TAG = '<script defer src="https://chrisizworski.com/assets/network-ads-v1.js"></script>';

const PICTURED_ROCKS_TRIP_THUMBNAILS = [
  {
    marker: '<article class="trip-card"><div class="trip-icon">Water</div><h3>Boat cruise</h3>',
    image: PICTURED_ROCKS_SOCIAL_IMAGE,
    alt: 'Colored Pictured Rocks cliff wall viewed from Lake Superior',
  },
  {
    marker: '<article class="trip-card"><div class="trip-icon">Water</div><h3>Guided kayak</h3>',
    image: PICTURED_ROCKS_SOCIAL_IMAGE,
    alt: 'Pictured Rocks sandstone cliffs along Lake Superior',
  },
  {
    marker: '<article class="trip-card"><div class="trip-icon">Trail</div><h3>Chapel hike</h3>',
    image: 'https://www.nps.gov/common/uploads/cropped_image/primary/2249F255-F3BC-3045-85A6A29CC359ECF5.jpg?mode=crop&quality=90&width=1600',
    alt: 'Chapel Rock at Pictured Rocks National Lakeshore',
  },
  {
    marker: '<article class="trip-card"><div class="trip-icon">Road</div><h3>Drive + short walks</h3>',
    image: 'https://www.nps.gov/common/uploads/structured_data/6714EE96-A13B-894C-6B03888F3D6641DD.jpg?maxHeight=800&maxWidth=1200&quality=90',
    alt: 'Miners Castle above Lake Superior at Pictured Rocks National Lakeshore',
  },
];

function addPicturedRocksTripThumbnails(html: string) {
  for (const item of PICTURED_ROCKS_TRIP_THUMBNAILS) {
    if (!html.includes(item.marker)) continue;
    const thumb = `<div class="trip-thumb"><img src="${item.image}" alt="${item.alt}"${item.image === PICTURED_ROCKS_SOCIAL_IMAGE ? ' width="1200" height="676"' : ''} loading="lazy" decoding="async"></div>`;
    html = html.replace(item.marker, item.marker.replace('><div class="trip-icon">', `>${thumb}<div class="trip-icon">`));
  }
  return html;
}

function optimizePicturedRocksSearchSurface(html: string) {
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${PICTURED_ROCKS_TITLE}</title>`);
  html = html.replace(
    /<meta\s+name=["']description["']\s+content=["'][^"']*["']\s*\/?\s*>/i,
    `<meta name="description" content="${PICTURED_ROCKS_DESCRIPTION}">`,
  );
  html = html.replace(/<h1>[\s\S]*?<\/h1>/i, `<h1>${PICTURED_ROCKS_H1}</h1>`);
  return html;
}

function isPicturedRocksMainSiteLeak(pathname: string) {
  return PICTURED_ROCKS_MAIN_SITE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// HTML documents only: never alter Next flight responses, APIs, assets or errors.
async function withNetworkAds(response: Response, request: Request) {
  if (request.method !== 'GET' || !response.ok ||
      !/text\/html/i.test(response.headers.get('content-type') || '')) return response;
  const original = await response.text();
  const html = original.includes('/assets/network-ads-v1.js') ? original :
    original.replace(/<\/head>/i, NETWORK_ADS_TAG + '\n</head>');
  const headers = new Headers(response.headers);
  // These describe the upstream bytes, not the composed document.
  for (const name of ['content-length', 'content-encoding', 'etag']) headers.delete(name);
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
}

export const config = {
  matcher: [
    '/upper-peninsula-waterfalls/:path*',
    '/',
    '/index.html',
    '/(northern-lights-michigan|soo-locks|st-lawrence-seaway|eisenhower-lock|fall-color|mackinac-bridge-live)/:path*',
    '/nyc-crossing',
    '/nyc-crossing/',
    '/nyc-crossing/index.html',
    '/mackinac-bridge-tolls',
    '/mackinac-bridge-tolls/',
    '/mackinac-bridge-tolls/index.html',
    '/white-christmas-michigan',
    '/white-christmas-michigan/',
    '/white-christmas-michigan/index.html',
    '/snowmobile/regions/keweenaw-copper-country.html',
    '/michigan-ski-hills',
    '/michigan-ski-hills/',
    '/michigan-ski-hills/index.html',
    '/michigan-winter-weekends',
    '/michigan-winter-weekends/',
    '/michigan-winter-weekends/index.html',
    '/(great-lakes-beaches|great-lakes-buoys|great-lakes|saginaw-bay-ecology|michigan-ice)/:path*',
    '/duluth-canal-park/:path*',
    '/sunshine-skyway-bridge/:path*',
    '/great-lakes-freighter-tracking/:path*',
    '/tools/:path*',
    '/up-north-michigan/:path*',
    '/(michigan-border-wait-times|niagara-border-crossing|peace-bridge-wait-times|rainbow-bridge-wait-times|lewiston-queenston-bridge-wait-times|whirlpool-rapids-bridge-crossing)/:path*',
    '/michigan-snow-totals/:path*',
    // Includes Grand Coulee, Platte Crane and Fort Madison subpaths on all hosts.
    '/national-tools/:path*',
    '/about/:path*',
    '/chris-izworski/:path*',
    // Vercel compiles all matchers into a single route. The tests compare
    // this static expression to the reviewed documents and check its size.
    '/((?:chris-izworski-(?:911|ai-911|apco|author|bay-city|biography|bridge-michigan|emergency-management|freighter-view-farms|gpt-trainer-case-study|michigan-911-committee|mlive|nena-the-call|news-coverage|photos|prepared911|public-records|publications|save-our-shoreline|trout-fishing|trout-rivers|wcmu-public-radio|wnem-tv5|wsgw)|case-studies|citations|great-lakes-birding|great-lakes-gazette|media|michigan-trout-streams|outdoor-photo-journal|press|projects|speaking|timeline)(?:/index[.]html|/)?)',
    '/chris-izworski-source-guide/:path*',
    '/lake-superior-circle-tour/:path*',
    '/manistee-river-map/:path*',
    '/petoskey-wine/:path*',
    '/chris-izworski-works/:path*',
    '/national-tools/waterfalls/niagara-falls-live',
    '/national-tools/waterfalls/niagara-falls-live/',
    '/national-tools/waterfalls/niagara-falls-live/:path*',
    '/national-tools/niagara-falls-rainbow-planner',
    '/national-tools/niagara-falls-rainbow-planner/:path*',
    '/national-tools/grand-coulee',
    '/national-tools/grand-coulee/',
    '/national-tools/platte-crane-live',
    '/national-tools/platte-crane-live/',
    '/national-tools/fort-madison-live',
    '/national-tools/fort-madison-live/',
    '/api/status',
    '/api/history',
  ],
};
function requestHostname(request: Request) {
  const headerHost = request.headers.get('host');
  const host = headerHost || new URL(request.url).hostname;
  return String(host).split(':')[0].toLowerCase();
}

async function servePicturedRocksCanonical(request: Request) {
  const sourceUrl = new URL(PICTURED_ROCKS_SOURCE, request.url);

  try {
    // This source path is outside the middleware matcher, so it resolves to the
    // committed static planner without recursively invoking this middleware.
    const upstream = await fetch(sourceUrl, {
      cache: 'no-store',
      headers: {
        'x-pictured-rocks-shell': 'canonical-subdomain',
      },
    });

    if (!upstream.ok) {
      return new Response('Pictured Rocks planner is temporarily unavailable.', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    let html = await upstream.text();
    const noindexPattern = /<meta\s+name=["']robots["']\s+content=["']noindex,nofollow["']\s*\/?\s*>/i;

    // The lab page must remain noindex in source. If that contract changes,
    // fail closed rather than accidentally serving an unverified indexable copy.
    if (!noindexPattern.test(html)) {
      return new Response('Pictured Rocks planner release contract is not satisfied.', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    html = html.replace(noindexPattern, PICTURED_ROCKS_INDEXABLE_ROBOTS);
    html = optimizePicturedRocksSearchSurface(html);
    html = addPicturedRocksTripThumbnails(html);
    html = html.replace(/<\/head>/i, PICTURED_ROCKS_HEAD_META + '\n' + NETWORK_ADS_TAG + '\n</head>');

    const headers = new Headers(upstream.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    headers.set('X-Robots-Tag', 'index, follow, max-image-preview:large');
    headers.set('Vary', 'Host');
    for (const name of ['content-length', 'content-encoding', 'etag']) headers.delete(name);

    return new Response(html, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error('Pictured Rocks canonical shell failed', error);
    return new Response('Pictured Rocks planner is temporarily unavailable.', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }
}

export default async function middleware(request: Request) {
  const url = new URL(request.url);
  const host = requestHostname(request);

  if (
    host === PICTURED_ROCKS_HOST &&
    (url.pathname === '/' || url.pathname === '/index.html')
  ) {
    return servePicturedRocksCanonical(request);
  }

  if (host === PICTURED_ROCKS_HOST) {
    const profileTarget = PICTURED_ROCKS_PROFILE_ALIASES.get(url.pathname);
    if (profileTarget && (request.method === 'GET' || request.method === 'HEAD')) {
      const destination = new URL(profileTarget, PRIMARY_SITE_URL);
      destination.search = url.search;
      return Response.redirect(destination, 308);
    }
    if (NYC_CROSSING_ALIASES.has(url.pathname)) {
      const canonical = new URL('/nyc-crossing/', PRIMARY_SITE_URL);
      canonical.search = url.search;
      return Response.redirect(canonical, 308);
    }
    const canonicalPath = MACKINAC_TOLL_DUPLICATE_PATHS.has(url.pathname)
      ? MACKINAC_TOLL_CANONICAL_PATH
      : MICHIGAN_WHITE_CHRISTMAS_DUPLICATE_PATHS.has(url.pathname)
        ? MICHIGAN_WHITE_CHRISTMAS_CANONICAL_PATH
        : WINTER_PILOT_CANONICAL_BY_ALIAS.get(url.pathname);
    if (canonicalPath) {
      const canonical = new URL(canonicalPath, PRIMARY_SITE_URL);
      canonical.search = url.search;
      return Response.redirect(canonical, 308);
    }
  }

  if (host === PICTURED_ROCKS_HOST && isPicturedRocksMainSiteLeak(url.pathname)) {
    const canonical = new URL(`${url.pathname}${url.search}`, PRIMARY_SITE_URL);
    return Response.redirect(canonical, 308);
  }

  // Middleware runs before static-file resolution. A vercel.json rewrite alone
  // loses to the existing public/.../index.html, bypassing the rendered reports.
  // Serve the same initial observation to people and crawlers. A shared
  // statewide snapshot would be misleading on a link to a filtered town.
  if (host !== PICTURED_ROCKS_HOST && ['GET', 'HEAD'].includes(request.method)) {
    const path = url.pathname.replace(/\/$/, '');
    const tool = path === '/duluth-canal-park' ? 'duluth' :
      path === '/sunshine-skyway-bridge' ? 'skyway' :
      path === '/michigan-snow-totals' ? 'snow' : '';
    const filtered = tool === 'snow' && ['town','region','window'].some(key => url.searchParams.has(key));
    if (tool && !filtered) {
      url.pathname = '/api/tool-snapshot';
      url.search = '?tool=' + tool;
      return new Response(null, { headers: { 'x-middleware-rewrite': url.href } });
    }
  }

  if (url.pathname === '/great-lakes-freighter-tracking' ||
      url.pathname === '/great-lakes-freighter-tracking/') {
    url.pathname = '/api/freighter-page';
    // Native Response equivalent of @vercel/edge rewrite(); no extra fetch.
    return new Response(null, { headers: { 'x-middleware-rewrite': url.href } });
  }

  if (
    url.pathname === LEGACY_NIAGARA ||
    url.pathname.startsWith(`${LEGACY_NIAGARA}/`) ||
    url.pathname === DUPLICATE_RAINBOW_PLANNER ||
    url.pathname.startsWith(`${DUPLICATE_RAINBOW_PLANNER}/`)
  ) {
    url.pathname = LIVE_RAINBOW_PREDICTOR;
    url.search = '';
    return Response.redirect(url, 308);
  }

  if (url.pathname === GRAND_COULEE_PATH) {
    url.pathname = `${GRAND_COULEE_PATH}/`;
    return Response.redirect(url, 308);
  }

  if (url.pathname === FORT_MADISON_PATH) {
    url.pathname = `${FORT_MADISON_PATH}/`;
    return Response.redirect(url, 308);
  }

  if (url.pathname === '/api/status' || url.pathname === '/api/history') {
    const upstream = new URL(`${GRAND_COULEE_PATH}${url.pathname}${url.search}`, GRAND_COULEE_UPSTREAM);
    return fetch(new Request(upstream, request));
  }

  if (url.pathname.startsWith(`${FORT_MADISON_PATH}/`)) {
    const upstreamPath = url.pathname.slice(FORT_MADISON_PATH.length) || '/';
    const upstream = new URL(`${upstreamPath}${url.search}`, FORT_MADISON_UPSTREAM);
    const upstreamRequest = new Request(upstream, request);
    const response = await fetch(upstreamRequest, { cache: 'no-store' });
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('Vercel-CDN-Cache-Control', 'no-store');
    return withNetworkAds(new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    }), request);
  }

  if (url.pathname.startsWith(`${GRAND_COULEE_PATH}/`)) {
    const upstream = new URL(`${url.pathname}${url.search}`, GRAND_COULEE_UPSTREAM);
    return fetch(new Request(upstream, request));
  }

  // The page declares the slashless public URL. Its Next.js origin serves the
  // slash form. Keep that distinction internal and preserve existing slash links.
  if (url.pathname === PLATTE_CRANE_PATH || url.pathname.startsWith(`${PLATTE_CRANE_PATH}/`)) {
    if (url.pathname === PLATTE_CRANE_PATH) url.pathname += '/';
    const upstream = new URL(`${url.pathname}${url.search}`, PLATTE_CRANE_UPSTREAM);
    return withNetworkAds(await fetch(new Request(upstream, request)), request);
  }
}
