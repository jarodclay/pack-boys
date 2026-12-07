#!/usr/bin/env node
// npm run verify
//
// The build check as a development step. For every set in the library it:
//   1. maps how every piece clips onto the others (studs, sockets, clips),
//   2. replays the instructions piece by piece and flags anything that has nothing to clip onto,
//   3. weighs what hangs off each single joint against what its studs can hold,
//   4. runs a rigid-body physics simulation (Rapier) of the build as it goes together and of
//      the finished model, and flags anything that falls, slides or tips over.
// Before that it checks the checker on small models with a known answer.
//
// Exit code 1 if any set has an error (warnings are reported, not fatal).
// Options: --json <file>  write the full report;  --only <id>  one set;  --no-physics.
import { writeFileSync } from 'node:fs';
import { LIBRARY } from '../src/scenes/library.js';
import { buildModel } from '../src/engine/model.js';
import { runBuildCheck } from '../src/check/index.js';
import { loadRapier } from '../src/check/physics.js';
import { FIXTURES } from '../src/check/fixtures.js';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const physics = !args.includes('--no-physics');
const only = opt('--only');
const jsonOut = opt('--json');

const R = physics ? await loadRapier() : null;
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
let failed = 0;

// ---- 1. the checker itself
console.log('Checking the checker');
for (const f of FIXTURES) {
  const m = buildModel(JSON.parse(JSON.stringify(f.spec)));
  const r = await runBuildCheck(m, { physics, R });
  const kinds = new Set(r.issues.filter(q => q.level === 'error').map(q => q.kind));
  let pass;
  if (f.expect.ok) pass = r.ok;
  else pass = f.expect.errors.every(k => kinds.has(k) || (!physics && k === 'unstable'));
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${pad(f.id, 26)} ${f.why}${pass ? '' : `  (got: ${[...kinds].join(', ') || 'no errors'})`}`);
  if (!pass) failed++;
}
if (failed) {
  console.error(`\nThe build check did not give the expected answer on ${failed} known model${failed > 1 ? 's' : ''}; not trusting it on the library.`);
  process.exit(1);
}

// ---- 2. the library
console.log(`\nLibrary sets (${physics ? 'connections, loads and Rapier physics' : 'connections and loads, no physics'})`);
console.log(`  ${pad('set', 26)} ${lpad('pieces', 6)} ${lpad('steps', 5)} ${lpad('sims', 5)} ${lpad('errors', 6)} ${lpad('warns', 5)} ${lpad('ms', 6)}`);
const report = [];
let bad = 0;
for (const spec of LIBRARY) {
  if (only && spec.id !== only) continue;
  const m = buildModel(JSON.parse(JSON.stringify(spec)));
  const r = await runBuildCheck(m, { physics, R });
  report.push({ id: spec.id, name: m.name, ok: r.ok, pieces: r.pieces, steps: r.steps, errors: r.errors, warnings: r.warnings, physics: r.physics && { simulated: r.physics.simulated, ms: r.physics.ms }, ms: r.ms,
    issues: r.issues.map(q => ({ level: q.level, kind: q.kind, source: q.source, step: q.step + 1, until: q.until !== undefined ? q.until + 1 : undefined, physics: q.physics, message: q.message })) });
  console.log(`${r.ok ? '  ' : '✗ '}${pad(spec.id, 26)} ${lpad(r.pieces, 6)} ${lpad(r.mainSteps, 5)} ${lpad(r.physics ? r.physics.simulated : '-', 5)} ${lpad(r.errors, 6)} ${lpad(r.warnings, 5)} ${lpad(r.ms, 6)}`);
  if (!r.ok) {
    bad++;
    for (const q of r.issues.filter(q => q.level === 'error').slice(0, 12)) console.log(`      step ${q.step + 1}: ${q.message}`);
  }
}
if (jsonOut) { writeFileSync(jsonOut, JSON.stringify({ when: new Date().toISOString(), physics, sets: report }, null, 2)); console.log(`\nReport written to ${jsonOut}`); }
if (bad) { console.error(`\n${bad} set${bad > 1 ? 's' : ''} failed the build check.`); process.exit(1); }
console.log(`\nAll ${report.length} sets pass: every piece clips on, and nothing falls, slides or tips in the simulation.`);
