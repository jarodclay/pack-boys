// Scene spec -> complete model (parts, steps, bags, metadata).
import { compileScene } from './compile.js';
import { planBuild, tally } from './steps.js';
import { hashString, partsBounds } from './builder.js';
import { generateMosaic } from './mosaic.js';

export const THEMES = {
  landmark: { name: 'Landmarks', color: '#1F2A33', accent: '#E3B341', ink: '#FFFFFF' },
  movie: { name: 'Screen Scenes', color: '#15284B', accent: '#F6CC2E', ink: '#FFFFFF' },
  tv: { name: 'Screen Scenes', color: '#15284B', accent: '#F6CC2E', ink: '#FFFFFF' },
  place: { name: 'Hometown', color: '#0E5A57', accent: '#F49A2B', ink: '#FFFFFF' },
  custom: { name: 'Creator Lab', color: '#2E6B2F', accent: '#F6CC2E', ink: '#FFFFFF' },
  mosaic: { name: 'Brick Art', color: '#111111', accent: '#F4F4F2', ink: '#FFFFFF' },
};

export function setNumberFor(spec) {
  if (spec.setNumber) return String(spec.setNumber);
  const h = hashString(spec.name || 'set');
  const prefix = { landmark: 2, movie: 7, tv: 7, place: 4, custom: 6, mosaic: 3 }[spec.category] || 6;
  return String(prefix * 10000 + (h % 9000) + 1000);
}

export function buildModel(spec) {
  const t0 = performance.now();
  const compiled = spec.mosaic ? generateMosaic(spec.mosaic) : compileScene(spec);
  const { parts, groups } = compiled;
  const plan = planBuild(parts, groups, { bagSize: spec.bagSize });
  const inv = tally(parts, parts.map((_, i) => i)).sort((a, b) => a.c.localeCompare(b.c) || a.p.localeCompare(b.p));
  const bounds = partsBounds(parts);
  const theme = THEMES[spec.category] || THEMES.custom;
  const model = {
    spec,
    id: spec.id || 'set-' + setNumberFor(spec),
    name: spec.name || 'Untitled build',
    subtitle: spec.subtitle || '',
    description: spec.description || '',
    category: spec.category || 'custom',
    theme,
    setNumber: setNumberFor(spec),
    age: spec.age || '18+',
    parts,
    groups,
    steps: plan.steps,
    subs: plan.subs,
    bags: plan.bags,
    inventory: inv,
    bounds,
    warnings: compiled.warnings || [],
    size: [compiled.W, compiled.D],
    buildMs: Math.round(performance.now() - t0),
  };
  return model;
}
