// Turns a packed part list into an ordered build: steps, sub-assemblies and numbered bags.
import { PARTS, footprint } from '../data/parts.js';

const MAX_STEP = 8;      // most parts added in one step
const MAX_TYPES = 6;     // most different part/colour combos in one step's callout
const COMPACT_SUB = 6;   // sub-assemblies this small are drawn as a callout panel

function center(p) {
  const [w, d] = footprint(PARTS[p.p], p.r);
  return [p.x + w / 2, p.z + d / 2];
}

function typeCount(parts, idx) {
  return new Set(idx.map(i => parts[i].p + '|' + parts[i].c)).size;
}

// Split one layer's parts into spatially coherent chunks.
function chunkLayer(parts, idx) {
  if (idx.length <= MAX_STEP && typeCount(parts, idx) <= MAX_TYPES) return [idx];
  let cx = 0, cz = 0;
  for (const i of idx) { const [x, z] = center(parts[i]); cx += x; cz += z; }
  cx /= idx.length; cz /= idx.length;
  // sweep around the centre, starting at the front-left
  const ang = i => { const [x, z] = center(parts[i]); let a = Math.atan2(z - cz, x - cx) - Math.PI * 0.75; while (a < 0) a += Math.PI * 2; return a; };
  const sorted = idx.slice().sort((a, b) => ang(a) - ang(b));
  const n = Math.ceil(sorted.length / MAX_STEP);
  const size = Math.ceil(sorted.length / n);
  const out = [];
  let cur = [];
  for (const i of sorted) {
    cur.push(i);
    if (cur.length >= size || (cur.length >= 3 && typeCount(parts, cur) >= MAX_TYPES)) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

function rowSteps(parts, idx) {
  const sorted = idx.slice().sort((a, b) => parts[a].z - parts[b].z || parts[a].x - parts[b].x);
  const out = [];
  for (let i = 0; i < sorted.length; i += MAX_STEP) out.push({ parts: sorted.slice(i, i + MAX_STEP), y: parts[sorted[i]].y });
  return out;
}

function layerSteps(parts, idx, kind) {
  if (kind === 'mosaic') return rowSteps(parts, idx);
  const byY = new Map();
  for (const i of idx) { const y = parts[i].y; if (!byY.has(y)) byY.set(y, []); byY.get(y).push(i); }
  const ys = [...byY.keys()].sort((a, b) => a - b);
  let steps = [];
  for (const y of ys) for (const c of chunkLayer(parts, byY.get(y))) steps.push({ parts: c, y });
  // merge tiny neighbouring steps
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < steps.length - 1; i++) {
      const a = steps[i], b = steps[i + 1];
      const all = a.parts.concat(b.parts);
      if (all.length <= 5 && b.y - a.y <= 3 && typeCount(parts, all) <= 4) {
        steps.splice(i, 2, { parts: all, y: a.y });
        merged = true; break;
      }
    }
  }
  return steps;
}

function signature(parts, idx) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  for (const i of idx) { const p = parts[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); z0 = Math.min(z0, p.z); }
  return idx.map(i => { const p = parts[i]; return `${p.p}/${p.c}/${p.x - x0}/${p.y - y0}/${p.z - z0}/${p.r}`; }).sort().join(';');
}

export function planBuild(parts, groups, opts = {}) {
  const byGroup = groups.map(() => []);
  parts.forEach((p, i) => { (byGroup[p.g] || byGroup[0]).push(i); });
  const steps = [];
  const subs = [];
  let gi = 0;
  while (gi < groups.length) {
    const idx = byGroup[gi];
    const g = groups[gi];
    if (!idx.length) { gi++; continue; }
    if (!g.sub) {
      for (const s of layerSteps(parts, idx, g.kind)) steps.push({ parts: s.parts, group: gi, kind: 'main' });
      gi++;
      continue;
    }
    // sub-assembly: gather identical consecutive copies
    const sig = signature(parts, idx);
    const copies = [gi];
    let gj = gi + 1;
    while (gj < groups.length && groups[gj].sub && byGroup[gj].length && signature(parts, byGroup[gj]) === sig && copies.length < 8) { copies.push(gj); gj++; }
    const subId = subs.length;
    const local = layerSteps(parts, idx);
    const compact = idx.length <= COMPACT_SUB && local.length <= 3;
    const sub = { id: subId, group: gi, name: g.name, mult: copies.length, parts: idx, compact, substeps: local.map(s => s.parts) };
    subs.push(sub);
    const allParts = copies.flatMap(c => byGroup[c]);
    if (!compact) {
      for (const s of local) steps.push({ parts: s.parts, group: gi, kind: 'sub', sub: subId });
    }
    steps.push({ parts: allParts, group: gi, kind: 'attach', sub: subId });
    gi = gj;
  }

  // annotate
  steps.forEach((s, si) => {
    s.i = si;
    for (const pi of s.parts) {
      if (s.kind === 'sub') parts[pi].subStep = si;
      else parts[pi].step = si;
    }
  });

  // bags
  const total = parts.length;
  const nBags = Math.max(1, Math.min(24, Math.round(total / (opts.bagSize || 110))));
  const target = total / nBags;
  const bags = [];
  let cur = { n: 1, steps: [], count: 0, groups: new Set() };
  const flush = () => { if (cur.steps.length) bags.push(cur); cur = { n: bags.length + 1, steps: [], count: 0, groups: new Set() }; };
  // a sub-assembly's steps and its attach step must share a bag: build units
  const units = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === 'sub') {
      const u = [];
      while (i < steps.length && steps[i].kind === 'sub') u.push(steps[i++]);
      if (i < steps.length) u.push(steps[i]);
      units.push(u);
    } else units.push([s]);
  }
  let lastGroup = -1;
  for (const u of units) {
    const add = u.reduce((a, s) => a + (s.kind === 'sub' ? 0 : s.parts.length), 0);
    const g = u[u.length - 1].group;
    const groupChange = g !== lastGroup;
    if (cur.count > 0 && bags.length < nBags - 1) {
      const over = cur.count + add > target * 1.15;
      if ((groupChange && cur.count >= target * 0.7 && over) || cur.count >= target * 1.45) flush();
    }
    for (const s of u) { cur.steps.push(s.i); s.bag = cur.n; }
    cur.count += add;
    cur.groups.add(g);
    lastGroup = g;
  }
  flush();
  // fold a tiny final bag into the one before it
  if (bags.length > 1 && bags[bags.length - 1].count < target * 0.4) {
    const last = bags.pop(), prev = bags[bags.length - 1];
    for (const si of last.steps) { prev.steps.push(si); steps[si].bag = prev.n; }
    for (const g of last.groups) prev.groups.add(g);
    prev.count += last.count;
  }
  for (const bag of bags) {
    bag.first = bag.steps[0]; bag.last = bag.steps[bag.steps.length - 1];
    const names = [], parts2 = {};
    for (const gIdx of bag.groups) {
      const full = String(groups[gIdx].name || '');
      const nm = full.split(':')[0].trim();
      if (!nm) continue;
      if (!names.includes(nm)) names.push(nm);
      const sfx = full.includes(':') ? full.split(':').slice(1).join(':').trim() : '';
      if (sfx) (parts2[nm] = parts2[nm] || []).push(sfx);
    }
    if (names.length === 1 && parts2[names[0]]) bag.title = `${names[0]} (${[...new Set(parts2[names[0]])].join(', ')})`;
    else bag.title = names.slice(0, 2).join(' & ') + (names.length > 2 ? ' & more' : '');
    bag.parts = [];
    for (const si of bag.steps) {
      const s = steps[si];
      if (s.kind !== 'sub') for (const pi of s.parts) { bag.parts.push(pi); parts[pi].bag = bag.n; }
    }
    delete bag.groups;
  }
  return { steps, subs, bags };
}

// Parts shown in the render of step si.
export function visibleParts(model, si) {
  const s = model.steps[si];
  if (s.kind === 'sub') {
    const sub = model.subs[s.sub];
    return sub.parts.filter(pi => model.parts[pi].subStep <= si);
  }
  const out = [];
  model.parts.forEach((p, i) => { if (p.step !== undefined && p.step <= si) out.push(i); });
  return out;
}

// Group (part, colour) with counts for a list of part indices.
export function tally(parts, idx) {
  const m = new Map();
  for (const i of idx) {
    const p = parts[i];
    const k = p.p + '|' + p.c;
    if (!m.has(k)) m.set(k, { p: p.p, c: p.c, n: 0 });
    m.get(k).n++;
  }
  return [...m.values()];
}
