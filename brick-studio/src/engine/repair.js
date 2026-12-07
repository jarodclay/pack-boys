// Connection repair after packing.
//
// The greedy packer can leave a piece that clips onto nothing: typically a 1 x 1 at the edge of a
// round shape (foliage, rocks, dunes) whose neighbours were already taken. For each such loose
// piece we take it together with one neighbour in the same layer, cut the pair again into pieces
// that each clip onto the model, and keep the best cut. Organic shapes may borrow the neighbour's
// colour to make the cut; everything else keeps its colours.
import { PARTS, BRICK_SIZES, PLATE_SIZES, TILE_SIZES, footprint } from '../data/parts.js';
import { connectionGraph } from '../check/connect.js';
import { local, toWorld } from '../data/studs.js';

const MODE_SIZES = { brick: BRICK_SIZES, plate: PLATE_SIZES, tile: TILE_SIZES };
const ORGANIC = /tree|bush|hedge|rock|boulder|dune|hill|cloud|foliage|blob|shrub|garden/i;

const key = (x, z, y) => x + ',' + z + ',' + y;

function cellsOf(p) {
  const [w, d] = footprint(PARTS[p.p], p.r);
  const out = [];
  for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) out.push([p.x + dx, p.z + dz]);
  return out;
}

// Ways to cut a set of cells into at most maxParts rectangles of the given sizes.
function tilings(cells, sizes, maxParts, limit = 300) {
  const set = new Set(cells.map(([x, z]) => x + ',' + z));
  const order = cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out = [];
  const used = new Set();
  const cur = [];
  const rec = () => {
    if (out.length >= limit) return;
    const first = order.find(([x, z]) => !used.has(x + ',' + z));
    if (!first) { out.push(cur.slice()); return; }
    if (cur.length >= maxParts) return;
    const [x0, z0] = first;
    for (const [sw, sd, id] of sizes) {
      for (let rot = 0; rot < 2; rot++) {
        if (rot === 1 && sw === sd) continue;
        const w = rot ? sd : sw, d = rot ? sw : sd;
        const mine = [];
        let ok = true;
        for (let dz = 0; ok && dz < d; dz++) for (let dx = 0; dx < w; dx++) {
          const k = (x0 + dx) + ',' + (z0 + dz);
          if (!set.has(k) || used.has(k)) { ok = false; break; }
          mine.push(k);
        }
        if (!ok) continue;
        for (const k of mine) used.add(k);
        cur.push({ id, x: x0, z: z0, w, d, r: rot });
        rec();
        cur.pop();
        for (const k of mine) used.delete(k);
      }
    }
  };
  rec();
  return out;
}

export function repairConnections(parts, groups, maxRounds = 8) {
  for (let round = 0; round < maxRounds; round++) {
    const adj = connectionGraph(parts);
    const grounded = new Uint8Array(parts.length);
    const queue = [];
    parts.forEach((p, i) => { if (p.y === 0) { grounded[i] = 1; queue.push(i); } });
    while (queue.length) { const i = queue.pop(); for (const j of adj[i].keys()) if (!grounded[j]) { grounded[j] = 1; queue.push(j); } }
    const islands = [];
    parts.forEach((p, i) => { if (!grounded[i] && p.packed) islands.push(i); });
    if (!islands.length) break;

    const studAt = new Map(), sockAt = new Map(), layerOwner = new Map();
    const gridCells = (p, pts) => toWorld(p, pts).filter(([x2, z2]) => (x2 & 1) && (z2 & 1)).map(([x2, z2]) => [(x2 - 1) >> 1, (z2 - 1) >> 1]);
    parts.forEach((p, i) => {
      const def = PARTS[p.p];
      const L = local(p.p);
      for (const [x, z] of gridCells(p, L.studs)) studAt.set(key(x, z, p.y + def.h), i);
      for (const [x, z] of gridCells(p, L.sockets)) sockAt.set(key(x, z, p.y), i);
      if (p.packed) for (const [x, z] of cellsOf(p)) layerOwner.set(key(x, z, p.y), i);
    });
    const removed = new Set();
    const additions = [];
    islands.sort((a, b) => cellsOf(parts[a]).length - cellsOf(parts[b]).length);
    for (const P of islands) {
      if (removed.has(P)) continue;
      const p = parts[P];
      const mode = PARTS[p.p].kind;
      const sizes = MODE_SIZES[mode];
      if (!sizes) continue;
      const h = PARTS[p.p].h;
      const organic = ORGANIC.test(String(groups[p.g]?.name || '')) || ['tree', 'terrain'].includes(groups[p.g]?.kind);
      const nbrs = new Set();
      for (const [x, z] of cellsOf(p)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = layerOwner.get(key(x + dx, z + dz, p.y));
        if (j === undefined || j === P || removed.has(j)) continue;
        const q = parts[j];
        if (q.g !== p.g || PARTS[q.p].kind !== mode) continue;
        if (q.c !== p.c && !organic) continue;
        nbrs.add(j);
      }
      let best = null, bestScore = -Infinity;
      for (const N of nbrs) {
        const q = parts[N];
        const U = cellsOf(p).concat(cellsOf(q));
        if (U.length > 20) continue;
        // what stays on the table if this pair is lifted out (so a new piece can't lean on itself)
        const held = new Uint8Array(parts.length);
        const st = [];
        parts.forEach((pp, i) => { if (pp.y === 0 && i !== P && i !== N && !removed.has(i)) { held[i] = 1; st.push(i); } });
        while (st.length) { const i = st.pop(); for (const j of adj[i].keys()) if (!held[j] && j !== P && j !== N && !removed.has(j)) { held[j] = 1; st.push(j); } }
        const anchored = t => {
          for (let dz = 0; dz < t.d; dz++) for (let dx = 0; dx < t.w; dx++) {
            const x = t.x + dx, z = t.z + dz;
            const below = studAt.get(key(x, z, p.y));
            if (below !== undefined && held[below]) return true;
            if (mode !== 'tile') {
              const above = sockAt.get(key(x, z, p.y + h));
              if (above !== undefined && held[above]) return true;
            }
          }
          return false;
        };
        for (const cut of tilings(U, sizes, 3)) {
          if (!cut.every(anchored)) continue;
          const score = -cut.length * 10 + (q.c === p.c ? 6 : 0) + cut.reduce((a, t) => a + t.w * t.d, 0) / cut.length;
          if (score > bestScore) { bestScore = score; best = { N, cut, color: q.c }; }
        }
      }
      if (!best) continue;
      removed.add(P); removed.add(best.N);
      for (const t of best.cut) additions.push({ p: t.id, c: best.color, x: t.x, y: p.y, z: t.z, r: t.r, g: p.g, packed: true });
    }
    if (!additions.length) break;
    parts = parts.filter((_, i) => !removed.has(i)).concat(additions);
  }
  return dropOrganicIslands(parts, groups);
}

// Last resort: a small loose clump inside foliage, rock or terrain that no re-cut could pin
// down (it hangs off plates that are themselves only held from above) is left out. Losing a
// couple of leaf pieces is invisible; a piece that falls off in the box is not.
function dropOrganicIslands(parts, groups, maxSize = 8) {
  const adj = connectionGraph(parts);
  const grounded = new Uint8Array(parts.length);
  const queue = [];
  parts.forEach((p, i) => { if (p.y === 0) { grounded[i] = 1; queue.push(i); } });
  while (queue.length) { const i = queue.pop(); for (const j of adj[i].keys()) if (!grounded[j]) { grounded[j] = 1; queue.push(j); } }
  const organic = p => ORGANIC.test(String(groups[p.g]?.name || '')) || ['tree', 'terrain'].includes(groups[p.g]?.kind);
  const seen = new Uint8Array(parts.length);
  const drop = new Set();
  parts.forEach((p, i) => {
    if (grounded[i] || seen[i]) return;
    const comp = [i];
    seen[i] = 1;
    for (let k = 0; k < comp.length; k++) for (const j of adj[comp[k]].keys()) if (!seen[j]) { seen[j] = 1; comp.push(j); }
    if (comp.length <= maxSize && comp.every(j => parts[j].packed && organic(parts[j]))) comp.forEach(j => drop.add(j));
  });
  return drop.size ? parts.filter((_, i) => !drop.has(i)) : parts;
}
