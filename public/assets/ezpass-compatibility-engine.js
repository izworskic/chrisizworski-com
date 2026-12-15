((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.EzPassCompatibility = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // SunPass Mini coverage comes from data/dated-facts/facts.json ("fl-sunpass-mini-states"),
  // checked against Florida's Turnpike interoperability page.
  const SUNPASS_MINI_STATES = facts.valueOn('fl-sunpass-mini-states', null) || ['FL'];

  // Official 20-state E-ZPass Group member footprint + major non-E-ZPass U.S. toll states.
  const STATES = [
    { code: 'DE', name: 'Delaware', ezpassMember: true, network: 'E-ZPass', partialNote: null },
    { code: 'FL', name: 'Florida', ezpassMember: true, network: 'SunPass / CFX / E-ZPass', partialNote: 'Requires physical transponder mounted (plate-only out-of-state E-ZPass not accepted).', href: '/florida-sunpass-tolls/', hrefLabel: 'Florida SunPass Calculator' },
    { code: 'GA', name: 'Georgia', ezpassMember: true, network: 'Peach Pass / E-ZPass', partialNote: 'Partial integration on select express lanes.' },
    { code: 'IL', name: 'Illinois', ezpassMember: true, network: 'I-PASS / E-ZPass', partialNote: null },
    { code: 'IN', name: 'Indiana', ezpassMember: true, network: 'E-ZPass / RiverLink', partialNote: null },
    { code: 'KY', name: 'Kentucky', ezpassMember: true, network: 'RiverLink / E-ZPass', partialNote: 'Works on Louisville RiverLink Ohio River bridges.' },
    { code: 'ME', name: 'Maine', ezpassMember: true, network: 'E-ZPass Maine', partialNote: null },
    { code: 'MD', name: 'Maryland', ezpassMember: true, network: 'E-ZPass MD / MDTA', partialNote: null, href: '/chesapeake-bay-bridge-maryland/', hrefLabel: 'Maryland Bay Bridge Tool' },
    { code: 'MA', name: 'Massachusetts', ezpassMember: true, network: 'E-ZPass MA', partialNote: null },
    { code: 'MI', name: 'Michigan', ezpassMember: true, network: 'BC-PASS / MacPass (Mackinac)', partialNote: 'E-ZPass works ONLY at Bay City Bridge Partners (BC-PASS); Mackinac Bridge does NOT accept E-ZPass (uses MacPass, cash, or card).', href: '/mackinac-bridge-tolls/', hrefLabel: 'Mackinac Bridge Toll Calculator' },
    { code: 'MN', name: 'Minnesota', ezpassMember: true, network: 'E-ZPass MN Express Lanes', partialNote: null },
    { code: 'NH', name: 'New Hampshire', ezpassMember: true, network: 'E-ZPass NH', partialNote: null },
    { code: 'NJ', name: 'New Jersey', ezpassMember: true, network: 'E-ZPass NJ', partialNote: null, href: '/nyc-crossing/', hrefLabel: 'NYC & NJ Crossing Tolls' },
    { code: 'NY', name: 'New York', ezpassMember: true, network: 'E-ZPass NY', partialNote: null, href: '/nyc-crossing/', hrefLabel: 'NYC Bridge & Tunnel Tolls' },
    { code: 'NC', name: 'North Carolina', ezpassMember: true, network: 'NC Quick Pass / E-ZPass', partialNote: null },
    { code: 'OH', name: 'Ohio', ezpassMember: true, network: 'E-ZPass Ohio Turnpike', partialNote: null },
    { code: 'PA', name: 'Pennsylvania', ezpassMember: true, network: 'E-ZPass PA Turnpike', partialNote: null },
    { code: 'RI', name: 'Rhode Island', ezpassMember: true, network: 'E-ZPass RI', partialNote: null },
    { code: 'VA', name: 'Virginia', ezpassMember: true, network: 'E-ZPass VA', partialNote: null, href: '/chesapeake-bay-bridge-tunnel/', hrefLabel: 'Chesapeake Bay Bridge-Tunnel Tool' },
    { code: 'WV', name: 'West Virginia', ezpassMember: true, network: 'E-ZPass WV Turnpike', partialNote: null },
    // Major non-E-ZPass toll states
    { code: 'CA', name: 'California', ezpassMember: false, network: 'FasTrak', partialNote: 'FasTrak only (E-ZPass/SunPass not accepted).', href: '/bay-area-bridge-tolls/', hrefLabel: 'SF Bay Area & Golden Gate Tolls' },
    { code: 'CO', name: 'Colorado', ezpassMember: false, network: 'ExpressToll / Go-Pass', partialNote: 'Colorado ExpressToll accepts SunPass PRO & NTTA partners on covered highways (except Northwest Parkway).', href: '/i70-mountain-corridor/', hrefLabel: 'Colorado I-70 Corridor Tool' },
    { code: 'KS', name: 'Kansas', ezpassMember: false, network: 'K-TAG / Central Hub', partialNote: 'Kansas K-TAG shares interoperability with TX, OK, FL SunPass PRO.' },
    { code: 'LA', name: 'Louisiana', ezpassMember: false, network: 'GeauxPass / Causeway Toll Tag', partialNote: 'Louisiana GeauxPass / Causeway Tag only.', href: '/lake-pontchartrain-causeway/', hrefLabel: 'Lake Pontchartrain Causeway Tool' },
    { code: 'OK', name: 'Oklahoma', ezpassMember: false, network: 'PIKEPASS', partialNote: 'Oklahoma PIKEPASS connects with TX, KS, and SunPass PRO.' },
    { code: 'SC', name: 'South Carolina', ezpassMember: false, network: 'Palmetto Pass', partialNote: 'Palmetto Pass & Peach Pass / SunPass / NC Quick Pass on Cross Island & Southern Connector; standard E-ZPass generally not accepted.' },
    { code: 'TX', name: 'Texas', ezpassMember: false, network: 'HCTRA EZ TAG / NTTA TollTag', partialNote: 'Legacy TxTag accounts transitioned to HCTRA EZ TAG. Connects with OK, KS, and FL SunPass PRO.', href: '/texas-toll-tag-calculator/', hrefLabel: 'Texas Toll Tag Calculator' },
    { code: 'WA', name: 'Washington', ezpassMember: false, network: 'Good To Go!', partialNote: 'Good To Go! only (E-ZPass/SunPass not accepted).' },
  ];

  const EZPASS_20 = STATES.filter((s) => s.ezpassMember).map((s) => s.code);

  const TRANSPONDERS = [
    {
      id: 'ezpass',
      name: 'Standard E-ZPass (NY, NJ, PA, MD, VA, OH, MA, etc.)',
      accepted: EZPASS_20.filter((c) => c !== 'MI' && c !== 'GA'),
      partial: ['MI', 'GA'],
    },
    {
      id: 'ipass',
      name: 'Illinois I-PASS',
      accepted: EZPASS_20.filter((c) => c !== 'MI' && c !== 'GA'),
      partial: ['MI', 'GA'],
    },
    {
      id: 'sunpass-pro',
      name: 'Florida SunPass PRO ($14.95 portable)',
      accepted: [...EZPASS_20.filter((c) => c !== 'MI' && c !== 'GA'), 'TX', 'OK', 'KS'],
      partial: ['MI', 'GA', 'CO'],
    },
    {
      id: 'sunpass-mini',
      name: 'Florida SunPass Mini ($4.99 sticker)',
      accepted: [...SUNPASS_MINI_STATES],
      partial: [],
    },
    {
      id: 'epass-uni',
      name: 'Central Florida E-PASS Uni ($14.95)',
      accepted: EZPASS_20.filter((c) => c !== 'MI' && c !== 'GA'),
      partial: ['MI', 'GA'],
    },
    {
      id: 'nc-quick-pass',
      name: 'NC Quick Pass (Transponder / Sticker depends on tier)',
      accepted: EZPASS_20.filter((c) => c !== 'MI' && c !== 'GA'),
      partial: ['MI', 'GA', 'SC'],
    },
    {
      id: 'ntta-tolltag',
      name: 'Texas NTTA TollTag',
      accepted: ['TX', 'OK', 'KS'],
      partial: ['CO', 'FL'],
    },
    {
      id: 'hctra-eztag',
      name: 'Texas HCTRA EZ TAG (including migrated TxTag)',
      accepted: ['TX', 'OK', 'KS'],
      partial: [],
    },
    {
      id: 'ktag',
      name: 'Kansas Turnpike K-TAG',
      accepted: ['KS', 'OK', 'TX', 'FL'],
      partial: [],
    },
    {
      id: 'pikepass',
      name: 'Oklahoma PIKEPASS',
      accepted: ['OK', 'KS', 'TX', 'FL'],
      partial: [],
    },
    {
      id: 'fastrak',
      name: 'California FasTrak',
      accepted: ['CA'],
      partial: [],
    },
  ];

  function checkCompatibility({ transponderId = 'ezpass', stateCode = 'FL' } = {}) {
    const transponder = TRANSPONDERS.find((t) => t.id === transponderId) || TRANSPONDERS[0];
    const code = String(stateCode || 'FL').toUpperCase();
    const state = STATES.find((s) => s.code === code) || STATES[0];

    let status = 'NOT_ACCEPTED';
    if (transponder.accepted.includes(state.code)) status = 'ACCEPTED';
    else if (transponder.partial.includes(state.code)) status = 'PARTIAL';

    let headline = '';
    let detail = '';
    const physicalTagRule = 'Mount your physical transponder properly on the windshield — license-plate lookup alone generally does NOT bridge between different states\' toll agencies.';

    if (status === 'ACCEPTED') {
      headline = `Accepted in ${state.name} (${state.code})`;
      detail = `${transponder.name} is accepted across ${state.name}'s ${state.network} network.${state.partialNote ? ` Note: ${state.partialNote}` : ''}`;
    } else if (status === 'PARTIAL') {
      headline = `Partial / limited coverage in ${state.name} (${state.code})`;
      detail = `${transponder.name} has limited facility coverage in ${state.name} (${state.network}). ${state.partialNote || 'Check local authority signage before using tag-only lanes.'}`;
    } else {
      headline = `Not accepted in ${state.name} (${state.code})`;
      detail = `${transponder.name} is not interoperable in ${state.name} (${state.network}). Driving cashless toll roads without a compatible tag triggers Pay-by-Mail / Toll-By-Plate invoicing${state.partialNote ? ` — ${state.partialNote}` : '.'}`;
    }

    return {
      status,
      transponder,
      state,
      headline,
      detail,
      physicalTagRule,
      relatedToolHref: state.href || null,
      relatedToolLabel: state.hrefLabel || null,
    };
  }

  return {
    STATES,
    EZPASS_20,
    TRANSPONDERS,
    SUNPASS_MINI_STATES,
    checkCompatibility,
  };
});
