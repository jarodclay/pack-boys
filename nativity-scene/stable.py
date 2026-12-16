"""
stable.py - the open-front rustic timber stable with the Bethlehem star.

Front faces -Y. The ridge runs left-right (X) and both roof slopes are
pitched at 45 degrees, so the whole roof (planks, rafters, ridge beam)
prints without support. The open front has no lintel: rafter tails and
45-degree knee braces carry the eave, so nothing bridges the opening.

Built in design millimetres, then scaled uniformly so the star tip is at
exactly 155 mm: about 178 wide, 112 deep.
"""
import numpy as np

from sculpt_sdf import (U, Union, Intersect, Difference, Displace, Func, Implicit,
                        Ellipsoid, RoundCone, Capsule, RoundBox, Cylinder,
                        vec, norm, rot, smax, smoothstep, perlin, fbm, sd2_polygon)

RT = 128.0          # z of the roof's top surface at the ridge line (y = 0)
T_PLANK = 3.2       # roof plank thickness (perpendicular to the slope)
RAFTER = 5.0        # rafter section
XP = 80.0           # posts / gable walls at x = +-XP
Y_FRONT = -36.0     # front posts (the roof overhangs to EAVE in front of them)
Y_BACK = 44.0       # back posts and back wall
EAVE = 53.0         # roof planks run out to |y| ~ EAVE
X_ROOF = 88.0       # roof planks span x = +-X_ROOF
Z_FLOOR = 4.0
S2 = np.sqrt(2.0)


def roof_top(y):
    return RT - np.abs(y)


def roof_under(y):
    return RT - np.abs(y) - T_PLANK * S2


def beam(a, b, w, t, up, seed, r=0.7, grain=0.2, freq=3.6, rag=0.45):
    """A rough-sawn timber from a to b: width w (across), thickness t
    (along `up`), wood grain running lengthwise, ragged weathered ends."""
    a, b = vec(a), vec(b)
    L = float(np.linalg.norm(b - a))
    ex = (b - a) / L
    ez = vec(up) - (vec(up) @ ex) * ex
    ez = ez / np.linalg.norm(ez)
    ey = np.cross(ez, ex)
    R = np.stack([ex, ey, ez], axis=1)
    c = (a + b) / 2
    rs = np.random.RandomState(abs(int(seed)) % (2 ** 31))
    ph = rs.uniform(0, 100, 3)
    knots = [(rs.uniform(-0.4, 0.4) * L, rs.uniform(-0.3, 0.3) * w) for _ in range(rs.randint(0, 3))]
    box = RoundBox(c, (L / 2, w / 2, t / 2), r, R=R)
    half = L / 2

    def fn(P):
        q = (P - c) @ R
        warp = 1.4 * perlin(q * vec(0.045, 0.3, 0.3) + ph, 3)
        g = np.sin((q[:, 1] + 0.9 * warp) * freq) + 0.7 * np.sin((q[:, 2] + 0.9 * warp) * freq * 1.3)
        g = 0.6 * g + 0.5 * perlin(q * vec(0.25, 1.6, 1.6) + ph, 4)
        out = grain * g
        for kx, ky in knots:                       # knots: little swirled lumps
            dk = np.sqrt(((q[:, 0] - kx) / 1.8) ** 2 + ((q[:, 1] - ky) / 1.2) ** 2)
            out = out + 0.35 * np.exp(-dk * dk) * np.cos(dk * 3.0)
        end = smoothstep(half - 3.0, half, np.abs(q[:, 0]))
        out = out - rag * end * (0.5 + 0.5 * perlin(q * vec(0.4, 0.7, 0.7) + ph + 5, 6))
        return out
    return Displace(box, fn, grain * 1.6 + rag + 0.4)


def boards_between(rs, lo, hi, wmin=11.0, wmax=15.0):
    """Random board widths tiling the interval [lo, hi]."""
    out = []
    x = lo
    while hi - x > 1e-6:
        w = rs.uniform(wmin, wmax)
        if hi - x - w < wmin * 0.6:
            w = hi - x
        out.append((x + w / 2, w))
        x += w
    return out


def stable():
    rs = np.random.RandomState(2024)

    # ---- earthen floor slab (the printing base) ---------------------------
    def floor_F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        e = np.maximum(np.abs(x) - 86.0, np.abs(y + 1.0) - 53.5)
        e = e + 0.5 * perlin(P * 0.09, 5)
        top = z - (Z_FLOOR + 0.3 * fbm(P * vec(0.14, 0.14, 0.0), 2, 7))
        return smax(e, top, 1.8)
    floor = Implicit(floor_F, (-88, -57, -1), (88, 55, Z_FLOOR + 1))

    # ---- walls and posts (clipped to the underside of the roof planks) ---
    walls = []
    for sx in (-1, 1):
        for yp in (Y_FRONT, Y_BACK):
            walls.append(beam((sx * XP, yp, Z_FLOOR - 1.0), (sx * XP, yp, RT), 7.2, 7.2, (1, 0, 0),
                              seed=int(10 + 3 * sx + yp), r=1.1, grain=0.24, freq=2.6))
    for i, (cx, w) in enumerate(boards_between(rs, -XP + 3.0, XP - 3.0)):       # back wall
        y = Y_BACK + 0.6 + rs.uniform(-0.35, 0.35)
        walls.append(beam((cx, y, Z_FLOOR - 0.8), (cx, y, RT), w + 0.3, 3.0, (0, 1, 0), seed=100 + i, r=1.0))
    for sx in (-1, 1):                                                         # gable walls
        for j, (cy, w) in enumerate(boards_between(rs, Y_FRONT + 3.0, Y_BACK - 3.0)):
            x = sx * (XP + 0.5 + rs.uniform(-0.3, 0.3))
            walls.append(beam((x, cy, Z_FLOOR - 0.8), (x, cy, RT), w + 0.3, 3.0, (1, 0, 0),
                              seed=200 + 40 * (sx > 0) + j, r=1.0))

    def under_roof(P):
        return (P[:, 2] - (roof_under(P[:, 1]) + 0.8)) / S2
    walls = Intersect(Union(walls, 0.35), Func(under_roof, (-200, -200, -10), (200, 200, 300)))

    # diamond gable windows (45-degree sides print without support) + frames
    win, frames = [], []
    for sx in (-1, 1):
        c = vec(sx * XP, 6.0, 97.0)

        def wF(P, c=c):
            q = P - c
            return smax((np.abs(q[:, 1]) + np.abs(q[:, 2])) / S2 - 4.8, np.abs(q[:, 0]) - 6.0, 0.6)
        win.append(Func(wF, c - (7, 9, 9), c + (7, 9, 9)))
        co = c + vec(sx * 2.0, 0, 0)
        corners = [co + vec(0, 0, 8.6), co + vec(0, 8.6, 0), co + vec(0, 0, -8.6), co + vec(0, -8.6, 0)]
        for k in range(4):
            a, b = corners[k], corners[(k + 1) % 4]
            mid = (a + b) / 2
            out = norm(mid - co)
            frames.append(beam(a + (a - b) * 0.1 + out * 0.2, b + (b - a) * 0.1 + out * 0.2, 2.8, 2.0,
                               (sx, 0, 0), seed=330 + k + 9 * sx, r=0.6, grain=0.1, rag=0.15))
    walls = Difference(walls, Union(win), 0.6)

    # rails: diamond section so their undersides are 45 degrees
    rails = []
    for sx in (-1, 1):
        for zr in (30.0, 62.0):
            x = sx * (XP + 3.0)
            rails.append(beam((x, Y_FRONT - 1.0, zr), (x, Y_BACK + 1.0, zr), 3.4, 3.4,
                              rot('y', 45) @ vec(0, 0, 1), seed=400 + int(zr) + 7 * sx, r=0.5, grain=0.14))
    rails.append(beam((-XP, Y_BACK - 2.6, 28.0), (XP, Y_BACK - 2.6, 28.0), 3.4, 3.4,
                      rot('x', 45) @ vec(0, 0, 1), seed=420, r=0.5, grain=0.14))

    # ---- rafters, ridge beam, knee braces -------------------------------
    timbers = []
    xs = np.linspace(-XP, XP, 7)
    for sy in (-1, 1):
        n = vec(0, sy, 1) / S2                        # outward roof normal
        for k, xr in enumerate(xs):
            off = -(T_PLANK + RAFTER / 2) * n
            y_end = 49.5 + rs.uniform(-0.8, 0.8)
            a = vec(xr, -sy * 1.5, roof_top(1.5)) + off
            b = vec(xr, sy * y_end, roof_top(y_end)) + off
            timbers.append(beam(a, b, RAFTER, RAFTER, n, seed=600 + k + 20 * (sy > 0), r=0.8, grain=0.16,
                                freq=4.0, rag=0.3))
    z_apex_under = RT - (T_PLANK + RAFTER) * S2
    timbers.append(beam((-XP - 4.0, 0, z_apex_under - 2.4), (XP + 4.0, 0, z_apex_under - 2.4), 6.0, 6.0,
                        rot('x', 45) @ vec(0, 0, 1), seed=650, r=0.8, grain=0.18))
    for sx in (-1, 1):                 # knee braces under the eaves, 45 degrees
        a = vec(sx * XP, Y_FRONT - 2.0, 64.0)
        timbers.append(beam(a, a + vec(0, -12.5, 12.5), 4.2, 4.2, (1, 0, 0), seed=520 + sx, r=0.7,
                            grain=0.12, rag=0.2))
        a = vec(sx * XP, Y_BACK + 2.0, 59.0)
        timbers.append(beam(a, a + vec(0, 7.5, 7.5), 4.2, 4.2, (1, 0, 0), seed=530 + sx, r=0.7,
                            grain=0.12, rag=0.2))

    # ---- roof planks running down each slope ------------------------------
    roof = []
    for sy in (-1, 1):
        n = vec(0, sy, 1) / S2
        for j, (cx, w) in enumerate(boards_between(rs, -X_ROOF, X_ROOF, 12.0, 16.5)):
            y_end = EAVE + rs.uniform(-2.5, 1.5)
            if rs.uniform() < 0.15:
                y_end -= rs.uniform(4.0, 7.0)          # a short, weathered board
            lift = rs.uniform(-0.25, 0.35)
            off = -(T_PLANK / 2 - lift) * n
            a = vec(cx, -sy * 0.8, roof_top(0.8)) + off
            b = vec(cx, sy * y_end, roof_top(y_end)) + off
            tw = rot((0.0, float(sy), -1.0), rs.uniform(-0.7, 0.7))   # slight twist
            roof.append(beam(a, b, w + 0.25, T_PLANK, tw @ n, seed=700 + j + 40 * (sy > 0), r=1.0, grain=0.22))
    ridge = Cylinder((-X_ROOF - 3.0, 0, RT + 0.6), (X_ROOF + 3.0, 0, RT + 0.6), 3.6, 1.0)

    def bark(P):
        a = np.arctan2(P[:, 2] - RT, P[:, 1])
        return 0.3 * np.sin(a * 9 + 1.5 * perlin(P * vec(0.08, 0.4, 0.4), 11)) + 0.15 * perlin(P * 0.7, 12)
    ridge = Displace(ridge, bark, 0.5)
    barge = []          # crossed barge boards at the gable ends, tips proud of the ridge
    for sx in (-1, 1):
        x = sx * (X_ROOF + 0.6)
        for sy in (-1, 1):
            n = vec(0, sy, 1) / S2
            a = vec(x, -sy * 7.0, RT + 7.0) + 0.6 * n
            b = vec(x, sy * (EAVE - 2.0), roof_top(EAVE - 2.0)) + 0.6 * n
            barge.append(beam(a, b, 3.0, 4.2, vec(sx, 0, 0), seed=780 + sy + 5 * sx, r=0.7, grain=0.16, rag=0.3))

    # ---- hay: rack on the back wall, two piles, straw strewn ---------------
    rack = []
    for xr in np.linspace(-26, 26, 9):
        rack.append(Capsule((xr, Y_BACK - 1.0, 44.0), (xr, Y_BACK - 13.0, 56.0), 1.05))
    rack += [Capsule((-28, Y_BACK - 13.0, 56.0), (28, Y_BACK - 13.0, 56.0), 1.4),
             Capsule((-28, Y_BACK - 1.5, 44.5), (28, Y_BACK - 1.5, 44.5), 1.4)]
    hay_in_rack = Ellipsoid((0, Y_BACK - 6.0, 55.5), (25.0, 6.5, 6.0))
    piles = [Ellipsoid((-63.0, 34.0, Z_FLOOR), (13.0, 8.5, 7.5), R=rot('z', 12)),
             Ellipsoid((66.0, 30.0, Z_FLOOR), (11.0, 9.0, 6.0), R=rot('z', -20)),
             Ellipsoid((-48.0, 37.0, Z_FLOOR), (8.0, 6.0, 4.5))]
    straw = []
    for i in range(160):
        c = vec(rs.uniform(-76, 76), rs.uniform(-30, 40), Z_FLOOR + 0.05)
        d = norm(vec(rs.uniform(-1, 1), rs.uniform(-1, 1), 0.0))
        ln = rs.uniform(2.5, 5.0)
        straw.append(Capsule(c - d * ln, c + d * ln, 0.62))

    def hay_tex(P):
        s = np.sin(P[:, 0] * 2.0 + 3.0 * perlin(P * 0.25, 9)) * np.cos(P[:, 1] * 1.7 + P[:, 2] * 1.3)
        return 0.38 * s + 0.2 * perlin(P * 1.1, 10)
    hay_mass = Displace(U(hay_in_rack, *piles, k=0.5), hay_tex, 0.6)

    # ---- the Bethlehem star on a short post above the ridge ---------------
    star = bethlehem_star(vec(0, -5.0, 139.6), 13.6, 8.2)
    post = RoundCone((0, -1.0, RT + 2.0), (0, -3.2, 137.0), 2.8, 2.2)

    body = U(floor, walls, k=0.5)
    body = U(body, Union(timbers, 0.8), k=0.8)
    body = U(body, Union(roof, 0.25), k=1.0)
    body = U(body, ridge, Union(barge, 0.3), k=0.6)
    body = U(body, Union(frames, 0.2), Union(rails, 0.3), k=0.5)
    body = U(body, Union(rack, 0.4), hay_mass, Union(straw), k=0.5)
    body = U(body, post, k=1.2)
    body = U(body, star, k=0.6)
    return body


def bethlehem_star(c, R_long, R_short, t_edge=1.1, slope=0.5):
    """Carved 8-point star standing in the XZ plane and facing -Y: four long
    points (the lower one longest, like a comet's tail) and four short
    diagonal points. Each point is bevelled to a sharp centre ridge."""
    c = vec(c)
    rad = {0: R_long, 45: R_short, 90: R_long, 135: R_short, 180: R_long,
           225: R_short, 270: R_long * 1.22, 315: R_short}
    inner = 0.31 * R_long
    verts = []
    for k in range(8):
        a = np.radians(k * 45)
        verts.append((rad[k * 45] * np.cos(a), rad[k * 45] * np.sin(a)))
        a2 = np.radians(k * 45 + 22.5)
        verts.append((inner * np.cos(a2), inner * np.sin(a2)))
    verts = np.array(verts)

    def F(P):
        q = P - c
        u, v, w = q[:, 0], q[:, 2], q[:, 1]
        d2 = sd2_polygon(u, v, verts)
        rr = np.hypot(u, v)
        boss = 1.2 * np.exp(-(rr / (0.22 * R_long)) ** 2)
        t = t_edge + slope * np.clip(-d2, 0, 5.0) + boss
        return smax(d2, np.abs(w) - t, 0.35)

    e = R_long * 1.3 + 1
    return Implicit(F, c - (e, 6, e), c + (e, 6, e))


FIGURES = {
    'stable': dict(build=stable, height=155.0, voxel=0.3, faces=360000, tol_max=0.14),
}
