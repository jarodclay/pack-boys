// An original six-legged desert walker. Built only from plain scene elements
// (group, box, cylinder, parts, voxels, rocks, lamp), the same vocabulary Claude
// designs with, so it can be exported, re-imported and changed like any creation.

// Voxel layers for a vertical face. axis 'x': plane at fixed z running along x;
// axis 'z': plane at fixed x running along z. f(i, layer) -> key char or null.
function face(name, axis, x, y, z, len, layers, f, unit = 'brick', key) {
  const L = [];
  for (let k = 0; k < layers; k++) {
    if (axis === 'x') { let s = ''; for (let i = 0; i < len; i++) s += f(i, k) || '.'; L.push([s]); }
    else { const rows = []; for (let i = 0; i < len; i++) rows.push(f(i, k) || '.'); L.push(rows); }
  }
  return { type: 'voxels', name, x, y, z, unit, key, layers: L };
}

const HB = 22;          // hull floor (plates above the base)
const DECK = HB + 21;   // roof deck level

function leg(name, x0, side) {
  const colZ = side > 0 ? 26 : 4;          // knee / shin column (2 x 2)
  const thighZ = side > 0 ? 21 : 4;        // thigh runs from under the hull out to the knee
  const outZ = side > 0 ? colZ + 2 : colZ - 1;
  const inZ = side > 0 ? colZ - 1 : colZ + 2;
  const cx = x0 + 1, cz = colZ + 1;
  const piston = (x, z, c, n = 2) => [...Array(n)].map((_, i) => ({ part: '3062b', color: i % 2 ? 'dbg' : 'lbg', x, y: 3 + i * 3, z })).concat({ part: '4073', color: c, x, y: 3 + n * 3, z });
  return {
    type: 'group', name, sub: true,
    elements: [
      { type: 'cylinder', x: cx, z: cz, r: 2.2, y: 0, h: 1, color: 'dbg', unit: 'plate' },
      { type: 'cylinder', x: cx, z: cz, r: 1.6, y: 1, h: 2, color: 'olive', unit: 'plate' },
      {
        type: 'parts', items: [
          { part: '54200', color: 'dbg', x: x0 - 1, y: 1, z: colZ - 1, r: 1 }, { part: '54200', color: 'dbg', x: x0 + 2, y: 1, z: colZ - 1, r: 3 },
          { part: '54200', color: 'dbg', x: x0 - 1, y: 1, z: colZ + 2, r: 1 }, { part: '54200', color: 'dbg', x: x0 + 2, y: 1, z: colZ + 2, r: 3 },
          ...piston(x0, outZ, 'orange', 4), ...piston(x0 + 1, outZ, 'dbg', 4),
          ...piston(x0, inZ, 'dbg'),
        ],
      },
      { type: 'box', x: x0, z: colZ, w: 2, d: 2, y: 3, h: 3, color: 'dbg' },
      { type: 'box', x: x0, z: colZ, w: 2, d: 2, y: 6, h: 3, color: 'sandgreen' },
      { type: 'box', x: x0, z: colZ, w: 2, d: 2, y: 9, h: 3, color: 'dbg' },
      { type: 'parts', items: [{ part: '3941', color: 'lbg', x: x0, y: 12, z: colZ }, { part: '4032', color: 'orange', x: x0, y: 15, z: colZ }, { part: '3941', color: 'dbg', x: x0, y: 16, z: colZ }] },
      { type: 'box', x: x0, z: thighZ, w: 2, d: 7, y: 19, h: 3, color: 'sandgreen' },
      { type: 'box', x: x0, z: side > 0 ? thighZ + 2 : thighZ + 3, w: 2, d: 2, y: 17, h: 2, color: 'dbg', unit: 'plate' },
      {
        type: 'parts', items: [
          { part: '553', color: 'lbg', x: x0, y: 22, z: colZ },
          { part: '3068b', color: 'dbg', x: x0, y: 22, z: side > 0 ? colZ - 2 : colZ + 2 },
          { part: '3069b', color: 'olive', x: x0, y: 22, z: side > 0 ? colZ - 3 : colZ + 4 },
        ],
      },
    ],
  };
}

export function hexWalker() {
  const E = [];
  // ---- desert diorama
  const ripple = pts => ({ type: 'path', name: 'Wind ripples', points: pts, width: 1, color: 'darktan', mixAmount: 0, finish: 'plate' });
  E.push(ripple([[9, 30], [16, 29], [24, 30], [32, 29], [38, 30]]), ripple([[1, 10], [3, 14], [2, 19]]), ripple([[13, 1], [21, 2], [29, 1]]), ripple([[39, 19], [43, 21], [47, 20]]));
  // the dune sits in the corner the walker is heading for, so it shows in front of the hull
  E.push({ type: 'hill', name: 'Sand dune', x: 1, z: 1, w: 8, d: 9, height: 9, color: 'tan', side: 'darktan',
    heightmap: ['99887765', '98877654', '88776543', '87765432', '77654321', '66543210', '55432100', '44321000', '33210000'] });
  E.push({ type: 'rocks', name: 'Boulders', x: 15, z: 28, w: 5, d: 3, colors: ['darktan', 'mednougat'], count: 2, size: 1, height: 2 });
  E.push({ type: 'rocks', name: 'Boulders', x: 41, z: 24, w: 6, d: 7, colors: ['darktan', 'mednougat'], count: 5, size: 1.3, height: 3 });
  E.push({ type: 'group', name: 'Supply cache', elements: [
    { type: 'box', x: 2, z: 24, w: 2, d: 2, y: 0, h: 3, color: 'brown', top: 'darktan' },
    { type: 'box', x: 4, z: 25, w: 2, d: 2, y: 0, h: 3, color: 'olive' },
    { type: 'box', x: 4, z: 25, w: 1, d: 2, y: 3, h: 3, color: 'brown', top: 'darktan' },
    { type: 'parts', items: [
      { part: '3941', color: 'orange', x: 2, y: 0, z: 28 }, { part: '3941', color: 'orange', x: 2, y: 3, z: 28 }, { part: '4032', color: 'dbg', x: 2, y: 6, z: 28 },
      { part: '3941', color: 'dbg', x: 5, y: 0, z: 28 }, { part: '14769', color: 'orange', x: 5, y: 3, z: 28 },
    ] },
  ] });
  E.push({ type: 'lamp', x: 7, z: 29, height: 3, color: 'dbg', light: 'torange' });
  E.push({ type: 'parts', name: 'Hazard posts', items: [24, 28, 32, 36].flatMap(x => [
    { part: '4073', color: 'dbg', x, y: 0, z: 30 }, { part: '3062b', color: 'orange', x, y: 1, z: 30 }, { part: '3062b', color: 'black', x, y: 4, z: 30 },
    { part: '3062b', color: 'orange', x, y: 7, z: 30 }, { part: '4589', color: 'black', x, y: 10, z: 30 }]) });
  E.push({ type: 'group', name: 'Survey beacon', sub: true, elements: [
    { type: 'parts', items: [
      { part: '3022', color: 'dbg', x: 42, y: 0, z: 18 }, { part: '3941', color: 'dbg', x: 42, y: 1, z: 18 },
      { part: '3062b', color: 'lbg', x: 42, y: 4, z: 18 }, { part: '3062b', color: 'lbg', x: 42, y: 7, z: 18 }, { part: '3062b', color: 'lbg', x: 42, y: 10, z: 18 },
      { part: '4032', color: 'orange', x: 42, y: 13, z: 18 }, { part: '553', color: 'tlightblue', x: 42, y: 14, z: 18 },
      { part: '3062b', color: 'torange', x: 43, y: 4, z: 19 }, { part: '4589', color: 'orange', x: 43, y: 7, z: 19 },
    ] },
  ] });
  // the bracing claws clip onto the base, so they go on after the beacon is in place
  E.push({ type: 'parts', name: 'Beacon claws', items: [
    { part: '54200', color: 'dbg', x: 41, y: 0, z: 18, r: 1 }, { part: '54200', color: 'dbg', x: 44, y: 0, z: 19, r: 3 },
  ] });

  // ---- six legs (built first: they stand on the base and the hull drops onto them)
  E.push(leg('Front leg, right', 11, 1), leg('Front leg, left', 11, -1));
  E.push(leg('Middle leg, right', 23, 1), leg('Middle leg, left', 23, -1));
  E.push(leg('Rear leg, right', 35, 1), leg('Rear leg, left', 35, -1));

  // ---- hull
  const hazard = (i, k) => ((i + k) % 2 ? 'O' : 'K');
  E.push({
    type: 'group', name: 'Hull: chassis', elements: [
      { type: 'box', x: 4, z: 9, w: 36, d: 14, y: HB, h: 1, color: 'dbg', unit: 'plate' },
      { type: 'box', x: 8, z: 10, w: 32, d: 12, y: HB + 1, h: 9, color: 'sandgreen', hollow: true },
      { type: 'box', x: 6, z: 11, w: 2, d: 10, y: HB + 1, h: 9, color: 'sandgreen' },
      { type: 'box', x: 4, z: 11, w: 2, d: 10, y: HB + 1, h: 3, color: 'dbg' },
      { type: 'parts', items: [11, 13, 15, 17, 19].map(z => ({ part: '3039', color: 'olive', x: 4, y: HB + 4, z, r: 1 })) },
      face('Front grille', 'z', 6, HB + 4, 11, 10, 2, (i, k) => (i >= 2 && i <= 7 ? (k === 0 ? 'K' : 'D') : i === 0 || i === 9 ? 'O' : null), 'brick', { D: 'dbg', K: 'black', O: 'olive' }),
      face('Rear engine', 'z', 39, HB + 1, 10, 12, 3, (i, k) => (i >= 2 && i <= 9 && k < 2 ? (k === 0 ? 'D' : 'K') : null), 'brick', { D: 'dbg', K: 'black' }),
    ],
  });
  E.push({
    type: 'group', name: 'Hull: upper armour', elements: [
      { type: 'box', x: 8, z: 10, w: 32, d: 12, y: HB + 10, h: 6, color: 'sandgreen', hollow: true },
      face('Headlights', 'z', 8, HB + 10, 10, 12, 2, (i, k) => (k === 0 ? (i === 1 || i === 10 ? 'Y' : null) : 'O'), 'brick', { Y: 'tyellow', O: 'olive' }),
      { type: 'box', x: 6, z: 12, w: 2, d: 8, y: HB + 10, h: 6, color: 'sandgreen' },
      face('Cab windscreen', 'z', 6, HB + 10, 12, 8, 2, (i, k) => (k === 0 ? (i === 0 || i === 7 ? 'D' : 'G') : i === 0 || i === 7 ? 'O' : 'G'), 'brick', { G: 'tlightblue', D: 'dbg', O: 'olive' }),
      { type: 'parts', items: [12, 14, 16, 18].map(z => ({ part: '3039', color: 'olive', x: 6, y: HB + 16, z, r: 1 })) },
      face('Rear lights', 'z', 39, HB + 10, 10, 12, 2, (i, k) => (k === 0 && (i <= 1 || i >= 10) ? 'R' : k === 1 ? 'O' : null), 'brick', { R: 'tred', O: 'olive' }),
      face('Vision slits, right', 'x', 8, HB + 10, 21, 32, 2, (i, k) => (k === 0 ? (i % 8 === 4 || i % 8 === 5 ? 'G' : null) : i % 6 === 2 ? 'D' : 'O'), 'brick', { O: 'olive', D: 'dbg', G: 'tlightblue' }),
      face('Vision slits, left', 'x', 8, HB + 10, 10, 32, 2, (i, k) => (k === 0 ? (i % 8 === 4 || i % 8 === 5 ? 'G' : null) : i % 6 === 2 ? 'D' : 'O'), 'brick', { O: 'olive', D: 'dbg', G: 'tlightblue' }),
    ],
  });
  E.push({ type: 'box', name: 'Hull: armoured roof', x: 8, z: 10, w: 32, d: 12, y: HB + 16, h: 1, color: 'sandgreen', unit: 'plate', bevel: 'olive', under: 'sandgreen', top: 'sandgreen' });
  E.push({ type: 'group', name: 'Side skirts', elements: [
    { type: 'box', x: 10, z: 22, w: 28, d: 1, y: HB + 1, h: 9, color: 'olive' },
    { type: 'box', x: 10, z: 9, w: 28, d: 1, y: HB + 1, h: 9, color: 'olive' },
    face('Skirt markings, right', 'x', 10, HB + 1, 22, 28, 3, (i, k) => (i < 4 ? hazard(i, k) : (i >= 12 && i <= 15 && k >= 1) ? 'D' : i === 24 && k === 2 ? 'W' : null), 'brick', { O: 'orange', K: 'black', D: 'dbg', W: 'white' }),
    face('Skirt markings, left', 'x', 10, HB + 1, 9, 28, 3, (i, k) => (i < 4 ? hazard(i, k) : (i >= 12 && i <= 15 && k >= 1) ? 'D' : i === 24 && k === 2 ? 'W' : null), 'brick', { O: 'orange', K: 'black', D: 'dbg', W: 'white' }),
    { type: 'parts', items: [10, 14, 18, 22, 26, 30, 34].flatMap(x => [22, 9].flatMap(z => [
      { part: '4073', color: 'dbg', x, y: HB + 10, z }, { part: '63864', color: 'sandgreen', x: x + 1, y: HB + 10, z }])) },
  ] });

  // ---- weapons, cupola, roof details
  E.push({ type: 'group', name: 'Twin cannon turret', elements: [
    { type: 'parts', items: [{ part: '3941', color: 'dbg', x: 14, y: DECK, z: 15 }, { part: '4032', color: 'orange', x: 14, y: DECK + 3, z: 15 }] },
    { type: 'box', x: 12, z: 13, w: 6, d: 6, y: DECK + 4, h: 6, color: 'sandgreen', bevel: 'olive', under: 'dbg', top: 'dbg' },
    face('Turret visor', 'z', 12, DECK + 7, 13, 6, 1, i => (i >= 2 && i <= 3 ? 'G' : null), 'brick', { G: 'tlightblue' }),
    { type: 'voxels', x: 1, y: DECK + 6, z: 14, unit: 'plate', key: { D: 'dbg', L: 'lbg', O: 'olive' },
      // the lower layer is one colour so its seams fall under the middle of the upper layer's
      // colour bands and the barrel locks together into the turret
      layers: [0, 1].map(k => [0, 1, 2, 3].map(r => (r === 0 || r === 3 ? (k ? 'LLLDDDDDDOOOD' : 'DDDDDDDDDDDDD') : '.............'))) },
    { type: 'parts', items: [{ part: '4032', color: 'dbg', x: 14, y: DECK + 14, z: 15 }, { part: '553', color: 'tlightblue', x: 14, y: DECK + 15, z: 15 }] },
  ] });
  E.push({ type: 'group', name: 'Command cupola', elements: [
    { type: 'cylinder', x: 30, z: 16, r: 2.6, y: DECK, h: 3, color: 'tlightblue' },
    { type: 'dome', x: 30, z: 16, r: 2.8, y: DECK + 3, color: 'sandgreen', finial: false },
    { type: 'parts', items: [{ part: '4032', color: 'dbg', x: 29, y: DECK + 9, z: 15 }, { part: '3062b', color: 'dbg', x: 29, y: DECK + 10, z: 15 }, { part: '3062b', color: 'dbg', x: 29, y: DECK + 13, z: 15 }, { part: '4589', color: 'orange', x: 29, y: DECK + 16, z: 15 }] },
  ] });
  E.push({ type: 'parts', name: 'Deck gear', items: [
    // sensor mast, cab searchlights and roof hatches
    { part: '4032', color: 'dbg', x: 36, y: DECK, z: 15 }, { part: '3062b', color: 'lbg', x: 37, y: DECK + 1, z: 15 }, { part: '3062b', color: 'lbg', x: 37, y: DECK + 4, z: 15 },
    { part: '3062b', color: 'lbg', x: 37, y: DECK + 7, z: 15 }, { part: '3062b', color: 'lbg', x: 37, y: DECK + 10, z: 15 }, { part: '4073', color: 'tred', x: 37, y: DECK + 13, z: 15 },
    { part: '3062b', color: 'tyellow', x: 7, y: HB + 19, z: 12 }, { part: '98138', color: 'dbg', x: 7, y: HB + 22, z: 12 },
    { part: '3062b', color: 'tyellow', x: 7, y: HB + 19, z: 19 }, { part: '98138', color: 'dbg', x: 7, y: HB + 22, z: 19 },
    { part: '3068b', color: 'dbg', x: 10, y: DECK, z: 13 }, { part: '3068b', color: 'dbg', x: 10, y: DECK, z: 17 },
    { part: '3062b', color: 'dbg', x: 37, y: DECK, z: 12 }, { part: '3062b', color: 'dbg', x: 37, y: DECK + 3, z: 12 }, { part: '4073', color: 'black', x: 37, y: DECK + 6, z: 12 },
    { part: '3062b', color: 'dbg', x: 37, y: DECK, z: 19 }, { part: '3062b', color: 'dbg', x: 37, y: DECK + 3, z: 19 }, { part: '4073', color: 'black', x: 37, y: DECK + 6, z: 19 },
    { part: '3941', color: 'orange', x: 34, y: DECK, z: 12 }, { part: '14769', color: 'dbg', x: 34, y: DECK + 3, z: 12 },
    { part: '3941', color: 'orange', x: 34, y: DECK, z: 18 }, { part: '14769', color: 'dbg', x: 34, y: DECK + 3, z: 18 },
    ...[19, 21, 23, 25].flatMap((x, i) => [{ part: '3069b', color: i % 2 ? 'dbg' : 'black', x, y: DECK, z: 15 }, { part: '3069b', color: i % 2 ? 'black' : 'dbg', x, y: DECK, z: 16 }]),
  ] });
  E.push({ type: 'group', name: 'Deck crates', elements: [[20, 12], [20, 18], [24, 12], [24, 18]].map(([x, z], i) =>
    ({ type: 'box', x, z, w: 2, d: 2, y: DECK, h: i % 2 ? 3 : 2, unit: i % 2 ? 'brick' : 'plate', color: i < 2 ? 'olive' : 'dbg', top: i < 2 ? 'dbg' : 'olive' })) });

  return {
    id: 'hexapod-desert-strider',
    name: 'Hexapod Desert Strider',
    subtitle: 'A six-legged armoured walker crossing the dunes',
    description: 'An original six-legged walker: a sand-green armoured hull on hydraulic legs, a twin-cannon turret up front and a glass-ringed command cupola. Each leg is its own sub-build that the hull drops onto.',
    category: 'custom',
    size: [48, 32],
    base: { style: 'display', color: 'tan', border: 'black' },
    elements: E,
  };
}
