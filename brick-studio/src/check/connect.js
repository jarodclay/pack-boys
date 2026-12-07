// Build check, part 1: how the pieces actually clip together.
//
// Every part kind gets a map of studs (on top) and sockets (underneath). Two parts are connected
// when a stud of the lower one sits in a socket of the upper one. Glass clips into windows and
// doors into door frames. From that graph we replay the instructions piece by piece and check
// clutch loads on the finished model.
import { PARTS, footprint } from '../data/parts.js';

import { local, toWorld, CLIPS } from '../data/studs.js';

// Rough mass in grams: a 2 x 4 brick (24 plate-cells) weighs about 2.3 g.
const KIND_FILL = { slope: 0.65, cheese: 0.5, corner: 0.6, invslope: 0.65, ridge: 0.6, cone: 0.45, dome: 0.6, round: 0.85, roundtile: 0.85, arch: 0.6, window: 0.5, doorframe: 0.3, door: 0.25, glass: 0.15, fence: 0.4, flower: 0.8, baseplate: 0.35 };
export function partMass(p) {
  const def = PARTS[p.p];
  return 0.096 * def.w * def.d * def.h * (KIND_FILL[def.kind] ?? 1);
}

export function partBox(p) {
  const def = PARTS[p.p];
  const [w, d] = footprint(def, p.r);
  return { x0: p.x, x1: p.x + w, z0: p.z, z1: p.z + d, y0: p.y, y1: p.y + def.h };
}

// Connection graph. edges: Map a -> Map b -> { n (studs), pts:[[x2,z2]...], kind:'stud'|'clip', upper }
export function connectionGraph(parts) {
  const N = parts.length;
  const studAt = new Map();               // "x2,z2,y" -> part index with a stud there (y = top of the part)
  parts.forEach((p, i) => {
    const top = p.y + PARTS[p.p].h;
    for (const [x2, z2] of toWorld(p, local(p.p).studs)) studAt.set(x2 + ',' + z2 + ',' + top, i);
  });
  const adj = Array.from({ length: N }, () => new Map());
  const link = (a, b, pt, kind, upper) => {
    let e = adj[a].get(b);
    if (!e) { e = { n: 0, pts: [], kind, upper }; adj[a].set(b, e); adj[b].set(a, e); }
    e.n++; if (pt) e.pts.push(pt);
  };
  parts.forEach((p, i) => {
    for (const [x2, z2] of toWorld(p, local(p.p).sockets)) {
      const j = studAt.get(x2 + ',' + z2 + ',' + p.y);
      if (j !== undefined && j !== i) link(i, j, [x2, z2], 'stud', i);
    }
  });
  // glass in windows, doors in frames: same spot, same turn
  const at = new Map();
  parts.forEach((p, i) => { const k = PARTS[p.p].kind; if (k === 'window' || k === 'doorframe') at.set(`${k},${p.x},${p.y},${p.z},${p.r}`, i); });
  parts.forEach((p, i) => {
    const host = CLIPS[PARTS[p.p].kind];
    if (!host) return;
    const j = at.get(`${host},${p.x},${p.y},${p.z},${p.r}`);
    if (j !== undefined) link(i, j, null, 'clip', i);
  });
  return adj;
}

// Union-find helper over a subset of parts.
export function components(idx, adj, include) {
  const parent = new Map();
  const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  for (const i of idx) parent.set(i, i);
  for (const i of idx) for (const j of adj[i].keys()) if (parent.has(j) && (!include || include(i, j))) {
    const a = find(i), b = find(j); if (a !== b) parent.set(a, b);
  }
  const groups = new Map();
  for (const i of idx) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
  return [...groups.values()];
}

const onTable = p => p.y === 0;

// Replay the build in instruction order. Returns issues found along the way.
export function replayBuild(model, adj) {
  const { parts, steps, subs } = model;
  const N = parts.length;
  const placed = new Uint8Array(N);
  const issues = [];
  // union-find over placed parts; a root is "held" when its group rests on the table
  const up = Int32Array.from({ length: N }, (_, i) => i);
  const held = new Uint8Array(N);
  const find = a => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) { up[a] = b; held[b] |= held[a]; } };
  const put = i => { placed[i] = 1; if (onTable(parts[i])) held[find(i)] = 1; for (const j of adj[i].keys()) if (placed[j]) join(i, j); };
  const clutched = i => onTable(parts[i]) || [...adj[i].keys()].some(j => placed[j]);
  const late = new Map();                 // part -> step it went down without anything to clip onto
  const subBuilt = new Map();             // sub id -> parts of its first copy built so far

  for (const s of steps) {
    if (s.kind === 'sub') {
      const set = subBuilt.get(s.sub) || new Set();
      subBuilt.set(s.sub, set);
      let pending = s.parts.slice();
      if (!set.size && pending.length) set.add(pending.shift());   // the first piece of a sub-build is held in the hand
      let progress = true;
      while (pending.length && progress) {
        progress = false;
        pending = pending.filter(i => { if ([...adj[i].keys()].some(j => set.has(j))) { set.add(i); progress = true; return false; } return true; });
      }
      for (const i of pending) {
        set.add(i);
        issues.push({ level: 'warn', kind: 'sub-loose', step: s.i, parts: [i], message: `${partLabel(parts[i])} does not clip onto the rest of the "${model.groups[s.group].name}" sub-build when it is added.` });
      }
      continue;
    }
    if (s.kind === 'attach') {
      const sub = subs[s.sub];
      const per = sub.parts.length;
      for (let k = 0; k < s.parts.length; k += per) {
        const copy = s.parts.slice(k, k + per);
        const comps = components(copy, adj).sort((a, b) => b.length - a.length);
        // a separate piece in a sub-build (a chair beside a table) is fine if it clips onto the model itself
        for (const c of comps.slice(1)) {
          if (c.some(clutched)) continue;
          issues.push({ level: 'error', kind: 'sub-apart', step: s.i, parts: c, message: `The "${sub.name}" sub-build falls apart: ${c.length} piece${c.length > 1 ? 's are' : ' is'} not clipped to the rest of it.` });
        }
        if (!copy.some(clutched)) issues.push({ level: 'warn', kind: 'sub-detached', step: s.i, parts: copy, message: `The "${sub.name}" sub-build has nothing to clip onto when it is attached; it has to be held in place.` });
        for (const i of copy) { if (!clutched(i)) late.set(i, s.i); }
        for (const i of copy) put(i);
      }
    } else {
      let pending = s.parts.slice();
      let progress = true;
      while (pending.length && progress) {
        progress = false;
        pending = pending.filter(i => { if (clutched(i)) { put(i); progress = true; return false; } return true; });
      }
      for (const i of pending) { late.set(i, s.i); put(i); }
    }
    // loose pieces that this step finally ties to the model
    for (const [i, si] of late) {
      if (!held[find(i)]) continue;
      late.delete(i);
      if (s.i > si && model.steps[si].kind !== 'attach') {
        issues.push({ level: 'warn', kind: 'held', step: si, parts: [i], until: s.i, message: `${partLabel(parts[i])} has nothing to clip onto until step ${s.i + 1}; it has to be held in place.` });
      }
    }
  }
  // whatever is still loose never joins the model
  const islands = new Map();
  for (let i = 0; i < N; i++) if (placed[i] && !held[find(i)]) { const r = find(i); if (!islands.has(r)) islands.set(r, []); islands.get(r).push(i); }
  for (const c of islands.values()) {
    const first = Math.min(...c.map(i => parts[i].step ?? 0));
    issues.push({ level: 'error', kind: 'floating', step: first, parts: c,
      message: c.length === 1 ? `${partLabel(parts[c[0]])} is not clipped to anything: it would fall off.` : `${c.length} pieces are clipped only to each other, not to the model: they would fall off together.` });
  }
  let groupsCount = 0;
  for (let i = 0; i < N; i++) if (find(i) === i) groupsCount++;
  return { issues, components: groupsCount };
}

export function partLabel(p) {
  const def = PARTS[p.p];
  return `${def.name} (${p.c})`;
}

// ----------------------------------------------------------------------------------------------
// Clutch loads. A stud holds roughly 1 N before it lets go. For every connection that is the only
// link between part of the model and the rest (a bridge), weigh what hangs off it and the lever
// it acts through, and compare with what that many studs can hold.
const STUD_PULL_N = 1.0;      // conservative pull-off force per stud (newtons)
const STUD_MM = 8, G = 9.81;

export function clutchLoads(model, adj) {
  const { parts } = model;
  const N = parts.length, GROUND = N;
  const nb = i => (i === GROUND ? groundList : [...adj[i].keys()].concat(onTable(parts[i]) ? [GROUND] : []));
  const groundList = [];
  parts.forEach((p, i) => { if (onTable(p)) groundList.push(i); });
  const mass = new Float64Array(N + 1), mx = new Float64Array(N + 1), mz = new Float64Array(N + 1);
  parts.forEach((p, i) => { const b = partBox(p); const m = partMass(p); mass[i] = m; mx[i] = m * (b.x0 + b.x1) / 2; mz[i] = m * (b.z0 + b.z1) / 2; });

  // iterative Tarjan bridge search from the table
  const disc = new Int32Array(N + 1).fill(-1), low = new Int32Array(N + 1), par = new Int32Array(N + 1).fill(-1);
  const bridges = [];
  let t = 0;
  const roots = [GROUND, ...parts.map((_, i) => i)];
  for (const root of roots) {
    if (disc[root] >= 0) continue;
    const stack = [[root, nb(root), 0]];
    disc[root] = low[root] = t++;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [u, list] = top;
      if (top[2] < list.length) {
        const v = list[top[2]++];
        if (disc[v] < 0) { par[v] = u; disc[v] = low[v] = t++; stack.push([v, nb(v), 0]); }
        else if (v !== par[u]) low[u] = Math.min(low[u], disc[v]);
      } else {
        stack.pop();
        const p = par[u];
        if (p >= 0) {
          mass[p] += mass[u]; mx[p] += mx[u]; mz[p] += mz[u];
          low[p] = Math.min(low[p], low[u]);
          if (low[u] > disc[p] && p !== GROUND && root === GROUND) bridges.push([p, u]);
        }
      }
    }
  }

  const loads = [];
  for (const [p, u] of bridges) {
    const e = adj[p].get(u);
    if (!e || e.kind !== 'stud' || !e.pts.length) continue;
    const m = mass[u];                                   // grams hanging off this joint (u's side)
    const cx = mx[u] / m, cz = mz[u] / m;                // its centre of mass (studs)
    const xs = e.pts.map(q => q[0] / 2), zs = e.pts.map(q => q[1] / 2);
    const x0 = Math.min(...xs) - 0.5, x1 = Math.max(...xs) + 0.5, z0 = Math.min(...zs) - 0.5, z1 = Math.max(...zs) + 0.5;
    const ox = cx < x0 ? x0 - cx : cx > x1 ? cx - x1 : 0, oz = cz < z0 ? z0 - cz : cz > z1 ? cz - z1 : 0;
    const lever = Math.hypot(ox, oz);                    // studs beyond the joint's footprint
    const W = (m / 1000) * G;                            // newtons
    const hangs = e.upper === p;                         // u is underneath p: it pulls straight down on the studs
    let resist = 0;
    if (lever > 0) {
      // tipping about the joint edge nearest the load; each stud resists by its distance from that edge
      const ux = ox / lever * Math.sign(cx - (x0 + x1) / 2 || 1), uz = oz / lever * Math.sign(cz - (z0 + z1) / 2 || 1);
      const ex = ux > 0 ? x1 : x0, ez = uz > 0 ? z1 : z0;
      for (let k = 0; k < xs.length; k++) resist += Math.max(0.5, Math.abs((ex - xs[k]) * ux) + Math.abs((ez - zs[k]) * uz));
    }
    const momentUse = lever > 0 ? (W * lever * STUD_MM) / (STUD_PULL_N * resist * STUD_MM) : 0;
    const pullUse = hangs ? W / (STUD_PULL_N * e.n) : 0;
    const use = Math.max(momentUse, pullUse);
    if (use < 0.25) continue;
    loads.push({ upper: e.upper, lower: e.upper === p ? u : p, side: u, studs: e.n, grams: m, leverMm: lever * STUD_MM, hangs, use });
  }
  loads.sort((a, b) => b.use - a.use);
  return loads;
}
