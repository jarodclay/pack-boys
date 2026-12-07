// The build check: connections, piece-by-piece replay, clutch loads and a physics simulation.
// Used by the app (Build check tab) and by `npm run verify` before every build.
import { connectionGraph, replayBuild, clutchLoads, partLabel } from './connect.js';
import { simulateBuild } from './physics.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export async function runBuildCheck(model, { physics = true, onProgress, R } = {}) {
  const t0 = now();
  const adj = connectionGraph(model.parts);
  const replay = replayBuild(model, adj);
  const loads = clutchLoads(model, adj);
  const issues = replay.issues.map(q => ({ ...q, source: 'connections' }));

  for (const l of loads) {
    if (l.use < 0.6) continue;
    const p = model.parts;
    issues.push({
      level: l.use >= 1 ? 'error' : 'warn', kind: 'clutch', source: 'loads',
      step: Math.max(p[l.upper].step ?? 0, p[l.lower].step ?? 0), parts: [l.upper, l.lower],
      message: `${partLabel(p[l.upper])} on ${partLabel(p[l.lower])}: ${l.studs} stud${l.studs > 1 ? 's' : ''} carry ${Math.round(l.grams)} g` +
        (l.leverMm > 0 ? ` ${Math.round(l.leverMm)} mm out` : '') + ` (${Math.round(l.use * 100)}% of what they hold).`,
    });
  }

  let sim = null;
  if (physics) {
    sim = await simulateBuild(model, adj, { onProgress, R });
    // tell the loose-piece warnings what the simulation saw
    for (const q of issues) {
      if (q.kind !== 'held' && q.kind !== 'floating') continue;
      const m = q.parts.map(i => sim.moved.get(i)).find(Boolean);
      q.physics = m ? 'falls' : 'rests';
      if (q.kind === 'held') q.message += m ? ' In the simulation it falls off.' : ' In the simulation it stays put, resting on the pieces under it.';
      else if (!m) {
        // lying loose on smooth tiles or a ledge: gravity alone does not move it, a hand will
        q.message = q.message
          .replace(': it would fall off.', ': it only lies on the pieces under it (it stays put in the simulation) and comes off as soon as the model is picked up.')
          .replace(': they would fall off together.', ': they only lie on the pieces under them (they stay put in the simulation) and come off as soon as the model is picked up.');
      }
    }
    issues.push(...sim.issues);
  }

  const levelRank = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => levelRank[a.level] - levelRank[b.level] || a.step - b.step);
  const errors = issues.filter(q => q.level === 'error').length;
  const warnings = issues.filter(q => q.level === 'warn').length;
  const mainSteps = model.steps.filter(s => s.kind !== 'sub').length;
  return {
    ok: errors === 0,
    errors, warnings,
    pieces: model.parts.length,
    steps: model.steps.length,
    mainSteps,
    connections: adj.reduce((a, m) => a + m.size, 0) / 2,
    issues,
    loads,
    physics: sim && { engine: sim.engine, simulated: sim.simulated, steps: sim.steps, freeStanding: sim.freeStanding, ms: sim.ms },
    ms: Math.round(now() - t0),
  };
}
