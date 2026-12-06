// Brick color palette.
// hex  = render color (sRGB), ld = LDraw color code, bl = BrickLink color id.
// Names follow the common BrickLink naming so parts lists can be ordered directly.
export const COLORS = {
  white:        { name: 'White',               hex: '#F4F4F2', ld: 15,  bl: 1 },
  black:        { name: 'Black',               hex: '#2B2B2B', ld: 0,   bl: 11, dark: true },
  lbg:          { name: 'Light Bluish Gray',   hex: '#A3A8AC', ld: 71,  bl: 86 },
  dbg:          { name: 'Dark Bluish Gray',    hex: '#6B6E6C', ld: 72,  bl: 85, dark: true },
  red:          { name: 'Red',                 hex: '#C8171D', ld: 4,   bl: 5 },
  darkred:      { name: 'Dark Red',            hex: '#7A1215', ld: 320, bl: 59, dark: true },
  blue:         { name: 'Blue',                hex: '#1F5BB8', ld: 1,   bl: 7 },
  darkblue:     { name: 'Dark Blue',           hex: '#17345A', ld: 272, bl: 63, dark: true },
  medblue:      { name: 'Medium Blue',         hex: '#5F97D8', ld: 73,  bl: 42 },
  darkazure:    { name: 'Dark Azure',          hex: '#1A8BC9', ld: 321, bl: 153 },
  medazure:     { name: 'Medium Azure',        hex: '#3BB4C8', ld: 322, bl: 156 },
  sandblue:     { name: 'Sand Blue',           hex: '#6A7AA0', ld: 379, bl: 55 },
  yellow:       { name: 'Yellow',              hex: '#F6CC2E', ld: 14,  bl: 3 },
  lightyellow:  { name: 'Bright Light Yellow', hex: '#FBE890', ld: 226, bl: 103 },
  lightorange:  { name: 'Bright Light Orange', hex: '#F8B642', ld: 191, bl: 110 },
  orange:       { name: 'Orange',              hex: '#F07F1E', ld: 25,  bl: 4 },
  green:        { name: 'Green',               hex: '#287F46', ld: 2,   bl: 6 },
  darkgreen:    { name: 'Dark Green',          hex: '#1D4B34', ld: 288, bl: 80, dark: true },
  brightgreen:  { name: 'Bright Green',        hex: '#4FA84A', ld: 10,  bl: 36 },
  lime:         { name: 'Lime',                hex: '#B6D831', ld: 27,  bl: 34 },
  olive:        { name: 'Olive Green',         hex: '#8E8E55', ld: 330, bl: 155 },
  sandgreen:    { name: 'Sand Green',          hex: '#9DBBA8', ld: 378, bl: 48 },
  tan:          { name: 'Tan',                 hex: '#DFC892', ld: 19,  bl: 2 },
  darktan:      { name: 'Dark Tan',            hex: '#958A6E', ld: 28,  bl: 69 },
  brown:        { name: 'Reddish Brown',       hex: '#6E3A22', ld: 70,  bl: 88, dark: true },
  darkbrown:    { name: 'Dark Brown',          hex: '#3B2A1C', ld: 308, bl: 120, dark: true },
  nougat:       { name: 'Nougat',              hex: '#D49A6A', ld: 92,  bl: 28 },
  mednougat:    { name: 'Medium Nougat',       hex: '#A9774E', ld: 84,  bl: 150 },
  pink:         { name: 'Bright Pink',         hex: '#EBB0CB', ld: 29,  bl: 104 },
  darkpink:     { name: 'Dark Pink',           hex: '#CB6FA0', ld: 5,   bl: 47 },
  coral:        { name: 'Coral',               hex: '#F76E6E', ld: 353, bl: 220 },
  lavender:     { name: 'Lavender',            hex: '#D9CBEA', ld: 31,  bl: 154 },
  lightaqua:    { name: 'Light Aqua',          hex: '#BCD9D3', ld: 323, bl: 152 },
  gold:         { name: 'Pearl Gold',          hex: '#B4893A', ld: 297, bl: 115 },
  silver:       { name: 'Flat Silver',         hex: '#929194', ld: 179, bl: 95 },
  tclear:       { name: 'Trans-Clear',         hex: '#E8F1F5', ld: 47,  bl: 12, trans: true },
  tlightblue:   { name: 'Trans-Light Blue',    hex: '#A6E3EE', ld: 43,  bl: 15, trans: true },
  tblue:        { name: 'Trans-Dark Blue',     hex: '#2A63C4', ld: 33,  bl: 14, trans: true },
  tred:         { name: 'Trans-Red',           hex: '#D8262B', ld: 36,  bl: 17, trans: true },
  tyellow:      { name: 'Trans-Yellow',        hex: '#F7DA3A', ld: 46,  bl: 19, trans: true },
  torange:      { name: 'Trans-Orange',        hex: '#F49A2B', ld: 57,  bl: 98, trans: true },
  tgreen:       { name: 'Trans-Green',         hex: '#4CB861', ld: 34,  bl: 20, trans: true },
};

export const COLOR_KEYS = Object.keys(COLORS);
export const COLOR_INDEX = Object.fromEntries(COLOR_KEYS.map((k, i) => [k, i]));

// Friendly aliases so hand-written and AI-written scene specs can use plain words.
const ALIASES = {
  grey: 'lbg', gray: 'lbg', lightgray: 'lbg', lightgrey: 'lbg', 'light gray': 'lbg', 'light bluish gray': 'lbg',
  darkgray: 'dbg', darkgrey: 'dbg', 'dark gray': 'dbg', 'dark bluish gray': 'dbg', charcoal: 'dbg',
  'dark red': 'darkred', maroon: 'darkred', burgundy: 'darkred',
  'dark blue': 'darkblue', navy: 'darkblue', 'medium blue': 'medblue', 'sky blue': 'medblue', lightblue: 'medblue', 'light blue': 'medblue',
  azure: 'darkazure', 'dark azure': 'darkazure', teal: 'medazure', turquoise: 'medazure', 'medium azure': 'medazure', cyan: 'medazure',
  'sand blue': 'sandblue', 'light yellow': 'lightyellow', cream: 'lightyellow',
  'light orange': 'lightorange', 'bright light orange': 'lightorange', amber: 'lightorange',
  'dark green': 'darkgreen', forest: 'darkgreen', 'bright green': 'brightgreen', grass: 'brightgreen', 'lime green': 'lime',
  'olive green': 'olive', 'sand green': 'sandgreen', sage: 'sandgreen',
  beige: 'tan', sand: 'tan', 'dark tan': 'darktan', khaki: 'darktan',
  'reddish brown': 'brown', wood: 'brown', 'dark brown': 'darkbrown',
  flesh: 'nougat', skin: 'nougat', 'medium nougat': 'mednougat',
  'bright pink': 'pink', 'light pink': 'pink', 'dark pink': 'darkpink', magenta: 'darkpink', salmon: 'coral',
  purple: 'lavender', violet: 'lavender', 'light aqua': 'lightaqua', mint: 'lightaqua',
  'pearl gold': 'gold', 'flat silver': 'silver', metal: 'silver', steel: 'silver',
  glass: 'tclear', clear: 'tclear', 'trans-clear': 'tclear', 'trans clear': 'tclear', window: 'tlightblue',
  'trans-light blue': 'tlightblue', 'trans light blue': 'tlightblue', water: 'tlightblue',
  'trans-blue': 'tblue', 'trans blue': 'tblue', 'trans-red': 'tred', 'trans red': 'tred',
  'trans-yellow': 'tyellow', 'trans yellow': 'tyellow', light: 'tyellow', 'trans-orange': 'torange', 'trans orange': 'torange',
  fire: 'torange', 'trans-green': 'tgreen', 'trans green': 'tgreen',
};

export function resolveColor(c, fallback = 'lbg') {
  if (!c) return fallback;
  if (COLORS[c]) return c;
  const k = String(c).toLowerCase().trim();
  if (COLORS[k]) return k;
  const squashed = k.replace(/[\s_-]+/g, '');
  if (COLORS[squashed]) return squashed;
  if (ALIASES[k]) return ALIASES[k];
  if (ALIASES[squashed]) return ALIASES[squashed];
  // nearest by name match
  for (const key of COLOR_KEYS) if (COLORS[key].name.toLowerCase() === k) return key;
  return fallback;
}

// Color used for outline strokes in instruction renders.
export function lineHexFor(key) {
  const c = COLORS[key];
  if (!c) return '#1b1b1b';
  if (key === 'black') return '#6f6f6f';
  if (c.dark) return '#141414';
  return '#1b1b1b';
}

// Palette used for photo mosaics (all available as 1x1 round tiles / square tiles).
export const MOSAIC_PALETTE = [
  'white', 'black', 'lbg', 'dbg', 'red', 'darkred', 'blue', 'darkblue', 'medblue', 'darkazure', 'medazure',
  'sandblue', 'yellow', 'lightyellow', 'lightorange', 'orange', 'green', 'darkgreen', 'brightgreen', 'lime',
  'olive', 'sandgreen', 'tan', 'darktan', 'brown', 'darkbrown', 'nougat', 'mednougat', 'pink', 'darkpink',
  'coral', 'lavender', 'lightaqua',
];

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
