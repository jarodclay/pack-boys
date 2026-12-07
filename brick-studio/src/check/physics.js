// Build check, part 2: a rigid-body physics pass (Rapier).
//
// After each instruction step every group of pieces that is clipped together becomes one rigid
// body made of boxes, one per piece, weighted by the piece's mass. The table is a fixed slab at
// y = 0. We let gravity run for a second of simulated time and see what moves: a loose piece that
// drops, a sub-assembly that slides off, a half-built model that tips over on the table.
//
// Clutch strength (whether a stud joint would pull apart) is not something a rigid-body engine
// models, so that stays with the load analysis in connect.js. What the simulation adds is the
// behaviour of everything that is *not* clipped: pieces that only rest on others, assemblies
// that balance, and whole models that stand on the table without a base.
import { PARTS } from '../data/parts.js';
import { partBox, partMass, partLabel } from './connect.js';

export const PH = 0.4;                 // a plate is 0.4 studs tall (3.2 mm on an 8 mm grid)
const GRAVITY = 9810 / 8;              // mm/s^2 expressed in studs/s^2
const DT = 1 / 120;
const SIM_TIME = 1.0;                  // seconds of simulated time per checked step
const SHRINK = 0.02;                   // keep touching neighbours from starting in contact overlap
const MOVE_LIMIT = 0.3;                // studs (2.4 mm)
const TILT_LIMIT = 3;                  // degrees

let rapier = null;
export function loadRapier() {
  if (!rapier) {
    rapier = import('@dimforge/rapier3d-compat').then(async m => {
      const R = m.default || m;
      await R.init();
      return R;
    });
  }
  return rapier;
}

// Clutch groups among the placed parts.
function clutchGroups(placedList, adj, placed) {
  const seen = new Uint8Array(adj.length);
  const out = [];
  for (const i of placedList) {
    if (seen[i]) continue;
    seen[i] = 1;
    const comp = [i];
    for (let k = 0; k < comp.length; k++) for (const j of adj[comp[k]].keys()) if (placed[j] && !seen[j]) { seen[j] = 1; comp.push(j); }
    out.push(comp);
  }
  return out;
}

// Simulate one arrangement: each group in `groups` is a dynamic body, `fixed` parts are one
// static body (the rest of the model around them). Returns how far each group moved and tilted.
function simulate(R, parts, groups, fixed = []) {
  const world = new R.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = DT;
  const collider = (body, i, ox, oy, oz) => {
    const b = partBox(parts[i]);
    const hx = Math.max(0.05, (b.x1 - b.x0) / 2 - SHRINK), hz = Math.max(0.05, (b.z1 - b.z0) / 2 - SHRINK);
    const hy = Math.max(0.02, (b.y1 - b.y0) * PH / 2 - SHRINK / 2);
    world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation((b.x0 + b.x1) / 2 - ox, (b.y0 + b.y1) * PH / 2 - oy, (b.z0 + b.z1) / 2 - oz)
      .setDensity(partMass(parts[i]) / (8 * hx * hy * hz))
      .setFriction(0.6)
      .setRestitution(0), body);
  };
  try {
    const table = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(R.ColliderDesc.cuboid(1000, 1, 1000).setTranslation(0, -1, 0).setFriction(0.6), table);
    for (const i of fixed) collider(table, i, 0, 0, 0);
    const bodies = groups.map(g => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const i of g) {
        const b = partBox(parts[i]);
        x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1);
        y0 = Math.min(y0, b.y0 * PH); y1 = Math.max(y1, b.y1 * PH);
      }
      const ox = (x0 + x1) / 2, oy = (y0 + y1) / 2, oz = (z0 + z1) / 2;
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(ox, oy, oz).setCanSleep(true));
      for (const i of g) collider(body, i, ox, oy, oz);
      return { body, start: { x: ox, y: oy, z: oz }, done: false };
    });
    const measure = b => {
      const t = b.body.translation(), q = b.body.rotation();
      return {
        move: Math.hypot(t.x - b.start.x, t.y - b.start.y, t.z - b.start.z),
        drop: b.start.y - t.y,
        tilt: (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI,
      };
    };
    const steps = Math.round(SIM_TIME / DT);
    for (let s = 0; s < steps; s++) {
      world.step();
      if (s % 10 !== 9) continue;
      // stop early once every body has either settled or clearly moved
      let open = 0;
      for (const b of bodies) {
        if (b.done) continue;
        const r = measure(b);
        if (r.move > 2 || r.tilt > 15) b.done = true;
        else if (!b.body.isSleeping()) open++;
      }
      if (!open) break;
    }
    return bodies.map(measure);
  } finally {
    world.free();
  }
}

const mm = studs => Math.round(studs * 8);

function describe(parts, g, r) {
  const what = g.length === 1 ? partLabel(parts[g[0]]) : `A group of ${g.length} pieces`;
  if (r.tilt > TILT_LIMIT && r.tilt > r.move * 10) return `${what} tips over (${Math.round(r.tilt)}°)`;
  if (r.drop >= 0.6 * r.move) return `${what} falls ${r.drop > 2 ? 'off' : mm(r.drop) + ' mm'}`;
  return `${what} slides ${mm(r.move)} mm`;
}

// Which steps to simulate, and how.
//  - "local": a step where a group of pieces is not clipped to the main assembly (and that exact
//    group was not tried before). Only the loose groups move; the main assembly around them is
//    held fixed, so the simulation stays small even in a 2,000 piece model.
//  - "full": the finished model, and (for a model without a display base, which could topple
//    while it is being built) a sample of steps along the way. Everything is free to move.
function pickSteps(model, adj) {
  const { parts, steps, groups } = model;
  const placed = new Uint8Array(parts.length);
  const placedList = [];
  const out = [];
  const freeStanding = !parts.some(p => p.y === 0 && groups[p.g]?.kind === 'base');
  const mains = steps.filter(s => s.kind !== 'sub');
  const every = Math.max(1, Math.ceil(mains.length / 12));
  const tried = new Set();
  mains.forEach((s, k) => {
    for (const i of s.parts) if (!placed[i]) { placed[i] = 1; placedList.push(i); }
    const last = k === mains.length - 1;
    const comps = clutchGroups(placedList, adj, placed).sort((a, b) => b.length - a.length);
    if (last || (freeStanding && k % every === every - 1)) {
      out.push({ step: s, mode: 'full', groups: comps, fixed: [], pieces: placedList.length, last });
      return;
    }
    const fresh = comps.slice(1).filter(g => { const sig = g.length + ':' + Math.min(...g); if (tried.has(sig)) return false; tried.add(sig); return true; });
    if (!fresh.length) return;
    // the rest of the model near the loose groups, as a fixed obstacle
    const moving = new Set(fresh.flat());
    const boxes = fresh.map(g => {
      const bb = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y1: -Infinity };
      for (const i of g) { const b = partBox(parts[i]); bb.x0 = Math.min(bb.x0, b.x0 - 2); bb.x1 = Math.max(bb.x1, b.x1 + 2); bb.z0 = Math.min(bb.z0, b.z0 - 2); bb.z1 = Math.max(bb.z1, b.z1 + 2); bb.y1 = Math.max(bb.y1, b.y1 + 3); }
      return bb;
    });
    const fixed = placedList.filter(i => {
      if (moving.has(i)) return false;
      const b = partBox(parts[i]);
      return boxes.some(bb => b.x1 > bb.x0 && b.x0 < bb.x1 && b.z1 > bb.z0 && b.z0 < bb.z1 && b.y0 < bb.y1);
    });
    out.push({ step: s, mode: 'local', groups: fresh, fixed, pieces: placedList.length, last: false });
  });
  return { out, freeStanding };
}

// Run the simulation over the build. onProgress(done, total) is called as it goes; the browser
// gets a breath between steps so the page stays responsive.
export async function simulateBuild(model, adj, { onProgress, R } = {}) {
  R = R || await loadRapier();
  const t0 = Date.now();
  const { parts } = model;
  const { out: todo, freeStanding } = pickSteps(model, adj);
  const results = [];
  const moved = new Map();     // part -> { step, text } the first time it moved
  const issues = [];
  for (let k = 0; k < todo.length; k++) {
    const { step, groups, fixed, mode, last } = todo[k];
    const res = simulate(R, parts, groups, fixed);
    const movers = [];
    groups.forEach((g, gi) => {
      const r = res[gi];
      if (r.move <= MOVE_LIMIT && r.tilt <= TILT_LIMIT) return;
      const text = describe(parts, g, r);
      movers.push({ parts: g, move: r.move, drop: r.drop, tilt: r.tilt, text });
      for (const i of g) if (!moved.has(i)) moved.set(i, { step: step.i, text });
      if (last) {
        issues.push({ level: 'error', kind: 'unstable', step: step.i, parts: g, source: 'physics', message: `${text} in the finished model.` });
      } else if (mode === 'full' && gi === 0) {
        // the main assembly itself moves while being built
        issues.push({ level: 'warn', kind: 'tips', step: step.i, parts: g, source: 'physics', message: `${text} at this step; steady the model while you build.` });
      }
    });
    results.push({ step: step.i, mode, bodies: groups.length, pieces: todo[k].pieces, movers: movers.map(m => ({ parts: m.parts, text: m.text })) });
    if (onProgress) onProgress(k + 1, todo.length);
    if (typeof window !== 'undefined') await new Promise(r => setTimeout(r, 0));
  }
  return { engine: 'Rapier', steps: results, simulated: todo.length, moved, issues, freeStanding, ms: Date.now() - t0 };
}
