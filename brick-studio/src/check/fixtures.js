// Small models with a known answer. `npm run verify` builds each one and makes sure the check
// reaches that answer before it trusts the check on the real sets: a checker that passes
// everything would otherwise look exactly like a library with no problems.
const column = [0, 3, 6, 9].map(y => ({ part: '3003', color: 'lbg', x: 4, y, z: 4 }));

export const FIXTURES = [
  {
    id: 'fixture-balanced-column',
    expect: { ok: true },
    why: 'a 2 x 2 column with a plate centred on top stands on the table',
    spec: { name: 'Balanced column', size: [12, 12], base: { style: 'none' }, elements: [
      { type: 'parts', name: 'Column', items: [...column, { part: '3020', color: 'red', x: 3, y: 12, z: 4 }] },
    ] },
  },
  {
    id: 'fixture-toppling-arm',
    expect: { errors: ['unstable'] },
    why: 'a long arm with three bricks on its far end pulls a free-standing column over',
    spec: { name: 'Toppling arm', size: [16, 16], base: { style: 'none' }, elements: [
      { type: 'parts', name: 'Column and arm', items: [
        ...column,
        { part: '3034', color: 'yellow', x: 4, y: 12, z: 4 },
        { part: '3003', color: 'red', x: 10, y: 13, z: 4 }, { part: '3003', color: 'red', x: 10, y: 16, z: 4 }, { part: '3003', color: 'red', x: 10, y: 19, z: 4 },
      ] },
    ] },
  },
  {
    id: 'fixture-loose-brick',
    expect: { errors: ['floating', 'unstable'] },
    why: 'a brick in mid-air over the base clips onto nothing and falls',
    spec: { name: 'Loose brick', size: [16, 16], base: { style: 'display', color: 'tan' }, elements: [
      { type: 'parts', name: 'Tower', items: [{ part: '3003', color: 'lbg', x: 2, y: 0, z: 2 }, { part: '3003', color: 'lbg', x: 2, y: 3, z: 2 }] },
      { type: 'parts', name: 'Stray brick', items: [{ part: '3001', color: 'red', x: 8, y: 6, z: 8 }] },
    ] },
  },
];
