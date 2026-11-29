#!/usr/bin/env python3
"""
Wildcat mascot earrings generator (4 colors, for a 4-tool printer such as the
Snapmaker U1).

Turns the low-res West Lake wildcat logo into clean, print-ready color regions
and exports a pair of earrings (the logo plus a mirrored copy):

  wildcat_earrings_two_sided.3mf   colors run all the way through, so the cat
                                   looks right from the front AND the back
  wildcat_earrings_one_sided.3mf   colors only in the top 0.6 mm over a gray
                                   backing (fewer tool changes, faster)
  stl/wildcat_<n>_<color>.stl      the two-sided earring, one STL per color,
                                   for slicers that don't take the 3MF
  preview.png                      flat color preview of the pair

Requires: pip install numpy pillow scipy opencv-python-headless shapely
          trimesh manifold3d
Run:      python3 make_wildcat_earrings.py
All sizes are in millimetres; tweak the PARAMETERS block and re-run.
"""
import io
import os
import zipfile

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely import affinity
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

# ----------------------------------------------------------------- PARAMETERS
CAT_HEIGHT = 38.0         # height of the cat itself (the hanging loop adds ~3 mm)
THICKNESS = 2.0           # total earring thickness
FACE_DEPTH = 0.6          # one-sided version: depth of the colored face
OUTLINE_GROW = 0.35       # extra width added to the thin outer gray outline
MIN_FEATURE = 0.25        # color slivers narrower than this are merged away

LOOP_OUTER_D = 4.4        # hanging loop (for a jump ring / ear wire)
LOOP_HOLE_D = 1.8
LOOP_OVERLAP = 1.6        # how far the loop sinks into the cat's outline

UPSCALE = 8               # raster work is done at 8x the source resolution
SOURCE = 'logo_source.webp'
OUT_DIR = os.path.dirname(os.path.abspath(__file__))

# Logo colors (sampled from the source) -> printed color, tool number.
# Order matters: tool 1 is the base/backing color.
COLORS = [
    # name      source RGB          display color  tool
    ('Gray',   (198, 198, 198),    '#B8B8B8',     1),
    ('Black',  (8, 6, 8),          '#1A1A1A',     2),
    ('Maroon', (112, 36, 58),      '#6E2639',     3),
    ('White',  (246, 246, 246),    '#F4F4F4',     4),
]
# ---------------------------------------------------------------------------

GRAY, BLACK, MAROON, WHITE = range(4)
BACKGROUND = 4


def disk(r):
    r = int(round(r))
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return (x * x + y * y) <= r * r


def fill_unassigned(labels, unassigned):
    """Give every unassigned pixel the label of the nearest assigned pixel."""
    if not unassigned.any():
        return labels
    _, (iy, ix) = ndimage.distance_transform_edt(unassigned, return_indices=True)
    out = labels.copy()
    out[unassigned] = labels[iy[unassigned], ix[unassigned]]
    return out


def segment(path):
    """Return (label image at UPSCALE x, mm per upscaled pixel)."""
    src = Image.open(os.path.join(OUT_DIR, path)).convert('RGB')
    w, h = src.size
    big = src.resize((w * UPSCALE, h * UPSCALE), Image.BICUBIC)
    img = np.asarray(big).astype(np.float32)
    img = ndimage.gaussian_filter(img, sigma=(UPSCALE * 0.25, UPSCALE * 0.25, 0))

    # nearest palette color (background is white, sorted out below)
    pal = np.array([c[1] for c in COLORS], np.float32)
    dist = ((img[:, :, None, :] - pal[None, None, :, :]) ** 2).sum(-1)
    labels = dist.argmin(-1).astype(np.uint8)

    # background = white region touching the image border
    white_cc, _ = ndimage.label(labels == WHITE)
    border = np.unique(np.concatenate([white_cc[0], white_cc[-1], white_cc[:, 0], white_cc[:, -1]]))
    bg = np.isin(white_cc, border[border > 0])
    # anything not connected to the main cat body is background too
    fg_cc, n = ndimage.label(~bg)
    sizes = ndimage.sum(np.ones_like(fg_cc), fg_cc, range(1, n + 1))
    cat = fg_cc == (1 + int(np.argmax(sizes)))
    cat = ndimage.binary_fill_holes(cat)

    # smooth the silhouette and thicken the outer outline
    ys, xs = np.nonzero(cat)
    px_mm = CAT_HEIGHT / (ys.max() - ys.min() + 1)
    soft = ndimage.gaussian_filter(cat.astype(np.float32), UPSCALE * 0.6)
    cat_smooth = soft > 0.5
    grow = int(round(OUTLINE_GROW / px_mm))
    cat_grown = ndimage.binary_dilation(cat_smooth, structure=disk(grow))

    labels[~cat] = GRAY                     # pixels outside old silhouette
    labels[cat_grown & ~cat] = GRAY         # new outline pixels are gray

    # Anti-aliasing at the edges of black/maroon/white shapes produces thin
    # in-between tones that look like the gray outline color. Real gray areas
    # are wide plateaus, so drop gray regions thinner than ~2 source pixels and
    # re-classify those pixels as the nearest of black / maroon / white.
    fringe_r = int(round(UPSCALE * 0.9))
    gray = (labels == GRAY) & cat_grown
    kept = ndimage.binary_opening(gray, structure=disk(fringe_r))
    outline = cat_grown & ~ndimage.binary_erosion(cat_grown, structure=disk(grow + UPSCALE))
    kept |= gray & outline                  # never thin out the outer outline
    fringe = gray & ~kept
    labels[fringe] = 1 + dist[fringe][:, 1:].argmin(-1)

    # then open every color by MIN_FEATURE and hand removed pixels to the
    # nearest remaining color
    r = max(1, int(round(MIN_FEATURE / 2 / px_mm)))
    unassigned = np.zeros_like(cat_grown)
    for c in range(4):
        m = (labels == c) & cat_grown
        kept = ndimage.binary_opening(m, structure=disk(r))
        if c == GRAY:
            kept |= m & outline
        unassigned |= m & ~kept
    labels = fill_unassigned(labels, unassigned | ~cat_grown)

    # per-color smoothing: blur one-hot masks, take argmax (no gaps/overlaps)
    onehot = np.stack([(labels == c).astype(np.float32) for c in range(4)])
    onehot = np.stack([ndimage.gaussian_filter(o, UPSCALE * 0.45) for o in onehot])
    labels = onehot.argmax(0).astype(np.uint8)

    # drop tiny islands of any color (merge into the surroundings)
    min_area = (MIN_FEATURE * 1.5 / px_mm) ** 2
    unassigned = np.zeros_like(cat_grown)
    for c in range(4):
        cc, n = ndimage.label((labels == c) & cat_grown)
        if n == 0:
            continue
        sizes = ndimage.sum(np.ones_like(cc), cc, range(1, n + 1))
        small = np.isin(cc, 1 + np.nonzero(sizes < min_area)[0])
        unassigned |= small
    labels = fill_unassigned(labels, unassigned)
    labels[~cat_grown] = BACKGROUND
    return labels, px_mm


def mask_to_geom(mask):
    """Binary mask -> shapely (Multi)Polygon in pixel coordinates."""
    m = np.pad(mask.astype(np.uint8), 1)
    contours, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is None:
        return Polygon()
    hier = hier[0]
    polys = []
    for i, c in enumerate(contours):
        if hier[i][3] != -1 or len(c) < 4:       # holes are handled by parents
            continue
        holes = []
        j = hier[i][2]
        while j != -1:
            if len(contours[j]) >= 4:
                holes.append(contours[j][:, 0, :] - 1.0)
            j = hier[j][0]
        p = Polygon(c[:, 0, :] - 1.0, holes).buffer(0)
        if not p.is_empty:
            polys.append(p)
    return unary_union(polys)


def chaikin(coords, n=2):
    """Corner-cutting smoothing of a closed ring (removes pixel stair-steps)."""
    pts = np.asarray(coords)[:-1]
    for _ in range(n):
        nxt = np.roll(pts, -1, axis=0)
        pts = np.stack([0.75 * pts + 0.25 * nxt, 0.25 * pts + 0.75 * nxt], 1).reshape(-1, 2)
    return pts


def smooth(geom, tol):
    out = []
    for p in getattr(geom, 'geoms', [geom]):
        if p.is_empty:
            continue
        q = Polygon(chaikin(p.exterior.coords), [chaikin(r.coords) for r in p.interiors])
        out.append(q.buffer(0).simplify(tol))
    return unary_union(out)


def polys(geom):
    """Iterate the polygons of any shapely geometry."""
    if geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    return [g for g in geom.geoms if isinstance(g, Polygon) and not g.is_empty]


def clean(geom, min_area=0.004):
    return unary_union([p for p in polys(geom.buffer(0)) if p.area >= min_area])


def build_regions():
    """Return {color index: shapely geometry in mm} for the left earring.

    Y points up, the cat's lowest point sits on y = 0.
    """
    labels, _ = segment(SOURCE)
    cat = labels != BACKGROUND
    ys, xs = np.nonzero(cat)
    mm = CAT_HEIGHT / (ys.max() - ys.min() + 1)
    cy, cx = ys.mean(), xs.mean()             # centre of mass (pixels)

    def to_mm(g):
        g = affinity.scale(g, mm, -mm, origin=(0, 0))
        return affinity.translate(g, -xs.min() * mm, (ys.max() + 1) * mm)

    tol = 0.006
    silhouette = clean(to_mm(smooth(mask_to_geom(cat), 0.4)), 0.05)
    raw = {}
    for c in (BLACK, MAROON, WHITE):
        g = smooth(mask_to_geom(labels == c), 0.3)
        # grow 1.5 px so neighbours overlap; the carve below removes overlap
        raw[c] = to_mm(g.buffer(1.5))

    # Hanging loop on the tallest ear tip, pointing away from the centre of
    # mass so the earring hangs (almost) upright.
    top = ys.min()
    tip = np.array([xs[ys == top].mean(), top], float)
    com = np.array([cx, cy])
    tip_mm = np.array([(tip[0] - xs.min()) * mm, (ys.max() + 1 - tip[1]) * mm])
    com_mm = np.array([(com[0] - xs.min()) * mm, (ys.max() + 1 - com[1]) * mm])
    axis = (tip_mm - com_mm) / np.linalg.norm(tip_mm - com_mm)
    centre = tip_mm + axis * (LOOP_OUTER_D / 2 - LOOP_OVERLAP)
    ring = Point(*centre).buffer(LOOP_OUTER_D / 2, quad_segs=32)
    hole = Point(*centre).buffer(LOOP_HOLE_D / 2, quad_segs=32)
    # blend the loop into the ear with a small fillet
    body = silhouette.union(ring).buffer(0.5, quad_segs=16).buffer(-0.5, quad_segs=16)
    body = body.union(silhouette)

    # carve colors in priority order so they tile the body exactly
    regions = {}
    taken = ring.buffer(0.05)                 # the loop stays gray
    for c in (BLACK, MAROON, WHITE):
        regions[c] = clean(raw[c].intersection(silhouette).difference(taken).simplify(tol))
        taken = taken.union(regions[c])
    regions[GRAY] = clean(body.difference(unary_union([regions[c] for c in (BLACK, MAROON, WHITE)])))
    for c in regions:
        regions[c] = clean(regions[c].difference(hole))
    info = dict(mm_per_px=mm, loop_centre=centre, tilt_deg=float(np.degrees(np.arctan2(axis[0], axis[1]))),
                com=com_mm)
    return regions, info


def mirror(regions):
    """Mirror left-right (the second earring of the pair)."""
    minx = min(g.bounds[0] for g in regions.values())
    maxx = max(g.bounds[2] for g in regions.values())
    return {c: affinity.scale(g, -1, 1, origin=((minx + maxx) / 2, 0)) for c, g in regions.items()}


# ------------------------------------------------------------------- meshing
def extrude(geom, z0, z1):
    from manifold3d import CrossSection, FillRule, Manifold
    contours = []
    for p in polys(geom):
        contours.append(np.asarray(p.exterior.coords)[:-1])
        contours += [np.asarray(r.coords)[:-1] for r in p.interiors]
    if not contours:
        return None
    cs = CrossSection(contours, FillRule.EvenOdd)
    return Manifold.extrude(cs, z1 - z0).translate([0, 0, z0])


def to_trimesh(m):
    import trimesh
    mesh = m.to_mesh()
    return trimesh.Trimesh(vertices=np.asarray(mesh.vert_properties)[:, :3],
                           faces=np.asarray(mesh.tri_verts), process=True)


def color_parts(regions, two_sided):
    """Return [(color index, trimesh)] for one earring."""
    parts = []
    face_z = 0.0 if two_sided else THICKNESS - FACE_DEPTH
    for c in range(4):
        m = extrude(regions[c], face_z, THICKNESS)
        if c == GRAY and not two_sided:
            backing = unary_union(list(regions.values()))
            m = m + extrude(backing, 0.0, face_z)
        parts.append((c, to_trimesh(m)))
    return parts


# -------------------------------------------------------------------- export
def write_3mf(path, title, earrings):
    """earrings: [(object name, [(color index, trimesh)], (x, y) plate offset)]."""
    out = io.StringIO()
    out.write('<?xml version="1.0" encoding="UTF-8"?>\n')
    out.write('<model unit="millimeter" xml:lang="en-US" '
              'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n')
    out.write(f' <metadata name="Title">{title}</metadata>\n')
    out.write(' <resources>\n  <basematerials id="1">\n')
    for name, _, disp, tool in COLORS:
        out.write(f'   <base name="{tool} {name}" displaycolor="{disp}FF"/>\n')
    out.write('  </basematerials>\n')
    oid = 2
    tops = []
    for obj_name, parts, offset in earrings:
        ids = []
        for c, tm in parts:
            name, _, _, tool = COLORS[c]
            out.write(f'  <object id="{oid}" name="{tool} - {name}" type="model" pid="1" pindex="{c}">\n'
                      '   <mesh>\n    <vertices>\n')
            for v in tm.vertices:
                out.write(f'     <vertex x="{v[0]:.4f}" y="{v[1]:.4f}" z="{v[2]:.4f}"/>\n')
            out.write('    </vertices>\n    <triangles>\n')
            for f in tm.faces:
                out.write(f'     <triangle v1="{f[0]}" v2="{f[1]}" v3="{f[2]}"/>\n')
            out.write('    </triangles>\n   </mesh>\n  </object>\n')
            ids.append(oid)
            oid += 1
        out.write(f'  <object id="{oid}" name="{obj_name}" type="model">\n   <components>\n')
        for i in ids:
            out.write(f'    <component objectid="{i}"/>\n')
        out.write('   </components>\n  </object>\n')
        tops.append((oid, offset))
        oid += 1
    out.write(' </resources>\n <build>\n')
    for top, (x, y) in tops:
        out.write(f'  <item objectid="{top}" transform="1 0 0 0 1 0 0 0 1 {x:.4f} {y:.4f} 0"/>\n')
    out.write(' </build>\n</model>\n')

    content_types = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
                     ' <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
                     ' <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n'
                     '</Types>\n')
    rels = ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
            ' <Relationship Target="/3D/3dmodel.model" Id="rel0" '
            'Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n'
            '</Relationships>\n')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', rels)
        z.writestr('3D/3dmodel.model', out.getvalue())


def render_preview(pairs, path, scale=24, pad=3.0):
    """Flat color render of the earrings (supersampled)."""
    ss = 3
    minx = min(g.bounds[0] for r in pairs for g in r.values())
    miny = min(g.bounds[1] for r in pairs for g in r.values())
    maxx = max(g.bounds[2] for r in pairs for g in r.values())
    maxy = max(g.bounds[3] for r in pairs for g in r.values())
    k = scale * ss
    W, H = int((maxx - minx + 2 * pad) * k), int((maxy - miny + 2 * pad) * k)
    im = Image.new('RGB', (W, H), (255, 255, 255))

    def xy(coords):
        return [((x - minx + pad) * k, (maxy + pad - y) * k) for x, y in coords]

    for regions in pairs:
        for c in range(4):
            mask = Image.new('L', (W, H), 0)
            d = ImageDraw.Draw(mask)
            # largest first, so a ring's hole never erases islands inside it
            for p in sorted(polys(regions[c]), key=lambda q: -q.area):
                d.polygon(xy(p.exterior.coords), fill=255)
                for r in p.interiors:
                    d.polygon(xy(r.coords), fill=0)
            disp = COLORS[c][2]
            rgb = tuple(int(disp[i:i + 2], 16) for i in (1, 3, 5))
            im.paste(rgb, (0, 0), mask)
    im = im.resize((W // ss, H // ss), Image.LANCZOS)
    im.save(path)


def main():
    left, info = build_regions()
    print(f"scale {info['mm_per_px'] * UPSCALE:.3f} mm per source pixel, "
          f"loop tilt {info['tilt_deg']:.1f} deg")
    # put the pair side by side
    w = max(g.bounds[2] for g in left.values()) - min(g.bounds[0] for g in left.values())
    right = {c: affinity.translate(g, w + 6.0, 0) for c, g in mirror(left).items()}
    for c in range(4):
        print(f"  {COLORS[c][0]:7s} area {left[c].area:7.1f} mm^2, {len(polys(left[c])):3d} pieces")
    allg = unary_union(list(left.values()) + list(right.values()))
    minx, miny, maxx, maxy = allg.bounds
    print(f"earring size {w:.1f} x {max(g.bounds[3] for g in left.values()):.1f} mm, "
          f"pair footprint {maxx - minx:.1f} x {maxy - miny:.1f} mm")
    # centre the pair on the 270 x 270 mm Snapmaker U1 plate
    ox, oy = 135 - (minx + maxx) / 2, 135 - (miny + maxy) / 2

    render_preview([left, right], os.path.join(OUT_DIR, 'preview.png'))

    os.makedirs(os.path.join(OUT_DIR, 'stl'), exist_ok=True)
    for two_sided, fname, title in (
            (True, 'wildcat_earrings_two_sided.3mf', 'Wildcat Earrings (two-sided)'),
            (False, 'wildcat_earrings_one_sided.3mf', 'Wildcat Earrings (one-sided)')):
        earrings = []
        for label, regions in (('Wildcat Earring Left', left), ('Wildcat Earring Right', right)):
            parts = color_parts(regions, two_sided)
            vol = 0.0
            for c, tm in parts:
                assert tm.is_watertight, (label, COLORS[c][0])
                vol += tm.volume
            earrings.append((label, parts, (ox, oy)))
            print(f"  {fname:34s} {label:22s} {vol / 1000 * 1.24:.2f} g PLA, "
                  f"{sum(len(tm.faces) for _, tm in parts)} triangles")
            if two_sided and label.endswith('Left'):
                for c, tm in parts:
                    tm.export(os.path.join(OUT_DIR, 'stl', f'wildcat_{COLORS[c][3]}_{COLORS[c][0].lower()}.stl'))
        write_3mf(os.path.join(OUT_DIR, fname), title, earrings)
    print('done ->', OUT_DIR)


if __name__ == '__main__':
    main()
