"""
figure_kit.py - reusable sculpted body parts for the nativity figures.

Everything here returns SDF nodes (see sculpt_sdf.py). Heads, hands and
headwear are modelled in a local frame and placed with Xform. Robes are
"drapes": lofts around a vertical axis whose radius is a smooth function of
height and angle. Cloth folds, belts and cloak layers are added to that
radius.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

from sculpt_sdf import (U, D, Union, Difference, Intersect, Displace, Xform, Func,
                        Implicit, Sphere, Ellipsoid, RoundCone, Capsule, Tube,
                        RoundBox, Torus, CappedCone, Cylinder, vec, norm, rot,
                        rotxyz, frame_from, smoothstep, smin, smax, perlin, fbm,
                        length, sd2_ellipse, sd2_polygon, sd2_segment)

TAU = 2 * np.pi


# --------------------------------------------------------------------------
# profiles & drapery
# --------------------------------------------------------------------------
class Profile:
    """Smooth (monotone cubic) key-framed functions of one variable."""

    def __init__(self, rows):
        A = np.array(rows, float)
        self.x = A[:, 0]
        self.fs = [PchipInterpolator(A[:, 0], A[:, i]) for i in range(1, A.shape[1])]

    def __call__(self, x):
        xc = np.clip(x, self.x[0], self.x[-1])
        return [f(xc) for f in self.fs]


def fold_wave(phi, z, n, seed=0.0, warp=0.7, drift=0.0, power=0.65):
    """Periodic cloth-fold profile in [-1, 1]: rounded ridges, crisp valleys.
    phi: angle around the body (radians), n: folds per turn (integer)."""
    w = (n * phi + warp * np.sin(3 * phi + seed) + 0.6 * warp * np.sin(5 * phi + 2.1 * seed)
         + drift * np.sin(0.09 * z + seed) + 0.45 * np.sin(0.05 * z * (1 + 0.3 * np.cos(2 * phi + seed))
                                                           + 1.7 * seed))
    return 2.0 * soft_abs_sin(0.5 * w, power) - 1.0


def soft_abs_sin(x, power=0.65, eps=0.18):
    """|sin x|**power with the V at the bottom slightly rounded, so groove
    tips stay wider than a voxel (no sampling bubbles)."""
    s = np.sin(x)
    a = np.sqrt(s * s + eps * eps) - eps
    return (a / (np.sqrt(1 + eps * eps) - eps)) ** power


def angle_dist(a, b):
    d = (a - b + np.pi) % TAU - np.pi
    return np.abs(d)


def drape(rows, z0, z1, extra=None, cap=0.8, pad=4.0):
    """Lofted body around a vertical axis.
    rows: (z, half_width_x, half_depth_y, centre_x, centre_y) key frames.
    extra(phi, z, P, r): added radius (folds, belts, cloak layers).
    phi = 0 faces front (-Y), +pi/2 is +X."""
    prof = Profile(rows)
    A = np.array(rows, float)

    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        a, b, cx, cy = prof(z)
        dx, dy = x - cx, y - cy
        rho = np.hypot(dx, dy)
        phi = np.arctan2(dx, -dy)
        s, c = np.sin(phi), np.cos(phi)
        r = a * b / np.sqrt((b * s) ** 2 + (a * c) ** 2)
        if extra is not None:
            r = r + extra(phi, z, P, r)
        f = rho - r
        f = smax(f, z0 - z, cap)
        f = smax(f, z - z1, cap)
        return f

    R = A[:, 1:3].max() + pad
    lo = (A[:, 3].min() - R, A[:, 4].min() - R, z0 - 0.5)
    hi = (A[:, 3].max() + R, A[:, 4].max() + R, z1 + 0.5)
    return Implicit(F, lo, hi)


def band(z, z0, z1, soft=0.35):
    """1 between z0 and z1 with soft edges."""
    return smoothstep(z0 - soft, z0 + soft, z) * (1 - smoothstep(z1 - soft, z1 + soft, z))


def gauss(x, w):
    return np.exp(-(x / w) ** 2)


# --------------------------------------------------------------------------
# heads (local frame: origin = head centre, facing -Y, chin ~ z=-7, crown ~ +7)
# --------------------------------------------------------------------------

def head(kind='man', eyes='open', ears=True, neck=True, mouth=True):
    female = kind in ('woman', 'youth')
    infant = kind == 'infant'
    if infant:
        cran = Ellipsoid((0, 0.6, 1.3), (5.6, 6.0, 5.8))
        face = Ellipsoid((0, -2.2, -1.9), (4.4, 3.9, 4.4))
        cheeks = [Ellipsoid((sx * 2.5, -4.0, -1.8), (2.0, 1.8, 1.8)) for sx in (-1, 1)]
        sk = U(cran, face, *cheeks, k=1.6)
        sockets = U(*[Ellipsoid((sx * 1.9, -5.4, -0.2), (1.1, 0.8, 0.7)) for sx in (-1, 1)])
        sk = D(sk, sockets, k=0.5)
        lids = [Ellipsoid((sx * 1.9, -5.0, -0.35), (0.9, 0.45, 0.42)) for sx in (-1, 1)]
        nose = Ellipsoid((0, -6.15, -1.6), (0.8, 0.65, 0.6))
        mouth = Capsule((-0.8, -5.95, -3.25), (0.8, -5.95, -3.25), 0.18)
        sk = U(sk, *lids, nose, k=0.45)
        sk = D(sk, mouth, k=0.2)
        if ears:
            sk = U(sk, *[Ellipsoid((sx * 5.4, 0.8, -0.5), (0.7, 1.3, 1.7)) for sx in (-1, 1)], k=0.6)
        return sk

    w = 0.94 if female else 1.0
    cran = Ellipsoid((0, 0.7, 1.3), (5.1 * w, 6.2, 5.7))
    face = Ellipsoid((0, -2.3, -1.6), (3.9 * w, 3.85, 4.9))
    jaw = Ellipsoid((0, -1.1, -3.6), (4.1 * w * (0.94 if female else 1), 3.6, 3.0))
    chin = Ellipsoid((0, -4.5, -5.35), (1.6 if female else 1.8, 1.3, 1.3))
    cheeks = [Ellipsoid((sx * 2.5 * w, -4.2, -0.9), (1.45, 1.2, 1.35)) for sx in (-1, 1)]
    sk = U(cran, face, jaw, chin, *cheeks, k=1.6)
    brow_y = -5.2 if female else -5.25
    brow_r = 0.55 if female else 0.75
    brow = Tube([(-3.2, brow_y + 1.0, 1.55), (-1.7, brow_y, 1.8), (0, brow_y - 0.15, 1.55),
                 (1.7, brow_y, 1.8), (3.2, brow_y + 1.0, 1.55)], brow_r)
    sk = U(sk, brow, k=0.9)
    sockets = U(*[Ellipsoid((sx * 1.8, -5.95, 0.35), (1.3, 1.05, 0.9)) for sx in (-1, 1)])
    sk = D(sk, sockets, k=0.55)
    if eyes == 'open':
        lids = [Ellipsoid((sx * 1.8, -5.15, 0.32), (0.98, 0.55, 0.6)) for sx in (-1, 1)]
    else:   # downcast / closed: heavy lid
        lids = [Ellipsoid((sx * 1.8, -5.2, 0.15), (1.02, 0.58, 0.52), R=rot('x', -18))
                for sx in (-1, 1)]
    nose_len = 0.92 if female else 1.0
    nose = U(RoundCone((0, -5.9, 0.95), (0, -6.95 - 0.1 * nose_len, -1.75 * nose_len),
                       0.46, 0.66 if female else 0.74),
             *[Ellipsoid((sx * 0.72, -6.45, -1.85), (0.55, 0.5, 0.45)) for sx in (-1, 1)],
             k=0.45)
    upper = Ellipsoid((0, -6.0, -3.05), (1.15, 0.45, 0.32))
    lower = Ellipsoid((0, -5.88, -3.72), (1.0, 0.5, 0.38))
    sk = U(sk, *lids, nose, upper, lower, k=0.4)
    if mouth:
        sk = D(sk, Capsule((-1.15, -6.2, -3.36), (1.15, -6.2, -3.36), 0.16), k=0.22)
    if ears:
        sk = U(sk, *[Ellipsoid((sx * 4.95 * w, 0.8, -0.2), (0.75, 1.4, 2.0)) for sx in (-1, 1)],
               k=0.6)
    if neck:
        sk = U(sk, Capsule((0, 0.7, -3.0), (0, 0.6, -12.0), 2.6 if female else 2.9), k=1.2)
    return sk


def beard(style='full', length=1.0, seed=0.0):
    """Beard + moustache in head-local coords with flowing strand grooves."""
    L = length
    parts = [Ellipsoid((0, -4.35, -5.3), (3.35, 2.35, 3.0)),
             *[Ellipsoid((sx * 3.35, -2.3, -2.9), (1.45, 2.7, 3.2)) for sx in (-1, 1)]]
    if style == 'pointed':
        parts.append(RoundCone((0, -4.6, -6.0), (0, -4.2, -6.5 - 7.5 * L), 2.9, 0.9))
    elif style == 'long':
        parts.append(RoundCone((0, -4.5, -6.0), (0, -3.8, -6.0 - 7.0 * L), 3.2, 2.0))
    elif style == 'short':
        parts.append(Ellipsoid((0, -4.2, -6.6), (3.0, 2.2, 1.8)))
    else:  # full
        parts.append(RoundCone((0, -4.5, -6.0), (0, -4.1, -6.0 - 4.5 * L), 3.3, 2.3))
    mass = U(*parts, k=1.4)

    def strands(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        th = np.arctan2(x, -(y + 1.0))
        w = th * 30 + 0.7 * np.sin(z * 0.7 + seed) + 0.3 * np.sin(z * 1.7 + 2 * seed)
        prof = soft_abs_sin(0.5 * w, 0.6)
        fade = 0.75 + 0.25 * np.clip((z + 4) / 4, -1, 1)
        return (0.2 * (2 * prof - 1) + 0.07 * perlin(P * 0.9, 9)) * fade

    mass = Displace(mass, strands, 0.32)
    tache = Tube([(-2.5, -5.75, -4.4), (-1.3, -6.55, -3.1), (0, -6.75, -2.75),
                  (1.3, -6.55, -3.1), (2.5, -5.75, -4.4)], [0.55, 0.62, 0.5, 0.62, 0.55])
    return U(mass, tache, k=0.35)


def hair_cap(seed=0.0, length=8.0):
    """Simple wavy hair for bare heads (head-local)."""
    cap = Ellipsoid((0, 1.2, 1.9), (5.65, 6.45, 6.0))
    back = RoundCone((0, 2.8, -1.0), (0, 3.2, -1.0 - length), 5.4, 4.6)
    sides = [RoundCone((sx * 4.4, 0.8, 0.5), (sx * 4.8, 1.8, -1.0 - 0.7 * length), 1.9, 2.4)
             for sx in (-1, 1)]
    m = U(cap, back, *sides, k=2.0)
    m = D(m, Ellipsoid((0, -7.3, -2.2), (4.3, 4.6, 6.4)), k=1.2)

    def waves(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        th = np.arctan2(x, -(y - 1.0))
        w = th * 14 + 1.3 * np.sin(z * 0.55 + seed)
        return 0.38 * (2 * soft_abs_sin(0.5 * w, 0.7) - 1)

    return Displace(m, waves, 0.38)


def curls(center, radii, spacing=1.9, r=1.15, seed=0, cut_face=True):
    """Cap of curly locks (head-local)."""
    from sculpt_sdf import surface_samples
    shell = Ellipsoid(center, radii)
    if cut_face:
        region = lambda V: ~((V[:, 1] < -1.5) & (V[:, 2] < 2.6) & (np.abs(V[:, 0]) < 4.6))
    else:
        region = None
    pts, nrm = surface_samples(shell, spacing, seed=seed, region=region)
    rs = np.random.RandomState(seed)
    blobs = [Sphere(p - n * 0.35 * r, r * rs.uniform(0.85, 1.15)) for p, n in zip(pts, nrm)]
    return U(shell if not cut_face else D(shell, Ellipsoid((0, -7.0, -2.2), (4.6, 4.8, 6.3)), k=1.0),
             Union(blobs, 0.55), k=0.6)


# --------------------------------------------------------------------------
# hands & limbs (world coords)
# --------------------------------------------------------------------------

def local_frame(x_dir, y_dir):
    """Rotation matrix with local x ~ x_dir, local y = y_dir (orthogonalised)."""
    y = norm(y_dir)
    x = vec(x_dir) - (vec(x_dir) @ y) * y
    x = norm(x)
    z = np.cross(x, y)
    return np.stack([x, y, z], axis=1)


def _hand_local(curl=0.0, spread=0.0, thumb='side', fing_len=1.0):
    """Right-ish hand in a local frame: fingers along +y, palm faces +z,
    thumb on +x. Sizes suit a ~14 mm head (scale with s)."""
    palm = RoundBox((0, 0.2, 0), (2.25, 2.55, 0.95), 0.85)
    parts = [palm]
    specs = [(1.62, 3.5), (0.54, 4.1), (-0.54, 4.25), (-1.62, 3.6)]
    for i, (fx, L) in enumerate(specs):
        L *= fing_len
        bx = fx * 0.98
        ang = (fx / 1.62) * spread
        c1 = vec(bx, 2.55, 0.0)
        dirn = vec(np.sin(ang), np.cos(ang), 0)
        k1 = c1 + dirn * L * 0.5 + vec(0, 0, 0.9 * curl) - dirn * (0.4 * curl * L * 0.5)
        tip = k1 + (dirn * (1 - curl) + vec(0, 0, 1.0) * curl) * L * 0.5
        parts.append(Tube([c1, k1, tip], [0.62, 0.56, 0.5], smooth=False, k=0.3))
    if thumb == 'side':
        parts.append(Tube([(1.7, -1.2, 0.35), (2.75, 0.35, 0.9), (3.05, 1.9, 1.25)],
                          [0.82, 0.66, 0.55], smooth=False, k=0.35))
    elif thumb == 'tucked':
        parts.append(Tube([(1.7, -1.0, 0.5), (2.1, 0.6, 1.4), (1.2, 2.0, 1.6)],
                          [0.8, 0.64, 0.55], smooth=False, k=0.35))
    return U(*parts, k=0.32)


def hand_open(c, fingers, palm_out, s=1.0, thumb_side=1.0, curl=0.0, spread=0.06, thumb='side'):
    """Open hand. fingers: direction the fingers point; palm_out: the
    direction the palm faces; thumb_side: +1 puts the thumb on the
    fingers x palm_out side."""
    fingers, palm_out = norm(fingers), norm(palm_out)
    xdir = np.cross(fingers, palm_out) * thumb_side
    R = local_frame(xdir, fingers)
    z = R[:, 2]
    h = _hand_local(curl, spread, thumb)
    if (z @ palm_out) < 0:      # left hand: mirror the local hand
        h = Xform(h, np.diag([1.0, 1.0, -1.0]))
    return Xform(h, R, c, s)


def hand_grip(axis_pt, axis, knuckle_dir, rod_r, s=1.0, thumb_up=True):
    """A fist wrapped around a rod: axis_pt on the rod axis, axis = rod
    direction (thumb end), knuckle_dir = where the back of the hand faces."""
    a = norm(axis)
    kd = norm(vec(knuckle_dir) - (vec(knuckle_dir) @ a) * a)
    R = local_frame(kd, a)            # local x -> knuckles, local y -> rod axis
    rr = rod_r / s
    parts = []
    for i, yy in enumerate((-1.75, -0.6, 0.55, 1.7)):
        ring = Torus((0, yy, 0), rr + 0.62, 0.62, Rm=rot('x', 90))
        # fingers wrap ~300 degrees; the open gap is hidden under the palm
        parts.append(ring)
    back = Ellipsoid((rr + 0.9, 0.0, 0.2), (1.35, 2.75, 2.2))
    knuck = Tube([(rr + 1.25, -1.9, 0.4), (rr + 1.55, 0.0, 0.5), (rr + 1.3, 1.9, 0.4)], 0.7)
    thumb = Tube([(rr + 0.6, 2.2, -1.2), (0.2, 2.7, -rr - 0.4), (-rr * 0.6, 2.5, -rr - 0.5)],
                 [0.8, 0.68, 0.58], smooth=False, k=0.3)
    h = U(*parts, back, knuck, thumb, k=0.35)
    return Xform(h, R, axis_pt, s)


def hands_praying(c, up, out, s=1.0, curl=0.15):
    """Two palms pressed together. up: finger direction; out: the direction
    the little-finger edges point (forward, away from the chest)."""
    up, out = norm(up), norm(out)
    side = np.cross(up, out)                     # figure's right -> left
    hands = []
    for sgn in (-1, 1):
        palm_dir = -sgn * side                    # palms face each other
        cpos = vec(c) + sgn * side * 1.0 * s
        hands.append(hand_open(cpos, up, palm_dir, s, thumb_side=1.0, curl=curl, spread=0.0))
    return U(*hands, k=0.35)


def sleeve(S, E, W, r=(4.0, 3.8, 4.4), cuff_flare=0.8, hollow=True, folds=True, seed=0):
    """Cloth sleeve from shoulder S via elbow E to wrist W (bell cuff)."""
    S, E, W = vec(S), vec(E), vec(W)
    d = norm(W - E)
    arm = Tube([S, E, W - d * 1.5], [r[0], r[1], r[2] * 0.95], smooth=False, k=1.2)
    # bell cuff: flat-ended flared cone, its rim softly rounded
    cuff = CappedCone(W - d * 3.6, W + d * 0.25, r[2] * 0.95, r[2] + cuff_flare, 0.7)
    m = U(arm, cuff, k=1.0)
    if folds:
        Eo = E.copy()
        a1 = norm(S - E)

        def creases(P):
            q = P - Eo
            t = q @ (-a1)
            t2 = q @ d
            v = np.where(t > 0, t, t2)
            return 0.35 * np.sin(v * 1.4 + seed) * np.exp(-(v / 6.5) ** 2) \
                + 0.12 * perlin(P * 0.6, seed)

        m = Displace(m, creases, 0.47)
    if hollow:
        # shallow, flat-bottomed recess at the cuff opening
        m = D(m, CappedCone(W - d * 0.9, W + d * 3, r[2] - 1.45, r[2] - 0.9, 0.3), k=0.3)
    return m


def wrist(W, E, hand_c, r=1.9):
    """Fills the cuff opening and joins the hand."""
    d = norm(vec(W) - vec(E))
    return Tube([vec(W) - d * 1.4, vec(hand_c)], [r * 1.3, r], smooth=False)


def staff(points, r=2.2, seed=0, knob=True, k=0.0):
    pts = vec(points)
    t = Tube(pts, r)

    def grain(P):
        Q = P * vec(1.3, 1.3, 0.12)
        return 0.22 * perlin(Q, seed) + 0.1 * perlin(P * 0.7, seed + 3)

    t = Displace(t, grain, 0.32)
    if knob:
        top = pts[-1]
        t = U(t, Ellipsoid(top, (r * 1.2, r * 1.2, r * 1.15)), k=1.0)
    return t


def base_slab(ax, ay, cx=0.0, cy=0.0, h=3.4, seed=0, pebbles=6, edge=1.1):
    """Organic oval ground slab, flat bottom (cut later at z=0)."""
    rs = np.random.RandomState(seed)
    ph = rs.uniform(0, TAU, 4)

    def F(P):
        x, y, z = P[:, 0] - cx, P[:, 1] - cy, P[:, 2]
        th = np.arctan2(y, x)
        wob = 1 + 0.035 * np.sin(3 * th + ph[0]) + 0.025 * np.sin(5 * th + ph[1])
        e = sd2_ellipse(x, y, ax * wob, ay * wob)
        top = z - (h + 0.35 * fbm(P * vec(0.12, 0.12, 0.0) + ph[2], 2, seed))
        return smax(e, top, edge)

    slab = Implicit(F, (cx - ax * 1.1, cy - ay * 1.1, -1), (cx + ax * 1.1, cy + ay * 1.1, h + 0.6))
    peb = []
    for i in range(pebbles):
        a = rs.uniform(0, TAU)
        rr = rs.uniform(0.78, 0.9)
        px, py = cx + ax * rr * np.cos(a), cy + ay * rr * np.sin(a)
        peb.append(Ellipsoid((px, py, h - 0.2), rs.uniform(0.9, 1.6, 3) * vec(1, 1, 0.55),
                             R=rot('z', rs.uniform(0, 180))))
    return U(slab, *peb, k=0.5) if peb else slab


def cloak_layer(phi, z, edge_r, edge_l, hem, amp, thick=1.6, nf=11, seed=0.4,
                roll=0.7, slant=0.0, slant_at=0.4, var=1.0, border=0.0):
    """Radius increment of an open-front cloak worn over a drape.
    edge_r / edge_l: angle (rad, measured from the front) of the cloak's
    front edge on the figure's right (phi < 0) and left (phi > 0) sides; a
    small or negative edge_l makes the cloak wrap across the front.
    hem: z of the cloak's lower edge (array over phi). amp: fold depth."""
    cover_r = smoothstep(edge_r - 0.1, edge_r + 0.1, -phi)
    cover_l = smoothstep(edge_l - 0.1, edge_l + 0.1, phi)
    M = np.clip(np.where(phi < 0, np.maximum(cover_r, cover_l), cover_l), 0, 1)
    M = M * smoothstep(hem - 1.0, hem + 1.0, z)
    wgt = 0.5 * (1 + np.cos(phi - slant_at))
    phic = phi - slant * wgt
    cf = fold_wave(phic, z, nf, seed=seed, warp=0.9, drift=0.8)
    edge_d = np.minimum(np.abs(-phi - edge_r), np.abs(phi - edge_l))
    rl = roll * gauss(edge_d - 0.12, 0.1) * smoothstep(hem, hem + 2, z)
    if border:
        # flat embroidered border strip with a row of beads
        strip = smoothstep(0.05, 0.1, edge_d) * (1 - smoothstep(0.26, 0.31, edge_d))
        beads = np.maximum(0, np.cos(z * 1.9)) ** 6 * gauss(edge_d - 0.18, 0.035)
        rl = rl + border * strip * smoothstep(hem + 0.5, hem + 2.5, z) + 0.45 * beads
        cf = cf * (1 - 0.8 * strip)
    return M, thick + amp * var * cf + rl


def lathe(profile_rows, base, R=None, flutes=0, flute_amp=0.0, cap=0.3):
    """Solid of revolution. profile_rows: (z, r) pairs from the bottom up,
    in the object's local frame; placed at `base` with rotation R."""
    prof = Profile(profile_rows)
    A = np.array(profile_rows, float)
    z0, z1 = A[0, 0], A[-1, 0]

    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        (r,) = prof(z)
        rho = np.hypot(x, y)
        if flutes:
            th = np.arctan2(y, x)
            r = r + flute_amp * np.cos(th * flutes) * band(z, z0 + 1.0, z1 - 1.0, 0.8)
        f = rho - r
        return smax(smax(f, z0 - z, cap), z - z1, cap)

    rm = A[:, 1].max() + flute_amp + 0.5
    node = Implicit(F, (-rm, -rm, z0 - 0.3), (rm, rm, z1 + 0.3))
    return Xform(node, R, base)


def hanging_sleeve(E, W, depth=6.0, thick=2.3, back=0.35):
    """The loose part of a wide sleeve hanging below the forearm: a soft
    sheet in the vertical plane of the forearm (no balloon look)."""
    E, W = vec(E), vec(W)
    d = W - E
    d[2] = 0
    if np.linalg.norm(d) < 1e-6:
        d = vec(0, -1, 0)
    d = norm(d)
    z = vec(0, 0, 1)
    n = norm(np.cross(d, z))
    L = np.linalg.norm(W - E)
    mid = E * (0.5 + back * 0.0) + W * 0.5
    R = np.stack([d, n, z], axis=1)
    sheet = Ellipsoid(mid - z * depth * 0.42 - d * L * 0.1, (L * 0.48, thick / 2, depth * 0.62), R=R)
    tip = Ellipsoid(mid - z * depth * 0.85 - d * L * 0.05, (L * 0.22, thick / 2 * 0.9, depth * 0.3), R=R)
    return U(sheet, tip, k=1.2)
