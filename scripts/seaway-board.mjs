// Render the seven operator destinations and usable fallback content before any JS runs.
const reaches = {
  'saint-lambert':'Laprairie Basin',
  'sainte-catherine':'South Shore Canal',
  'lower-beauharnois':'Lake St. Louis',
  'upper-beauharnois':'Beauharnois Canal',
  snell:'Lake St. Francis',
  eisenhower:'Wiley–Dondero Canal',
  iroquois:'Lake St. Lawrence'
};
const notes = [
  'The South Shore Canal takes upbound ships past the Lachine Rapids. Look for Ste. Catherine next.',
  'A ship leaving the South Shore Canal here crosses Lake St. Louis toward Beauharnois.',
  'Upbound ships enter this chamber first, then cross the short pool to Upper Beauharnois.',
  'Downbound ships use this chamber before Lower Beauharnois. The two lists can show different times for the same ship.',
  'Snell is the first U.S. lock going inland. The visitor decks are at a different lock, Eisenhower, farther along the Wiley–Dondero Canal.',
  'From the deck, line up the ship’s railing with a mark on the lock wall. Watch it rise as the chamber fills.',
  'At Iroquois Point, watch how the ship lines up beside the dam. The change in water level at this control lock varies.'
];
const mark = `<svg viewBox="0 0 80 60" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="M3 34h60l5-6h9l-6 13H11z" fill="currentColor"/><path d="M10 33V19h13v14M7 17h20M11 14h11M16 13V2M16 7h6M28 32v-5h9v5m3 0v-5h9v5m3 0v-5h9v5M65 30V17M62 21h7"/><path d="M3 47q6-5 12 0t12 0 12 0 12 0 12 0 12 0M10 55q6-5 12 0t12 0 12 0 12 0 12 0" stroke="#82c9c9"/></svg>`;
const ship = `<g transform="translate(64 110)"><path d="M0 0H260L276-12H300L285 15H21Z" fill="#b34836"/><path d="M15 11h274l-4 5H21Z" fill="#712f2b"/><path fill="#fff9e7" d="M19 0v-22h27v-12h19V0z"/><path d="M21-12h40M47-28h15M23-22v-24m35 12v-18m-6 6h12m211 35v-20" stroke="#183b46" stroke-width="3"/><path stroke="#e4a95a" stroke-width="9" stroke-dasharray="30 6" d="M75-7H255"/></g>`;
function scene(l,center) {
  if(l.id==='eisenhower')return `<figure><img src="/assets/seaway/eisenhower-deck.jpg" width="1418" height="945" alt="A red freighter alongside the public observation deck at Eisenhower Lock" fetchpriority="high" decoding="async"><figcaption>Deck view · <a href="${center.source}">U.S. DOT / GLS</a> · File photo</figcaption></figure>`;
  const y=l.variableLift?121:125-l.lift*3;
  return `<svg class="sl-scene" viewBox="0 0 600 174" aria-hidden="true">
    <path fill="#cee4e6" d="M0 0H600V174H0Z"/><circle cx="476" cy="42" r="26" fill="#ffd082"/>
    <path d="M0 76Q90 42 185 73T340 68T600 59V122H0Z" fill="#8cb6b3"/>
    <path d="M0 92Q112 63 200 81T401 84T600 73V124H0Z" fill="#507f78"/>
    <path fill="#eff3e9" d="M0 99H412V76H456V103H600V135H0Z"/><path fill="#285364" d="M410 74h49v5h-49zm8 12h32v6h-32z"/>
    <path d="M0 125H412V${y}H600V174H0Z" fill="#277283"/><path d="M0 125H412V${y}H600" stroke="#b8e2dc" stroke-width="3" fill="none"/>
    <path d="M412 ${y-10}V145" stroke="#183c4d" stroke-width="8"/>${ship}
    <path stroke="#91c6ca" stroke-dasharray="10 29 24 8" d="M6 139h380m56-19h145M40 153h480M0 170h600"/>
    <text x="19" y="32" font-size="18" font-weight="700" fill="#143b4b">${l.variableLift?'Control lock · Variable lift':'Illustrated lift · '+l.lift+' m'}</text></svg>`;
}
function profile(locks) {
  let y=34,line='M0 34',gates='';
  for(const l of locks){
    const x=97+(l.number-1)*34, next=l.variableLift?y-1:Math.round(y-l.lift*.43);
    line+='H'+x+'V'+next;
    gates+=`<path d="M${x} ${next-4}V${y+4}" stroke="#ffc876" stroke-width="3"/>`;
    y=next;
  }
  return `<a class="sl-river" href="#lock-lab" aria-label="Montréal to Lake Ontario · Explore the seven lifts"><span>Montréal</span>
    <svg viewBox="0 0 410 42" preserveAspectRatio="none" aria-hidden="true"><path d="${line}H410V42H0Z" fill="#266371"/>
    <path d="${line}H410" fill="none" stroke="#99d6d8" stroke-width="2"/>${gates}</svg><span>to Lake Ontario</span></a>`;
}
function visitorClock(center) {
  return `<details id="visitClock"><summary>Does a time fit visitor hours?</summary>
  <p>Enter a local time from the Eisenhower list. The visitor center posts 9 a.m. to 5 p.m., daily from Memorial Day through Labor Day and Wednesday through Sunday the rest of the year.</p>
  <div class="sl-clock"><label>Massena date<input type="date" id="visitDay"></label><label>Local time<input type="time" id="visitTime"></label></div>
  <p role="status" id="visitResult">Holiday closures and changes are possible.</p>
  <a href="${center.source}" target="_blank" rel="noopener noreferrer">Confirm hours and closures ↗︎</a></details>`;
}
export function riverHeader({page,ike,seasonBand,places,orderUrl,esc}) {
  const {locks,viewpoints}=places;
  const rows = locks.map(l=>`<div class="sl-row">
    <a class="sl-pick" data-board="${l.id}" href="${orderUrl(l)}" aria-controls="river-detail"><b>${l.number}</b>
      <span><strong>${esc(l.shortName)}</strong><small data-near="${l.id}">${esc(reaches[l.id])}</small></span></a>
    <a class="sl-schedule" data-list="${l.id}" href="${orderUrl(l)}" target="_blank" rel="noopener noreferrer" aria-label="Times ↗︎ for ${esc(l.shortName)} on the operator’s list">Times ↗︎</a>
  </div>`).join('');
  const cards=locks.map(l=>{
    const access=viewpoints.find(v=>v.lock===l.id);
    const region=l.number<5?'Québec':l.number===7?'Ontario':'Massena, NY';
    return `<article class="sl-card" data-chamber="${l.id}" ${l.id==='eisenhower'?'':'hidden'}>
      ${scene(l,viewpoints[0])}
      <div class="sl-inner">
        <p class="sl-kicker">${region} · Lock ${l.number} · ${l.variableLift?'Variable lift':l.lift+' m lift'}</p>
        <h2 tabindex="-1">${esc(l.shortName)} Lock</h2>
        <div class="sl-buttons"><a href="${orderUrl(l)}" target="_blank" rel="noopener noreferrer" class="sl-main" aria-label="Official lock times ↗︎ for ${esc(l.shortName)}">Official lock times ↗︎</a>
        ${access?`<a href="#viewing-plan" data-shore="${access.id}">${l.number===6?'Plan a visit':'Iroquois Point'}</a>`:l.number===5?'<a href="/eisenhower-lock/">Eisenhower decks</a>':'<a href="#seawayMap">View on map</a>'}</div>
        <p class="sl-signal" data-signal="${l.id}">Check the operator’s list to see who is in line.</p>
        <p>${esc(notes[l.number-1])}</p>
${l.number===6?visitorClock(viewpoints[0]):''}
        <details><summary>Why might two times differ?</summary><p>The lock list and a vessel’s next checkpoint can show different estimates. Open the ship’s name on the operator’s list to check the location. Neither time guarantees when the gates will open.</p></details>
        <div class="sl-foot"><a href="#seawayMap">Live map</a>${l.country==='US'?'<a href="tel:+13157692422">Call for projected times</a>':'<a href="#ship-finder">Find a ship</a>'}</div>
      </div></article>`;
  }).join('');
  return `<div class="sl-head"><div class="hero wrap"><div class="sl-word">${mark}<div><p>${ike?'Massena, New York · Lock 6':'Montréal to Lake Ontario'}</p><h1>${page.heading}</h1></div></div>
    ${seasonBand}
    <nav class="sl-nav" aria-label="Ship watching"><a href="#river-board" data-all-locks>Lock times</a><a href="#ship-finder" class="ships-jump">Find a ship</a><a href="#viewing-plan">Where to watch</a></nav>
  </div></div>
  <section class="wrap sl-board" id="river-board" aria-label="Ship times and recent positions" data-detail="${ike}">
    <div class="sl-index"><div class="sl-top"><div><h2>Ship times by lock</h2><p>Open the official order of turn</p></div><a href="#seawayMap">Live map</a></div>
    ${profile(locks)}
    <div class="sl-label"><span>Lock &amp; river section</span><span>Schedule</span></div>
    ${rows}
    <p class="sl-help">Select a lock for nearby ship reports. Use <strong>Times ↗︎</strong> for the operator’s list. Estimates can change.</p></div>
    <div id="river-detail"><div class="sl-back"><a href="#river-board" data-all-locks>← All locks</a><select id="sl-select" aria-label="Choose a lock">${locks.map(l=>`<option value="${l.id}" ${l.number===6?'selected':''}>${l.number} · ${esc(l.shortName)}</option>`).join('')}</select></div>${cards}</div>
  </section>
  <nav class="wrap sl-extra" aria-label="Explore the Seaway"><a href="#seawayMap">Ship map</a><a href="#seawayCameras">Cameras</a><a href="#lock-lab">How locks work</a><a href="#questions">Questions</a></nav>`;
}
