import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/national-parks/timed-entry-2027.json'), 'utf8'));
const parks = data.parks;

const esc = (s) =>
  String(s || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const faqs = [
  {
    q: 'Which U.S. National Parks require a timed-entry reservation in 2027?',
    a: 'Rocky Mountain National Park (park-wide seasonal timed entry plus Bear Lake Road), Acadia National Park (Cadillac Summit Road vehicle reservations), Haleakalā National Park (sunrise vehicle reservations 3:00 AM–7:00 AM), Shenandoah National Park (Old Rag day-use tickets March–November), Carlsbad Caverns National Park (timed cavern entry tickets), Muir Woods National Monument (year-round parking or shuttle reservations), and Red Rock Canyon National Conservation Area (Scenic Drive timed entry October–May) maintain advance reservation rules. Always verify annual opening dates on NPS.gov and Recreation.gov before booking lodging.',
  },
  {
    q: 'Which major National Parks dropped timed-entry vehicle reservations?',
    a: 'Arches National Park, Yosemite National Park, Glacier National Park, and Mount Rainier National Park discontinued their broad vehicle timed-entry reservation systems. Visitors do not need a general timed-entry vehicle ticket to enter those parks, though Yosemite still requires separate permits for Half Dome cables and wilderness backpacking, Glacier still sells backcountry permits separately, and Arches still requires a separate permit for Fiery Furnace.',
  },
  {
    q: 'Does an America the Beautiful Interagency Pass replace a timed-entry reservation?',
    a: 'No. An America the Beautiful Pass ($80 annual pass) covers standard vehicle entrance fees at participating National Parks and federal recreation lands, but it never serves as a timed-entry reservation, Cadillac Summit Road vehicle ticket, Old Rag day-use pass, Angels Landing lottery permit, or Great Smoky Mountains Parking Tag. You must still book the required timed-entry permit on Recreation.gov and pay the $1–$6 reservation processing fee.',
  },
  {
    q: 'Do Great Smoky Mountains or Zion National Park require timed entry?',
    a: 'Neither park uses a general timed-entry vehicle reservation. Zion National Park operates a free canyon shuttle during peak seasons that requires no advance tickets, though hiking Angels Landing requires winning a separate $6 Recreation.gov lottery permit. Great Smoky Mountains National Park has no entrance fee and no capacity-capped timed entry, but any vehicle parked longer than 15 minutes anywhere in the park must display a Parking Tag ($5/day, $15/week, or $40/year).',
  },
  {
    q: 'How far in advance do Recreation.gov National Park permits open?',
    a: 'Release schedules vary by park. Rocky Mountain releases seasonal timed-entry batches on the 1st of each prior month at 8:00 AM MDT plus next-day permits at 7:00 PM MDT. Acadia releases 30% of Cadillac Summit Road tickets 90 days ahead and 70% 2 days ahead at 10:00 AM EDT. Haleakalā sunrise tickets open 60 days and 2 days ahead at 7:00 AM HST. Shenandoah Old Rag tickets open 30 days and 5 days ahead at 10:00 AM ET.',
  },
  {
    q: 'What about the international nonresident surcharge at major National Parks?',
    a: 'The National Park Service enforces nonresident fee rules for international visitors age 16 and older at select high-traffic parks (including a $100 per-person surcharge where applicable unless covered by a qualifying annual/interagency pass). Nonresident entrance rules are separate from Recreation.gov timed-entry booking fees, so international travelers should check both park entrance eligibility and timed-entry requirements on NPS.gov before arrival.',
  },
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': 'https://chrisizworski.com/#person',
      name: 'Chris Izworski',
      url: 'https://chrisizworski.com/',
    },
    {
      '@type': 'WebSite',
      '@id': 'https://chrisizworski.com/#website',
      name: 'Chris Izworski',
      url: 'https://chrisizworski.com/',
      publisher: { '@id': 'https://chrisizworski.com/#person' },
    },
    {
      '@type': 'WebPage',
      '@id': 'https://chrisizworski.com/national-park-timed-entry/#page',
      url: 'https://chrisizworski.com/national-park-timed-entry/',
      name: '2027 National Park Timed Entry & Permit Window Calculator',
      description:
        'Check which 2027 U.S. National Parks require timed entry, which dropped reservations, exact Recreation.gov release dates, fees, and downloadable .ics alarms.',
      isPartOf: { '@id': 'https://chrisizworski.com/#website' },
      author: { '@id': 'https://chrisizworski.com/#person' },
      publisher: { '@id': 'https://chrisizworski.com/#person' },
      dateModified: '2026-12-10',
      mainEntity: { '@id': 'https://chrisizworski.com/national-park-timed-entry/#app' },
      breadcrumb: { '@id': 'https://chrisizworski.com/national-park-timed-entry/#breadcrumb' },
    },
    {
      '@type': 'WebApplication',
      '@id': 'https://chrisizworski.com/national-park-timed-entry/#app',
      name: '2027 National Park Timed Entry & Permit Window Calculator',
      url: 'https://chrisizworski.com/national-park-timed-entry/',
      applicationCategory: 'TravelApplication',
      operatingSystem: 'Any web browser',
      isAccessibleForFree: true,
      author: { '@id': 'https://chrisizworski.com/#person' },
      creator: { '@id': 'https://chrisizworski.com/#person' },
      publisher: { '@id': 'https://chrisizworski.com/#person' },
      featureList: [
        '2027 U.S. National Park timed entry and dropped reservation lookup',
        'Exact Recreation.gov permit release date calculator',
        'Downloadable .ics calendar permit alarms',
        'Fee and America the Beautiful Pass coverage comparison',
        'Device-only saved 2027 park trip list',
      ],
    },
    {
      '@type': 'BreadcrumbList',
      '@id': 'https://chrisizworski.com/national-park-timed-entry/#breadcrumb',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://chrisizworski.com/' },
        { '@type': 'ListItem', position: 2, name: 'Tools', item: 'https://chrisizworski.com/tools/' },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'National Park Timed Entry Calculator',
          item: 'https://chrisizworski.com/national-park-timed-entry/',
        },
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': 'https://chrisizworski.com/national-park-timed-entry/#faq',
      isPartOf: { '@id': 'https://chrisizworski.com/national-park-timed-entry/#page' },
      author: { '@id': 'https://chrisizworski.com/#person' },
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ],
};

const optionsHtml = parks
  .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.state)})</option>`)
  .join('\n          ');

const tableRowsHtml = parks
  .map((p) => {
    const toolCell =
      p.ownedToolPath && p.ownedToolLabel
        ? `<a href="${esc(p.ownedToolPath)}" data-track-tool="${esc(p.id)}">${esc(p.ownedToolLabel)} &rarr;</a>`
        : '<span style="color:#4b5a4e">Use NPS conditions</span>';
    const feeStr = p.reservationFeeUsd > 0 ? `$${String(p.reservationFeeUsd).replace(/\.00$/, '')}` : '$0';
    return `<tr data-status="${esc(p.status)}">
      <th scope="row">${esc(p.name)} (${esc(p.state)})</th>
      <td><strong>${esc(p.statusLabel)}</strong><br><small style="color:#4b5a4e">${esc(p.areaScope)}</small></td>
      <td>${esc(p.typicalSeason)}<br><small style="color:#4b5a4e">${esc(p.releaseRule?.secondaryWindow || '')}</small></td>
      <td>${esc(feeStr)}</td>
      <td><a href="${esc(p.npsUrl)}" target="_blank" rel="noopener noreferrer">NPS</a> · <a href="${esc(p.recreationUrl)}" target="_blank" rel="noopener noreferrer">Booking</a><br>${toolCell}</td>
    </tr>`;
  })
  .join('\n');

const faqHtml = faqs
  .map(
    (f) => `<details>
      <summary>${esc(f.q)}</summary>
      <p>${esc(f.a)}</p>
    </details>`
  )
  .join('\n');

const html = `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>2027 National Park Timed Entry Calculator | Chris Izworski</title>
<meta name="description" content="Check which 2027 U.S. National Parks require timed entry, which dropped reservations, exact Recreation.gov release dates, fees, and downloadable .ics alarms.">
<link rel="canonical" href="https://chrisizworski.com/national-park-timed-entry/">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#1e4d38">
<meta name="google-adsense-account" content="ca-pub-8222782620788075">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Chris Izworski">
<meta property="og:title" content="2027 National Park Timed Entry Calculator | Chris Izworski">
<meta property="og:description" content="Check which 2027 U.S. National Parks require timed entry, which dropped reservations, exact Recreation.gov release dates, and downloadable .ics permit alarms.">
<meta property="og:url" content="https://chrisizworski.com/national-park-timed-entry/">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="2027 National Park Timed Entry Calculator | Chris Izworski">
<meta name="twitter:description" content="Calculate 2027 National Park timed entry release dates, compare parks that dropped reservations, and download a .ics booking alarm.">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/assets/national-park-timed-entry.css">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-Y5D2V2W7HN"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-Y5D2V2W7HN');</script>
<script async crossorigin="anonymous" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8222782620788075"></script>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/assets/tool-engagement.js"></script>
<script defer src="/assets/ciz-memory.js"></script>
<script defer src="/assets/national-park-timed-entry.js"></script>
<script src="/assets/national-park-timed-entry-engine.js"></script>
</head>
<body data-analytics-page="national-park-timed-entry">
<a class="skip-link" href="#main">Skip to timed-entry calculator</a>
<header class="site-header">
  <a class="site-name" href="/">Chris Izworski</a>
  <nav class="site-nav" aria-label="Primary">
    <a href="/">Home</a>
    <a href="/tools/" aria-current="page">Tools</a>
    <a href="/national-tools/">National tools</a>
    <a href="/guides/">Guides</a>
    <a href="/chris-izworski/">About</a>
  </nav>
</header>
<main id="main" class="shell">
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <a href="/">Home</a><span>/</span>
    <a href="/tools/">Tools</a><span>/</span>
    <span>2027 National Park Timed Entry Calculator</span>
  </nav>
  <section class="hero">
    <p class="eyebrow">U.S. National Parks · 2027 Permit &amp; Reservation Planner</p>
    <h1>2027 National Park Timed Entry &amp; Permit Calculator</h1>
    <p>Pick your National Park and 2027 trip date to see whether a timed-entry reservation is required, which parks dropped vehicle reservations (Arches, Yosemite, Glacier, Mount Rainier), the exact Recreation.gov release date, and how to enter without a permit.</p>
    <div class="hero-meta">
      <span>16 major U.S. parks compared</span>
      <span>Exact .ics release-day alarm</span>
      <span>Device-only trip list</span>
    </div>
  </section>

  <section class="planner-grid" aria-label="National Park permit calculator">
    <div class="card">
      <h2>Check your park &amp; 2027 date</h2>
      <div class="field">
        <label for="parkSelect">National Park or Monument</label>
        <select id="parkSelect">
          ${optionsHtml}
        </select>
      </div>
      <div class="field">
        <label for="visitDate">Planned visit date (2027)</label>
        <input id="visitDate" type="date" min="2027-01-01" max="2027-12-31" value="2027-07-15">
        <span class="hint">Calculates the exact Recreation.gov primary &amp; secondary drop dates for this trip.</span>
      </div>
      <div class="field">
        <label for="passType">Entrance pass or residency status</label>
        <select id="passType">
          <option value="standard">Standard U.S. vehicle / individual pass</option>
          <option value="america-beautiful">America the Beautiful Interagency Pass ($80)</option>
          <option value="nonresident">International nonresident visitor (age 16+)</option>
        </select>
      </div>
    </div>

    <div class="card" aria-live="polite" aria-atomic="true">
      <span class="verdict-badge" id="verdictBadge" data-tone="required">RESERVATION REQUIRED</span>
      <h2 class="verdict-title" id="verdictTitle">Rocky Mountain National Park</h2>
      <p class="verdict-summary" id="verdictSummary">Select a park and 2027 date to calculate your permit release window.</p>
      <div class="facts-grid">
        <div class="fact-box"><span>Primary release window</span><strong id="releaseWindowVal">Jun 1, 2027 (08:00 MDT)</strong></div>
        <div class="fact-box"><span>Hours required</span><strong id="hoursVal">Bear Lake: 5 AM–6 PM; Rest: 9 AM–2 PM</strong></div>
        <div class="fact-box"><span>Reservation / tag fee</span><strong id="feeVal">$2 permit / tag</strong></div>
        <div class="fact-box"><span>No-reservation workaround</span><strong id="workaroundVal">Enter before 5 AM / 9 AM or after window</strong></div>
      </div>
      <p id="entranceNote" style="font-size:0.9rem;color:#4b5a4e;margin:0 0 12px;"></p>
      <div class="actions-row">
        <button type="button" class="btn" id="downloadIcs">Download .ics permit alarm</button>
        <button type="button" class="btn secondary" id="saveTripBtn" aria-pressed="false">Save to My 2027 Trip</button>
        <a class="btn secondary" id="recreationLink" href="https://www.recreation.gov/" target="_blank" rel="noopener noreferrer">Open Recreation.gov &rarr;</a>
        <a class="btn secondary" id="npsLink" href="https://www.nps.gov/" target="_blank" rel="noopener noreferrer">Official NPS rules &rarr;</a>
        <a class="btn secondary" id="ownedToolLink" href="/national-tools/" hidden>Live park conditions &rarr;</a>
      </div>
      <p id="saveTripStatus" role="status" style="font-size:0.85rem;color:#4b5a4e;margin:10px 0 0;"></p>
    </div>
  </section>

  <section class="card" id="savedTripSection" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
      <h2 style="margin:0;">My 2027 Park Trip (saved on this device)</h2>
      <button type="button" class="btn secondary" id="clearTripBtn">Clear saved parks</button>
    </div>
    <p style="font-size:0.88rem;color:#4b5a4e;margin:6px 0 0;">Stored locally in your browser only — never sent to a server.</p>
    <div class="saved-trip-list" id="savedTripList"></div>
  </section>

  <section class="card" id="parkComparison">
    <h2>2027 National Park Reservation Status Comparison (16 Parks)</h2>
    <p style="font-size:0.92rem;color:#4b5a4e;margin:0 0 12px;">Filter by reservation rule. Seasonal 2027 dates marked for confirmation should always be double-checked on NPS.gov before booking nonrefundable flights.</p>
    <div class="filter-pills" role="group" aria-label="Filter parks by reservation policy">
      <button type="button" class="filter-pill" data-filter="all" aria-pressed="true">All 16 parks</button>
      <button type="button" class="filter-pill" data-filter="required" aria-pressed="false">Timed entry / permit required</button>
      <button type="button" class="filter-pill" data-filter="dropped" aria-pressed="false">Dropped vehicle timed entry</button>
      <button type="button" class="filter-pill" data-filter="special" aria-pressed="false">Parking tag / lottery / tour</button>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Park</th>
            <th scope="col">Reservation status</th>
            <th scope="col">Season &amp; release window</th>
            <th scope="col">Permit fee</th>
            <th scope="col">Official links &amp; live tools</th>
          </tr>
        </thead>
        <tbody id="parkTableBody">
          ${tableRowsHtml}
        </tbody>
      </table>
    </div>
  </section>

  <section class="card" id="liveConditionsNetwork">
    <h2>Pair your permit check with live park road &amp; weather tools</h2>
    <p style="font-size:0.92rem;color:#4b5a4e;margin:0 0 12px;">A timed entry permit never guarantees an open mountain pass or clear sunrise sky. Check live road and condition desks before you drive:</p>
    <div class="actions-row">
      <a class="btn secondary" href="/national-tools/going-to-the-sun-road-status/" data-track-tool="np-glacier">Glacier Going-to-the-Sun Road</a>
      <a class="btn secondary" href="/national-tools/tioga-road-status/" data-track-tool="np-tioga">Yosemite Tioga Road Status</a>
      <a class="btn secondary" href="/yosemite-firefall-live/" data-track-tool="np-firefall">Yosemite Firefall Live</a>
      <a class="btn secondary" href="/national-tools/cadillac-mountain-sunrise/" data-track-tool="np-cadillac">Acadia Cadillac Sunrise</a>
      <a class="btn secondary" href="/national-tools/haleakala-sunrise/" data-track-tool="np-haleakala">Haleakalā Sunrise</a>
      <a class="btn secondary" href="/national-tools/mount-rainier-road-status/" data-track-tool="np-rainier">Mount Rainier Roads</a>
      <a class="btn secondary" href="/national-tools/zion-narrows-conditions/" data-track-tool="np-zion">Zion Narrows Flow</a>
      <a class="btn secondary" href="/national-tools/grand-canyon-access/" data-track-tool="np-gc">Grand Canyon Access</a>
      <a class="btn secondary" href="/national-tools/yellowstone-road-status/" data-track-tool="np-yell">Yellowstone Road Status</a>
      <a class="btn secondary" href="/holiday-travel/" data-track-tool="np-holiday">Holiday Flight Disruption Desk</a>
    </div>
  </section>

  <section class="card" id="faq">
    <h2>National Park timed-entry questions &amp; answers</h2>
    <div class="faq-list">
      ${faqHtml}
    </div>
  </section>

  <footer class="site-footer">
    <p>Built by <a href="https://chrisizworski.com/chris-izworski/" rel="author">Chris Izworski</a> · Policy data compiled from <a href="https://www.nps.gov/" target="_blank" rel="noopener noreferrer">NPS.gov</a> and <a href="https://www.recreation.gov/" target="_blank" rel="noopener noreferrer">Recreation.gov</a>. Not affiliated with the National Park Service. Always confirm current 2027 dates directly with NPS before departure.</p>
  </footer>
</main>
<script id="parks-data" type="application/json">${JSON.stringify(parks)}</script>
</body>
</html>
`;

fs.mkdirSync(path.join(root, 'public/national-park-timed-entry'), { recursive: true });
fs.copyFileSync(
  path.join(root, 'lib/national-park-timed-entry.cjs'),
  path.join(root, 'public/assets/national-park-timed-entry-engine.js')
);
fs.writeFileSync(path.join(root, 'public/national-park-timed-entry/index.html'), html);
console.log('Generated public/national-park-timed-entry/index.html and copied browser engine.');
