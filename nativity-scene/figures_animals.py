"""
figures_animals.py - the animals of the nativity: camel, ox, donkey and
three sheep.

Local frame for every animal: the body runs along X with the head toward
+X, Z is up, and the base rests on z = 0. Bodies are smooth-blended
ellipsoids and round cones (anatomy first), finished with fine hair noise,
curly wool tufts, or saddle and pack detail.
"""
import numpy as np

from figure_kit import base_slab, fold_wave, gauss, local_frame, smoothstep, soft_abs_sin
from sculpt_sdf import (Offset, Intersect, U, D, Union, Displace, Xform, Func, Implicit, Sphere, Ellipsoid,
                        RoundCone, Capsule, Tube, RoundBox, Torus, CappedCone, Cylinder,
                        vec, norm, rot, smax, smin, perlin, fbm, surface_samples)


# --------------------------------------------------------------------------
# shared bits
# --------------------------------------------------------------------------

def hair(node, amp=0.14, scale=0.55, seed=1, stretch=(1.0, 1.0, 1.0)):
    """Fine short-hair texture."""
    st = vec(stretch)

    def fn(P):
        return amp * fbm(P * scale * st, 2, seed)
    return Displace(node, fn, amp)


def wool(node, spacing=2.0, r=1.3, seed=0, depth=0.35, k=0.5, region=None):
    """Cover a body in round curly tufts (Poisson-disc spaced blobs)."""
    pts, nrm = surface_samples(node, spacing, seed=seed, region=region)
    rs = np.random.RandomState(seed + 17)
    blobs = []
    for p, n in zip(pts, nrm):
        rr = r * rs.uniform(0.82, 1.18)
        blobs.append(Sphere(p - n * depth * rr, rr))
    curls = Union(blobs, k)

    def swirl(P):
        return 0.12 * np.sin(P[:, 0] * 3.1 + 2.0 * np.sin(P[:, 1] * 2.7)) * np.cos(P[:, 2] * 2.9)
    return U(node, Displace(curls, swirl, 0.12), k=0.4)


def eye(c, r=0.6, lid=True, look=(1, 0, 0)):
    ball = Sphere(c, r)
    if not lid:
        return ball
    lidn = Ellipsoid(vec(c) + vec(0, 0, r * 0.35), (r * 1.15, r * 1.15, r * 0.65))
    return U(ball, lidn, k=0.25)


def sheep_head(c, s=1.0, tilt=0.0, turn=0.0, ears_back=False):
    """Sheep head: local x = snout direction, at centre c, scale s."""
    skull = Ellipsoid((0, 0, 0), (3.6, 2.5, 2.7))
    muzzle = Ellipsoid((3.0, 0, -1.0), (2.4, 1.75, 1.85))
    nose = Ellipsoid((4.8, 0, -1.25), (0.95, 1.35, 1.25))
    cheeks = [Ellipsoid((1.4, sy * 1.5, -0.9), (1.6, 1.1, 1.3)) for sy in (-1, 1)]
    h = U(skull, muzzle, nose, *cheeks, k=1.0)
    eyes = [eye((1.0, sy * 2.15, 0.55), 0.55) for sy in (-1, 1)]
    if ears_back:
        ears = [Ellipsoid((-1.8, sy * 2.2, 0.6), (2.3, 1.2, 1.05), R=rot('z', sy * 25)) for sy in (-1, 1)]
    else:
        ears = [Ellipsoid((-0.6, sy * 3.0, 0.5), (1.15, 2.5, 1.05), R=rot('x', sy * 28) @ rot('z', -sy * 10))
                for sy in (-1, 1)]
    h = U(h, *eyes, *ears, k=0.45)
    nostrils = [Capsule((5.3, sy * 0.5, -0.9), (5.5, sy * 0.95, -1.35), 0.24) for sy in (-1, 1)]
    mouth = Capsule((4.6, -1.2, -2.35), (4.6, 1.2, -2.35), 0.22)
    h = D(h, U(*nostrils, mouth), k=0.2)
    top = [Sphere((-0.6 + dx, dy, 2.2 + dz), 1.05) for dx, dy, dz in
           ((0, 0, 0), (0.9, 0.9, -0.3), (0.9, -0.9, -0.3), (-0.8, 0.8, -0.2), (-0.8, -0.8, -0.2), (1.6, 0, -0.5))]
    h = U(h, Union(top, 0.4), k=0.5)
    R = rot('z', turn) @ rot('y', tilt)
    return Xform(h, R, c, s)


def hoof(c, r=1.7):
    return CappedCone(vec(c) - (0, 0, 0.2), vec(c) + (0, 0, 1.6), r * 1.08, r * 0.9, 0.4)


# --------------------------------------------------------------------------
# SHEEP
# --------------------------------------------------------------------------

def sheep_standing():
    zb = 2.6
    base = base_slab(17.0, 10.5, 0.5, 0, h=zb, seed=101, pebbles=3)
    body = U(Ellipsoid((0, 0, 17.2), (10.6, 6.9, 6.7)),
             Ellipsoid((-5.4, 0, 17.6), (5.4, 6.5, 6.4)),
             Ellipsoid((6.4, 0, 18.4), (5.2, 6.0, 6.2)), k=2.5)
    neck = RoundCone((8.6, 0, 19.0), (12.0, 0, 22.4), 4.6, 3.6)
    fleece = wool(U(body, neck, k=2.0), spacing=2.1, r=1.35, seed=3)
    legs = []
    for x in (6.2, -6.4):
        for y in (-3.3, 3.3):
            legs.append(Tube([(x, y, 13.0), (x + 0.3, y * 1.04, 7.5), (x, y * 1.05, zb + 1.3)],
                             [2.1, 1.6, 1.65], smooth=False, k=0.4))
            legs.append(hoof((x, y * 1.05, zb), 1.7))
    head = sheep_head(vec(14.6, 0, 24.2), 1.0, tilt=28, turn=0)
    tail = Ellipsoid((-10.8, 0, 17.0), (2.2, 2.0, 3.2))
    sheep = U(fleece, head, k=0.9)
    sheep = U(sheep, *legs, tail, k=0.8)
    return U(base, sheep, k=0.9)


def sheep_resting():
    zb = 2.6
    base = base_slab(17.5, 12.5, 0.5, 0, h=zb, seed=102, pebbles=3)
    body = U(Ellipsoid((0, 0, 9.6), (11.2, 8.2, 7.6)),
             Ellipsoid((-5.0, 0.6, 9.2), (6.2, 8.0, 7.0)), k=2.5)
    neck = RoundCone((7.6, 0.5, 11.5), (11.2, 1.2, 16.0), 5.2, 3.9)
    fleece = wool(U(body, neck, k=2.0), spacing=2.1, r=1.35, seed=7)
    # folded forelegs tucked under the chest, hooves peeking out
    legs = [Tube([(7.0, sy * 4.6, zb + 2.6), (10.6, sy * 4.0, zb + 1.7), (8.0, sy * 3.0, zb + 1.3)],
                 [2.0, 1.8, 1.6], smooth=False, k=0.4) for sy in (-1, 1)]
    legs.append(Tube([(-8.0, 6.4, zb + 2.8), (-2.5, 8.6, zb + 1.8), (1.0, 8.4, zb + 1.5)],
                     [2.4, 1.9, 1.6], smooth=False, k=0.4))
    head = sheep_head(vec(13.6, 1.8, 19.4), 1.0, tilt=12, turn=18)
    tail = Ellipsoid((-11.0, 0, 9.0), (2.0, 2.1, 2.8))
    sheep = U(fleece, head, k=0.9)
    sheep = U(sheep, *legs, tail, k=0.8)
    return U(base, sheep, k=0.9)


def sheep_grazing():
    zb = 2.6
    base = base_slab(18.0, 11.0, 1.5, 0, h=zb, seed=103, pebbles=2)
    body = U(Ellipsoid((0, 0, 16.6), (10.8, 7.0, 6.6)),
             Ellipsoid((-5.6, 0, 17.6), (5.4, 6.6, 6.4)), k=2.5)
    neck = RoundCone((8.0, 0, 17.6), (12.6, 0.6, 12.0), 4.8, 3.4)
    fleece = wool(U(body, neck, k=2.0), spacing=2.1, r=1.35, seed=11)
    legs = []
    for x in (5.8, -6.4):
        for y in (-3.3, 3.3):
            legs.append(Tube([(x, y, 12.4), (x - 0.3, y * 1.04, 7.4), (x, y * 1.05, zb + 1.3)],
                             [2.1, 1.6, 1.65], smooth=False, k=0.4))
            legs.append(hoof((x, y * 1.05, zb), 1.7))
    head = sheep_head(vec(15.0, 0.9, 7.6), 1.0, tilt=62, turn=10)
    tufts = [Capsule((19.0 + dx, dy, zb), (19.0 + dx * 1.3, dy * 1.3, zb + 2.6), 0.55)
             for dx, dy in ((0, 0), (0.8, 1.2), (-0.7, 1.4), (1.2, -1.0), (-0.3, -1.6), (0.6, 2.4))]
    tail = Ellipsoid((-10.8, 0, 16.4), (2.1, 2.0, 3.2))
    sheep = U(fleece, head, k=0.9)
    sheep = U(sheep, *legs, tail, k=0.8)
    return U(base, sheep, Union(tufts, 0.3), k=0.8)


# --------------------------------------------------------------------------
# OX - lying down, head raised, curved horns
# --------------------------------------------------------------------------

def ox():
    zb = 2.8
    base = base_slab(34.0, 19.0, 1.0, 0, h=zb, seed=111, pebbles=5)
    torso = U(Ellipsoid((0, 0, 14.4), (20.0, 11.4, 11.4)),
              Ellipsoid((11.0, 0, 15.6), (10.5, 10.8, 12.4)),
              Ellipsoid((-13.4, 0.4, 14.8), (10.0, 11.4, 11.2)),
              Ellipsoid((4.0, 0, 23.4), (12.0, 7.0, 4.6)), k=4.0)     # back line
    spine = Tube([(-20.0, 0, 24.6), (-8.0, 0, 26.0), (6.0, 0, 27.0), (14.0, 0, 26.6)], 2.6, k=1.0)
    hooks = [Ellipsoid((-15.2, sy * 7.4, 22.0), (3.6, 2.6, 2.4)) for sy in (-1, 1)]   # hip bones
    hip = Ellipsoid((-12.6, 8.6, 12.0), (9.0, 4.6, 8.0), R=rot('z', 12))
    shoulder = [Ellipsoid((11.0, sy * 8.0, 15.0), (6.2, 3.8, 8.2), R=rot('y', -15)) for sy in (-1, 1)]
    body = U(torso, spine, *hooks, hip, *shoulder, k=2.5)
    legs = []
    for sy in (-1, 1):
        knee = vec(20.6, sy * 6.2, zb + 3.0)
        legs.append(Tube([(14.6, sy * 7.4, 9.6), knee, (13.8, sy * 5.0, zb + 2.0)],
                         [3.6, 2.7, 2.4], smooth=False, k=0.8))
        legs.append(Ellipsoid((12.6, sy * 4.6, zb + 1.6), (2.2, 1.9, 1.6)))
    legs.append(Tube([(-11.0, 11.2, 8.4), (-3.0, 12.4, zb + 2.6), (4.8, 11.8, zb + 2.0)],
                     [3.6, 2.6, 2.2], smooth=False, k=0.8))
    legs.append(Ellipsoid((6.4, 11.4, zb + 1.7), (2.2, 1.9, 1.6)))
    neck = RoundCone((15.0, 0, 18.6), (23.8, -1.2, 26.4), 9.0, 7.0)
    dewlap = U(Ellipsoid((21.6, -0.6, 16.2), (6.0, 3.0, 8.0), R=rot('y', -25)),
               Ellipsoid((18.0, 0, 11.8), (5.0, 3.4, 4.0)), k=2.0)

    def neck_folds(P):
        q = P[:, 0] * 0.8 + P[:, 2] * 0.6
        return 0.35 * np.sin(q * 1.3) * gauss(P[:, 0] - 20.0, 4.0)
    neck = Displace(U(neck, dewlap, k=2.5), neck_folds, 0.35)
    # head turned a little toward the viewer (-Y)
    hl = U(Ellipsoid((0, 0, 0), (6.6, 5.6, 6.0)),                       # cranium/forehead
           Ellipsoid((5.6, 0, -4.4), (5.0, 4.6, 4.6)),                     # face
           Ellipsoid((-1.2, 0, 4.4), (3.8, 6.4, 2.4)),                     # poll ridge
           *[Ellipsoid((1.6, sy * 4.6, 1.0), (2.4, 1.6, 2.2)) for sy in (-1, 1)], k=2.0)
    muzzle = Ellipsoid((9.8, 0, -6.4), (3.0, 4.6, 3.6))
    hl = U(hl, muzzle, k=1.6)
    eyes = [eye((2.4, sy * 5.6, 1.2), 0.95) for sy in (-1, 1)]
    ears = [Ellipsoid((-1.6, sy * 8.4, 2.4), (1.7, 3.6, 1.5), R=rot('x', sy * 18) @ rot('z', -sy * 18))
            for sy in (-1, 1)]
    horns = [Tube([(-1.6, sy * 4.6, 5.2), (-1.8, sy * 8.2, 6.6), (-1.0, sy * 10.6, 9.6),
                   (0.4, sy * 10.8, 13.4)], [2.1, 1.8, 1.45, 1.15], smooth=True, k=0.3)
             for sy in (-1, 1)]
    horn_rings = [Torus((-1.7, sy * 6.0, 5.7), 1.9, 0.38, Rm=rot('x', 90 - sy * 15)) for sy in (-1, 1)]
    nostrils = [Capsule((12.6, sy * 1.8, -5.2), (12.3, sy * 2.9, -6.4), 0.5) for sy in (-1, 1)]
    mouth = Capsule((11.6, -3.6, -8.8), (11.6, 3.6, -8.8), 0.32)
    curls_ = [Sphere((-0.4 + dx, dy, 5.6 + dz), 1.1) for dx, dy, dz in
              ((0, 0, 0), (1.2, 1.4, -0.6), (1.2, -1.4, -0.6), (0.2, 2.6, -0.3), (0.2, -2.6, -0.3))]
    hl = U(hl, *eyes, *ears, Union(curls_, 0.4), k=0.6)
    hl = D(hl, U(*nostrils, mouth), k=0.35)
    hl = U(hl, *horns, *horn_rings, k=0.35)
    head = Xform(hl, rot('z', -22) @ rot('y', 8), (29.0, -2.6, 30.0), 1.0)
    # short tail curled beside the haunch
    tail = Tube([(-22.6, 1.0, 19.0), (-23.4, 3.6, 12.0), (-21.0, 7.0, zb + 2.6), (-17.0, 9.4, zb + 1.6)],
                [1.6, 1.45, 1.35, 1.35], smooth=True)
    tuft = Ellipsoid((-15.8, 10.0, zb + 1.6), (2.8, 2.0, 1.5), R=rot('z', 35))
    ox_ = U(body, neck, k=3.0)
    ox_ = hair(ox_, 0.13, 0.6, seed=5)
    ox_ = U(ox_, head, k=1.8)
    ox_ = U(ox_, *legs, k=1.2)
    ox_ = U(ox_, tail, tuft, k=0.7)
    return U(base, ox_, k=1.2)


# --------------------------------------------------------------------------
# DONKEY - standing, long ears, mane, saddle blanket
# --------------------------------------------------------------------------

def donkey():
    zb = 2.6
    base = base_slab(25.0, 11.5, 1.5, 0, h=zb, seed=121, pebbles=3)
    torso = U(Ellipsoid((0, 0, 21.6), (13.8, 6.6, 6.4)),
              Ellipsoid((9.4, 0, 22.4), (6.0, 6.2, 7.0)),
              Ellipsoid((-9.6, 0, 22.8), (6.2, 6.6, 6.6)), k=3.0)
    legs = []
    for sy in (-1, 1):
        fx = 9.6
        legs.append(Tube([(fx, sy * 3.3, 19.0), (fx + 0.5, sy * 3.2, 11.6), (fx + 0.2, sy * 3.3, zb + 1.6)],
                         [2.9, 2.2, 1.85], smooth=False, k=0.5))
        legs.append(Sphere((fx + 0.5, sy * 3.2, 11.4), 2.15))     # knee
        legs.append(hoof((fx + 0.2, sy * 3.3, zb), 1.95))
        hx = -10.4
        legs.append(Tube([(hx, sy * 3.6, 20.0), (hx - 2.4, sy * 3.5, 12.2), (hx - 1.0, sy * 3.4, 8.6),
                          (hx - 0.4, sy * 3.4, zb + 1.6)], [3.4, 2.1, 1.95, 1.85], smooth=False, k=0.5))
        legs.append(Ellipsoid((hx - 0.6, sy * 3.4, 17.2), (4.4, 2.6, 5.4)))   # thigh
        legs.append(hoof((hx - 0.4, sy * 3.4, zb), 1.95))
    neck = RoundCone((11.4, 0, 24.6), (17.4, 0, 33.0), 5.0, 3.5)
    hc = vec(20.0, 0, 35.2)
    head = U(Ellipsoid(hc, (3.8, 3.0, 3.2)),
             RoundCone(hc + (0.6, 0, -0.6), hc + (6.4, 0, -4.2), 3.0, 2.5), k=1.4)
    muzzle = Ellipsoid(hc + (6.8, 0, -4.6), (2.4, 2.7, 2.5))
    head = U(head, muzzle, k=1.0)
    eyes = [eye(hc + (1.2, sy * 2.75, 0.8), 0.6) for sy in (-1, 1)]
    ears = [U(Ellipsoid(hc + (-1.4, sy * 1.9, 6.0), (1.55, 1.25, 4.6), R=rot('x', -sy * 14) @ rot('y', -10)),
              Ellipsoid(hc + (-1.6, sy * 1.9, 3.4), (1.6, 1.4, 2.0)), k=0.6) for sy in (-1, 1)]
    ear_hollow = [Ellipsoid(hc + (-0.4, sy * 2.2, 6.4), (0.6, 0.5, 3.0), R=rot('x', -sy * 14) @ rot('y', -10))
                  for sy in (-1, 1)]
    nostrils = [Capsule(hc + (8.6, sy * 1.0, -3.6), hc + (8.6, sy * 1.6, -4.4), 0.32) for sy in (-1, 1)]
    mouth = Capsule(hc + (7.4, -2.2, -6.2), hc + (8.4, 2.2, -6.2), 0.25)
    head = U(head, *eyes, *ears, k=0.55)
    head = D(head, U(*ear_hollow, *nostrils, mouth), k=0.25)
    # upright mane along the neck
    mane = Tube([(10.6, 0, 28.0), (13.6, 0, 33.4), (16.8, 0, 38.6), (18.4, 0, 40.0)], [1.6, 1.8, 1.6, 1.2])

    def mane_strands(P):
        return 0.3 * np.sin((P[:, 0] + P[:, 2]) * 3.2)
    mane = Displace(mane, mane_strands, 0.3)
    # saddle blanket with a rolled hem
    # saddle cloth: the body grown by 0.9 mm and cut by a box -> crisp edges
    cloth_box = RoundBox((0.4, 0, 24.2), (7.4, 12.0, 7.0), 0.9)
    blanket = Intersect(Offset(torso, 0.95), cloth_box, k=0.3)

    def weave(P):
        return 0.12 * np.sin(P[:, 0] * 4.0) * np.sin(P[:, 2] * 4.0)
    blanket = Displace(blanket, weave, 0.12)
    hem_roll = Intersect(Offset(torso, 1.25), RoundBox((0.4, 0, 17.9), (7.6, 12.0, 0.75), 0.4), k=0.2)
    fringe = []
    for x in np.arange(-6.0, 7.6, 1.5):
        for sy in (-1, 1):
            yy = sy * (6.6 * np.sqrt(max(0.0, 1 - (x / 15.0) ** 2 - ((17.3 - 21.6) / 6.4) ** 2)) + 1.0)
            fringe.append(RoundCone((x + 0.4, yy, 17.6), (x + 0.4, yy * 0.98, 15.2), 0.62, 0.8))
    blanket = U(blanket, hem_roll, k=0.3)
    tail = Tube([(-15.2, 0, 24.0), (-16.6, 0, 19.0), (-15.6, 0.3, 13.2)], [1.4, 1.2, 1.1])
    tail_tuft = Ellipsoid((-15.2, 0.3, 11.6), (1.7, 2.6, 2.6))
    tail_brace = RoundCone((-15.2, 0.3, 11.6), (-11.0, 2.6, 10.4), 1.3, 1.3)  # tuft rests on the hock
    dk = U(torso, neck, k=2.4)
    dk = U(dk, head, k=1.5)
    dk = hair(dk, 0.12, 0.6, seed=8)
    dk = U(dk, mane, k=0.8)
    dk = U(dk, *legs, k=1.0)
    dk = U(dk, blanket, k=0.5)
    dk = U(dk, Union(fringe, 0.3), tail, tail_tuft, tail_brace, k=0.6)
    return U(base, dk, k=1.0)


# --------------------------------------------------------------------------
# CAMEL - couched (resting), long curved neck, saddle and packs
# --------------------------------------------------------------------------

def camel():
    zb = 2.8
    base = base_slab(36.0, 18.5, 2.0, 0, h=zb, seed=131, pebbles=5)
    torso = U(Ellipsoid((0, 0, 14.6), (20.0, 11.2, 10.6)),
              Ellipsoid((13.0, 0, 13.8), (9.6, 9.6, 10.4)),
              Ellipsoid((-12.6, 0, 14.0), (9.6, 10.6, 10.0)), k=4.0)
    hump = Ellipsoid((-1.4, 0, 24.2), (11.6, 8.4, 9.0))
    body = U(torso, hump, k=4.5)
    legs = []
    for sy in (-1, 1):   # folded forelegs: knees jut forward
        legs.append(Tube([(15.0, sy * 7.0, 9.0), (22.8, sy * 5.6, zb + 3.6), (14.0, sy * 4.6, zb + 1.8)],
                         [3.4, 2.8, 2.3], smooth=False, k=0.8))
        legs.append(Sphere((22.8, sy * 5.6, zb + 3.6), 3.0))
        legs.append(Ellipsoid((12.4, sy * 4.2, zb + 1.6), (2.8, 2.2, 1.6)))    # foot pad
    for sy in (-1, 1):   # folded hind legs, feet out to the sides
        legs.append(Tube([(-14.0, sy * 9.6, 10.0), (-6.0, sy * 12.0, zb + 2.6), (-12.6, sy * 13.4, zb + 1.8)],
                         [3.6, 2.6, 2.2], smooth=False, k=0.8))
        legs.append(Ellipsoid((-14.0, sy * 13.6, zb + 1.5), (3.0, 2.2, 1.5)))
    neck = Tube([(13.0, 0, 18.4), (22.0, 0, 17.4), (29.0, 0, 22.0), (33.4, 0, 32.0), (33.6, 0, 44.0),
                 (32.0, 0, 53.0), (33.0, 0, 58.6)], [7.6, 5.6, 4.6, 4.0, 3.6, 3.4, 3.4], smooth=True, k=0.6)
    throat = Ellipsoid((30.6, 0, 27.0), (3.0, 3.2, 6.0), R=rot('y', 35))
    hc = vec(36.6, 0, 61.0)
    R_h = rot('y', 12)
    hl = U(Ellipsoid((0, 0, 0), (6.6, 3.7, 4.0)),
           Ellipsoid((6.6, 0, -1.4), (4.0, 3.0, 3.3)), k=1.8)
    lips = [Ellipsoid((9.8, 0, -2.6), (2.0, 2.7, 1.7)),                    # droopy upper lip
            Ellipsoid((8.2, 0, -4.4), (2.2, 2.0, 1.3))]                    # lower lip
    hl = U(hl, *lips, k=0.7)
    eyes = [U(eye((1.0, sy * 3.4, 1.3), 0.75),
              Ellipsoid((0.8, sy * 3.1, 2.1), (1.5, 0.85, 0.6)), k=0.3) for sy in (-1, 1)]
    ears = [Ellipsoid((-4.2, sy * 2.9, 2.6), (1.25, 1.1, 1.5), R=rot('x', -sy * 35) @ rot('y', -30))
            for sy in (-1, 1)]
    nostrils = [Capsule((11.2, sy * 0.8, -1.6), (10.8, sy * 1.7, -1.1), 0.3) for sy in (-1, 1)]
    split = Capsule((11.8, 0, -2.0), (11.8, 0, -3.5), 0.22)
    hl = U(hl, *eyes, *ears, k=0.5)
    hl = D(hl, U(*nostrils, split), k=0.2)
    head = Xform(hl, R_h, hc)

    cm = U(body, neck, throat, k=3.0)
    cm = U(cm, head, k=1.4)
    cm = hair(cm, 0.14, 0.5, seed=13, stretch=(1, 1, 0.6))
    cm = U(cm, *legs, k=1.0)

    # ---- saddle blanket, saddle frame, packs and tassels ----
    def blanket_F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        shell = np.sqrt(((x + 1.4) / 12.9) ** 2 + (y / 9.7) ** 2 + ((z - 24.2) / 10.3) ** 2) - 1.0
        cut = 20.0 - z + 0.9 * np.sin(x * 0.7)
        return smax(shell * 9.0, cut, 0.6)
    blanket = Implicit(blanket_F, (-15, -11, 18), (12, 11, 35))
    border = Implicit(lambda P: smax(np.abs(np.sqrt(((P[:, 0] + 1.4) / 13.2) ** 2 + (P[:, 1] / 10.0) ** 2 +
                                                       ((P[:, 2] - 24.2) / 10.6) ** 2) - 1.0) * 9.0 - 0.9,
                                       np.abs(P[:, 2] - 20.9 - 0.9 * np.sin(P[:, 0] * 0.7)) - 1.1, 0.4),
                      (-15, -11.5, 18), (12, 11.5, 24))
    tassels = []
    for x in np.arange(-10.0, 9.0, 3.2):
        for sy in (-1, 1):
            zt = 20.0 + 0.9 * np.sin(x * 0.7)
            yy = sy * (9.9 * np.sqrt(max(0.0, 1 - ((x + 1.4) / 12.9) ** 2 - ((zt - 24.2) / 10.3) ** 2)) + 0.4)
            tassels.append(RoundCone((x, yy, zt - 0.4), (x, yy * 1.02, zt - 3.4), 0.75, 1.05))
    saddle = [Tube([(sx, -7.6, 27.0), (sx + 0.4, -4.0, 33.6), (sx + 0.6, 0, 35.2), (sx + 0.4, 4.0, 33.6),
                    (sx, 7.6, 27.0)], [1.4, 1.3, 1.3, 1.3, 1.4], smooth=True) for sx in (-9.0, 6.8)]
    posts = [Capsule((sx + 0.6, 0, 34.0), (sx + 1.2 * np.sign(sx), 0, 37.0), 1.3) for sx in (-9.0, 6.8)]
    seat = Ellipsoid((-1.0, 0, 33.4), (7.4, 5.4, 1.8))
    packs = []
    for sy in (-1, 1):
        for (x0, x1, zz, rr) in ((-8.6, 5.6, 22.4, 3.6), (-7.0, 3.6, 27.6, 2.6)):
            yy = sy * (10.6 if zz < 25 else 9.2)
            roll = Capsule((x0, yy, zz), (x1, yy, zz), rr)
            ties = [Torus((xt, yy, zz), rr, 0.45, Rm=rot('y', 90)) for xt in (x0 + 2.4, x1 - 2.4)]
            packs.append(U(roll, *ties, k=0.3))
    gear = U(blanket, border, k=0.4)
    gear = U(gear, *saddle, *posts, seat, k=0.8)
    gear = U(gear, *packs, k=0.8)
    gear = U(gear, Union(tassels, 0.4), k=0.4)
    tail = Tube([(-21.6, 0, 18.0), (-23.6, 0.6, 11.0), (-22.6, 1.4, zb + 1.4)], [1.6, 1.3, 1.4])
    cm = U(cm, gear, k=0.7)
    cm = U(cm, tail, k=0.7)
    return U(base, cm, k=1.2)


FIGURES = {
    'camel': dict(build=camel, height=72.0, voxel=0.22, faces=200000),
    'ox': dict(build=ox, height=42.0, voxel=0.2, faces=170000),
    'donkey': dict(build=donkey, height=48.0, voxel=0.18, faces=160000),
    'sheep_1': dict(build=sheep_standing, height=33.0, voxel=0.15, faces=130000),
    'sheep_2': dict(build=sheep_resting, height=28.0, voxel=0.15, faces=130000),
    'sheep_3': dict(build=sheep_grazing, height=30.0, voxel=0.15, faces=130000),
}
