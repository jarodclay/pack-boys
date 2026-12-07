// Built-in scene library. Names are descriptive on purpose: these are fan-designed
// tributes to real places and screen settings, not licensed products.
import { PARTS } from '../data/parts.js';
import { hexWalker } from './walker.js';

// ------------------------------------------------------------------ helpers
// First empty cell above the highest filled cell in a column (absolute y).
function topOf(b, x, z) {
  let y = b.H - 1;
  while (y > 0 && !b.filled(x, y - 1, z)) y--;
  return y;
}
// Run a normal element, but sit it on whatever is already built at (x, z).
const onTop = el => ({ type: 'custom', fn: (ctx, h) => h.ELEMENTS[el.type](ctx, { ...el, y: topOf(ctx.b, el.x, el.z) - ctx.G }) });

// Stack specific parts in one column, as a small sub-assembly.
const stack = (name, x, z, items, y = 0, opts = {}) => ({
  type: 'custom',
  fn: ctx => {
    const { b, G } = ctx;
    b.group(name, { sub: opts.sub !== false, kind: 'detail' }, () => {
      let yy = opts.auto ? topOf(b, x, z) : G + y;
      for (const [p, c, dx = 0, dz = 0, r = 0] of items) { b.part(p, c, x + dx, yy, z + dz, r); yy += PARTS[p].h; }
    });
  },
});

// Build voxel layers from a function f(x, layer, z) -> key char.
function layersFrom(nx, ny, nz, f) {
  const out = [];
  for (let y = 0; y < ny; y++) {
    const rows = [];
    for (let z = 0; z < nz; z++) { let s = ''; for (let x = 0; x < nx; x++) s += f(x, y, z) || '.'; rows.push(s); }
    out.push(rows);
  }
  return out;
}
// Heightmap rows ('0'-'9') from f(x, z) in [0, 1].
function heightRows(w, d, f) {
  const rows = [];
  for (let z = 0; z < d; z++) { let s = ''; for (let x = 0; x < w; x++) s += String(Math.max(0, Math.min(9, Math.round(f(x, z) * 9)))); rows.push(s); }
  return rows;
}
const wobble = (x, z, s = 1) => Math.sin(x * 1.7 + z * 0.9) * 0.5 + Math.sin(x * 0.6 - z * 2.3) * 0.5 * s;

// ------------------------------------------------------------------ custom builds
function latticeTower(ctx, { slopeRun }) {
  const { b, G } = ctx;
  const C = 16, H = 96, col = 'brown', deck = 'darktan';
  const ext = r => Math.max(1, Math.round(1 + 8 * Math.exp(-r / 30)));
  const thick = e => (e <= 2 ? e : Math.max(1, Math.round(e * 0.36)));
  const M = (x, z, r) => {
    if (r < 0 || r >= H) return false;
    const e = ext(r), t = thick(e);
    const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C);
    if (dx > e || dz > e) return false;
    if (e <= 2) return true;
    if (dx > e - t && dz > e - t) return true;
    // the great arches between the legs
    if (r >= 9 && r <= 17) {
      const a = e - t;
      const onFaceX = dz > e - 1, onFaceZ = dx > e - 1;
      const u = onFaceX ? dx : onFaceZ ? dz : null;
      if (u !== null && u <= a) {
        const curve = 10 + 7 * Math.sqrt(Math.max(0, 1 - (u / a) ** 2));
        if (r >= curve) return true;
      }
    }
    return false;
  };
  const sections = [[0, 18, 'Tower: legs and arches'], [18, 43, 'Tower: second stage'], [43, 70, 'Tower: upper shaft'], [70, H, 'Tower: summit']];
  for (const [r0, r1, name] of sections) {
    b.group(name, { kind: 'struct' }, () => {
      for (let r = r0; r < r1; r++) {
        const rc = r - (r % 3);
        for (let z = C - 10; z < C + 10; z++) for (let x = C - 10; x < C + 10; x++) {
          if (!M(x, z, r)) continue;
          const full = rc + 2 < H && M(x, z, rc) && M(x, z, rc + 1) && M(x, z, rc + 2) && rc >= r0 && rc + 2 < r1;
          b.set(x, G + r, z, col, full ? 'brick' : 'plate', G + rc);
        }
      }
      // observation decks
      for (const r of [18, 43, 78]) {
        if (r < r0 || r >= r1) continue;
        const E = ext(r) + 1;
        for (let z = C - E; z < C + E; z++) for (let x = C - E; x < C + E; x++) {
          const m = Math.max(Math.abs(x + 0.5 - C), Math.abs(z + 0.5 - C));
          if (m > E - 2 || M(x, z, r)) b.set(x, G + r, z, col, 'plate');
          if (m > E - 1 && !M(x, z, r + 1)) b.set(x, G + r + 1, z, deck, 'tile');
        }
      }
      if (r1 === H) {
        b.part('4032', col, C - 1, G + H, C - 1);
        b.part('3941', 'tyellow', C - 1, G + H + 1, C - 1);
        b.part('4032', col, C - 1, G + H + 4, C - 1);
        b.part('3942', col, C - 1, G + H + 5, C - 1);
      }
    });
  }
}

function pagoda(ctx, { slopeRun, roofHip }) {
  const { b, G } = ctx;
  const cx = 16, cz = 14;
  const widths = [10, 8, 8, 6, 6];
  b.group('Stone platform', { kind: 'struct' }, () => {
    b.box(cx - 7, G, cz - 7, 14, 3, 14, 'lbg', { mode: 'brick' });
    b.box(cx - 7, G + 3, cz - 7, 14, 1, 14, 'dbg', { mode: 'tile', where: (dx, dz) => dx < 2 || dz < 2 || dx > 11 || dz > 11 });
  });
  let y = G + 3;
  widths.forEach((w, i) => {
    const x0 = cx - w / 2, z0 = cz - w / 2;
    const last = i === widths.length - 1;
    b.group(`Pagoda: tier ${i + 1}`, { kind: 'struct' }, () => {
      const bh = i === 0 ? 12 : 9;
      for (let z = z0; z < z0 + w; z++) for (let x = x0; x < x0 + w; x++) {
        const edge = x === x0 || z === z0 || x === x0 + w - 1 || z === z0 + w - 1;
        if (!edge) continue;
        const corner = (x === x0 || x === x0 + w - 1) && (z === z0 || z === z0 + w - 1);
        const mid = x === cx - 1 || x === cx || z === cz - 1 || z === cz;
        for (let k = 0; k < bh; k++) {
          let c = corner || (k < 3 && i === 0) ? 'darkred' : 'white';
          if (mid && !corner && k >= 3 && k < bh - 3) c = i === 0 ? 'darkred' : 'black';
          if (k === bh - 1 || k === bh - 2) c = 'darkred';
          b.set(x, y + k, z, c, 'brick', y + k - (k % 3));
        }
      }
      const yE = y + bh;
      b.box(x0 - 2, yE, z0 - 2, w + 4, 1, w + 4, 'dbg', { mode: 'plate' });
      if (last) {
        const top = roofHip(ctx, x0 - 2, yE + 1, z0 - 2, w + 4, w + 4, 'dbg', 'dbg', null);
        b.part('4032', 'gold', cx - 1, top, cz - 1);
        b.part('3941', 'gold', cx - 1, top + 1, cz - 1);
        b.part('4032', 'gold', cx - 1, top + 4, cz - 1);
        b.part('3941', 'gold', cx - 1, top + 5, cz - 1);
        b.part('3942', 'gold', cx - 1, top + 8, cz - 1);
        return;
      }
      const X0 = x0 - 2, Z0 = z0 - 2, X1 = x0 + w + 1, Z1 = z0 + w + 1;
      b.part('3045', 'dbg', X0, yE + 1, Z0, 2);
      b.part('3045', 'dbg', X1 - 1, yE + 1, Z0, 3);
      b.part('3045', 'dbg', X1 - 1, yE + 1, Z1 - 1, 0);
      b.part('3045', 'dbg', X0, yE + 1, Z1 - 1, 1);
      slopeRun(b, 'slope', 'dbg', X0 + 2, yE + 1, Z0, w, 'x', 2, 0);
      slopeRun(b, 'slope', 'dbg', X0 + 2, yE + 1, Z1 - 1, w, 'x', 0, 0);
      slopeRun(b, 'slope', 'dbg', X0, yE + 1, Z0 + 2, w, 'z', 1, 0);
      slopeRun(b, 'slope', 'dbg', X1 - 1, yE + 1, Z0 + 2, w, 'z', 3, 0);
      const wn = widths[i + 1], xn = cx - wn / 2, zn = cz - wn / 2;
      for (let z = z0; z < z0 + w; z++) for (let x = x0; x < x0 + w; x++) {
        if (x >= xn && x < xn + wn && z >= zn && z < zn + wn) continue;
        for (let k = 0; k < 3; k++) b.set(x, yE + 1 + k, z, 'dbg', 'brick', yE + 1);
        b.set(x, yE + 4, z, 'dbg', 'tile');
      }
      y = yE + 1;
    });
  });
}

function clockFaces(ctx) {
  // Clock faces on the square tower at x 22..25, z 10..13 (courses 12-13)
  const { b, G } = ctx;
  b.group('Clock tower: clock faces', { kind: 'struct' }, () => {
    for (let k = 12; k <= 13; k++) {
      const yc = G + k * 3;
      const faces = [[22, 10, 1, 0], [22, 13, 1, 0], [22, 10, 0, 1], [25, 10, 0, 1]];
      for (const [sx, sz, dx, dz] of faces) {
        for (let i = 0; i < 4; i++) {
          const x = sx + dx * i, z = sz + dz * i;
          const c = i === 0 || i === 3 ? 'gold' : 'white';
          for (let dy = 0; dy < 3; dy++) b.set(x, yc + dy, z, c, 'brick', yc);
        }
      }
    }
  });
}

function lanternRoom(ctx, { dome }) {
  // Lantern + gallery on the lighthouse (tower x 18..23, z 6..11, top at y 6 + 12 bricks)
  const { b, G } = ctx;
  const cx = 21, cz = 9, y = G + 6 + 36;
  b.group('Lighthouse: lantern room', { kind: 'struct' }, () => {
    for (let z = cz - 5; z <= cz + 5; z++) for (let x = cx - 5; x <= cx + 5; x++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d <= 3.9) b.set(x, y, z, 'black', 'plate');
      if (d > 3.0 && d <= 3.9) b.set(x, y + 1, z, 'black', 'tile');
      if (d <= 2.3) {
        const glass = d > 1.1;
        for (let k = 0; k < 6; k++) b.set(x, y + 1 + k, z, glass ? 'tclear' : 'tyellow', 'brick', y + 1 + (k < 3 ? 0 : 3));
      }
      if (d <= 2.9) b.set(x, y + 7, z, 'red', 'plate');
    }
    const t = dome(ctx, cx, y + 8, cz, 2.3, 'red', { squash: 1.6 });
    b.part('4032', 'black', cx - 1, t, cz - 1);
    b.part('3942', 'black', cx - 1, t + 1, cz - 1);
  });
}

function hillFlowers(ctx, x0, z0, w, d, colors, dens) {
  const { b, rand } = ctx;
  b.group('Hilltop flowers', { kind: 'detail' }, () => {
    for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
      if (rand() > dens) continue;
      const y = topOf(b, x, z);
      if (y <= ctx.G) continue;
      b.part('33291', colors[Math.floor(rand() * colors.length)], x, y, z);
    }
  });
}

function vaporator(name, x, z) {
  return stack(name, x, z, [['4032', 'dbg', -1, -1], ['3062b', 'lbg'], ['3062b', 'lbg'], ['4073', 'dbg'], ['3062b', 'lbg'], ['4032', 'lbg', -1, -1], ['3062b', 'dbg'], ['4073', 'lbg'], ['4589', 'lbg']]);
}

// ------------------------------------------------------------------ the library
const burrowH = (x, z) => {
  const u = (x - 12.5) / 13.5, v = z / 12;
  if (Math.abs(u) >= 1) return 0;
  return Math.sqrt(1 - u * u) * (0.86 + 0.14 * Math.sin(v * Math.PI * 0.8)) + wobble(x, z) * 0.04;
};

export const LIBRARY = [
  hexWalker(),
  // ================================================================ LANDMARKS
  {
    id: 'iron-lattice-tower',
    name: 'Iron Lattice Tower',
    subtitle: 'The wrought-iron icon of Paris, on its lawns beside the river',
    description: 'Four curved legs rise from the great arches to the observation decks and the summit beacon. Gravel walks, lawns and rows of chestnut trees complete the scene.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'tan' },
    elements: [
      { type: 'water', x: 1, z: 1, w: 30, d: 4 },
      { type: 'ground', x: 1, z: 5, w: 30, d: 1, color: 'lbg', finish: 'tile' },
      { type: 'ground', x: 2, z: 26, w: 11, d: 5, color: 'green' },
      { type: 'ground', x: 19, z: 26, w: 11, d: 5, color: 'green' },
      { type: 'ground', x: 2, z: 7, w: 4, d: 17, color: 'green' },
      { type: 'ground', x: 26, z: 7, w: 4, d: 17, color: 'green' },
      { type: 'custom', fn: latticeTower },
      ...[9, 14, 19].flatMap(z => [{ type: 'tree', x: 3, z, style: 'round', size: 1.4 }, { type: 'tree', x: 28, z, style: 'round', size: 1.4 }]),
      { type: 'flowers', x: 3, z: 27, w: 9, d: 3, colors: ['red', 'white'], density: 0.25 },
      { type: 'flowers', x: 20, z: 27, w: 9, d: 3, colors: ['red', 'white'], density: 0.25 },
      { type: 'bench', x: 4, z: 24, dir: 'x', color: 'darkgreen' },
      { type: 'bench', x: 24, z: 24, dir: 'x', color: 'darkgreen' },
      { type: 'flag', x: 14, z: 29, height: 3, color: 'blue', color2: 'white' },
      { type: 'flag', x: 17, z: 29, height: 3, color: 'white', color2: 'red' },
    ],
  },
  {
    id: 'riverside-clock-tower',
    name: 'Riverside Clock Tower',
    subtitle: 'The gothic clock tower and parliament on the river in London',
    description: 'A tall sandstone clock tower with four gilded faces, the long gothic hall beside it, the embankment, and a busy road of red double-deck buses and black cabs.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'green' },
    elements: [
      { type: 'water', x: 1, z: 1, w: 30, d: 7 },
      { type: 'ground', x: 1, z: 8, w: 30, d: 1, color: 'lbg', finish: 'tile' },
      { type: 'road', points: [[0, 25], [32, 25]], width: 6 },
      { type: 'plaza', x: 1, z: 20, w: 30, d: 2, color: 'lbg' },
      { type: 'building', name: 'Gothic hall', x: 4, z: 10, w: 16, d: 7, floors: 3, floorHeight: 2, scale: 'micro', wall: 'tan', trim: 'darktan', foundation: 'darktan', windows: { color: 'darktan', spacing: 2 }, door: false, roof: { type: 'gable', color: 'dbg', axis: 'x', overhang: 0 } },
      { type: 'tower', name: 'Hall spire west', x: 2, z: 11, w: 2, shape: 'square', height: 9, wall: 'tan', windows: false, roof: { type: 'spire', color: 'dbg', tip: 'gold' } },
      { type: 'tower', name: 'Hall spire east', x: 2, z: 14, w: 2, shape: 'square', height: 9, wall: 'tan', windows: false, roof: { type: 'spire', color: 'dbg', tip: 'gold' } },
      { type: 'tower', name: 'Clock tower', x: 22, z: 10, w: 4, shape: 'square', height: 17, wall: 'tan', bands: ['tan', 'tan', 'darktan'], windows: { color: 'darktan', every: 2 }, roof: { type: 'spire', color: 'dbg', tip: 'gold', height: 12 } },
      { type: 'custom', fn: clockFaces },
      { type: 'voxels', name: 'Double-deck bus', x: 4, y: 0, z: 23, unit: 'plate', key: { R: 'red', L: 'tlightblue', K: 'black' }, layers: [['KRRK'], ['RRRR'], ['LLLL'], ['RRRR'], ['LLLL'], ['RRRR']] },
      { type: 'voxels', name: 'Double-deck bus', x: 21, y: 0, z: 26, unit: 'plate', key: { R: 'red', L: 'tlightblue', K: 'black' }, layers: [['KRRK'], ['RRRR'], ['LLLL'], ['RRRR'], ['LLLL'], ['RRRR']] },
      { type: 'voxels', name: 'Black cab', x: 12, y: 0, z: 26, unit: 'plate', key: { K: 'black', L: 'tlightblue' }, layers: [['KK'], ['KK'], ['LK']] },
      { type: 'voxels', name: 'Black cab', x: 15, y: 0, z: 23, unit: 'plate', key: { K: 'black', L: 'tlightblue' }, layers: [['KK'], ['KK'], ['KL']] },
      ...[4, 10, 16, 28].map(x => ({ type: 'tree', x, z: 19, style: 'round', size: 1 })),
      { type: 'flag', x: 12, z: 18, height: 2, color: 'blue', color2: 'red' },
      { type: 'flowers', x: 1, z: 29, w: 30, d: 2, colors: ['red', 'yellow'], density: 0.18 },
    ],
  },
  {
    id: 'ivory-mausoleum',
    name: 'Ivory Mausoleum',
    subtitle: 'The white marble monument of Agra with its gardens',
    description: 'The great onion dome and four slender minarets rise above a marble terrace. Below, the long reflecting pool runs between rows of cypress trees.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'green' },
    elements: [
      { type: 'water', x: 14, z: 19, w: 4, d: 11, color: 'medazure', foam: false },
      { type: 'path', points: [[12, 31], [12, 18]], width: 2, color: 'tan', mix: ['lightyellow'] },
      { type: 'path', points: [[19.5, 31], [19.5, 18]], width: 2, color: 'tan', mix: ['lightyellow'] },
      { type: 'ground', x: 5, z: 17, w: 22, d: 2, color: 'tan', finish: 'tile' },
      { type: 'box', name: 'Marble terrace', x: 5, y: 0, z: 3, w: 22, h: 3, d: 14, color: 'white', unit: 'brick' },
      { type: 'building', name: 'Mausoleum', x: 11, y: 3, z: 5, w: 10, d: 10, floors: 2, floorHeight: 2, scale: 'micro', wall: 'white', trim: 'white', foundation: false, windows: { color: 'tan', spacing: 2 }, door: { color: 'tan' }, roof: { type: 'onion', color: 'white', finial: 'gold' } },
      ...[[12.5, 6.5], [19.5, 6.5], [12.5, 13.5], [19.5, 13.5]].map(([x, z]) => ({ type: 'dome', name: 'Corner pavilion', x, z, r: 1.2, y: 17, color: 'white', finial: 'gold' })),
      ...[[5, 3], [25, 3], [5, 15], [25, 15]].map(([x, z]) => ({ type: 'tower', name: 'Minaret', x, z, w: 2, y: 3, shape: 'round', height: 9, wall: 'white', bands: ['white', 'white', 'white', 'tan'], windows: false, roof: { type: 'cone', color: 'white', tip: 'gold', height: 3 } })),
      ...[20, 23, 26, 29].flatMap(z => [{ type: 'tree', x: 9, z, style: 'pine', size: 1, color: 'darkgreen' }, { type: 'tree', x: 22, z, style: 'pine', size: 1, color: 'darkgreen' }]),
      { type: 'flowers', x: 2, z: 20, w: 5, d: 10, colors: ['red', 'orange', 'yellow'], density: 0.3 },
      { type: 'flowers', x: 25, z: 20, w: 5, d: 10, colors: ['red', 'orange', 'yellow'], density: 0.3 },
    ],
  },
  {
    id: 'desert-pyramids',
    name: 'Desert Pyramids',
    subtitle: 'The great pyramids of Giza beside the Nile',
    description: 'Three pyramids of golden stone and the guardian lion with a human face. Palms and reeds line the river below.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'tan' },
    elements: [
      { type: 'water', points: [[1, 27], [12, 25], [22, 27], [31, 26], [31, 31], [1, 31]], color: 'darkazure' },
      { type: 'ground', points: [[1, 24], [12, 22], [22, 24], [31, 23], [31, 27], [22, 28], [12, 26], [1, 28]], color: 'olive' },
      { type: 'pyramid', name: 'Great pyramid', x: 2, z: 2, w: 16, d: 16, color: 'tan', finial: 'cone' },
      { type: 'pyramid', name: 'Middle pyramid', x: 19, z: 4, w: 12, d: 12, color: 'tan', finial: 'cone' },
      { type: 'pyramid', name: 'Small pyramid', x: 24, z: 17, w: 6, d: 6, color: 'darktan' },
      {
        type: 'voxels', name: 'Guardian lion', x: 4, y: 0, z: 19, unit: 'plate', key: { T: 'darktan', L: 'tan', K: 'black' },
        layers: [
          ['TTTTTTTT', 'TTTTTTTT'], ['LLLLLLLL', 'LLLLLLLL'], ['.LLLLLLL', '.LLLLLLL'], ['.LLLLLL.', '.LLLLLL.'],
          ['.LL.....', '.LL.....'], ['.LL.....', '.LL.....'], ['.LL.....', '.LL.....'], ['.LL.....', '.LL.....'],
        ],
      },
      ...[[3, 24], [9, 23], [16, 24], [21, 25], [28, 24]].map(([x, z]) => ({ type: 'tree', x, z, style: 'palm', size: 2 })),
      { type: 'rocks', x: 13, z: 17, w: 10, d: 5, colors: ['darktan', 'tan'], count: 4, size: 1, height: 2 },
      { type: 'voxels', name: 'Felucca', x: 12, y: 0, z: 28, unit: 'plate', key: { B: 'brown', W: 'white' }, layers: [['.BBB.'], ['BBBBB'], ['..W..'], ['..WW.'], ['..WW.'], ['..W..']] },
    ],
  },
  {
    id: 'five-story-pagoda',
    name: 'Five-Story Pagoda',
    subtitle: 'A temple pagoda in Kyoto at cherry-blossom time',
    description: 'Five sweeping tiers rise from a stone platform to a golden spire. A red gate, stone lanterns and a koi pond sit under the blossoming cherry trees.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'brightgreen' },
    elements: [
      { type: 'path', points: [[16, 31], [16, 22]], width: 4, color: 'lbg', mix: ['dbg', 'tan'] },
      { type: 'water', x: 21, z: 23, w: 9, d: 7, shape: 'ellipse', color: 'darkazure' },
      { type: 'custom', fn: pagoda },
      {
        type: 'voxels', name: 'Temple gate', x: 12, y: 0, z: 27, unit: 'brick', key: { R: 'red', K: 'black' },
        layers: [['.R......R.'], ['.R......R.'], ['.R......R.'], ['RRRRRRRRRR'], ['.R......R.'], ['KKKKKKKKKK']],
      },
      ...[12, 19].map(x => stack('Stone lantern', x, 22, [['3022', 'lbg'], ['3941', 'lbg'], ['4032', 'lbg'], ['3003', 'tyellow'], ['3942', 'dbg']])),
      { type: 'tree', x: 4, z: 6, style: 'blossom', size: 2.5 },
      { type: 'tree', x: 27, z: 6, style: 'blossom', size: 2.5 },
      { type: 'tree', x: 5, z: 25, style: 'blossom', size: 2 },
      { type: 'tree', x: 26, z: 16, style: 'blossom', size: 1.5 },
      { type: 'rocks', x: 20, z: 21, w: 11, d: 10, colors: ['dbg', 'lbg'], count: 6, size: 1, height: 2 },
      { type: 'hedge', x: 1, z: 1, w: 30, d: 1, h: 4, color: 'darkgreen' },
      { type: 'flowers', x: 2, z: 14, w: 5, d: 8, colors: ['pink', 'white'], density: 0.3 },
    ],
  },
  {
    id: 'clifftop-lighthouse',
    name: 'Clifftop Lighthouse',
    subtitle: 'A striped lighthouse and keeper\'s cottage above a rocky cove',
    description: 'The red-and-white tower stands on a grassy headland with its glowing lantern room. The keeper\'s cottage, a picket fence and a rowing boat in the cove complete the coast.',
    category: 'landmark',
    size: [32, 32],
    base: { style: 'display', color: 'green' },
    elements: [
      { type: 'water', points: [[1, 1], [9, 1], [9, 7], [13, 13], [19, 19], [25, 22], [31, 22], [31, 31], [1, 31]] },
      {
        type: 'hill', name: 'Headland', x: 9, z: 1, w: 22, d: 22, height: 9, color: 'green', side: 'dbg',
        heightmap: ['66666666666', '66666666666', '36666666666', '03666666666', '02466666666', '00246666666', '00024666666', '00002466666', '00000246666', '00000024666', '00000002466'],
      },
      { type: 'tower', name: 'Lighthouse', x: 18, z: 6, y: 6, w: 6, shape: 'round', height: 12, bands: ['white', 'white', 'red', 'red'], windows: { color: 'black', every: 4 }, roof: { type: 'none' } },
      { type: 'custom', fn: lanternRoom },
      { type: 'building', name: 'Keeper\'s cottage', x: 24, z: 12, y: 6, w: 6, d: 6, floors: 1, floorHeight: 4, wall: 'white', trim: 'lbg', foundation: false, windows: { color: 'darkblue', spacing: 3, sides: ['S', 'W'] }, door: { side: 'W', color: 'darkblue' }, roof: { type: 'gable', color: 'darkred', axis: 'z', chimney: true } },
      { type: 'rocks', x: 4, z: 6, w: 14, d: 18, colors: ['dbg', 'lbg', 'darktan'], count: 9, size: 1.4, height: 3 },
      { type: 'voxels', name: 'Rowing boat', x: 5, y: 0, z: 25, unit: 'plate', key: { B: 'brown', W: 'white' }, layers: [['.BBB.', '.BBB.'], ['BBBBB', 'BBBBB'], ['.....', '.W.W.']] },
      onTop({ type: 'flowers', x: 25, z: 19, w: 5, d: 2, colors: ['yellow', 'white'], density: 0.5 }),
      onTop({ type: 'tree', x: 28, z: 4, style: 'bush', size: 1.5 }),
      onTop({ type: 'bench', x: 13, z: 4, dir: 'z', color: 'brown' }),
    ],
  },

  // ================================================================ SCREEN SCENES
  {
    id: 'hillside-burrow',
    name: 'Hillside Burrow Home',
    subtitle: 'A cosy round-door home dug into a grassy hill',
    description: 'A storybook home built right into the hillside, with a round green door, round windows and a chimney poking through the grass. A garden path, picket gate and flower beds lead up to the door.',
    category: 'movie',
    size: [32, 32],
    base: { style: 'display', color: 'brightgreen' },
    elements: [
      { type: 'path', points: [[16, 31], [16, 26], [15, 20], [16, 16]], width: 3, color: 'tan', mix: ['darktan', 'lbg'] },
      { type: 'hill', name: 'Hill', x: 3, z: 3, w: 26, d: 13, height: 18, color: 'green', side: 'green', heightmap: heightRows(26, 13, burrowH) },
      {
        type: 'voxels', name: 'Round door', x: 11, y: 0, z: 15, unit: 'plate', key: { G: 'darkgreen', Y: 'gold', B: 'brown' },
        layers: layersFrom(10, 18, 1, (x, y) => {
          const r = Math.hypot(x + 0.5 - 5, (y + 0.5 - 7.5) / 2.5);
          if (r < 0.55 && y === 7) return 'Y';
          return r <= 3 ? 'G' : r <= 3.9 ? 'B' : null;
        }),
      },
      ...[[8, 'Left window'], [24, 'Right window']].map(([cx, name]) => ({
        type: 'voxels', name, x: cx - 2, y: 3, z: 15, unit: 'plate', key: { L: 'tlightblue', Y: 'yellow' },
        layers: layersFrom(4, 10, 1, (x, y) => {
          const r = Math.hypot(x + 0.5 - 2, (y + 0.5 - 5) / 2.5);
          return r <= 1.3 ? 'L' : r <= 2.05 ? 'Y' : null;
        }),
      })),
      { type: 'custom', fn: (ctx) => { const { b } = ctx; const y = topOf(b, 21, 7); b.group('Chimney', { kind: 'struct' }, () => { b.box(21, y - 2, 7, 2, 6, 2, 'dbg', { mode: 'brick' }); b.box(21, y + 4, 7, 2, 1, 2, 'black', { mode: 'plate' }); }); } },
      onTop({ type: 'tree', x: 9, z: 6, style: 'round', size: 2.5 }),
      { type: 'custom', fn: ctx => hillFlowers(ctx, 5, 4, 22, 10, ['yellow', 'white', 'lavender', 'red'], 0.12) },
      { type: 'fence', from: [1, 24], to: [13, 24], color: 'white' },
      { type: 'fence', from: [19, 24], to: [31, 24], color: 'white' },
      { type: 'flowers', x: 2, z: 17, w: 10, d: 6, colors: ['red', 'yellow', 'pink', 'orange'], density: 0.45 },
      { type: 'flowers', x: 20, z: 17, w: 10, d: 6, colors: ['lavender', 'yellow', 'white', 'pink'], density: 0.45 },
      { type: 'bench', x: 6, z: 27, dir: 'x', color: 'brown' },
      stack('Mailbox', 20, 27, [['3062b', 'brown'], ['3062b', 'brown'], ['3004', 'red', 0, 0, 1], ['3069b', 'red', 0, 0, 1]], 0),
      { type: 'tree', x: 27, z: 28, style: 'round', size: 1.5, fruit: 'red' },
      { type: 'lamp', x: 13, z: 26, height: 2, color: 'black' },
    ],
  },
  {
    id: 'balloon-house',
    name: 'Balloon House',
    subtitle: 'A little pastel house carried off by a cloud of balloons',
    description: 'A two-storey clapboard house with a porch, picket fence and shutters, and hundreds of colourful balloons rising from the chimney.',
    category: 'movie',
    size: [32, 32],
    base: { style: 'display', color: 'brightgreen' },
    elements: [
      { type: 'path', points: [[15, 31], [15, 21]], width: 3, color: 'lbg', mix: ['dbg'] },
      { type: 'building', name: 'House', x: 9, z: 9, w: 12, d: 10, floors: 2, floorHeight: 6, wall: 'sandgreen', floorColors: ['sandgreen', 'lightyellow'], trim: 'white', foundation: 'lbg', windows: { color: 'white', spacing: 4, shutters: 'darkpink' }, door: { color: 'darkred' }, roof: { type: 'gable', color: 'dbg', axis: 'x', chimney: 'darkred' } },
      { type: 'custom', fn: (ctx, h) => { const y = topOf(ctx.b, 18, 10) - ctx.G; h.ELEMENTS.balloons(ctx, { x: 18, z: 10, y, lift: 5, r: 6.5 }); } },
      { type: 'fence', from: [2, 25], to: [12, 25], color: 'white' },
      { type: 'fence', from: [18, 25], to: [30, 25], color: 'white' },
      { type: 'flowers', x: 2, z: 20, w: 7, d: 4, colors: ['red', 'yellow', 'pink'], density: 0.4 },
      { type: 'flowers', x: 22, z: 20, w: 7, d: 4, colors: ['lavender', 'white', 'yellow'], density: 0.4 },
      { type: 'tree', x: 4, z: 6, style: 'round', size: 2 },
      { type: 'tree', x: 26, z: 6, style: 'autumn', size: 2 },
      stack('Mailbox', 19, 27, [['3062b', 'white'], ['3062b', 'white'], ['3004', 'medblue', 0, 0, 1], ['3069b', 'medblue', 0, 0, 1]], 0),
      { type: 'bench', x: 4, z: 28, dir: 'x', color: 'white' },
    ],
  },
  {
    id: 'corner-coffee-house',
    name: 'Corner Coffee House',
    subtitle: 'The neighbourhood coffee shop where six friends hang out',
    description: 'A red-brick corner café with a green awning and big windows, the brownstone apartments next door, sidewalk tables under striped umbrellas and a city street out front.',
    category: 'tv',
    size: [32, 32],
    base: { style: 'display', color: 'dbg' },
    elements: [
      { type: 'plaza', x: 1, z: 1, w: 30, d: 21, color: 'lbg', mix: ['tan'], mixAmount: 0.12 },
      { type: 'road', points: [[0, 26.5], [32, 26.5]], width: 9 },
      { type: 'building', name: 'Coffee house', x: 2, z: 3, w: 14, d: 11, floors: 2, floorHeight: 7, wall: 'darkred', trim: 'tan', foundation: 'dbg', windows: { color: 'darkgreen', spacing: 3, sill: 'tan' }, door: { color: 'darkgreen' }, awning: { color: 'darkgreen', color2: 'tan' }, sign: { color: 'darkgreen' }, roof: { type: 'flat', color: 'dbg', parapetColor: 'darkred', capColor: 'tan' } },
      { type: 'building', name: 'Brownstone apartments', x: 17, z: 3, w: 12, d: 11, floors: 3, floorHeight: 6, wall: 'mednougat', trim: 'darktan', foundation: 'darkbrown', windows: { color: 'white', spacing: 3, boxes: true }, door: { color: 'darkbrown', offset: 4 }, roof: { type: 'flat', color: 'dbg', parapetColor: 'darktan', capColor: 'lbg' } },
      { type: 'table', x: 4, z: 18, color: 'white' },
      { type: 'umbrella', x: 8, z: 19, color: 'darkgreen', color2: 'white' },
      { type: 'table', x: 11, z: 18, color: 'white' },
      { type: 'lamp', x: 1, z: 20, height: 4 },
      { type: 'lamp', x: 30, z: 20, height: 4 },
      { type: 'tree', x: 22, z: 18, style: 'round', size: 1.5 },
      { type: 'bench', x: 25, z: 20, dir: 'x', color: 'darkgreen' },
      { type: 'voxels', name: 'Yellow taxi', x: 6, y: 0, z: 27, unit: 'plate', key: { Y: 'yellow', L: 'tlightblue', K: 'black' }, layers: [['KYYYYK', 'KYYYYK'], ['YYYYYY', 'YYYYYY'], ['YYYYYY', 'YYYYYY'], ['.LLLL.', '.LLLL.'], ['.YYYY.', '.YYYY.']] },
      { type: 'voxels', name: 'Delivery van', x: 20, y: 0, z: 23, unit: 'plate', key: { W: 'white', L: 'tlightblue', K: 'black', B: 'medblue' }, layers: [['KWWWWWK', 'KWWWWWK'], ['WWWWWWW', 'WWWWWWW'], ['BBBBBBW', 'BBBBBBW'], ['WWWWWWL', 'WWWWWWL'], ['WWWWWWL', 'WWWWWWL'], ['WWWWWW.', 'WWWWWW.']] },
    ],
  },
  {
    id: 'desert-homestead',
    name: 'Desert Homestead',
    subtitle: 'A domed farmstead on a twin-sun desert planet',
    description: 'Sand-coloured domes, moisture-farm towers and drifting dunes under a desert sky. Crates, rocks and a hidden entrance complete the homestead.',
    category: 'movie',
    size: [32, 32],
    base: { style: 'display', color: 'tan' },
    elements: [
      { type: 'hill', name: 'Dunes', x: 1, z: 1, w: 30, d: 9, height: 6, color: 'tan', side: 'tan', heightmap: heightRows(30, 9, (x, z) => Math.max(0, (0.55 + 0.45 * Math.sin(x * 0.35 + 1)) * (1 - z / 9) + wobble(x, z) * 0.05)) },
      { type: 'building', name: 'Main dome', x: 5, z: 12, w: 9, d: 9, floors: 1, floorHeight: 3, scale: 'micro', wall: 'white', trim: 'lbg', foundation: false, windows: false, door: { color: 'dbg' }, roof: { type: 'dome', color: 'white', finial: 'lbg', inset: 0 } },
      { type: 'dome', name: 'Courtyard dome', x: 22, z: 19, r: 4, y: 0, color: 'white', finial: false, squash: 2.6 },
      { type: 'box', name: 'Dome entrance', x: 20, y: 0, z: 22, w: 4, h: 6, d: 2, color: 'white', unit: 'brick', top: 'lbg' },
      { type: 'box', name: 'Doorway', x: 21, y: 0, z: 23, w: 2, h: 6, d: 1, color: 'dbg', unit: 'brick' },
      { type: 'box', name: 'Storage hut', x: 22, y: 0, z: 11, w: 5, h: 6, d: 4, color: 'lbg', unit: 'brick', top: 'dbg' },
      vaporator('Moisture tower', 4, 25),
      vaporator('Moisture tower', 14, 26),
      vaporator('Moisture tower', 28, 27),
      { type: 'rocks', x: 1, z: 22, w: 30, d: 9, colors: ['darktan', 'tan', 'mednougat'], count: 7, size: 1.2, height: 3 },
      { type: 'box', name: 'Crates', x: 15, y: 0, z: 14, w: 2, h: 3, d: 2, color: 'brown', unit: 'brick' },
      { type: 'box', name: 'Crates', x: 17, y: 0, z: 15, w: 1, h: 3, d: 1, color: 'dbg', unit: 'brick', top: 'lbg' },
    ],
  },
  {
    id: 'wizard-academy',
    name: 'Wizard Academy Castle',
    subtitle: 'A castle school of magic on a cliff above a dark lake',
    description: 'Spired towers, glowing windows and battlements crown a rocky cliff, with lantern-lit boats crossing the lake below. A great hall, an astronomy tower and a gatehouse make it a castle to explore.',
    category: 'movie',
    size: [40, 40],
    base: { style: 'display', color: 'darkgreen' },
    elements: [
      { type: 'water', points: [[1, 27], [12, 25], [24, 28], [39, 27], [39, 39], [1, 39]], color: 'darkblue', shimmer: ['darkazure', 'blue'], foam: false },
      {
        type: 'hill', name: 'Castle cliff', x: 2, z: 1, w: 36, d: 27, height: 9, color: 'green', side: 'dbg',
        heightmap: heightRows(36, 27, (x, z) => {
          const edgeX = Math.min(x, 35 - x);
          let h = z < 19 ? 1 : Math.max(0, 1 - (z - 18) / 8 + wobble(x, z) * 0.08);
          if (edgeX < 1) h = Math.min(h, 0.55); else if (edgeX < 2) h = Math.min(h, 0.8);
          return h;
        }),
      },
      { type: 'building', name: 'Great hall', x: 9, y: 9, z: 5, w: 16, d: 6, floors: 2, floorHeight: 2, scale: 'micro', wall: 'lbg', trim: 'dbg', foundation: false, windows: { color: 'tyellow', spacing: 2 }, door: false, roof: { type: 'gable', color: 'darkblue', axis: 'x', overhang: 0 } },
      { type: 'tower', name: 'Astronomy tower', x: 27, y: 9, z: 3, w: 4, height: 16, wall: 'lbg', bands: ['lbg', 'lbg', 'dbg'], windows: { color: 'tyellow', every: 3 }, roof: { type: 'spire', color: 'darkblue', tip: 'gold' } },
      { type: 'tower', name: 'Gatehouse tower', x: 4, y: 9, z: 12, w: 4, height: 9, wall: 'lbg', windows: { color: 'tyellow', every: 3 }, roof: { type: 'cone', color: 'darkblue', tip: 'gold' } },
      { type: 'tower', name: 'Clock tower', x: 15, y: 9, z: 13, w: 4, shape: 'square', height: 12, wall: 'lbg', windows: { color: 'tyellow', every: 3 }, roof: { type: 'spire', color: 'darkblue', tip: 'gold' } },
      { type: 'tower', name: 'Lake tower', x: 26, y: 9, z: 14, w: 3, height: 8, wall: 'lbg', windows: { color: 'tyellow', every: 3 }, roof: { type: 'cone', color: 'darkblue', tip: 'gold' } },
      { type: 'wall', name: 'Battlements west', from: [8, 14], to: [14, 14], y: 9, height: 3, thickness: 1, color: 'lbg', cap: 'crenel' },
      { type: 'wall', name: 'Battlements east', from: [19, 15], to: [25, 15], y: 9, height: 3, thickness: 1, color: 'lbg', cap: 'crenel' },
      { type: 'wall', name: 'Battlements north', from: [25, 8], to: [26, 8], y: 9, height: 4, thickness: 2, color: 'lbg', cap: 'crenel' },
      ...[[4, 4], [33, 10], [7, 19], [34, 19], [22, 20]].map(([x, z]) => onTop({ type: 'tree', x, z, style: 'pine', size: 1.5 })),
      { type: 'voxels', name: 'Lantern boat', x: 8, y: 0, z: 31, unit: 'plate', key: { B: 'brown', Y: 'tyellow' }, layers: [['.BB.'], ['BBBB'], ['...Y']] },
      { type: 'voxels', name: 'Lantern boat', x: 17, y: 0, z: 34, unit: 'plate', key: { B: 'brown', Y: 'tyellow' }, layers: [['.BB.'], ['BBBB'], ['Y...']] },
      { type: 'voxels', name: 'Lantern boat', x: 27, y: 0, z: 32, unit: 'plate', key: { B: 'brown', Y: 'tyellow' }, layers: [['.BB.'], ['BBBB'], ['...Y']] },
      { type: 'rocks', x: 2, z: 27, w: 36, d: 4, colors: ['dbg', 'black'], count: 7, size: 1.3, height: 3 },
    ],
  },

  // ================================================================ HOMETOWN
  {
    id: 'main-street-corner',
    name: 'Main Street Corner',
    subtitle: 'A small-town bakery, bookshop and flower stall',
    description: 'Three shopfronts on a sunny high street: a striped-awning bakery, a bookshop with flower boxes and a corner flower stall, with lamp posts, trees and a crossing out front.',
    category: 'place',
    size: [32, 32],
    base: { style: 'display', color: 'dbg' },
    elements: [
      { type: 'plaza', x: 1, z: 1, w: 30, d: 21, color: 'lbg', mix: ['tan', 'white'], mixAmount: 0.15 },
      { type: 'road', points: [[0, 26.5], [32, 26.5]], width: 9 },
      { type: 'building', name: 'Bakery', x: 2, z: 4, w: 10, d: 10, floors: 2, floorHeight: 6, wall: 'lightyellow', trim: 'white', foundation: 'dbg', windows: { color: 'white', spacing: 3 }, door: { color: 'medblue' }, awning: { color: 'red', color2: 'white' }, roof: { type: 'gable', color: 'darkred', axis: 'z', overhang: 0 } },
      { type: 'building', name: 'Bookshop', x: 13, z: 4, w: 10, d: 10, floors: 2, floorHeight: 6, wall: 'sandblue', trim: 'white', foundation: 'dbg', windows: { color: 'white', spacing: 3, boxes: true, sides: ['S', 'N', 'W'] }, door: { color: 'darkred' }, sign: { color: 'darkblue' }, roof: { type: 'gable', color: 'dbg', axis: 'z', overhang: 0, chimney: true } },
      { type: 'building', name: 'Flower stall', x: 24, z: 7, w: 6, d: 7, floors: 1, floorHeight: 6, wall: 'white', trim: 'darkgreen', foundation: 'dbg', windows: { color: 'darkgreen', spacing: 3 }, door: { color: 'darkgreen' }, awning: { color: 'darkgreen', color2: 'white' }, roof: { type: 'hip', color: 'darkgreen' } },
      { type: 'flowers', x: 23, z: 16, w: 7, d: 4, colors: ['red', 'yellow', 'pink', 'white', 'lavender', 'orange'], density: 0.6 },
      { type: 'lamp', x: 1, z: 20, height: 4 },
      { type: 'lamp', x: 15, z: 20, height: 4 },
      { type: 'lamp', x: 30, z: 20, height: 4 },
      { type: 'tree', x: 8, z: 18, style: 'round', size: 1.5 },
      { type: 'bench', x: 17, z: 18, dir: 'x', color: 'brown' },
      { type: 'table', x: 3, z: 17, color: 'white' },
      { type: 'voxels', name: 'Red hatchback', x: 4, y: 0, z: 23, unit: 'plate', key: { R: 'red', L: 'tlightblue', K: 'black' }, layers: [['KRRRRK', 'KRRRRK'], ['RRRRRR', 'RRRRRR'], ['RRRRRR', 'RRRRRR'], ['.LLLR.', '.LLLR.'], ['.RRRR.', '.RRRR.']] },
      { type: 'voxels', name: 'Bus', x: 19, y: 0, z: 27, unit: 'plate', key: { Y: 'yellow', L: 'tlightblue', K: 'black', W: 'white' }, layers: [['KYYYYYYK', 'KYYYYYYK'], ['YYYYYYYY', 'YYYYYYYY'], ['LLLLLLLL', 'LLLLLLLL'], ['LLLLLLLL', 'LLLLLLLL'], ['WWWWWWWW', 'WWWWWWWW']] },
    ],
  },
];

export const LIBRARY_VERSION = 'lib-2';
export function libraryScene(id) { return LIBRARY.find(s => s.id === id) || null; }
