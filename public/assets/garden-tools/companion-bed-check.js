/* Companion planting bed check for /companion-planting-zone-6a/.
 * Every pairing below is one this guide already states: in its evidence sections (rated Strong,
 * Good or Moderate, the guide's own labels), or only in its bed plans and quick reference table
 * ("Not rated"). Nothing here adds a pairing the page does not make. No network calls. */
(function (root) {
  var PLANTS = [
    ['tomato', 'Tomatoes', 'veg'], ['pepper', 'Peppers', 'veg'], ['cucumber', 'Cucumbers', 'veg'],
    ['squash', 'Squash and zucchini', 'veg'], ['bean', 'Beans', 'veg'], ['pea', 'Peas', 'veg'],
    ['corn', 'Corn', 'veg'], ['brassica', 'Cabbage, broccoli and kale', 'veg'], ['carrot', 'Carrots', 'veg'],
    ['onion', 'Onions and garlic', 'veg'], ['potato', 'Potatoes', 'veg'], ['beet', 'Beets', 'veg'],
    ['strawberry', 'Strawberries', 'veg'], ['radish', 'Radishes', 'veg'], ['celery', 'Celery', 'veg'],
    ['basil', 'Basil', 'helper'], ['parsley', 'Parsley', 'helper'], ['dill', 'Dill', 'helper'],
    ['mint', 'Mint (in a pot)', 'helper'], ['chives', 'Chives and leeks', 'helper'], ['sage', 'Sage', 'helper'],
    ['marigold', 'French marigolds', 'helper'], ['borage', 'Borage', 'helper'], ['nasturtium', 'Nasturtiums', 'helper'],
    ['sunflower', 'Sunflowers', 'helper'], ['fennel', 'Fennel', 'helper']
  ].map(function (p) { return { id: p[0], name: p[1], group: p[2] }; });
  var BY = {}; PLANTS.forEach(function (p) { BY[p.id] = p; });
  // Names as they read inside a sentence.
  var SHORT = { tomato: 'tomatoes', pepper: 'peppers', cucumber: 'cucumbers', squash: 'squash', bean: 'beans', pea: 'peas',
    corn: 'corn', brassica: 'the cabbage family', carrot: 'carrots', onion: 'onions and garlic', potato: 'potatoes', beet: 'beets',
    strawberry: 'strawberries', radish: 'radishes', celery: 'celery', basil: 'basil', parsley: 'parsley', dill: 'dill', mint: 'mint',
    chives: 'chives', sage: 'sage', marigold: 'French marigolds', borage: 'borage', nasturtium: 'nasturtiums', sunflower: 'sunflowers', fennel: 'fennel' };
  var LABEL = function (id) { return BY[id].name.replace(/ \(in a pot\)/, '').replace(/, broccoli and kale/, ' family'); };

  var LISTED_GOOD = 'Listed as a good pairing in the quick reference.';
  var LISTED_BAD = 'Listed as a poor pairing in the quick reference.';
  // [a, b, kind, why, evidence]. kind: good | avoid | crowded (avoid only when the bed is tight).
  var RAW = [
    ['tomato', 'basil', 'good', 'Basil can confuse thrips and aphids around tomatoes, and both want warm soil and full sun.', 'Moderate'],
    ['tomato', 'marigold', 'good', 'French marigolds hold down soil nematodes and draw aphids off the tomatoes.', 'Strong'],
    ['corn', 'bean', 'good', 'Corn holds up pole beans, and the beans fix nitrogen the corn needs.', 'Strong'],
    ['bean', 'squash', 'good', 'Squash leaves shade the soil and hold down weeds around the beans.', 'Strong'],
    ['corn', 'squash', 'good', 'Squash leaves shade the soil, hold down weeds and keep moisture in under the corn.', 'Strong'],
    ['brassica', 'nasturtium', 'good', 'Nasturtiums pull aphids off the cabbage family and show you the problem early.', 'Strong'],
    ['cucumber', 'dill', 'good', 'Dill flowers draw small wasps that attack cucumber beetles and aphids. Have it blooming by July.', 'Good'],
    ['bean', 'carrot', 'good', 'Beans add nitrogen, carrot roots loosen the soil, and neither crowds the other.', 'Good'],
    ['tomato', 'borage', 'good', 'Borage brings bumblebees, and bumblebees pollinate tomatoes.', 'Strong'],
    ['pepper', 'borage', 'good', 'Borage brings bumblebees, and bumblebees pollinate peppers.', 'Strong'],
    ['squash', 'borage', 'good', 'Borage brings bumblebees, and bumblebees pollinate squash.', 'Strong'],
    ['squash', 'radish', 'good', 'Radishes around the base of squash may keep squash vine borers from laying eggs in late June and July.', 'Moderate'],
    ['tomato', 'parsley', 'good', 'Parsley draws helpful insects and does not compete with the tomatoes.', null],
    ['tomato', 'carrot', 'good', 'Plant carrots between tomatoes and pull them before the tomato leaves close over.', null],
    ['pepper', 'basil', 'good', LISTED_GOOD, null], ['pepper', 'carrot', 'good', LISTED_GOOD, null],
    ['pepper', 'marigold', 'good', LISTED_GOOD, null],
    ['cucumber', 'borage', 'good', 'Borage brings bumblebees to the cucumber bed.', null],
    ['cucumber', 'radish', 'good', 'Radishes work as a trap crop for cucumber beetles.', null],
    ['cucumber', 'marigold', 'good', 'Marigolds around the edge of the bed draw helpful insects.', null],
    ['cucumber', 'bean', 'good', LISTED_GOOD, null], ['cucumber', 'nasturtium', 'good', LISTED_GOOD, null],
    ['squash', 'nasturtium', 'good', LISTED_GOOD, null], ['bean', 'celery', 'good', LISTED_GOOD, null],
    ['bean', 'beet', 'good', LISTED_GOOD, null],
    ['corn', 'sunflower', 'good', 'Sunflowers along the north edge add food for pollinators.', null],
    ['brassica', 'dill', 'good', 'Dill draws small wasps that attack cabbage worms.', null],
    ['brassica', 'mint', 'good', 'Mint can throw off aphids and cabbage moths. It spreads hard, so keep it in a pot.', null],
    ['brassica', 'celery', 'good', 'Celery is said to keep cabbage white butterflies away.', null],
    ['brassica', 'marigold', 'good', LISTED_GOOD, null], ['carrot', 'chives', 'good', LISTED_GOOD, null],
    ['strawberry', 'borage', 'good', LISTED_GOOD, null],
    ['tomato', 'corn', 'avoid', 'Corn earworm feeds on both crops, so side by side they share the pest. Put them on opposite sides of the yard.', 'Strong'],
    ['onion', 'bean', 'avoid', 'Onions and garlic hold back beans planted close by. Keep them in separate parts of the bed.', 'Moderate'],
    ['onion', 'pea', 'avoid', 'Onions and garlic hold back peas planted close by. Keep them in separate parts of the bed.', 'Moderate'],
    ['tomato', 'brassica', 'crowded', 'Both are heavy feeders and fight over nutrients when crowded. Separate beds also keep blight and cabbage worm work simpler.', 'Good'],
    ['pepper', 'brassica', 'avoid', LISTED_BAD, null],
    ['tomato', 'dill', 'avoid', 'The guide keeps dill away from tomatoes and uses it in the cucumber bed instead.', null],
    ['pepper', 'dill', 'avoid', 'The guide keeps dill away from peppers and uses it in the cucumber bed instead.', null],
    ['carrot', 'dill', 'avoid', 'Dill can hold back carrot seeds from sprouting.', null],
    ['cucumber', 'sage', 'avoid', 'Strong-smelling herbs like sage may get in the way of pollinators in the cucumber bed.', null],
    ['squash', 'potato', 'avoid', LISTED_BAD, null], ['squash', 'brassica', 'avoid', LISTED_BAD, null],
    ['brassica', 'strawberry', 'avoid', 'The brassica bed plan and the quick reference both keep strawberries out.', null]
  ];
  var FENNEL = 'Fennel roots give off chemicals that hold back most vegetables. Grow it alone, in a pot.';
  var MARIGOLD = 'French marigolds suit every vegetable bed and draw helpful insects.';

  var REL = {};
  function key(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  RAW.forEach(function (r) { REL[key(r[0], r[1])] = { a: r[0], b: r[1], kind: r[2], why: r[3], evidence: r[4] }; });
  PLANTS.forEach(function (p) {
    if (p.id !== 'fennel') REL[key(p.id, 'fennel')] = { a: p.id, b: 'fennel', kind: 'avoid', why: FENNEL, evidence: 'Strong' };
    if (p.group === 'veg' && !REL[key(p.id, 'marigold')]) REL[key(p.id, 'marigold')] = { a: p.id, b: 'marigold', kind: 'good', why: MARIGOLD, evidence: null };
  });

  function relation(a, b, roomy) {
    var r = REL[key(a, b)]; if (!r) return null;
    var kind = r.kind === 'crowded' ? (roomy ? 'caution' : 'avoid') : r.kind;
    var why = r.kind === 'crowded' && roomy ? 'With room between them it can work, but the guide still prefers separate beds. ' + r.why : r.why;
    return { a: a, b: b, kind: kind, why: why, evidence: r.evidence };
  }
  var RANK = { Strong: 3, Good: 2, Moderate: 1 };
  function rank(r) { return RANK[r.evidence] || 0; }
  function names(ids, more) {
    var n = ids.map(function (id) { return SHORT[id]; });
    if (more) n.push(more + ' more');
    if (n.length < 3) return n.join(' and ');
    return n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function check(bed, opts) {
    var roomy = !!(opts && opts.roomy);
    bed = bed.filter(function (id, i) { return BY[id] && bed.indexOf(id) === i; });
    var out = { bed: bed, conflicts: [], helps: [], cautions: [], unknown: 0, add: [], friends: [], foes: [] };
    for (var i = 0; i < bed.length; i++) for (var j = i + 1; j < bed.length; j++) {
      var r = relation(bed[i], bed[j], roomy);
      if (!r) out.unknown++;
      else if (r.kind === 'avoid') out.conflicts.push(r);
      else if (r.kind === 'caution') out.cautions.push(r);
      else out.helps.push(r);
    }
    out.conflicts.sort(function (x, y) { return rank(y) - rank(x); });
    out.helps.sort(function (x, y) { return rank(y) - rank(x); });
    // What could join this bed: helps at least one plant here and clashes with none.
    PLANTS.forEach(function (p) {
      if (bed.indexOf(p.id) >= 0) return;
      var good = [], bad = false;
      bed.forEach(function (b) { var r = relation(b, p.id, roomy); if (r && (r.kind === 'avoid' || r.kind === 'caution')) bad = true; else if (r && r.kind === 'good') good.push(r); });
      if (bed.length === 1) { var r1 = relation(bed[0], p.id, roomy); if (r1 && r1.kind !== 'good') out.foes.push(r1); }
      if (bed.length > 1 && p.group !== 'helper') return;
      if (!bad && good.length) out.add.push({ id: p.id, score: good.length * 10 + Math.max.apply(null, good.map(rank)), why: good[0].why, evidence: good.reduce(function (m, r) { return rank(r) > rank(m) ? r : m; }).evidence });
    });
    out.add.sort(function (x, y) { return y.score - x.score || PLANTS.indexOf(BY[x.id]) - PLANTS.indexOf(BY[y.id]); });
    out.foes.sort(function (x, y) { return rank(y) - rank(x); });
    if (bed.length === 1) out.friends = out.add.slice();
    return out;
  }

  function answer(res) {
    var bed = res.bed;
    if (!bed.length) return { badge: 'Pick a plant', title: 'Pick what is going in this bed.', why: 'Choose one plant to see its companions, or several to check them together.' };
    if (bed.length === 1 && bed[0] === 'fennel') return { badge: 'Grow alone', title: 'Fennel: grow it by itself, in a pot.', why: FENNEL + ' It still draws helpful insects from there.' };
    if (bed.length === 1) {
      var friends = res.friends.slice(0, 3).map(function (f) { return f.id; });
      var foes = res.foes.slice(0, 3).map(function (f) { return f.b; });
      var t = BY[bed[0]].name + ': grow with ' + names(friends, res.friends.length > 3 ? res.friends.length - 3 : 0) + '.';
      var w = foes.length ? 'Keep away from ' + names(foes) + '.' : 'Keep it away from fennel, which belongs alone in a pot.';
      if (!friends.length) t = BY[bed[0]].name + ': this guide lists no companions beyond French marigolds.';
      return { badge: 'Companions', title: t, why: w + ' ' + (res.friends[0] ? res.friends[0].why : '') };
    }
    if (res.conflicts.length) {
      var c = res.conflicts[0], more = res.conflicts.length - 1;
      return { badge: res.conflicts.length + (res.conflicts.length === 1 ? ' conflict' : ' conflicts'),
        title: 'Keep ' + SHORT[c.b] + ' away from ' + SHORT[c.a] + (more ? ', plus ' + more + ' more ' + (more === 1 ? 'pair' : 'pairs') + ' below.' : '.'),
        why: c.why };
    }
    var best = res.add[0], addLine = best ? ' Add ' + SHORT[best.id] + ' to help.' : '';
    if (res.cautions.length) return { badge: 'Works with room', title: 'Give these room, or use two beds.' + addLine, why: res.cautions[0].why };
    if (!res.helps.length) return { badge: 'No known conflict', title: 'Nothing in this guide says to split these up.' + addLine,
      why: 'The guide documents no pairing between these plants, good or bad.' };
    return { badge: 'Works together', title: (bed.length === 2 ? 'These two can share a bed.' : 'These ' + bed.length + ' can share a bed.') + addLine, why: res.helps[0].why };
  }

  root.CompanionBed = { PLANTS: PLANTS, REL: REL, relation: relation, check: check, answer: answer, key: key };

  // ----- page wiring (skipped when the tool markup is absent, e.g. in unit tests) -----
  var doc = root.document; if (!doc || !doc.getElementById('cpCard')) return;
  var $ = function (id) { return doc.getElementById(id); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, text) { var n = doc.createElement(tag); for (var k in attrs || {}) n.setAttribute(k, attrs[k]); if (text !== undefined) n.appendChild(doc.createTextNode(text)); return n; }
  function sv(tag, attrs, text) { var n = doc.createElementNS(SVGNS, tag); for (var k in attrs || {}) n.setAttribute(k, attrs[k]); if (text !== undefined) n.appendChild(doc.createTextNode(text)); return n; }

  var pick = $('cpPick'), vegBox = $('cpVeg'), helpBox = $('cpHelpers');
  PLANTS.forEach(function (p) {
    var id = 'cp-' + p.id, box = p.group === 'veg' ? vegBox : helpBox;
    var lab = el('label', { 'class': 'cp-chip', 'for': id });
    var inp = el('input', { type: 'checkbox', id: id, name: 'cpPlant', value: p.id });
    lab.appendChild(inp); lab.appendChild(el('span', {}, p.name)); box.appendChild(lab);
  });

  function bedNow() { return PLANTS.filter(function (p) { return $('cp-' + p.id).checked; }).map(function (p) { return p.id; }); }
  function roomyNow() { return $('cpRoomy').checked; }
  function setBed(ids) { PLANTS.forEach(function (p) { $('cp-' + p.id).checked = ids.indexOf(p.id) >= 0; }); }

  var q = new URLSearchParams(root.location.search || '');
  var start = (q.get('bed') || 'tomato').split(',').filter(function (id) { return BY[id]; });
  setBed(start.length ? start : ['tomato']);
  if (q.get('space') === 'roomy') $('cpRoomy').checked = true;

  function badgeFor(r) { return r.evidence ? r.evidence + ' evidence' : 'Not rated'; }
  function line(r, label, single) {
    var li = el('li', { 'class': 'cp-' + r.kind });
    li.appendChild(el('strong', {}, single ? label + ' ' + SHORT[r.b] + '. ' : label + ': ' + cap(SHORT[r.a]) + ' with ' + SHORT[r.b] + '. '));
    li.appendChild(doc.createTextNode(r.why + ' '));
    li.appendChild(el('span', { 'class': 'cp-ev' }, badgeFor(r)));
    return li;
  }
  function drawWeb(res) {
    var svg = $('cpWeb'); svg.replaceChildren();
    var bed = res.bed, n = bed.length, cx = 220, cy = 150, R = n > 1 ? 105 : 0, pos = {};
    bed.forEach(function (id, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(n, 1); pos[id] = [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
    res.helps.concat(res.cautions, res.conflicts).forEach(function (r) {
      var A = pos[r.a], B = pos[r.b];
      svg.appendChild(sv('line', { x1: A[0], y1: A[1], x2: B[0], y2: B[1], 'class': 'cp-edge cp-' + r.kind, 'stroke-dasharray': r.kind === 'avoid' ? '7 6' : (r.kind === 'caution' ? '2 5' : '') }));
    });
    var outer = [];
    if (n === 1) {
      var friends = res.friends.slice(0, 6), foes = res.foes.slice(0, 4), all = friends.concat(foes);
      outer = all.map(function (f, i) {
        var ang = -Math.PI / 2 + (i + 0.5) * 2 * Math.PI / all.length;
        return { id: f.id || f.b, x: cx + 150 * Math.cos(ang), y: cy + 108 * Math.sin(ang), good: i < friends.length };
      });
      outer.forEach(function (o) { svg.appendChild(sv('line', { x1: cx, y1: cy, x2: o.x, y2: o.y, 'class': 'cp-edge ' + (o.good ? 'cp-good' : 'cp-avoid'), 'stroke-dasharray': o.good ? '' : '7 6' })); });
    }
    bed.forEach(function (id) {
      var P = pos[id], bad = res.conflicts.some(function (r) { return r.a === id || r.b === id; });
      svg.appendChild(sv('circle', { cx: P[0], cy: P[1], r: 9, 'class': bad ? 'cp-node cp-node-bad' : 'cp-node' }));
      svg.appendChild(sv('text', { x: P[0], y: P[1] + (n > 1 && P[1] > cy ? 26 : -16), 'text-anchor': 'middle', 'class': 'cp-label' }, LABEL(id)));
    });
    outer.forEach(function (o) {
      svg.appendChild(sv('circle', { cx: o.x, cy: o.y, r: 6, 'class': o.good ? 'cp-node cp-node-friend' : 'cp-node cp-node-bad' }));
      svg.appendChild(sv('text', { x: o.x, y: o.y + (o.y > cy ? 20 : -11), 'text-anchor': 'middle', 'class': 'cp-label cp-label-small' }, LABEL(o.id)));
    });
  }
  function render() {
    var res = check(bedNow(), { roomy: roomyNow() }), a = answer(res);
    $('cpBadge').textContent = a.badge; $('cpTitle').textContent = a.title; $('cpWhy').textContent = a.why;
    $('cpCard').setAttribute('data-state', res.conflicts.length ? 'conflict' : (res.bed.length > 1 ? 'ok' : 'single'));
    $('cpStatus').textContent = a.badge + '. ' + a.title;
    var list = $('cpList'); list.replaceChildren();
    if (res.bed.length === 1) {
      res.friends.slice(0, 8).forEach(function (f) { list.appendChild(line({ a: res.bed[0], b: f.id, kind: 'good', why: f.why, evidence: f.evidence }, 'Grow with', true)); });
      res.foes.forEach(function (f) { list.appendChild(line(f, f.kind === 'caution' ? 'Only with room:' : 'Keep away from', true)); });
    } else {
      res.conflicts.forEach(function (r) { list.appendChild(line(r, 'Keep apart')); });
      res.cautions.forEach(function (r) { list.appendChild(line(r, 'Works with room')); });
      res.helps.forEach(function (r) { list.appendChild(line(r, 'Good together')); });
      res.add.slice(0, 3).forEach(function (f) { var li = el('li', { 'class': 'cp-add' }); li.appendChild(el('strong', {}, 'Could add: ' + SHORT[f.id] + '. ')); li.appendChild(doc.createTextNode(f.why + ' ')); li.appendChild(el('span', { 'class': 'cp-ev' }, f.evidence ? f.evidence + ' evidence' : 'Not rated')); list.appendChild(li); });
      if (res.unknown) list.appendChild(el('li', { 'class': 'cp-none' }, res.unknown + (res.unknown === 1 ? ' pair here has' : ' pairs here have') + ' no pairing in this guide, good or bad.'));
    }
    $('cpWebDesc').textContent = res.bed.length > 1
      ? 'Bed map: ' + res.helps.length + ' good pairs shown as solid lines, ' + res.conflicts.length + ' conflicts as dashed lines.'
      : 'Companion map for ' + names(res.bed) + ': companions on solid lines, plants to keep away on dashed lines.';
    drawWeb(res);
    var params = new URLSearchParams(); params.set('bed', res.bed.join(',')); if (roomyNow()) params.set('space', 'roomy');
    shareUrl = root.location.origin + root.location.pathname + '?' + params.toString();
    if (root.history && root.history.replaceState) root.history.replaceState(null, '', '?' + params.toString() + (root.location.hash || ''));
  }
  var shareUrl = '';
  pick.addEventListener('change', render);
  $('cpRoomy').addEventListener('change', render);
  $('cpClear').addEventListener('click', function () { setBed([]); render(); });
  $('cpShare').addEventListener('click', function () {
    var out = $('cpShareOut'); out.value = shareUrl;
    if (root.GardenKit && root.GardenKit.copyLink) root.GardenKit.copyLink(shareUrl, $('cpShare'), out, 'Copy link to this bed');
  });
  $('cpControls').hidden = false;
  render();
})(typeof window !== 'undefined' ? window : globalThis);
