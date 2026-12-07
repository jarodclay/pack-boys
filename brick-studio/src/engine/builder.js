// Voxel builder + brick packer.
// Coordinates: x, z in studs; y in plates (a brick is 3 plates tall).
import { COLOR_INDEX, COLOR_KEYS, resolveColor } from '../data/colors.js';
import { PARTS, BRICK_SIZES, PLATE_SIZES, TILE_SIZES, footprint } from '../data/parts.js';
import { local, toWorld } from '../data/studs.js';

export const M_NONE = 0, M_BRICK = 1, M_PLATE = 2, M_TILE = 3, M_RES = 4;
const MODE_OF = { brick: M_BRICK, plate: M_PLATE, tile: M_TILE };

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export class Builder {
  constructor(W, D, H = 240, seed = 1) {
    this.W = W; this.D = D; this.H = H;
    const n = W * D * H;
    this.col = new Uint8Array(n);
    this.mode = new Uint8Array(n);
    this.ls = new Int16Array(n);
    this.grp = new Uint8Array(n);
    this.res = new Int32Array(n).fill(-1); // index of direct part reserving the cell
    this.direct = [];
    this.groups = [{ name: 'Base', sub: false }];
    this.g = 0;
    this.rand = rng(seed);
    this.warnings = [];
  }

  idx(x, y, z) { return (y * this.D + z) * this.W + x; }
  inside(x, y, z) { return x >= 0 && z >= 0 && y >= 0 && x < this.W && z < this.D && y < this.H; }

  // Run fn with a new group. opts: { sub, label, kind }
  group(name, opts, fn) {
    if (typeof opts === 'function') { fn = opts; opts = {}; }
    if (this.groups.length >= 250) { // Uint8 limit: fold into the current group
      fn && fn();
      return this.g;
    }
    const gi = this.groups.length;
    this.groups.push({ name, sub: !!(opts && opts.sub), ...(opts || {}) });
    const prev = this.g;
    this.g = gi;
    try { fn && fn(); } finally { this.g = prev; }
    return gi;
  }

  // ---------------------------------------------------------------- voxels
  set(x, y, z, c, mode = 'brick', ls = y) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!this.inside(x, y, z)) return;
    const i = this.idx(x, y, z);
    if (this.mode[i] === M_RES) return; // direct parts win
    const ci = COLOR_INDEX[resolveColor(c)];
    this.col[i] = ci + 1;
    this.mode[i] = MODE_OF[mode] || M_BRICK;
    this.ls[i] = ls;
    this.grp[i] = this.g;
  }

  clear(x, y, z) {
    if (!this.inside(x, y, z)) return;
    const i = this.idx(x, y, z);
    if (this.mode[i] === M_RES) return;
    this.col[i] = 0; this.mode[i] = M_NONE;
  }

  filled(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    return this.mode[this.idx(x, y, z)] !== M_NONE;
  }

  colorAt(x, y, z) {
    if (!this.inside(x, y, z)) return null;
    const v = this.col[this.idx(x, y, z)];
    return v ? COLOR_KEYS[v - 1] : null;
  }

  // Fill a box. h in plates. mode 'brick' fills whole brick courses from y, leftover as plates.
  box(x, y, z, w, h, d, c, opts = {}) {
    const mode = opts.mode || 'brick';
    const hollow = opts.hollow, shell = opts.shell || 1;
    const fn = opts.where; // optional (dx, dz) => bool
    for (let dy = 0; dy < h; dy++) {
      let m = mode, ls = y + dy;
      if (mode === 'brick') {
        const full = Math.floor(h / 3) * 3;
        if (dy < full) ls = y + dy - (dy % 3); else m = 'plate';
      }
      for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) {
        if (hollow && dx >= shell && dx < w - shell && dz >= shell && dz < d - shell) continue;
        if (fn && !fn(dx, dz)) continue;
        this.set(x + dx, y + dy, z + dz, c, m, ls);
      }
    }
  }

  plate(x, y, z, w, d, c) { this.box(x, y, z, w, 1, d, c, { mode: 'plate' }); }
  tile(x, y, z, w, d, c) { this.box(x, y, z, w, 1, d, c, { mode: 'tile' }); }

  carve(x, y, z, w, h, d) {
    for (let dy = 0; dy < h; dy++) for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) this.clear(x + dx, y + dy, z + dz);
  }

  // Fill cells for which test(x, z) is true within the bounding rect, h plates tall
  shape(x0, y, z0, w, d, h, c, test, mode = 'brick') {
    this.box(x0, y, z0, w, h, d, c, { mode, where: (dx, dz) => test(x0 + dx, z0 + dz) });
  }

  // ---------------------------------------------------------- direct parts
  // Place a specific part. Returns false (and skips) if it collides with another direct part.
  part(id, c, x, y, z, r = 0, opts = {}) {
    const def = PARTS[id];
    if (!def) { this.warnings.push('Unknown part ' + id); return false; }
    x = Math.round(x); y = Math.round(y); z = Math.round(z); r = ((r % 4) + 4) % 4;
    const [fw, fd] = footprint(def, r);
    for (let dy = 0; dy < def.h; dy++) for (let dz = 0; dz < fd; dz++) for (let dx = 0; dx < fw; dx++) {
      if (!this.inside(x + dx, y + dy, z + dz)) return false;
      const i = this.idx(x + dx, y + dy, z + dz);
      if (this.res[i] >= 0 && !opts.share) return false;
      if (opts.avoidVoxels && this.mode[i] !== M_NONE && this.mode[i] !== M_RES) return false;
    }
    const di = this.direct.length;
    for (let dy = 0; dy < def.h; dy++) for (let dz = 0; dz < fd; dz++) for (let dx = 0; dx < fw; dx++) {
      const i = this.idx(x + dx, y + dy, z + dz);
      if (this.res[i] < 0) this.res[i] = di;
      this.mode[i] = M_RES; this.col[i] = COLOR_INDEX[resolveColor(c)] + 1; this.grp[i] = this.g;
    }
    this.direct.push({ p: id, c: resolveColor(c), x, y, z, r, g: this.g });
    return true;
  }

  // ------------------------------------------------------------------ pack
  pack() {
    const { W, D, H } = this;
    const parts = [];
    const owner = new Int32Array(W * D * H).fill(-1);
    // sOwner[y][z][x] = the part whose stud sticks up at height y there (so a piece laid at y can clip on).
    // A union-find over parts tracks which ones are clipped, through each other, to something on the table.
    const sOwner = new Int32Array(W * D * (H + 20)).fill(-1);
    const uf = [], gnd = [];
    const find = a => { while (uf[a] !== a) { uf[a] = uf[uf[a]]; a = uf[a]; } return a; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) { uf[a] = b; gnd[b] = gnd[b] || gnd[a]; } };
    const cellsOf = (p, pts) => {
      const out = [];
      for (const [x2, z2] of toWorld(p, pts)) {
        if (!(x2 & 1) || !(z2 & 1)) continue;
        const x = (x2 - 1) >> 1, z = (z2 - 1) >> 1;
        if (x >= 0 && z >= 0 && x < W && z < D) out.push(z * W + x);
      }
      return out;
    };
    const addStuds = (p, pi) => {
      const top = p.y + PARTS[p.p].h;
      for (const c of cellsOf(p, local(p.p).studs)) sOwner[top * W * D + c] = pi;
    };
    const attach = (p, pi) => {
      uf[pi] = pi; gnd[pi] = p.y === 0;
      for (const c of cellsOf(p, local(p.p).sockets)) { const o = sOwner[p.y * W * D + c]; if (o >= 0 && o !== pi && uf[o] !== undefined) join(pi, o); }
    };
    const directAt = new Map();
    // direct parts first
    for (const dp of this.direct) {
      const pi = parts.length;
      parts.push({ ...dp });
      addStuds(dp, pi);
      if (!directAt.has(dp.y)) directAt.set(dp.y, []);
      directAt.get(dp.y).push(pi);
      const def = PARTS[dp.p];
      const [fw, fd] = footprint(def, dp.r);
      for (let dy = 0; dy < def.h; dy++) for (let dz = 0; dz < fd; dz++) for (let dx = 0; dx < fw; dx++) {
        const i = this.idx(dp.x + dx, dp.y + dy, dp.z + dz);
        if (owner[i] < 0) owner[i] = pi;
      }
    }
    // normalize brick columns: a brick cell needs all 3 cells of its course consistent
    const { col, mode, ls, grp } = this;
    let maxY = 0;
    for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y, z);
      if (mode[i] !== M_NONE) maxY = y;
      if (mode[i] !== M_BRICK) continue;
      const l = ls[i];
      let ok = l >= 0 && l + 2 < H && y - l < 3 && y >= l;
      for (let k = 0; ok && k < 3; k++) {
        const j = this.idx(x, l + k, z);
        if (mode[j] !== M_BRICK || col[j] !== col[i] || ls[j] !== l || grp[j] !== grp[i]) ok = false;
      }
      if (!ok) { mode[i] = M_PLATE; ls[i] = y; }
    }

    const fp = parts.map(p => { const [w, d] = footprint(PARTS[p.p], p.r); return [p.x, p.z, w, d]; });
    const mask = new Uint8Array(W * D);

    for (let y = 0; y <= maxY; y++) {
      for (const pi of directAt.get(y) || []) attach(parts[pi], pi);
      const regions = new Map();
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
        const i = this.idx(x, y, z);
        const m = mode[i];
        let k = null;
        if (m === M_BRICK && ls[i] === y) k = 1;
        else if (m === M_PLATE) k = 2;
        else if (m === M_TILE) k = 3;
        if (!k) continue;
        const key = k * 65536 + col[i] * 256 + grp[i];
        let arr = regions.get(key);
        if (!arr) regions.set(key, arr = []);
        arr.push(z * W + x);
      }
      for (const [key, cells] of regions) {
        const k = Math.floor(key / 65536);
        const ci = Math.floor((key % 65536) / 256) - 1;
        const g = key % 256;
        const sizes = k === 1 ? BRICK_SIZES : k === 2 ? PLATE_SIZES : TILE_SIZES;
        const h = k === 1 ? 3 : 1;
        const parity = k === 1 ? Math.floor(y / 3) & 1 : y & 1;
        mask.fill(0);
        for (const c of cells) mask[c] = 1;
        const order = cells.slice();
        if (parity) order.sort((a, b) => (a % W) - (b % W) || a - b);
        // overhanging cells first, so they get a piece that reaches back over studs
        const layer = y * W * D;
        const sup = c => { const o = sOwner[layer + c]; return o >= 0 && uf[o] !== undefined && gnd[find(o)] ? 1 : 0; };
        if (y > 0) order.sort((a, b) => sup(a) - sup(b));
        const covers = (x0, z0, w, d) => {
          for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) if (sup((z0 + dz) * W + x0 + dx)) return true;
          return false;
        };
        for (const c of order) {
          if (mask[c] !== 1) continue;
          let x0 = c % W, z0 = (c - x0) / W;
          let best = null, bestScore = -1e9;
          for (const [sw, sd, id] of sizes) {
            for (let rot = 0; rot < 2; rot++) {
              if (rot === 1 && sw === sd) continue;
              const w = rot ? sd : sw, d = rot ? sw : sd;
              if (x0 + w > W || z0 + d > D) continue;
              let fits = true;
              for (let dz = 0; fits && dz < d; dz++) {
                const row = (z0 + dz) * W + x0;
                for (let dx = 0; dx < w; dx++) if (mask[row + dx] !== 1) { fits = false; break; }
              }
              if (!fits) continue;
              const s = this._score(x0, y, z0, w, d, k, parity, owner, fp, mask);
              if (s > bestScore) { bestScore = s; best = [w, d, id, rot]; }
            }
          }
          if (!best) continue;
          if (y > 0 && !sup(c) && !covers(x0, z0, best[0], best[1])) {
            // nothing under this cell: try pieces that also cover a cell with a stud under it
            const cx = x0, cz = z0;
            let alt = null, altScore = -1e9;
            for (const [sw, sd, id] of sizes) {
              if (sw * sd > 16) continue;
              for (let rot = 0; rot < 2; rot++) {
                if (rot === 1 && sw === sd) continue;
                const w = rot ? sd : sw, d = rot ? sw : sd;
                for (let oz = 0; oz < d; oz++) for (let ox = 0; ox < w; ox++) {
                  const ax = cx - ox, az = cz - oz;
                  if (ax < 0 || az < 0 || ax + w > W || az + d > D) continue;
                  let fits = true;
                  for (let dz = 0; fits && dz < d; dz++) {
                    const row = (az + dz) * W + ax;
                    for (let dx = 0; dx < w; dx++) if (mask[row + dx] !== 1) { fits = false; break; }
                  }
                  if (!fits || !covers(ax, az, w, d)) continue;
                  const sc = this._score(ax, y, az, w, d, k, parity, owner, fp, mask);
                  if (sc > altScore) { altScore = sc; alt = [w, d, id, rot, ax, az]; }
                }
              }
            }
            if (alt) { best = alt.slice(0, 4); x0 = alt[4]; z0 = alt[5]; }
          }
          const [w, d, id, rot] = best;
          const pi = parts.length;
          parts.push({ p: id, c: COLOR_KEYS[ci], x: x0, y, z: z0, r: rot, g, packed: true });
          addStuds(parts[pi], pi);
          attach(parts[pi], pi);
          fp.push([x0, z0, w, d]);
          for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) {
            mask[(z0 + dz) * W + x0 + dx] = 2;
            for (let dy = 0; dy < h; dy++) owner[this.idx(x0 + dx, y + dy, z0 + dz)] = pi;
          }
        }
      }
    }
    return parts;
  }

  _score(x0, y, z0, w, d, k, parity, owner, fp, mask) {
    const { W, D } = this;
    const area = w * d;
    let s = area * 10;
    if (w !== d) {
      const longX = w > d;
      if ((parity === 0) === longX) s += 3;
    }
    if (k === 3 || y === 0) return s;
    const below = new Set();
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) {
      const o = owner[this.idx(x0 + dx, y - 1, z0 + dz)];
      if (o >= 0) below.add(o);
    }
    if (below.size >= 2) s += Math.min(14, 6 * (below.size - 1));
    else if (below.size === 1) {
      const o = below.values().next().value;
      const f = fp[o];
      if (f[0] === x0 && f[1] === z0 && f[2] === w && f[3] === d) s -= 26;
    }
    // seams that line up with seams below weaken a wall
    let aligned = 0;
    const chk = (ix, iz, ox, oz) => {
      if (ox < 0 || oz < 0 || ox >= W || oz >= D) return;
      if (!mask[oz * W + ox]) return;
      const a = owner[this.idx(ix, y - 1, iz)], b = owner[this.idx(ox, y - 1, oz)];
      if (a >= 0 && b >= 0 && a !== b) aligned++;
    };
    for (let dz = 0; dz < d; dz++) { chk(x0, z0 + dz, x0 - 1, z0 + dz); chk(x0 + w - 1, z0 + dz, x0 + w, z0 + dz); }
    for (let dx = 0; dx < w; dx++) { chk(x0 + dx, z0, x0 + dx, z0 - 1); chk(x0 + dx, z0 + d - 1, x0 + dx, z0 + d); }
    s -= aligned * 4;
    return s;
  }
}

export function partsBounds(parts) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const p of parts) {
    const def = PARTS[p.p];
    const [w, d] = footprint(def, p.r);
    x0 = Math.min(x0, p.x); z0 = Math.min(z0, p.z); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x + w); z1 = Math.max(z1, p.z + d); y1 = Math.max(y1, p.y + def.h);
  }
  if (!parts.length) return { x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 };
  return { x0, y0, z0, x1, y1, z1 };
}
