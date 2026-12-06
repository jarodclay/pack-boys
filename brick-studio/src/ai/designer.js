// Claude designs a scene spec (JSON) from a description and/or a photo.
// Inside a claude.ai artifact it uses the viewer's own Claude account (no key).
// Elsewhere it can use an Anthropic API key saved in Settings (kept in this browser only).
import { COLORS } from '../data/colors.js';

const KEY_STORE = 'brickstudio.apikey';
export function getApiKey() { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } }
export function setApiKey(k) { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); } catch {} }

let samplePromise = null;
export function claudeSample() {
  if (!samplePromise) {
    samplePromise = (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function')
      ? window.claude.use('sample').catch(() => null)
      : Promise.resolve(null);
  }
  return samplePromise;
}

export async function aiAvailable() {
  const s = await claudeSample();
  if (s) {
    const lim = await s.limits().catch(() => null);
    return { mode: 'claude', images: !!lim?.images };
  }
  if (getApiKey()) return { mode: 'apikey', images: true };
  return null;
}

const COLOR_LIST = Object.entries(COLORS).map(([k, c]) => `${k} (${c.name})`).join(', ');

export const DSL_GUIDE = `
SCENE SPEC (JSON)
{
  "name": "Short evocative set name (do not use trademarked names)",
  "subtitle": "One line describing the scene",
  "description": "2-3 sentences for the instruction booklet",
  "category": "landmark" | "movie" | "tv" | "place" | "custom",
  "size": [W, D],            // base size in studs: 16, 24, 32, 40 or 48
  "base": { "style": "display" | "baseplate" | "none", "color": "brightgreen", "border": "black" },
  "elements": [ ... ]        // built in order (ground-type elements always go first)
}

COORDINATES: x = studs from the west edge (0..W-1), z = studs from the north edge (0..D-1). The viewer looks
from the south-west, so put the main facade on the south (+z) side. Heights: "y", "h" are in PLATES
(1 brick = 3 plates); "height" and "floorHeight" are in BRICKS. y = 0 is ground level. Keep everything inside
the base and leave a 1-stud border. Elements may overlap; later elements carve into earlier ones.

ELEMENT TYPES
- ground   {x,z,w,d, shape:"rect"|"ellipse", points:[[x,z]...] (polygon, optional), color, finish:"plate"|"tile", mix:[colors], mixAmount:0..1}
- water    {x,z,w,d, shape, points, color:"darkazure", shimmer:[colors]}            // rivers, lakes, sea, pools
- path     {points:[[x,z],...], width, color:"tan", mix:[colors]}                   // garden paths, cobbles
- road     {points:[[x,z],...], width:6, color:"dbg", marking:"white"|false}
- plaza    {x,z,w,d, color, mix}                                                    // paved squares
- building {name, x,z,w,d, floors, floorHeight (bricks, 7 = minifig scale, 2 = micro scale), scale:"minifig"|"micro",
            wall, trim (corner stones & ledges), foundation, floorColors:[per-floor wall colors],
            windows:{color, glass, spacing (studs, >=2), shutters:color, boxes:true (flower boxes), sides:["N","S","E","W"]} | false,
            door:{side:"S"|"N"|"E"|"W", offset, color} | false,
            awning:{color, color2} (striped awning over the door), sign:{color},
            roof:{type:"gable"|"hip"|"pyramid"|"flat"|"dome"|"onion"|"cone"|"spire"|"none", color, axis:"x"|"z", overhang:0..2, chimney:true, finial:color} }
- tower    {name, x,z, w (diameter/width), shape:"round"|"square"|"octagon", height (bricks), wall, bands:[colors per brick course, repeating],
            windows:{color, every} | false, roof:{type:"cone"|"spire"|"pyramid"|"crenellated"|"dome"|"flat", color, tip} }
- roof     {x,y,z,w,d, type, color, axis, wall}                                     // a roof on its own (y in plates)
- box      {name, x,y,z,w,h,d, color, unit:"brick"|"plate"|"tile", hollow:true|false, top:color,
            bevel:true|color (armoured top: ceiling plate, ring of 45-degree slopes, tiled deck; needs w,d >= 4; adds 5 plates),
            under:color (ceiling plate under a bevel), sub:true (build it as a separate sub-assembly)}
- cylinder {name, x,z (centre), r, y, h (plates), color, hollow, sub}
- parts    {name, sub, items:[{part, color, x, y, z, r}]}                            // exact pieces: x,z = north-west corner, y = bottom (plates)
            // r 0-3 turns the piece 90 degrees each step (odd r swaps width and depth). Slopes descend: r0 south, r1 west, r2 north, r3 east.
            // Pieces: 3941 round brick 2x2 (joints, drums), 3062b round brick 1x1 (pistons, posts, exhausts), 4032 round plate 2x2,
            // 4073 round plate 1x1 (rivets, lights), 98138 round tile 1x1, 14769 round tile 2x2, 553 dome 2x2, 3942 cone 2x2, 4589 cone 1x1,
            // 3039 slope 2x2, 3040 slope 2x1, 3045 convex corner slope 2x2, 54200 small slope 1x1 (claws, teeth), 85984 slope 1x2,
            // 3660 / 3665 inverted slopes, tiles 3070b 1x1, 3069b 1x2, 63864 1x3, 2431 1x4, 3068b 2x2, 87079 2x4,
            // plates 3024 1x1, 3023 1x2, 3022 2x2, 3020 2x4, bricks 3005 1x1, 3004 1x2, 3003 2x2, 3001 2x4, 3633 fence 1x4, 33291 flower plate.
- group    {name, sub:true|false, x,y,z (offset added to every child), elements:[ ...any element except group... ]}
            // one assembly: one bag section, or with sub:true its own sub-build page (legs, wheels, arms, turrets, engines).
- blob     {name, x,y,z (centre), rx,ry,rz (studs), color or colors:[...]}          // organic shapes: rocks, bushes, clouds
- dome     {name, x,z (centre), r, y, color, finial:color|false}
- pyramid  {name, x,z,w,d, color, stepped:true|false}
- wall     {name, from:[x,z], to:[x,z], height (bricks), thickness, color, cap:"tile"|"crenel"|"none"}
- colonnade{name, from:[x,z], to:[x,z], height (bricks), spacing, color}
- stairs   {x,z,w, steps, rise (plates per step), dir:"N"|"S"|"E"|"W", color, y}
- hill     {name, x,z,w,d, height (plates), color:"green", side:"darktan", shape:"mound"|"mesa", heightmap:["0123..9" rows]}
- rocks    {x,z,w,d, colors, count, size, height}
- tree     {x,z, style:"round"|"pine"|"palm"|"blossom"|"autumn"|"bush", size:1..4, color, accent, trunk, fruit:color}
- hedge    {x,z,w,d, h (plates), color}
- flowers  {x,z,w,d, colors:[...], density:0..1}
- fence    {from:[x,z], to:[x,z], color}
- lamp     {x,z, height (bricks), color, light:"tyellow"}
- bench    {x,z, dir:"x"|"z", color}
- table    {x,z, color, chairs:true|false}
- umbrella {x,z, color, color2}
- flag     {x,z, height, color, color2}
- balloons {x,z, y (plates, start height), lift (bricks of clear string), r, colors}
- voxels   {name, x,y,z, unit:"brick"|"plate", key:{"R":"red","W":"white"}, layers:[ ["row z0","row z1",...], ... ]}
            // free-form sculpture, bottom layer first; each string is one row along x; "." = empty.
            // Use voxels for statues, vehicles, signs, characters' silhouettes, furniture, special shapes.

COLORS (use these keys): ${COLOR_LIST}

DESIGN RULES
- Make it detailed and recognisable: combine many elements (paths, flowers, lamps, trees, fences, rocks, water,
  voxels for signature props). Use the subject's real colours. Aim for 500-2500 pieces; if a piece count is asked for,
  land within 10% of it (the base itself is roughly 100-150 pieces on 32x32 or larger).
- Everything must rest on studs below it: nothing floats, and a part never stands on a tile. Raised bodies sit on legs,
  columns or walls that reach exactly to their underside.
- Scale: landmarks usually "micro" (floorHeight 1-2, windows micro) so the whole place fits; homes, shops and TV/film
  sets usually "minifig" (floorHeight 6-7) on 32x32 or larger.
- Give each building, tower and sculpture a clear "name" (it labels the bags).
- Never use trademarked names, logos or character names in "name"/"subtitle"; describe the place instead.
- VEHICLES, ROBOTS, CREATURES, SHIPS, STATUES (an object rather than a place): make the object the hero on a small diorama
  (terrain, rocks, a few props). Build each leg, wheel set or arm as a "group" with sub:true. Bodies: stacked boxes (hollow
  when large), bevel tops for armour, voxels faces for windows, stripes and markings, parts for round details
  (pistons = stacked 3062b, joints = 3941, lights = transparent 4073 or 3062b, antennas = 3062b topped with 4589).
  Use base.style "none" only for a free-standing object with its own feet.
- ORIGINAL DESIGNS ONLY for copyrighted characters, vehicles, creatures and robots from films, shows and games: never
  replicate the specific design. Make an original model inspired by the general idea (for example "a six-legged armoured
  walker"), with your own proportions, colour scheme and details and a generic descriptive name. Film and TV settings
  get the same treatment: capture the mood and kind of place, not copyrighted characters or logos. Real places and
  everyday objects can be modelled faithfully.
`.trim();

function buildPrompt({ prompt, size, category, hasImage, refine }) {
  const parts = [
    'You are a master brick-model designer. Design a detailed, buildable brick model as a JSON scene spec.',
    'The program compiles the spec into real interlocking bricks, plates, tiles, slopes and windows, then makes step-by-step instructions.',
    DSL_GUIDE,
  ];
  if (refine) {
    parts.push('CURRENT SPEC (revise it as requested, keep what works):\n' + JSON.stringify(refine));
    parts.push('REQUESTED CHANGES: ' + (prompt || 'Improve the detail.'));
  } else {
    if (hasImage) parts.push('The attached photo shows what to build. Identify the place or object, its shapes, proportions and colours, and design a model of it (an original take, per the rules above, if it is a copyrighted design).');
    parts.push('SCENE TO BUILD: ' + (prompt || 'the scene in the photo'));
    parts.push(`Base size: ${size}x${size} studs. Category: ${category || 'pick the best fit'}.`);
  }
  parts.push('Reply with ONLY the JSON object, no commentary.');
  return parts.join('\n\n');
}

function parseJSON(text) {
  try { return JSON.parse(text); } catch {}
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch {} }
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(text.slice(a, b + 1));
  throw new Error('The design came back in an unexpected format. Try again.');
}

export function sanitizeSpec(spec, { size, category } = {}) {
  if (!spec || typeof spec !== 'object' || !Array.isArray(spec.elements)) throw new Error('The design had no elements. Try again with more detail.');
  const s = { ...spec };
  const sz = Array.isArray(s.size) ? s.size.map(Number) : [size || 32, size || 32];
  s.size = sz.map(v => Math.max(16, Math.min(48, Math.round(v / 8) * 8 || 32)));
  if (category && category !== 'auto') s.category = category;
  if (!['landmark', 'movie', 'tv', 'place', 'custom'].includes(s.category)) s.category = 'custom';
  s.name = String(s.name || 'My Scene').slice(0, 60);
  s.subtitle = String(s.subtitle || '').slice(0, 120);
  s.description = String(s.description || '').slice(0, 400);
  s.elements = s.elements.filter(e => e && typeof e === 'object' && typeof e.type === 'string' && e.type !== 'custom').slice(0, 400);
  return s;
}

// Returns a sanitized scene spec. onProgress(text) receives streaming text where available.
export async function designScene({ prompt, image, size = 32, category, refine, onProgress, signal }) {
  const input = buildPrompt({ prompt, size, category, hasImage: !!image, refine });
  const sample = await claudeSample();
  let text;
  if (sample) {
    const opts = { modelTier: 'complex', signal, cache: false, onText: ({ text }) => onProgress && onProgress(text) };
    if (image) opts.images = [image];
    const res = await sample(input, opts);
    text = res.text;
  } else if (getApiKey()) {
    text = await viaApiKey(input, image, onProgress, signal);
  } else {
    throw Object.assign(new Error('AI design needs Claude. Open this page inside Claude, or add an Anthropic API key in Settings.'), { code: 'no_ai' });
  }
  return sanitizeSpec(parseJSON(text), { size, category });
}

async function viaApiKey(input, image, onProgress, signal) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: getApiKey(), dangerouslyAllowBrowser: true });
  const content = [];
  if (image) {
    const buf = new Uint8Array(await image.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    content.push({ type: 'image', source: { type: 'base64', media_type: image.type || 'image/jpeg', data: btoa(bin) } });
  }
  content.push({ type: 'text', text: input });
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 64000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'high' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  }, { signal });
  let acc = '';
  stream.on('text', d => { acc += d; onProgress && onProgress(acc); });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined to design this scene. Try describing it differently.');
  return msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
}
