// Part catalog.
// w = studs along x, d = studs along z (unrotated), h = height in plates (brick = 3).
// id = BrickLink item number, ld = LDraw file. Slopes descend toward +z when r = 0.
const P = {};
function def(id, name, kind, w, d, h, ld, extra = {}) {
  P[id] = { id, name, kind, w, d, h, ld: ld || id + '.dat', ...extra };
}

// Bricks
def('3005', 'Brick 1 x 1', 'brick', 1, 1, 3);
def('3004', 'Brick 1 x 2', 'brick', 2, 1, 3);
def('3622', 'Brick 1 x 3', 'brick', 3, 1, 3);
def('3010', 'Brick 1 x 4', 'brick', 4, 1, 3);
def('3009', 'Brick 1 x 6', 'brick', 6, 1, 3);
def('3008', 'Brick 1 x 8', 'brick', 8, 1, 3);
def('3003', 'Brick 2 x 2', 'brick', 2, 2, 3);
def('3002', 'Brick 2 x 3', 'brick', 3, 2, 3);
def('3001', 'Brick 2 x 4', 'brick', 4, 2, 3);
def('2456', 'Brick 2 x 6', 'brick', 6, 2, 3);
def('3007', 'Brick 2 x 8', 'brick', 8, 2, 3);

// Plates
def('3024', 'Plate 1 x 1', 'plate', 1, 1, 1);
def('3023', 'Plate 1 x 2', 'plate', 2, 1, 1);
def('3623', 'Plate 1 x 3', 'plate', 3, 1, 1);
def('3710', 'Plate 1 x 4', 'plate', 4, 1, 1);
def('3666', 'Plate 1 x 6', 'plate', 6, 1, 1);
def('3460', 'Plate 1 x 8', 'plate', 8, 1, 1);
def('3022', 'Plate 2 x 2', 'plate', 2, 2, 1);
def('3021', 'Plate 2 x 3', 'plate', 3, 2, 1);
def('3020', 'Plate 2 x 4', 'plate', 4, 2, 1);
def('3795', 'Plate 2 x 6', 'plate', 6, 2, 1);
def('3034', 'Plate 2 x 8', 'plate', 8, 2, 1);
def('3031', 'Plate 4 x 4', 'plate', 4, 4, 1);
def('3032', 'Plate 4 x 6', 'plate', 6, 4, 1);
def('3035', 'Plate 4 x 8', 'plate', 8, 4, 1);
def('3958', 'Plate 6 x 6', 'plate', 6, 6, 1);
def('3036', 'Plate 6 x 8', 'plate', 8, 6, 1);
def('3033', 'Plate 6 x 10', 'plate', 10, 6, 1);
def('41539', 'Plate 8 x 8', 'plate', 8, 8, 1);
def('92438', 'Plate 8 x 16', 'plate', 16, 8, 1);
def('91405', 'Plate 16 x 16', 'plate', 16, 16, 1);

// Tiles
def('3070b', 'Tile 1 x 1', 'tile', 1, 1, 1);
def('3069b', 'Tile 1 x 2', 'tile', 2, 1, 1);
def('63864', 'Tile 1 x 3', 'tile', 3, 1, 1);
def('2431', 'Tile 1 x 4', 'tile', 4, 1, 1);
def('6636', 'Tile 1 x 6', 'tile', 6, 1, 1);
def('4162', 'Tile 1 x 8', 'tile', 8, 1, 1);
def('3068b', 'Tile 2 x 2', 'tile', 2, 2, 1);
def('87079', 'Tile 2 x 4', 'tile', 4, 2, 1);

// Slopes (45 degree, descend toward +z at r = 0)
def('3040', 'Slope 45 2 x 1', 'slope', 1, 2, 3, '3040b.dat');
def('3039', 'Slope 45 2 x 2', 'slope', 2, 2, 3);
def('3037', 'Slope 45 2 x 4', 'slope', 4, 2, 3);
def('3044', 'Slope 45 2 x 1 Double', 'ridge', 1, 2, 3, '3044b.dat');
def('3043', 'Slope 45 2 x 2 Double', 'ridge', 2, 2, 3);
def('3045', 'Slope 45 2 x 2 Double Convex', 'corner', 2, 2, 3);
def('3665', 'Slope Inverted 45 2 x 1', 'invslope', 1, 2, 3);
def('3660', 'Slope Inverted 45 2 x 2', 'invslope', 2, 2, 3);
def('85984', 'Slope 30 1 x 2 x 2/3', 'cheese', 1, 2, 2);
def('54200', 'Slope 30 1 x 1 x 2/3', 'cheese', 1, 1, 2);

// Rounds
def('3062b', 'Brick Round 1 x 1', 'round', 1, 1, 3);
def('4073', 'Plate Round 1 x 1', 'round', 1, 1, 1);
def('98138', 'Tile Round 1 x 1', 'roundtile', 1, 1, 1);
def('3941', 'Brick Round 2 x 2', 'round', 2, 2, 3);
def('4032', 'Plate Round 2 x 2', 'round', 2, 2, 1);
def('14769', 'Tile Round 2 x 2', 'roundtile', 2, 2, 1);
def('4589', 'Cone 1 x 1', 'cone', 1, 1, 3);
def('3942', 'Cone 2 x 2 x 2', 'cone', 2, 2, 6);
def('33291', 'Plate Round 1 x 1 with Flower Edge', 'flower', 1, 1, 1);
def('553', 'Brick Round 2 x 2 Dome Top', 'dome', 2, 2, 3);

// Architecture
def('3659', 'Arch 1 x 4', 'arch', 4, 1, 3);
def('3455', 'Arch 1 x 6', 'arch', 6, 1, 3);
def('60592', 'Window 1 x 2 x 2 Flat Front', 'window', 2, 1, 6);
def('60601', 'Glass for Window 1 x 2 x 2', 'glass', 2, 1, 6);
def('60593', 'Window 1 x 2 x 3 Flat Front', 'window', 2, 1, 9);
def('60602', 'Glass for Window 1 x 2 x 3', 'glass', 2, 1, 9);
def('60596', 'Door Frame 1 x 4 x 6', 'doorframe', 4, 1, 18);
def('60623', 'Door 1 x 4 x 6 with 4 Panes', 'door', 4, 1, 18);
def('3633', 'Fence 1 x 4 x 1', 'fence', 4, 1, 3);

// Baseplates
def('3867', 'Baseplate 16 x 16', 'baseplate', 16, 16, 1);
def('3811', 'Baseplate 32 x 32', 'baseplate', 32, 32, 1);
def('4186', 'Baseplate 48 x 48', 'baseplate', 48, 48, 1);

export const PARTS = P;

// Sizes the packer may use for each fill mode: [w, d, id]
export const BRICK_SIZES = [
  [8, 2, '3007'], [6, 2, '2456'], [4, 2, '3001'], [3, 2, '3002'], [2, 2, '3003'],
  [8, 1, '3008'], [6, 1, '3009'], [4, 1, '3010'], [3, 1, '3622'], [2, 1, '3004'], [1, 1, '3005'],
];
export const PLATE_SIZES = [
  [16, 16, '91405'], [16, 8, '92438'], [8, 8, '41539'],
  [10, 6, '3033'], [8, 6, '3036'], [8, 4, '3035'], [6, 6, '3958'], [6, 4, '3032'], [4, 4, '3031'],
  [8, 2, '3034'], [6, 2, '3795'], [4, 2, '3020'], [3, 2, '3021'], [2, 2, '3022'],
  [8, 1, '3460'], [6, 1, '3666'], [4, 1, '3710'], [3, 1, '3623'], [2, 1, '3023'], [1, 1, '3024'],
];
export const TILE_SIZES = [
  [4, 2, '87079'], [2, 2, '3068b'],
  [8, 1, '4162'], [6, 1, '6636'], [4, 1, '2431'], [3, 1, '63864'], [2, 1, '3069b'], [1, 1, '3070b'],
];

// Rotated footprint
export function footprint(part, r) {
  return (r & 1) ? [part.d, part.w] : [part.w, part.d];
}

// Descending direction of a slope for rotation r (dx, dz)
export const SLOPE_DIR = [[0, 1], [-1, 0], [0, -1], [1, 0]];
// Rotation that makes a slope descend toward a compass direction (S = +z, E = +x)
export const ROT_FOR_DIR = { S: 0, W: 1, N: 2, E: 3 };

export function partLabel(id) {
  const p = P[id];
  return p ? p.name : id;
}
