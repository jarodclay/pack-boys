#!/usr/bin/env python3
"""
Wildcat baseball earrings generator.

Builds five dangle-earring designs in the school colors (maroon, white, black
and gray) from the wildcat logo and baseball shapes, and exports print-ready
files for each one:

  <design>/<design>_pair.3mf          a left + right pair, one part per color,
                                      for multi-color printers (AMS / MMU / CFS)
  <design>/<design>_single_color.stl  one earring as a single solid with the
                                      color areas stepped in height, for
                                      single-color printing or filament swaps
  <design>/parts/<design>_<color>.stl one earring's parts, one file per color

Every earring has a small tab with a hole at the top for a 4 mm jump ring.
The tab sits directly above the earring's balance point so it hangs straight.

Requires: pip install numpy scipy shapely scikit-image pillow trimesh opencv-python-headless
Run:      python3 make_wildcat_earrings.py
All sizes are in millimetres; tweak the PARAMETERS block and re-run.
"""
import io
import math
import os
import zipfile

import cv2
import numpy as np
import trimesh
from PIL import Image
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely import constrained_delaunay_triangles, get_parts, polygonize, set_precision
from shapely.strtree import STRtree
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from skimage import measure

# ----------------------------------------------------------------- PARAMETERS
# Each color is a different height. Gray is the base and white stands tallest,
# so a single-color print still shows the design in relief, and a single-nozzle
# printer can do the colors with filament changes at 1.4, 1.8 and 2.2 mm.
HEIGHTS = {'gray': 1.4, 'black': 1.8, 'maroon': 2.2, 'white': 2.6,
           'shade': 2.6}   # the logo's gray fur shading, level with the white fur
FILAMENT = {'gray': 'gray', 'black': 'black', 'maroon': 'maroon', 'white': 'white',
            'shade': 'gray'}
COLORS = {'gray': '#C3C6C7', 'black': '#151515', 'maroon': '#702E3F', 'white': '#F4F4F4'}
LABELS = {'gray': 'Gray', 'black': 'Black', 'maroon': 'Maroon', 'white': 'White'}
ORDER = ['gray', 'black', 'maroon', 'white', 'shade']      # kinds of area
COLOR_ORDER = ['gray', 'black', 'maroon', 'white']        # filaments

HOLE_DIAMETER = 1.6     # jump-ring hole (4 mm rings use ~0.7 mm wire)
TAB_WALL = 1.3          # material around the hole
RIM = 0.8               # gray outer edge, like the logo's outline
OUTLINE = 1.0           # black outline inside the gray edge
MIN_FEATURE = 0.45      # thinnest color stripe kept (about one 0.4 mm nozzle line)

LOGO_HEIGHT = 40.0      # design 1: height of the wildcat head (tab not included)
LOGO_MIN_LINE = 0.36    # design 1: the logo's finest lines are thickened to this
BALL_DIAMETER = 26.0    # design 2: the clawed baseball (white part)
PAW_PAD = 16.0          # design 3: the baseball pad of the paw
BAT_LENGTH = 33.0       # design 4: each bat
HEART_WIDTH = 26.0      # design 5: the baseball heart (white part)

STITCH_WIDTH = 0.6      # maroon baseball stitches
STITCH_PITCH = 2.05
CURVE_TOL = 0.02        # how closely curves follow the true shape

HERE = os.path.dirname(os.path.abspath(__file__))
LOGO_PATH = os.path.join(HERE, 'wildcat_logo.png')
# ---------------------------------------------------------------------------

EMPTY = Polygon()


# ------------------------------------------------------------ 2D helpers
def polys(g):
    """Iterate the polygons inside any shapely geometry."""
    if g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    if g.geom_type == 'MultiPolygon':
        return list(g.geoms)
    if g.geom_type == 'GeometryCollection':
        return [p for sub in g.geoms for p in polys(sub)]
    return []


def clean(g):
    """Keep only polygonal area, drop crumbs."""
    ps = [p for p in polys(g.buffer(0)) if p.area > 1e-3]
    return unary_union(ps) if ps else EMPTY


def segs(r):
    """Segments per quarter circle so a curve of radius r is within CURVE_TOL."""
    r = abs(r)
    if r <= CURVE_TOL:
        return 2
    return max(3, int(math.ceil((math.pi / 2) / math.acos(1 - CURVE_TOL / r))))


def circle(x, y, r):
    return Point(x, y).buffer(r, segs(r))


def ellipse(x, y, a, b, angle_deg=0.0):
    e = affinity.scale(Point(0, 0).buffer(1.0, segs(max(a, b))), a, b)
    return affinity.translate(affinity.rotate(e, angle_deg, origin=(0, 0)), x, y)


def stroke(points, width):
    return LineString(points).buffer(width / 2.0, segs(width / 2.0))


def grow(g, r):
    return g.buffer(r, segs(r))


def opening(g, r):
    return grow(grow(g, -r), r)


def paint(layers):
    """layers: (color, shape) in drawing order, later ones on top.
    Returns {color: visible area}; the areas never overlap."""
    out = {c: EMPTY for c in ORDER}
    covered = EMPTY
    for color, shape in reversed(layers):
        shape = clean(shape)
        vis = shape.difference(covered)
        out[color] = out[color].union(vis)
        covered = covered.union(shape)
    return {c: clean(g) for c, g in out.items()}


def absorb_thin(regions, r):
    """Hand any stripe thinner than 2r over to the neighbour it touches most,
    so every color area is wide enough to print."""
    regions = dict(regions)
    for _ in range(2):
        for c in ORDER:
            g = regions[c]
            if g.is_empty:
                continue
            keep = clean(opening(g, r).intersection(g))
            thin = g.difference(keep)
            regions[c] = keep
            for piece in polys(clean(thin)):
                zone = piece.buffer(r * 0.6)
                best, best_area = None, 0.0
                for o in ORDER:
                    if o == c or regions[o].is_empty:
                        continue
                    a = zone.intersection(regions[o]).area
                    if a > best_area:
                        best, best_area = o, a
                if best is None:          # isolated crumb: drop it
                    continue
                regions[best] = regions[best].union(piece)
    return {c: clean(g) for c, g in regions.items()}


def add_tab(regions):
    """Add the jump-ring tab above the balance point and drill the hole."""
    sil = unary_union(list(regions.values()))
    filled = [(c, g) for c, g in regions.items() if not g.is_empty]
    w = sum(g.area * HEIGHTS[c] for c, g in filled)
    xc = sum(g.area * HEIGHTS[c] * g.centroid.x for c, g in filled) / w
    hr = HOLE_DIAMETER / 2.0
    tab_r = hr + TAB_WALL
    strip = box(xc - hr - 0.3, -1e3, xc + hr + 0.3, 1e3)
    ytop = sil.intersection(strip).bounds[3]
    cy = ytop + hr + 0.25            # hole sits just above the design
    tab = circle(xc, cy, tab_r)
    joined = unary_union([sil, tab])
    local = circle(xc, cy, tab_r + 3.0)
    fillet = grow(grow(joined, 0.9), -0.9).intersection(local)
    regions = dict(regions)
    regions['gray'] = regions['gray'].union(unary_union([tab, fillet]).difference(sil))
    hole = circle(xc, cy, hr)
    regions = {c: clean(g.difference(hole)) for c, g in regions.items()}
    return regions, (xc, cy)


# ----------------------------------------------------------- baseball bits
def seam_points(R, side, d=1.62, rs=1.10, n=400):
    """One seam of a baseball of radius R centred at the origin: an arc of a
    bigger circle that bows in toward the middle (')' on the left side)."""
    cx = side * d * R
    a = np.linspace(-math.pi, math.pi, n)
    pts = np.stack([cx + rs * R * np.cos(a), rs * R * np.sin(a)], axis=1)
    keep = np.hypot(pts[:, 0], pts[:, 1]) < R
    pts = pts[keep]
    return pts[np.argsort(pts[:, 1])]


def resample(pts, step):
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(s[-1] / step) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], axis=1), s[-1]


def stitches_along(pts, region, arm=1.15, back=0.85, pitch=STITCH_PITCH, width=STITCH_WIDTH):
    """V stitches ('>' marks) along a seam polyline, kept inside `region`."""
    fine, length = resample(pts, 0.05)
    tang = np.gradient(fine, axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    norm = np.stack([-tang[:, 1], tang[:, 0]], axis=1)
    count = int(length / pitch)
    offset = (length - (count - 1) * pitch) / 2.0
    marks = []
    for k in range(count):
        i = int(round((offset + k * pitch) / 0.05))
        i = min(max(i, 0), len(fine) - 1)
        p, t, nrm = fine[i], tang[i], norm[i]
        tip = p
        arms = [stroke([tip, p + s * nrm * arm - t * back], width) for s in (1, -1)]
        v = unary_union(arms)
        if region.contains(v):
            marks.append(v)
    return unary_union(marks) if marks else EMPTY


def baseball(x, y, R, margin=0.9, seam_d=1.62, seam_r=1.10, **kw):
    """White ball plus its maroon stitches, centred at (x, y)."""
    ball = circle(0, 0, R)
    inside = ball.buffer(-margin)
    marks = [stitches_along(seam_points(R, s, seam_d, seam_r), inside, **kw) for s in (-1, 1)]
    st = unary_union(marks)
    return affinity.translate(ball, x, y), affinity.translate(st, x, y)


def framed(content, outline=OUTLINE, rim=RIM, smooth=0.0):
    """The logo's look: black outline then a gray edge around everything."""
    black = grow(content, outline)
    if smooth:
        black = grow(grow(black, smooth), -smooth)
    gray = grow(black, rim)
    return gray, black


# ---------------------------------------------------------------- designs
def logo_regions():
    """Trace the logo image into color areas, keeping its fine lines.

    Lines thinner than LOGO_MIN_LINE (the eye, brow highlights, mouth lines)
    are thickened just enough to print instead of being dropped."""
    from scipy import ndimage as ndi
    from skimage.morphology import skeletonize

    img = Image.open(LOGO_PATH).convert('RGB')
    S = 8                                   # work at 8x the image's resolution
    W, H = img.size
    # bilinear, not a sharpening filter: sharpening rings bright next to dark
    # edges, and that ringing would read as white specks
    big = np.asarray(img.resize((W * S, H * S), Image.BILINEAR), dtype=np.float64)
    lum = big.mean(axis=2)
    chroma = big[:, :, 0] - (big[:, :, 1] + big[:, :, 2]) / 2.0
    # reference colors in (brightness, redness) space; redness counts triple
    # so dark/light anti-aliasing is not mistaken for maroon
    ref = np.array([[250, 0], [197, 0], [4, 0], [74, 57]], dtype=np.float64)
    d = (lum[..., None] - ref[:, 0]) ** 2 + (3 * (chroma[..., None] - ref[:, 1])) ** 2
    lab = d.argmin(axis=2) + 1              # 1 white, 2 gray, 3 black, 4 maroon

    # background = the white that touches the image border
    _, cc = cv2.connectedComponents((lab == 1).astype(np.uint8), connectivity=4)
    border = np.unique(np.concatenate([cc[0], cc[-1], cc[:, 0], cc[:, -1]]))
    lab[np.isin(cc, border[border > 0]) & (lab == 1)] = 0
    rows = np.nonzero(lab)[0]
    mm = LOGO_HEIGHT / (rows.max() - rows.min() + 1)       # mm per working pixel

    def disk(r):
        r = max(1, int(round(r)))
        return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))

    def opened(k, r):
        m = (lab == k).astype(np.uint8)
        return (m == 1), cv2.morphologyEx(m, cv2.MORPH_OPEN, disk(r)) == 1

    def give_away(removed, k):
        """Hand pixels of color k to the nearest other color."""
        if removed.any():
            _, idx = ndi.distance_transform_edt(lab == k, return_indices=True)
            lab[removed] = lab[idx[0][removed], idx[1][removed]]

    # 1. thin gray is mostly blur: the soft edge between white and black or
    #    maroon, or a fine white line (eyelid, brow) too thin in the image to
    #    reach full white. Real gray -- the outline and the fur shading -- is
    #    wide. So thin gray right next to a wide gray area stays gray (it is a
    #    tip of real gray); any other thin gray pixel takes whichever of white,
    #    black or maroon its color is closest to. "Right next to" is measured
    #    along the gray, so the long chains of blurred edge pixels that line a
    #    white highlight are not kept just because they touch real gray far away.
    gray = (lab == 2)
    keep = cv2.morphologyEx(gray.astype(np.uint8), cv2.MORPH_OPEN, disk(1.0 * S)) == 1
    for _ in range(int(1.5 * S)):
        keep = (cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)) == 1) & gray
    blur = gray & ~keep
    not_gray = d[:, :, [0, 2, 3]].argmin(axis=2)          # white, black, maroon
    lab[blur] = np.array([1, 3, 4])[not_gray[blur]]
    # 2. image-compression specks: crumbs and blobs under ~1 pixel across
    for k in (1, 2, 3, 4):
        m, keep = opened(k, 0.25 * S)
        give_away(m & ~keep, k)
        n, cc, stats, _ = cv2.connectedComponentsWithStats((lab == k).astype(np.uint8), connectivity=8)
        small = np.nonzero(stats[1:, cv2.CC_STAT_AREA] < (1.2 * S) ** 2)[0] + 1
        give_away(np.isin(cc, small), k)
    # 3. smooth the jaggies: soften each color's mask a little and re-vote
    votes = np.stack([cv2.GaussianBlur((lab == k).astype(np.float32), (0, 0), 0.5 * S)
                      for k in range(5)])
    lab = votes.argmax(axis=0)
    # 4. thicken lines thinner than the nozzle instead of losing them. A thin
    #    line only grows into wide neighbouring areas, never into another thin
    #    line, so a white line between two black lines survives.
    r = LOGO_MIN_LINE / 2.0 / mm

    def pruned_skeleton(m, n):
        """Skeleton without the short side branches that small bumps on a
        line's edge produce (they would thicken into beads)."""
        sk = skeletonize(m)
        ring = np.ones((3, 3), np.float32)
        ring[1, 1] = 0
        def nbrs(s):
            return cv2.filter2D(s.astype(np.uint8), -1, ring, borderType=cv2.BORDER_CONSTANT)
        pr = sk.copy()
        for _ in range(n):
            pr &= ~(pr & (nbrs(pr) == 1))
        # grow the main lines' ends back to their full length
        back = pr & (nbrs(pr) == 1)
        for _ in range(n):
            back = (cv2.dilate(back.astype(np.uint8), np.ones((3, 3), np.uint8)) == 1) & sk
        return pr | back

    thin, spines = {}, {}
    for k in (1, 3, 4):                     # white highlights, black lines, maroon
        m, core = opened(k, r)
        thin[k] = m & ~core
        near = cv2.dilate(thin[k].astype(np.uint8), disk(2)) == 1
        # skip the little bumps along the edge of a wide area
        by_core = cv2.dilate(core.astype(np.uint8), disk(1.5 * r)) == 1
        spines[k] = pruned_skeleton(m, int(round(r))) & near & ~by_core
    for k in (1, 3, 4):
        if not spines[k].any():
            continue
        others_thin = np.zeros_like(lab, dtype=bool)
        for o in thin:
            if o != k:
                others_thin |= thin[o]
        grow = (cv2.dilate(spines[k].astype(np.uint8), disk(r)) == 1) & (lab != 0) & ~others_thin
        lab[grow] = k

    level = {0: -1, 2: 0, 3: 1, 4: 2, 1: 3}   # gray < black < maroon < white
    lev = np.vectorize(level.get)(lab)

    def smooth_ring(xy, sigma_mm=0.13, step=0.02):
        """Iron out the image's pixel-scale wobble along an outline."""
        closed = np.vstack([xy, xy[:1]])
        seg = np.hypot(*np.diff(closed, axis=0).T)
        s_ = np.concatenate([[0], np.cumsum(seg)])
        n = int(s_[-1] / step)
        if n < 12:
            return xy
        t = np.linspace(0, s_[-1], n, endpoint=False)
        pts = np.stack([np.interp(t, s_, closed[:, 0]), np.interp(t, s_, closed[:, 1])], 1)
        return ndi.gaussian_filter1d(pts, sigma_mm / step, axis=0, mode='wrap')

    def trace(mask):
        f = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2)
        f = np.pad(f, 1)
        geom = EMPTY
        for c in measure.find_contours(f, 0.5):
            if len(c) < 4:
                continue
            xy = np.stack([(c[:, 1] - 1) * mm, -(c[:, 0] - 1) * mm], axis=1)
            p = Polygon(smooth_ring(xy)).buffer(0)
            if p.area < 0.005:
                continue
            geom = geom.symmetric_difference(p)
        return clean(geom.simplify(0.006))

    nested = []
    prev = None
    for k in range(4):
        g = trace(lev >= k)
        if prev is not None:
            g = clean(g.intersection(prev))
        nested.append(g)
        prev = g
    regions = paint(list(zip(ORDER, nested)))
    # gray that touches the outside is the logo's edge; gray inside the head is
    # fur shading, which sits level with the white fur
    sil = unary_union(list(regions.values()))
    edge = unary_union([p.exterior for p in polys(sil)]).buffer(0.05)
    rim, shade, bits = [], [], []
    for p in polys(regions['gray']):
        if p.intersects(edge):
            rim.append(p)
        elif p.area >= 1.0:
            shade.append(p)
        else:
            bits.append(p)       # leftover blur inside a white line
    regions['gray'] = unary_union(rim) if rim else EMPTY
    regions['shade'] = unary_union(shade) if shade else EMPTY
    regions['white'] = clean(unary_union([regions['white']] + bits))
    # centre it
    allg = unary_union(list(regions.values()))
    minx, miny, maxx, maxy = allg.bounds
    logo_regions.transform = (mm, (minx + maxx) / 2, miny)   # for comparing to the image
    return {c: affinity.translate(g, -(minx + maxx) / 2, -miny) for c, g in regions.items()}


logo_regions.min_feature = 0.3      # thickened logo lines are LOGO_MIN_LINE wide


def clawed_baseball():
    R = BALL_DIAMETER / 2.0
    ball, st = baseball(0, 0, R, seam_d=1.74, seam_r=1.12)
    gray, black = framed(ball)
    # three wildcat claw slashes between the seams, cut all the way through
    claws = []
    ang = math.radians(71)
    u = np.array([math.cos(ang), math.sin(ang)])       # along the slash
    v = np.array([-u[1], u[0]])                        # across
    for off, half_len, wmax in ((-3.5, 7.4, 1.8), (0.0, 8.8, 2.1), (3.5, 7.4, 1.8)):
        t = np.linspace(-1, 1, 60)
        center = (off * v)[None, :] + (t * half_len)[:, None] * u[None, :] \
            + (0.7 * (1 - t ** 2))[:, None] * v[None, :]            # slight curve
        w = wmax * np.clip(np.sin(np.pi * (t + 1) / 2), 0, 1) ** 0.75
        left = center + (w / 2)[:, None] * v[None, :]
        right = center - (w / 2)[:, None] * v[None, :]
        claws.append(Polygon(np.vstack([left, right[::-1]])).buffer(0))
    claws = unary_union(claws)
    # leave out stitches the claws would chop into crumbs
    near = grow(claws, 0.4)
    st = unary_union([v for v in polys(st) if not v.intersects(near)])
    regions = paint([('gray', gray), ('black', black), ('white', ball), ('maroon', st)])
    regions = {c: clean(g.difference(claws)) for c, g in regions.items()}
    return regions


def wildcat_paw():
    R = PAW_PAD / 2.0
    ball, st = baseball(0, 0, R, margin=0.8, seam_d=1.66, seam_r=1.12)
    toes = []
    for ang, a, b, dist in ((18, 2.9, 3.7, 13.4), (-18, 2.9, 3.7, 13.4),
                            (54, 2.6, 3.3, 12.6), (-54, 2.6, 3.3, 12.6)):
        t = math.radians(ang)
        toes.append(ellipse(dist * math.sin(t), dist * math.cos(t), a, b, -ang))
    toes = unary_union(toes)
    gray, black = framed(unary_union([ball, toes]), outline=1.1, smooth=0.8)
    return paint([('gray', gray), ('black', black), ('maroon', toes),
                  ('white', ball), ('maroon', st)])


def bat_shape(L=BAT_LENGTH):
    """A bat lying along +y from the knob (y=0) to the barrel end (y=L)."""
    ys = np.linspace(1.4, L - 2.3, 120)
    handle, barrel = 0.9, 2.3
    t = np.clip((ys - 0.36 * L) / (0.38 * L), 0, 1)
    t = t * t * (3 - 2 * t)                       # smooth taper
    hw = handle + (barrel - handle) * t
    pts = np.vstack([np.stack([hw, ys], 1), np.stack([-hw[::-1], ys[::-1]], 1)])
    body = Polygon(pts).buffer(0)
    knob = ellipse(0, 1.2, 1.7, 1.15)
    cap = circle(0, L - 2.3, barrel)
    return unary_union([body, knob, cap])


def crossed_bats():
    L = BAT_LENGTH
    spread = 33.0
    pivot = 0.42 * L                    # where the bats cross, from the knob
    bats = []
    for sgn in (1, -1):
        b = affinity.translate(bat_shape(L), 0, -pivot)
        bats.append(affinity.rotate(b, sgn * spread, origin=(0, 0)))
    back, front = bats
    # baseball resting in the V between the barrels
    R = 6.4
    by = 10.2
    ball, st = baseball(0, by, R, margin=0.7, seam_d=1.66, seam_r=1.12, arm=1.0, back=0.75)
    # grip tape on the handles
    tape = []
    for sgn, bat in ((1, back), (-1, front)):
        for yy in (4.6, 6.6):
            band = box(-3, yy - 0.3, 3, yy + 0.3)
            band = affinity.rotate(affinity.translate(band, 0, -pivot), sgn * spread, origin=(0, 0))
            tape.append(band.intersection(bat))
    tape_back = unary_union(tape[:2]).intersection(back)
    tape_front = unary_union(tape[2:]).intersection(front)
    gray, black = framed(unary_union([back, front, ball]), smooth=0.6)
    return paint([
        ('gray', gray), ('black', black),
        ('maroon', back), ('white', tape_back),
        ('black', grow(front, 0.6)), ('maroon', front), ('white', tape_front),
        ('black', grow(ball, 0.6)), ('white', ball), ('maroon', st),
    ])


def heart_shape(width):
    t = np.linspace(0, 2 * math.pi, 400, endpoint=False)
    x = 16 * np.sin(t) ** 3
    y = 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    s = width / 32.0
    return Polygon(np.stack([x * s, y * s], 1)).buffer(0)


def baseball_heart():
    heart = heart_shape(HEART_WIDTH)
    inside = heart.buffer(-1.0)
    marks = []
    for side in (-1, 1):
        # a seam bowing in toward the middle, running from the top of each
        # lobe down toward the point
        cx, cy, r = side * 17.2, -1.5, 14.0
        a = np.linspace(-math.pi, math.pi, 600)
        pts = np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)
        pts = pts[np.array([heart.buffer(-0.2).contains(Point(p)) for p in pts])]
        pts = pts[np.argsort(pts[:, 1])]
        marks.append(stitches_along(pts, inside))
    st = unary_union(marks)
    gray, black = framed(heart)
    return paint([('gray', gray), ('black', black), ('white', heart), ('maroon', st)])


DESIGNS = [
    ('1_roaring_wildcat', 'Roaring Wildcat', logo_regions),
    ('2_clawed_baseball', 'Clawed Baseball', clawed_baseball),
    ('3_wildcat_paw', 'Wildcat Paw', wildcat_paw),
    ('4_crossed_bats', 'Crossed Bats', crossed_bats),
    ('5_baseball_heart', 'Baseball Heart', baseball_heart),
]


# ----------------------------------------------------------------- 3D
def stepped_mesh(items):
    """Build one watertight solid from flat areas that each rise from the bed
    (z = 0) to their own height.  items: [(area, height), ...], no overlaps.

    The areas' outlines are split into faces that all share exact corner
    points, each face gets a flat top and bottom, and a wall goes wherever
    the height changes, so every edge is shared by exactly two triangles."""
    items = [(g, h) for g, h in items if not g.is_empty]
    if not items:
        return None
    lines = unary_union([g.boundary for g, _ in items])        # nodes every crossing
    faces = list(polygonize(get_parts(lines)).geoms)
    tree = STRtree([g for g, _ in items])

    key2d, xy = {}, []

    def v2(pt):
        k = (round(pt[0], 7), round(pt[1], 7))
        if k not in key2d:
            key2d[k] = len(xy)
            xy.append(k)
        return key2d[k]

    # hairline gaps between neighbouring areas get filled from the nearest one
    solid = unary_union([g for g, _ in items])
    solid = solid.buffer(0.005, 2, join_style='mitre').buffer(-0.005, 2, join_style='mitre')

    tops = []                    # (triangle of 2D vertex ids, height)
    edge_h = {}                  # directed edge (a, b) -> height of face on its left
    levels = {}                  # 2D vertex id -> heights that meet there
    for f in faces:
        rp = f.representative_point()
        hits = tree.query(rp, predicate='within')
        if len(hits):
            h = items[int(hits[0])][1]
        elif solid.contains(rp):
            h = items[int(tree.query_nearest(rp)[0])][1]
        else:
            continue             # a hole or the outside
        f = orient(f, sign=1.0)  # interior on the left of every ring
        for ring in [f.exterior, *f.interiors]:
            ids = [v2(c) for c in ring.coords[:-1]]
            for i, a in enumerate(ids):
                b = ids[(i + 1) % len(ids)]
                if a != b:
                    edge_h[(a, b)] = h
                levels.setdefault(a, {0.0}).add(h)
        for t in constrained_delaunay_triangles(f).geoms:
            ids = [v2(c) for c in t.exterior.coords[:-1]]
            if len(set(ids)) < 3:
                continue
            (x0, y0), (x1, y1), (x2, y2) = (xy[i] for i in ids)
            area2 = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
            if abs(area2) < 1e-12:
                continue
            if area2 < 0:
                ids = ids[::-1]
            tops.append((ids, h))
            for i in ids:
                levels.setdefault(i, {0.0}).add(h)

    key3d, verts, tris = {}, [], []

    def v3(i, z):
        k = (i, z)
        if k not in key3d:
            key3d[k] = len(verts)
            verts.append((xy[i][0], xy[i][1], z))
        return key3d[k]

    for ids, h in tops:
        tris.append([v3(i, h) for i in ids])                 # top, facing up
        tris.append([v3(i, 0.0) for i in ids[::-1]])         # bottom, facing down
    for (a, b), h in edge_h.items():
        lo = edge_h.get((b, a), 0.0)
        if lo >= h:
            continue             # the taller side builds the wall
        za = sorted(z for z in levels[a] if lo <= z <= h)
        zb = sorted(z for z in levels[b] if lo <= z <= h)
        i = j = 0                # zip up the wall, outside is to the right of a->b
        while i < len(za) - 1 or j < len(zb) - 1:
            if j < len(zb) - 1 and (i == len(za) - 1 or zb[j + 1] <= za[i + 1]):
                tris.append([v3(a, za[i]), v3(b, zb[j]), v3(b, zb[j + 1])])
                j += 1
            else:
                tris.append([v3(a, za[i]), v3(b, zb[j]), v3(a, za[i + 1])])
                i += 1
    return trimesh.Trimesh(vertices=np.array(verts), faces=np.array(tris), process=False)


def build_meshes(regions):
    """Per-filament solids (each area from the bed up to its height) and the
    single-color stepped solid."""
    parts = {}
    for color in COLOR_ORDER:
        m = stepped_mesh([(regions[k], HEIGHTS[k]) for k in ORDER if FILAMENT[k] == color])
        if m is not None:
            parts[color] = m
    single = stepped_mesh([(regions[k], HEIGHTS[k]) for k in ORDER])
    return parts, single


def write_3mf(path, title, objects):
    """objects: list of (name, [(part name, trimesh, '#RRGGBB'), ...], (x, y)).
    Each object is one earring made of colored parts."""
    colors = []
    for _, parts, _ in objects:
        for pname, _, col in parts:
            if (pname, col) not in colors:
                colors.append((pname, col))
    cidx = {c: i for i, c in enumerate(colors)}
    out = io.StringIO()
    out.write('<?xml version="1.0" encoding="UTF-8"?>\n')
    out.write('<model unit="millimeter" xml:lang="en-US" '
              'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n')
    out.write(f' <metadata name="Title">{title}</metadata>\n')
    out.write(' <resources>\n  <basematerials id="1">\n')
    for pname, col in colors:
        out.write(f'   <base name="{pname}" displaycolor="{col}FF"/>\n')
    out.write('  </basematerials>\n')
    oid = 2
    builds = []
    for name, parts, (px, py) in objects:
        ids = []
        for pname, tm, col in parts:
            out.write(f'  <object id="{oid}" name="{pname}" type="model" pid="1" '
                      f'pindex="{cidx[(pname, col)]}">\n   <mesh>\n    <vertices>\n')
            for v in tm.vertices:
                out.write(f'     <vertex x="{v[0]:.4f}" y="{v[1]:.4f}" z="{v[2]:.4f}"/>\n')
            out.write('    </vertices>\n    <triangles>\n')
            for f in tm.faces:
                out.write(f'     <triangle v1="{f[0]}" v2="{f[1]}" v3="{f[2]}"/>\n')
            out.write('    </triangles>\n   </mesh>\n  </object>\n')
            ids.append(oid)
            oid += 1
        out.write(f'  <object id="{oid}" name="{name}" type="model">\n   <components>\n')
        for i in ids:
            out.write(f'    <component objectid="{i}"/>\n')
        out.write('   </components>\n  </object>\n')
        builds.append((oid, px, py))
        oid += 1
    out.write(' </resources>\n <build>\n')
    for i, px, py in builds:
        out.write(f'  <item objectid="{i}" transform="1 0 0 0 1 0 0 0 1 {px:.3f} {py:.3f} 0"/>\n')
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
        for name, data in (('[Content_Types].xml', content_types), ('_rels/.rels', rels),
                           ('3D/3dmodel.model', out.getvalue())):
            # fixed timestamp, so rebuilding an unchanged design gives the same file
            info = zipfile.ZipInfo(name, date_time=(2025, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)


def mirror_x(tm):
    m = tm.copy()
    m.vertices[:, 0] *= -1
    m.faces = m.faces[:, ::-1]
    return m


def build_design(fn):
    regions = fn()
    regions = absorb_thin(regions, getattr(fn, 'min_feature', MIN_FEATURE) / 2.0)
    regions, hole = add_tab(regions)
    # put the hole at x = 0 and the bottom of the earring at y = 0
    allg = unary_union(list(regions.values()))
    dy = -allg.bounds[1]
    regions = {c: affinity.translate(g, -hole[0], dy) for c, g in regions.items()}
    # snap to a 1 micron grid so no two corners are a hair apart
    regions = {c: clean(set_precision(g, 0.001)) for c, g in regions.items()}
    return regions, (0.0, hole[1] + dy)


def main():
    for folder, title, fn in DESIGNS:
        regions, hole = build_design(fn)
        parts, single = build_meshes(regions)
        out_dir = os.path.join(HERE, folder)
        os.makedirs(os.path.join(out_dir, 'parts'), exist_ok=True)
        stem = folder.split('_', 1)[1]
        tparts, tsingle = parts, single
        for c, tm in tparts.items():
            tm.export(os.path.join(out_dir, 'parts', f'{stem}_{c}.stl'))
        tsingle.export(os.path.join(out_dir, f'{stem}_single_color.stl'))

        b = tsingle.bounds
        w = b[1][0] - b[0][0]
        h = b[1][1] - b[0][1]
        gap = 6.0
        objs = []
        for side, sx in (('A', -(w / 2 + gap / 2)), ('B (mirrored)', w / 2 + gap / 2)):
            plist = []
            for c in COLOR_ORDER:
                if c not in tparts:
                    continue
                tm = tparts[c] if side == 'A' else mirror_x(tparts[c])
                plist.append((LABELS[c], tm, COLORS[c]))
            cx = 128 + sx - (b[0][0] + b[1][0]) / 2 * (1 if side == 'A' else -1)
            objs.append((f'{title} {side}', plist, (cx, 128 - (b[0][1] + b[1][1]) / 2)))
        write_3mf(os.path.join(out_dir, f'{stem}_pair.3mf'), f'{title} Earrings', objs)

        vol = tsingle.volume
        info = {
            'width_mm': round(w, 1), 'height_mm': round(h, 1),
            'thickness_mm': round(b[1][2], 2),
            'grams_pla': round(vol / 1000 * 1.24, 2),
            'colors': [c for c in COLOR_ORDER if c in tparts],
            'hole_xy': [round(hole[0], 2), round(hole[1], 2)],
            'watertight': bool(tsingle.is_watertight and all(t.is_watertight for t in tparts.values())),
        }
        print(f'{title:16s} {w:5.1f} x {h:5.1f} x {b[1][2]:.1f} mm  '
              f'{info["grams_pla"]:.2f} g  colors={",".join(info["colors"])}  '
              f'watertight={info["watertight"]}')


if __name__ == '__main__':
    main()
