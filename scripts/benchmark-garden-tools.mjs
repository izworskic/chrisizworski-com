#!/usr/bin/env node
/**
 * Garden tools: one shared value function, held to the Seed Saving Lab bar.
 *
 * Every garden tool scores 0-100 on eight behaviours a gardener would notice, each driven through
 * scripts/lib/garden-tool-harness.mjs (the page's own scripts against a small DOM, on fixed dates):
 *
 *   Answer first (15)      a specific answer on load, placed before the refinements
 *   Personal (15)          your place, zone or garden changes the answer
 *   Refine (10)            a second input (date, readings, crop) changes it again
 *   Plain answer (15)      dates or a clear action, no jargon, grade 9 or below
 *   Picture (15)           a chart that follows the answer, with a text alternative
 *   Correct (10)           tool-specific invariants against the source data
 *   Share (10)             a link that reopens the same answer; calendar or print to take away
 *   Access and trust (10)  labelled controls, a status region, sources, no em dashes
 *
 * Gate (--check): every tool >= 90. Automated task proxy, NOT human usability research.
 * Phone layout (answer in the first 844 px, no sideways scroll) needs a real browser and is
 * recorded in docs/GARDEN_TOOLS_VALUE_FUNCTION.md, not scored here.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadTool } from './lib/garden-tool-harness.mjs';
import { gradeLevel, JARGON } from './lib/plain-language.mjs';
import { soilFetch, RAW as SOIL_RAW } from './lib/soil-fixtures.mjs';
import { build as buildSoil, render as renderSoil } from './build-soil-history.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = r => path.join(root, 'public', r, 'index.html');
const jargon = t => JARGON.filter(j => new RegExp('\\b' + j, 'i').test(t));
const DATE = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d{1,2}\b/;

function shared(route, spec) {
  const f = file(route), html = fs.readFileSync(f, 'utf8');
  const load = (o = {}) => { const today = o.today || '2026-04-20'; return loadTool(f, { today, ...(spec.fetch ? { fetch: spec.fetch(today) } : {}), ...o }); };
  const crit = [];
  const add = (dim, w, name, fn) => { let s = 0, note = ''; try { const r = fn(); s = typeof r === 'number' ? Math.max(0, Math.min(1, r)) : r ? 1 : 0; } catch (e) { note = e.message.slice(0, 80); } crit.push({ dim, w, name, s, note }); };
  const p = load(); const a = () => spec.answer(p);
  add('Answer first', 8, 'A specific answer on load', () => { const x = a(); return x.title.length > 12 && x.badge.length > 1 && !/loading|enable JavaScript/i.test(x.title); });
  add('Answer first', 7, 'Answer card sits before the refinements', () => { const i = html.indexOf('id="' + spec.card + '"'); return i > 0 && i < html.indexOf('id="' + spec.refineFirst + '"') && html.indexOf('<h1') < i; });
  add('Personal', 15, 'Your place, zone or garden changes the answer', () => { const before = JSON.stringify(a()); spec.personalize(p); return JSON.stringify(a()) !== before; });
  add('Refine', 10, 'A second input changes it again', () => { const q = load(); const before = JSON.stringify(spec.answer(q)); spec.refine(q); return JSON.stringify(spec.answer(q)) !== before; });
  const texts = spec.samples(load);
  add('Plain answer', 6, 'Answers carry a date or a concrete action', () => texts.filter(t => DATE.test(t) || spec.action.test(t)).length / texts.length);
  add('Plain answer', 5, 'No botanist jargon', () => 1 - texts.filter(t => jargon(t).length).length / texts.length);
  add('Plain answer', 4, 'Reads at grade 9 or below', () => { const g = texts.reduce((s, t) => s + gradeLevel(t), 0) / texts.length; return g <= 9 ? 1 : Math.max(0, 1 - (g - 9) / 4); });
  add('Picture', 8, 'A chart is drawn and follows the answer', () => { const q = load(); const before = q.svgText(spec.chart); spec.personalize(q); const after = q.svgText(spec.chart); return before.length > 20 && after !== before; });
  add('Picture', 7, 'The chart has a text alternative', () => new RegExp('id="' + spec.chart + '"[^>]*aria-(label|labelledby)=').test(html));
  add('Correct', 10, spec.correctName, () => spec.correct(load));
  add('Share', 6, 'A copied link reopens the same answer', () => {
    const q = load(); spec.personalize(q); spec.refine(q); const want = JSON.stringify(spec.answer(q));
    q.click(spec.share); const url = q.$(spec.shareOut).value; if (!url) return false;
    const r = load({ search: new URL(url).search }); return JSON.stringify(spec.answer(r)) === want;
  });
  add('Share', 4, 'Something to take away (calendar file or print)', () => { if (!spec.takeaway) return /window\.print\(\)/.test(html); const q = load(); q.click(spec.takeaway); const d = q.doc.downloads.at(-1) || ''; return /BEGIN:VCALENDAR/.test(d) && (d.match(/BEGIN:VEVENT/g) || []).length >= 3 && !/NaN|undefined/.test(d); });
  add('Access and trust', 3, 'Every select and text input has a label', () => [...html.matchAll(/<(select|input)\b([^>]*)>/g)].filter(m => !/type="(radio|checkbox|hidden)"/.test(m[2])).every(m => { const id = (m[2].match(/id="([^"]+)"/) || [])[1]; return /aria-label/.test(m[2]) || (id && new RegExp('for="' + id + '"').test(html)); }));
  add('Access and trust', 2, 'A status region announces the answer', () => { const q = load(); const id = (html.match(/id="([^"]+)" role="status"/) || [])[1]; return id && q.text(id).length > 10; });
  add('Access and trust', 2, 'Sources named and linked', () => spec.sources.test(html));
  add('Access and trust', 2, 'No em dashes', () => !/—/.test(html));
  add('Access and trust', 1, 'No inline onclick handlers in the tool', () => !/onclick="/.test(html.slice(html.indexOf('id="' + spec.card + '"') - 3000, html.indexOf('id="' + spec.card + '"') + 6000)));
  const max = crit.reduce((s, c) => s + c.w, 0);
  return { route, crit, score: Math.round(crit.reduce((s, c) => s + c.w * c.s, 0) / max * 100) };
}

const dates = ['2026-02-15', '2026-03-20', '2026-04-20', '2026-05-12', '2026-05-25', '2026-07-10', '2026-09-25', '2026-10-24', '2026-12-10'];
const card = (p, b, t, w) => ({ badge: p.text(b), title: p.text(t), why: p.text(w) });

const tools = [
  shared('michigan-soil-temperature', {
    card: 'soilCard', refineFirst: 'soilForSet', chart: 'soilChart', share: 'soilShare', shareOut: 'soilShareOut', takeaway: null, action: /\b(sow|wait|check|stays?)\b/i,
    sources: /enviroweather\.msu\.edu[\s\S]*open-meteo\.com[\s\S]*canr\.msu\.edu/,
    fetch: today => soilFetch({ today }),
    answer: p => ({ ...card(p, 'soilBadge', 'soilTitle', 'soilWhy'), facts: p.text('soilFacts') }),
    personalize: p => p.set('soilPlace', '49783'),
    refine: p => p.choose('soilFor', p.document.querySelector('input[name="soilFor"]:checked').attrs.value === '60' ? '40' : '60'),
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('soilTitle') + ' ' + p.text('soilWhy')]; }),
    correctName: 'History rebuilds from the measured record; the adjusted forecast recovers a known model bias; dates never contradict the readings',
    correct: load => {
      const fs_ = fs.readFileSync(path.join(root, 'public/assets/garden-tools/michigan-soil-data.js'), 'utf8');
      const rebuilt = renderSoil(buildSoil(SOIL_RAW)) === fs_;
      const p = load({ today: '2026-05-08' }); const S = p.ctx.MISoil, st = S.station('flt');
      // A model that runs 2 F cold is corrected exactly, and the forecast date equals the truth's date.
      const live = (today, bias) => { const q = loadTool(file('michigan-soil-temperature'), { today, fetch: soilFetch({ today, modelBias: bias }) }); return q; };
      let exact = true, ordered = true, honest = true; const seen = new Set();
      for (const today of ['2026-04-01', '2026-04-20', '2026-05-08', '2026-05-20']) for (const bias of [-3, 0, 4]) {
        const q = live(today, bias), A = q.ctx.MISoil, sid = A.nearest([43.643, -83.921]).station;
        for (const t of [40, 60]) {
          const msu = soilFetch({ today, modelBias: bias }), base = 'https://api.enviroweather.msu.edu/rm-api/api/run?stationCode=' + sid.id + '&dateStart=03/01/2026&selectDate=' + today.slice(5, 7) + '/' + today.slice(8) + '/2026';
          const measured = A.fromMSU(msu(base).body), model = A.fromModel(msu('https://api.open-meteo.com/v1/forecast?latitude=' + sid.lat + '&longitude=' + sid.lon + '&past_days=7&forecast_days=16').body);
          const a = A.assess(sid, t, today, { measured, model });
          if (!a.bias || Math.abs(a.bias.offset - bias) > 0.05) exact = false;
          // Truth: the same rule over the true values through the end of the forecast window.
          const truthSeries = measured.filter(r => r.iso < today).map(r => ({ iso: r.iso, t: r.t })).concat(model.filter(r => r.iso >= today).map(r => ({ iso: r.iso, t: r.t + bias })));
          const want = A.settledLive(truthSeries, A.THRESHOLDS[t]);
          seen.add(a.code); const got = a.code === 'READY' ? a.since : a.code === 'SOON' ? a.on : null;
          if ((want ? want.iso : null) !== got) ordered = false;
          if (a.code === 'READY' && !(a.last.t >= t || (t === 60 && a.last.t > 60))) honest = false;
          if (a.code === 'NOT_YET' && A.warm(a.last.t, A.THRESHOLDS[t]) ) honest = false;
        }
      }
      const off = load({ today: '2026-04-20', fetch: soilFetch({ today: '2026-04-20', failMSU: true }) });
      const offline = off.text('soilBadge') === 'Typical spring' && /could not be loaded/.test(off.text('soilWhy')) && !/Forecast\b/.test(off.text('soilBadge'));
      if (process.env.SOIL_DEBUG) console.log({ rebuilt, exact, ordered, honest, offline, seen: [...seen] });
      return rebuilt && exact && ordered && honest && offline && ['READY', 'SOON', 'NOT_YET'].every(c => seen.has(c)) && st && /QC: \{/.test(fs_);
    }
  }),
  shared('michigan-gardening', {
    card: 'pnCard', refineFirst: 'pnSoil', chart: 'pnTimeline', share: 'pnShare', shareOut: 'pnShareOut', takeaway: 'pnIcs', action: /\b(Start|Plant|plant|Sow|sow|start|harden|Harden|plan|Plan)\b/,
    sources: /canr\.msu\.edu/,
    answer: p => ({ ...card(p, 'pnBadge', 'pnTitle', 'pnWhy'), week: p.text('pnWeek'), rows: p.text('pnRows') }),
    personalize: p => p.set('pnPlace', '49783'),
    refine: p => { p.choose('pnWork', 'yes'); p.set('pnSoil', '62', 'input'); },
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('pnTitle') + ' ' + p.text('pnWhy')]; }),
    correctName: 'MSU rules applied to station dates; unsourced crops and fall dates are NOT REPORTED',
    correct: load => {
      const p = load({ today: '2026-03-20' }); const E = p.ctx.PlantNow, F = p.ctx.MIFrost, K = p.ctx.GardenKit;
      const st = F.station('bay-city'), open = K.parse(st.p25), c = id => E.CROPS.find(x => x.id === id);
      const flips = ['WAIT', 'START_INDOORS', 'HARDEN_OFF', 'TRANSPLANT'].join() === [open - 60, open - 50, open - 3, open].map(d => E.cropStatus(c('tomatoes'), st, d, {}).code).join();
      const nr = ['zinnias'].every(id => { const r = E.cropStatus(c(id), st, open, {}); return r.code === 'GUIDE' && !r.windows.length && /regional/.test(r.detail); });
      const noFall = E.frostOf(F.station('adrian')).fall === null;
      const garlic = E.cropStatus(c('garlic'), st, K.parse('Nov 1'), {});
      const fall = E.cropStatus(c('kale'), st, K.parse('Aug 1'), {});
      return flips && nr && noFall && garlic.code === 'PLAN_GARLIC' && fall.code === 'PLAN_FALL' && /start .*tomatoes indoors/i.test(p.text('pnTitle'));
    }
  }),
  shared('zone-6a-planting-calendar', {
    card: 'weekCard', refineFirst: 'customLF', chart: 'timeline', share: 'shareBtn', shareOut: 'shareOut', takeaway: 'icsBtn', action: /\b(Start|Plant|Sow|tend|order)\b/,
    sources: /canr\.msu\.edu/,
    answer: p => ({ ...card(p, 'weekBadge', 'weekTitle', 'weekWhy'), crop: p.text('cropTitle') + p.text('cropSteps') }),
    personalize: p => p.set('citySel', 'vanderbilt'),
    refine: p => p.choose('mode', 'cautious'),
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('weekTitle') + ' ' + p.text('weekWhy'), p.text('cropTitle') + '. ' + p.text('cropNow')]; }),
    correctName: 'Calendar shares source-qualified engine results and does not invent missing fall dates',
    correct: load => {
      const p=load(), E=p.ctx.PlantNow, F=p.ctx.MIFrost, K=p.ctx.GardenKit;
      const st=F.station('alpena-wso'), day=K.parse('Apr 15'), reference=K.parse(st.p50);
      const r=E.calendarEntry(st,'Tomatoes',day,{springDay:reference});
      p.set('citySel','alpena-wso');const row=p.$('tb-veg').children[0].children.map(n=>n.textContent);
      p.set('citySel','adrian');
      return row[1]===K.range(r.windows[0].from,r.windows[0].to) && /Not reported/.test(p.text('frostFacts')) && F.CROPS.every(c=>E.calendarEntry(st,c.n,day).code!=='NOT_REPORTED');
    }
  }),
  shared('michigan-frost-dates', {
    card: 'frostCard', refineFirst: 'plantDate', chart: 'riskChart', share: 'shareBtn', shareOut: 'shareOut', takeaway: 'icsBtn', action: /\b(plant|wait|cover|Plant)\b/,
    sources: /canr\.msu\.edu/,
    answer: p => ({ ...card(p, 'frostBadge', 'frostTitle', 'frostWhy'), risk: card(p, 'riskBadge', 'riskTitle', 'riskWhy') }),
    personalize: p => p.set('stationSel', 'grayling'),
    refine: p => p.set('plantDate', '2026-05-20'),
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('frostTitle') + ' ' + p.text('frostWhy'), p.text('riskTitle') + ' ' + p.text('riskWhy')]; }),
    correctName: 'Historical frost evidence uses only the three published probabilities, handles dates strictly and omits unsupported fall references',
    correct: load => {
      const p=load(),F=p.ctx.MIFrost,K=p.ctx.GardenKit,E=p.ctx.MIFrostEvidence;
      const valid=F.STATIONS.every(st=>{
        const a=K.parse(st.p75),m=K.parse(st.p50),c=K.parse(st.p25),last=K.parse(st.lx);
        const matches=[[a,75],[m,50],[c,25]].every(([d,v])=>E.spring(st,d).probability===v);
        const noInvented=Array.from({length:365},(_,d)=>d).every(d=>{
          const r=E.spring(st,d);
          return (r.probability===null||[a,m,c].includes(d)) &&
            (d<=K.parse('Jul 31')||r.code==='OUT_OF_SEASON') &&
            (d<=c||r.probability===null);
        });
        return matches&&a<m&&m<c&&c<=last&&noInvented&&
          E.calendar(st).length===(E.fall(st)===null?3:4);
      });
      p.set('stationSel','adrian');p.set('plantDate','2026-05-25');
      const missing=/Not reported/.test(p.text('frostFacts'));
      p.click('icsBtn');const cal=p.doc.downloads.at(-1)||'';
      const invalid=['2026-02-29','2026-04-31','2026-00-05','1999-12-31','2101-01-01'].every(d=>E.strictDate(d)===null);
      const leap=E.strictDate('2028-02-29')?.label==='Feb 29';
      const rollover=E.today(new Date('2027-01-01T02:00:00Z')).iso==='2026-12-31';
      const bay=F.station('bay-city');
      return valid&&missing&&invalid&&leap&&rollover&&
        E.FALL_PUBLISHED.length===42&&E.exportYear(bay,null,E.strictDate('2026-12-31'))===2027&&
        E.exportYear(bay,E.strictDate('2028-05-02'),E.strictDate('2026-12-31'))===2028&&
        (cal.match(/BEGIN:VEVENT/g)||[]).length===3&&!/Approximate first fall frost/.test(cal)&&
        /Jun 20/.test(p.html)&&p.$('springTable')&&(p.html.match(/<tr data-n=/g)||[]).length===78;
    }
  }),
  shared('when-to-plant-tomatoes-michigan', {
    card: 'tCard', refineFirst: 'tDate', chart: 'tTimeline', share: 'tShare', shareOut: 'tShareOut', takeaway: 'tIcs', action: /\b(plant|wait|start|harden|keep|Plant)\b/i,
    sources: /Source|MSU Extension|Extension/,
    answer: p => card(p, 'tBadge', 'tTitle', 'tWhy'),
    personalize: p => p.set('tStation', 'houghton-lake'),
    refine: p => { p.set('tDate', '2026-05-24'); p.set('tSoil', '55', 'input'); },
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('tTitle') + ' ' + p.text('tWhy')]; }),
    correctName: 'Seed start, harden off and plant out come in order, and readings flip the answer correctly',
    correct: load => {
      const p = load({ today: '2026-05-22' }); const ok = [];
      const st = p.ctx.MIFrost.STATIONS; let ordered = true;
      for (const s of st) { p.set('tStation', s.s); const t = p.texts('#tSteps li').slice(0, 3).join(' '); if (!/Start seeds.*Harden off.*Plant out/.test(t)) ordered = false; }
      p.set('tStation', 'bay-city');
      p.set('tSoil', '55', 'input'); ok.push(/Wait/i.test(p.text('tBadge')));
      p.set('tSoil', '64', 'input'); p.set('tLow', '30', 'input'); ok.push(p.text('tBadge') === 'Wait');
      p.set('tLow', '55', 'input'); ok.push(p.text('tBadge') === 'Plant today');
      return ordered && ok.every(Boolean) && /id="tomato-quick-answer"/.test(p.html);
    }
  }),
  shared('seed-starting-guide', {
    card: 'ssCard', refineFirst: 'ssLF', chart: 'ssTimeline', share: 'ssShare', shareOut: 'ssShareOut', takeaway: 'ssIcs', action: /\b(Start|Plant|Sow|start|sow)\b/,
    sources: /planthardiness\.ars\.usda\.gov/,
    answer: p => ({ ...card(p, 'ssBadge', 'ssTitle', 'ssWhy'), facts: p.text('ssFacts') }),
    personalize: p => p.$('zoneBtns').children.find(b => b.attrs['data-zone'] === '4b').dispatch('click'),
    refine: p => p.set('ssLF', '2026-05-12'),
    samples: load => dates.flatMap(d => { const p = load({ today: d }); return [p.text('ssTitle') + ' ' + p.text('ssWhy')]; }),
    correctName: 'Zone frost dates run in order (colder zones later), and the intro sits below the site header',
    correct: load => {
      const p = load(); const Z = vm.runInContext('ZONES', p.ctx), K = p.ctx.GardenKit; const keys = Object.keys(Z);
      let mono = true; for (let i = 1; i < keys.length; i++) if (K.parse(Z[keys[i]].last) > K.parse(Z[keys[i - 1]].last) || K.parse(Z[keys[i]].first) < K.parse(Z[keys[i - 1]].first)) mono = false;
      const head = p.html.slice(p.html.indexOf('<header'), p.html.indexOf('</header>'));
      return mono && !/<h2|<p>Starting seeds/.test(head) && !/>, </.test(p.$('tableArea').textContent);
    }
  }),
  shared('companion-planting-zone-6a', {
    card: 'cpCard', refineFirst: 'cpPick', chart: 'cpWeb', share: 'cpShare', shareOut: 'cpShareOut', takeaway: null, action: /\b(Keep|Add|Give|grow)\b/,
    sources: /canr\.msu\.edu/,
    answer: p => card(p, 'cpBadge', 'cpTitle', 'cpWhy'),
    personalize: p => p.choose('cpPlant', 'cucumber'),
    refine: p => { const c = p.$('cp-corn'); c.checked = true; c.dispatch('change'); },
    samples: load => ['tomato', 'onion', 'brassica', 'strawberry', 'tomato,corn', 'corn,bean,squash', 'tomato,pepper', 'fennel', 'cucumber,dill,radish', 'onion,bean,carrot']
      .map(b => { const p = load({ search: '?bed=' + b }); return p.text('cpTitle') + ' ' + p.text('cpWhy'); }),
    correctName: 'Every pairing is one the guide states: symmetric, fennel kept alone, rated pairs only from its evidence sections, tomato row matches its table',
    correct: load => {
      const p = load(), C = p.ctx.CompanionBed, ids = C.PLANTS.map(x => x.id);
      const rated = new Set(['tomato|basil', 'tomato|marigold', 'corn|bean', 'bean|squash', 'corn|squash', 'brassica|nasturtium', 'cucumber|dill', 'bean|carrot',
        'tomato|borage', 'pepper|borage', 'squash|borage', 'squash|radish', 'tomato|corn', 'onion|bean', 'onion|pea', 'tomato|brassica'].map(k => C.key(...k.split('|'))));
      let ok = Object.values(C.REL).every(r => ids.includes(r.a) && ids.includes(r.b) && (!r.evidence || rated.has(C.key(r.a, r.b)) || r.a === 'fennel' || r.b === 'fennel'));
      for (const a of ids) for (const b of ids) if (a !== b) { const x = C.relation(a, b), y = C.relation(b, a); if (!!x !== !!y || (x && x.kind !== y.kind)) ok = false; }
      ok = ok && ids.filter(i => i !== 'fennel').every(i => C.relation(i, 'fennel').kind === 'avoid');
      const t = C.check(['tomato'], {}); const friends = t.friends.map(f => f.id), foes = t.foes.map(f => f.b);
      ok = ok && ['basil', 'marigold', 'borage', 'carrot', 'parsley'].every(i => friends.includes(i)) && ['fennel', 'corn', 'brassica'].every(i => foes.includes(i));
      ok = ok && /earworm/.test(C.relation('tomato', 'corn').why) && !/Tomatoes \(vine borer\)/.test(p.html);
      ok = ok && C.relation('tomato', 'brassica', false).kind === 'avoid' && C.relation('tomato', 'brassica', true).kind === 'caution';
      const mixed = C.check(['tomato', 'corn', 'basil'], {}); ok = ok && !mixed.add.some(a => a.id === 'corn' || a.id === 'tomato') && mixed.add.every(a => C.PLANTS.find(x => x.id === a.id).group === 'helper');
      return ok;
    }
  }),
  shared('heirloom-variety-matchmaker', {
    card: 'mmCard', refineFirst: 'mmForm', chart: 'mmChart', share: 'mmShare', shareOut: 'mmShareOut', takeaway: null, action: /\b(tomato|kale|bean|lettuce|carrot|pepper|cucumber|melon|pumpkin|cherry)\b/i,
    sources: /seedsavers\.org/,
    answer: p => ({ title: p.text('mmTitle'), badge: p.text('mmBadge'), why: p.text('mmAssume') }),
    personalize: p => p.choose('zone', '3-4'),
    refine: p => p.choose('space', 'balcony'),
    samples: load => { const out = []; for (const z of ['3-4', '5', '6a', '6b-7']) for (const sp of ['large', 'balcony']) { const p = load(); p.choose('zone', z); p.choose('space', sp); out.push(p.text('mmTitle') + ' ' + p.texts('.mm-why li').slice(0, 3).join(' ')); } return out; },
    correctName: 'All 1024 answer combinations respect sunlight and space, explicit uncertainty, and browser/API parity',
    correct: load => {
      const p=load(),M=p.ctx.HeirloomMatch;
      const api=M.chooseVarieties({zone:'Zone 6a',sun:'Full sun',space:'Medium in-ground garden',experience:'Beginner',goal:'Best flavor'});
      let ok=api.length===3;
      for(const zone of ['3-4','5','6a','6b-7'])for(const sun of ['full','mostly','partial','shade'])for(const space of ['large','medium','raised','balcony'])for(const experience of ['beginner','intermediate','experienced','expert'])for(const goal of ['flavor','seed','yield','rare']){
        const a={zone,sun,space,experience,goal},r=M.match(a),v=r.varieties,c=r.alternatives;
        const compatible=M.varieties.filter(x=>x.spaces.includes(space)&&x.sun<=r.answers.sunMin);
        if(v.length!==Math.min(3,compatible.length)||new Set([...v,...c].map(x=>x.name)).size!==v.length+c.length||v.length+c.length>3||
           v.some(x=>!x.fits.sun||!x.fits.space||x.fits.season!==null||x.fit!=='screened')||
           c.some(x=>x.fits.sun||!x.fits.space||x.fit!=='conditional')||
           JSON.stringify(M.chooseVarieties(a).map(x=>x.name))!==JSON.stringify(v.map(x=>x.name)))ok=false;
      }
      p.choose('sun','shade');
      return ok&&p.text('mmBadge')==='No confirmed match'&&p.$('mmList').children.length===0&&
        M.match({zone:'invented',sun:'full',space:'large',experience:'beginner',goal:'flavor'}).status==='INVALID'&&
        !/fetch\('\/api\/matchmaker'/.test(p.html);
    }
  })
];

let worst = 100;
console.log('Garden tools: shared value function (automated behavioural proxy, NOT human research)');
console.log('-'.repeat(78));
for (const t of tools) {
  worst = Math.min(worst, t.score);
  const dims = {}; for (const c of t.crit) { dims[c.dim] ??= [0, 0]; dims[c.dim][0] += c.w * c.s; dims[c.dim][1] += c.w; }
  console.log(String(t.score).padStart(3) + '  ' + t.route.padEnd(34) + Object.entries(dims).map(([k, v]) => k.split(' ')[0] + ' ' + Math.round(v[0]) + '/' + v[1]).join('  '));
  for (const c of t.crit.filter(c => c.s < 1)) console.log('       -' + Math.round(c.w * (1 - c.s) * 10) / 10 + ' ' + c.dim + ': ' + c.name + (c.note ? ' (' + c.note + ')' : ''));
}
console.log('-'.repeat(78));
console.log('LOWEST ' + worst + '   (gate: every tool >= 90)');
if (process.argv.includes('--check') && worst < 90) process.exitCode = 1;
