// Piece three of the paddling engine: which take-outs lie downstream of each put-in, how far
// by river, and which dams, weirs or waterfalls sit in between. Built weekly from OpenStreetMap
// river lines, which OSM draws in the direction the water flows. Pure functions; build.mjs
// fetches. Tested in tests/paddle-float-planner.test.js.
import { waterKey, haversineKm } from './lib.mjs';

// Only the rivers that have paddle sites, by exact name, in small batches: one statewide
// request for every river line timed out on the public servers. Lines come with node ids so
// they can be joined end to end.
const escapeRegex = (x) => String(x).replace(/[\\^$.*+?()[\]{}|"]/g, '\\$&');

export function riverNames(sites) {
  return [...new Set(sites.filter((s) => s.water?.type === 'river' && s.water.name).map((s) => s.water.name.trim()))].sort();
}

export function riversQuery(names) {
  if (!Array.isArray(names) || !names.length) throw new Error('riversQuery needs river names');
  const pattern = names.map(escapeRegex).join('|');
  return `[out:json][timeout:300];
area["ISO3166-2"="US-MI"][admin_level=4]->.mi;
way["waterway"~"^(river|canal)$"]["name"~"^(${pattern})$"](area.mi);
out body geom;`;
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const CELL = 100; // grid cells of 0.01 degree, about 1 km
const cellKey = (lat, lon) => `${Math.floor(lat * CELL)}:${Math.floor(lon * CELL)}`;

export function buildGraph(elements) {
  const edges = [], out = new Map(), grid = new Map();
  for (const el of elements ?? []) {
    if (el?.type !== 'way' || !Array.isArray(el.nodes) || !Array.isArray(el.geometry) || el.nodes.length !== el.geometry.length || el.nodes.length < 2) continue;
    const name = el.tags?.name;
    const key = waterKey(name);
    if (!key) continue;
    for (let i = 0; i + 1 < el.nodes.length; i++) {
      const p = el.geometry[i], q = el.geometry[i + 1];
      if (!Number.isFinite(p?.lat) || !Number.isFinite(q?.lat)) continue;
      const idx = edges.length;
      edges.push({ a: el.nodes[i], b: el.nodes[i + 1], p, q, m: haversineKm(p, q) * 1000, key, name, way: el.id });
      if (!out.has(el.nodes[i])) out.set(el.nodes[i], []);
      out.get(el.nodes[i]).push(idx);
      // Index every grid cell the segment passes through, so long straight segments are found.
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(q.lat - p.lat), Math.abs(q.lon - p.lon)) * CELL * 2));
      const cells = new Set();
      for (let k = 0; k <= steps; k++) cells.add(cellKey(p.lat + (q.lat - p.lat) * k / steps, p.lon + (q.lon - p.lon) * k / steps));
      for (const c of cells) { if (!grid.has(c)) grid.set(c, []); grid.get(c).push(idx); }
    }
  }
  return { edges, out, grid };
}

// Nearest point on a segment, flat-earth (fine at these distances): metres and fraction 0..1.
function onSegment(pt, p, q) {
  const kx = 111320 * Math.cos(pt.lat * Math.PI / 180), ky = 110540;
  const ax = (p.lon - pt.lon) * kx, ay = (p.lat - pt.lat) * ky, bx = (q.lon - pt.lon) * kx, by = (q.lat - pt.lat) * ky;
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return { d: Math.hypot(ax + t * dx, ay + t * dy), t };
}

// Place a point on the river with the same name (or any river when key is null).
export function snap(graph, pt, key, maxMeters) {
  let best = null;
  const cy = Math.floor(pt.lat * CELL), cx = Math.floor(pt.lon * CELL);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    for (const i of graph.grid.get(`${cy + dy}:${cx + dx}`) ?? []) {
      const e = graph.edges[i];
      if (key && e.key !== key) continue;
      const { d, t } = onSegment(pt, e.p, e.q);
      if (d <= maxMeters && (!best || d < best.d)) best = { edge: i, t, d };
    }
  }
  return best;
}

// Walk downstream from a placed point along the same named river, collecting stops placed on
// the edges passed. Stops at the end of the river, a loop, a split it cannot follow, or maxKm.
export function walkDownstream(graph, start, stopsByEdge, { maxKm = 60 } = {}) {
  const found = [];
  const key = graph.edges[start.edge].key;
  const seen = new Set();
  let edge = start.edge, from = start.t, done = 0;
  while (edge !== undefined && !seen.has(edge) && done <= maxKm * 1000) {
    seen.add(edge);
    const e = graph.edges[edge];
    for (const s of stopsByEdge.get(edge) ?? []) {
      if (s.t > from || (edge !== start.edge && s.t >= from)) found.push({ ...s, km: Math.round((done + (s.t - from) * e.m) / 100) / 10 });
    }
    done += (1 - from) * e.m;
    from = 0;
    const next = (graph.out.get(e.b) ?? []).filter((i) => graph.edges[i].key === key && !seen.has(i));
    edge = next[0];
  }
  return found.filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km);
}

// For every river put-in: the take-outs downstream on the same river within maxKm, and the
// hazards between the put-in and each take-out.
export function computeFloats(sites, hazards, graph, { siteMeters = 150, hazardMeters = 100, maxKm = 60 } = {}) {
  const stopsByEdge = new Map();
  const add = (edge, stop) => { if (!stopsByEdge.has(edge)) stopsByEdge.set(edge, []); stopsByEdge.get(edge).push(stop); };
  const placed = new Map();
  let sitesPlaced = 0, hazardsPlaced = 0;
  for (const s of sites) {
    if (s.water?.type !== 'river' || !s.water.name) continue;
    const at = snap(graph, s, waterKey(s.water.name), siteMeters);
    if (!at) continue;
    placed.set(s.id, at);
    sitesPlaced++;
    if (s.takeOut !== false) add(at.edge, { type: 'site', id: s.id, t: at.t });
  }
  for (const h of hazards) {
    const at = snap(graph, h, null, hazardMeters);
    if (!at) continue;
    hazardsPlaced++;
    add(at.edge, { type: 'hazard', id: h.id, kind: h.kind, name: h.name ?? null, t: at.t });
  }
  const floats = {};
  let legs = 0;
  for (const s of sites) {
    const at = placed.get(s.id);
    if (!at || s.putIn === false) continue;
    const stops = walkDownstream(graph, at, stopsByEdge, { maxKm });
    const out = [];
    const passed = [];
    for (const stop of stops) {
      if (stop.type === 'hazard') { passed.push({ id: stop.id, kind: stop.kind, name: stop.name, km: stop.km }); continue; }
      if (stop.id === s.id || stop.km < 0.3) continue; // the same launch, or one across the parking lot
      out.push({ to: stop.id, km: stop.km, hazards: passed.map((h) => ({ ...h })) });
    }
    if (out.length) { floats[s.id] = { river: graph.edges[at.edge].name, legs: out }; legs += out.length; }
  }
  return { floats, stats: { riverEdges: graph.edges.length, sitesPlaced, hazardsPlaced, putInsWithTakeOuts: Object.keys(floats).length, legs } };
}

// River lines from a Geofabrik Michigan extract, filtered by osmium and written as OPL with
// node locations (osmium add-locations-to-ways -f opl). This avoids the public Overpass servers,
// which can be down for hours. Returns elements in the same shape as Overpass "out body geom".
const oplUnescape = (s) => s.replace(/%([0-9a-fA-F]+)%/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));

export function parseOplWays(text, names = null) {
  const keep = names ? new Set([...names].map((n) => n.trim())) : null;
  const elements = [];
  for (const line of String(text).split('\n')) {
    if (!line.startsWith('w')) continue;
    const fields = line.split(' ');
    const id = Number(fields[0].slice(1));
    const tagField = fields.find((f) => f.startsWith('T')) ?? 'T';
    const nodeField = fields.find((f) => f.startsWith('N')) ?? 'N';
    const tags = {};
    for (const kv of tagField.slice(1).split(',')) {
      if (!kv) continue;
      const i = kv.indexOf('=');
      if (i > 0) tags[oplUnescape(kv.slice(0, i))] = oplUnescape(kv.slice(i + 1));
    }
    if (!/^(river|canal)$/.test(tags.waterway ?? '') || !tags.name) continue;
    if (keep && !keep.has(tags.name.trim())) continue;
    const nodes = [], geometry = [];
    let ok = true;
    for (const ref of nodeField.slice(1).split(',')) {
      const m = /^n(-?\d+)x(-?[\d.]+)y(-?[\d.]+)$/.exec(ref);
      if (!m) { ok = false; break; }
      nodes.push(Number(m[1]));
      geometry.push({ lat: Number(m[3]), lon: Number(m[2]) });
    }
    if (ok && nodes.length >= 2) elements.push({ type: 'way', id, tags, nodes, geometry });
  }
  return elements;
}
