"""
sculpt_sdf.py - a small signed-distance-field (SDF) sculpting kit.

Shapes are built as a tree of nodes. Leaves are organic primitives
(ellipsoids, round cones, spline tubes, lofted drapery). Branches blend them
with smooth unions and differences and add surface detail through
displacement (cloth folds, beard strands, wood grain, wool). The tree is
sampled on a fine voxel grid and turned into a mesh with marching cubes. The
mesh is smoothed with Taubin filtering and decimated with quadric error
metrics.

Marching cubes on a closed, padded volume always yields a watertight,
2-manifold surface, which is what a slicer needs.

Units are millimetres, Z is up. Figures face -Y. A figure's own right hand
is on the -X side.
"""
import math

import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree
from skimage import measure

# --------------------------------------------------------------------------
# small vector helpers
# --------------------------------------------------------------------------


def vec(*a):
    if len(a) == 1:
        return np.asarray(a[0], dtype=np.float64)
    return np.asarray(a, dtype=np.float64)


def norm(v):
    v = vec(v)
    return v / np.linalg.norm(v)


def rot(axis, deg):
    """Rotation matrix (3x3) about a unit axis, angle in degrees."""
    axis = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}.get(axis, axis)
    a = norm(axis)
    t = math.radians(deg)
    c, s = math.cos(t), math.sin(t)
    x, y, z = a
    return np.array([
        [c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
        [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
        [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def rotxyz(rx=0, ry=0, rz=0):
    return rot('z', rz) @ rot('y', ry) @ rot('x', rx)


def frame_from(fwd, up=(0, 0, 1)):
    """Orthonormal frame whose local +Y is `fwd`, local +Z roughly `up`."""
    y = norm(fwd)
    up = vec(up)
    x = np.cross(y, up)
    if np.linalg.norm(x) < 1e-6:
        x = np.cross(y, (1, 0, 0))
    x = norm(x)
    z = np.cross(x, y)
    return np.stack([x, y, z], axis=1)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def length(P):
    return np.sqrt(np.einsum('ij,ij->i', P, P))


# --------------------------------------------------------------------------
# noise
# --------------------------------------------------------------------------
_rs = np.random.RandomState(1234)
_PERM = _rs.permutation(256)
_PERM = np.concatenate([_PERM, _PERM]).astype(np.int64)
_G3 = np.array([[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
                [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
                [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
                [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1]], float)


def perlin(P, seed=0):
    """Classic 3D gradient noise, roughly in [-1, 1]. P: (N, 3)."""
    P = P + seed * 31.7
    Pi = np.floor(P)
    f = P - Pi
    Pi = Pi.astype(np.int64) & 255
    u = f * f * f * (f * (f * 6 - 15) + 10)
    X, Y, Z = Pi[:, 0], Pi[:, 1], Pi[:, 2]
    fx, fy, fz = f[:, 0], f[:, 1], f[:, 2]

    def grad(ix, iy, iz, dx, dy, dz):
        h = _PERM[_PERM[_PERM[ix] + iy] + iz] & 15
        g = _G3[h]
        return g[:, 0] * dx + g[:, 1] * dy + g[:, 2] * dz

    n000 = grad(X, Y, Z, fx, fy, fz)
    n100 = grad(X + 1, Y, Z, fx - 1, fy, fz)
    n010 = grad(X, Y + 1, Z, fx, fy - 1, fz)
    n110 = grad(X + 1, Y + 1, Z, fx - 1, fy - 1, fz)
    n001 = grad(X, Y, Z + 1, fx, fy, fz - 1)
    n101 = grad(X + 1, Y, Z + 1, fx - 1, fy, fz - 1)
    n011 = grad(X, Y + 1, Z + 1, fx, fy - 1, fz - 1)
    n111 = grad(X + 1, Y + 1, Z + 1, fx - 1, fy - 1, fz - 1)
    ux, uy, uz = u[:, 0], u[:, 1], u[:, 2]
    nx00 = n000 + ux * (n100 - n000)
    nx10 = n010 + ux * (n110 - n010)
    nx01 = n001 + ux * (n101 - n001)
    nx11 = n011 + ux * (n111 - n011)
    nxy0 = nx00 + uy * (nx10 - nx00)
    nxy1 = nx01 + uy * (nx11 - nx01)
    return nxy0 + uz * (nxy1 - nxy0)


def fbm(P, octaves=3, seed=0):
    out = np.zeros(len(P))
    amp, freq, tot = 1.0, 1.0, 0.0
    for i in range(octaves):
        out += amp * perlin(P * freq, seed + i * 7)
        tot += amp
        amp *= 0.5
        freq *= 2.03
    return out / tot


# --------------------------------------------------------------------------
# node tree
# --------------------------------------------------------------------------
class Node:
    """Base SDF node. lo/hi bound the solid (d <= 0) region.

    Evaluation takes the points P (N, 3), the axis-aligned box of the block
    they live in, and a margin m: callers only need exact values where
    |d| < m. A node whose box is farther than m from the block returns a
    scalar lower bound instead of an array, which prunes the tree cheaply.
    """

    def __init__(self, lo, hi):
        self.lo = vec(lo).astype(float)
        self.hi = vec(hi).astype(float)

    def gap(self, blo, bhi):
        d = np.maximum(0.0, np.maximum(self.lo - bhi, blo - self.hi))
        return float(math.sqrt(float((d * d).sum())))

    def __call__(self, P, blo, bhi, m):
        g = self.gap(blo, bhi)
        if g > m:
            return g
        return self.f(P, blo, bhi, m)

    # operator sugar
    def __or__(self, o):
        return Union([self, o])

    def __sub__(self, o):
        return Difference(self, o)

    def __and__(self, o):
        return Intersect(self, o)


def _grow(lo, hi, r):
    return vec(lo) - r, vec(hi) + r


class Union(Node):
    def __init__(self, children, k=0.0):
        children = [c for c in children if c is not None]
        assert children
        self.children = children
        self.k = float(k)
        lo = np.min([c.lo for c in children], axis=0) - 0.3 * k
        hi = np.max([c.hi for c in children], axis=0) + 0.3 * k
        super().__init__(lo, hi)

    def f(self, P, blo, bhi, m):
        cm = m + self.k
        d = None
        far = math.inf
        for c in self.children:
            dc = c(P, blo, bhi, cm)
            if isinstance(dc, float):
                far = min(far, dc)
                continue
            if d is None:
                d = dc
            elif self.k == 0:
                d = np.minimum(d, dc)
            else:
                d = smin(d, dc, self.k)
        if d is None:
            return far
        if far < math.inf:
            d = np.minimum(d, far)
        return d


def U(*children, k=0.0):
    flat = []
    for c in children:
        if isinstance(c, (list, tuple)):
            flat.extend(c)
        elif c is not None:
            flat.append(c)
    return Union(flat, k)


class Difference(Node):
    def __init__(self, a, b, k=0.0):
        self.a, self.b, self.k = a, b, float(k)
        super().__init__(a.lo, a.hi)

    def f(self, P, blo, bhi, m):
        da = self.a(P, blo, bhi, m)
        if isinstance(da, float):
            return da
        db = self.b(P, blo, bhi, m + self.k)
        if isinstance(db, float):
            return da
        return smax(da, -db, self.k)


def D(a, *bs, k=0.0):
    out = a
    for b in bs:
        out = Difference(out, b, k)
    return out


class Intersect(Node):
    def __init__(self, a, b, k=0.0):
        self.a, self.b, self.k = a, b, float(k)
        super().__init__(np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi))

    def f(self, P, blo, bhi, m):
        da = self.a(P, blo, bhi, m + self.k)
        if isinstance(da, float):
            return da
        db = self.b(P, blo, bhi, m + self.k)
        if isinstance(db, float):
            return db
        return smax(da, db, self.k)


class Displace(Node):
    """d - fn(P) near the surface. |fn| <= amp."""

    def __init__(self, child, fn, amp):
        self.c, self.fn, self.amp = child, fn, float(amp)
        lo, hi = _grow(child.lo, child.hi, amp)
        super().__init__(lo, hi)

    def f(self, P, blo, bhi, m):
        d = self.c(P, blo, bhi, m + self.amp)
        if isinstance(d, float):
            return max(0.0, d - self.amp)
        band = self.amp + m
        mask = np.abs(d) < band
        if not mask.any():
            return d
        d = d.copy()
        d[mask] -= self.fn(P[mask])
        return d


class Xform(Node):
    """Place a child built in local coordinates: world = R @ (s*local) + t."""

    def __init__(self, child, R=None, t=(0, 0, 0), s=1.0):
        self.c = child
        self.R = np.eye(3) if R is None else vec(R)
        self.t = vec(t)
        self.s = float(s)
        corners = _corners(child.lo, child.hi)
        w = (corners * self.s) @ self.R.T + self.t
        super().__init__(w.min(0), w.max(0))

    def f(self, P, blo, bhi, m):
        Pl = ((P - self.t) @ self.R) / self.s
        cw = (_corners(blo, bhi) - self.t) @ self.R / self.s
        d = self.c(Pl, cw.min(0), cw.max(0), m / self.s)
        return d * self.s


def _corners(lo, hi):
    lo, hi = vec(lo), vec(hi)
    return np.array([[x, y, z] for x in (lo[0], hi[0])
                     for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])


class ClipBelow(Node):
    """Cut everything below z = z0 flat (the printing face)."""

    def __init__(self, child, z0=0.0):
        self.c, self.z0 = child, float(z0)
        lo = child.lo.copy()
        lo[2] = max(lo[2], z0)
        super().__init__(lo, child.hi)

    def f(self, P, blo, bhi, m):
        d = self.c(P, blo, bhi, m)
        return np.maximum(d, self.z0 - P[:, 2])


class Func(Node):
    """Arbitrary field fn(P) that is already distance-like."""

    def __init__(self, fn, lo, hi):
        self.fn = fn
        super().__init__(lo, hi)

    def f(self, P, blo, bhi, m):
        return self.fn(P)


class Implicit(Node):
    """Arbitrary implicit F(P) (negative inside). Converted to an
    approximate distance F/|grad F| using forward differences."""

    def __init__(self, F, lo, hi, h=0.03, gmin=0.2):
        self.F, self.h, self.gmin = F, h, gmin
        super().__init__(lo, hi)

    def f(self, P, blo, bhi, m):
        h = self.h
        f0 = self.F(P)
        g = np.empty((len(P), 3))
        for i in range(3):
            Q = P.copy()
            Q[:, i] += h
            g[:, i] = (self.F(Q) - f0) / h
        gl = np.maximum(length(g), self.gmin)
        return f0 / gl


# ------------------------------------------------------------------ prims
class Sphere(Node):
    def __init__(self, c, r):
        self.c, self.r = vec(c), float(r)
        super().__init__(self.c - r, self.c + r)

    def f(self, P, blo, bhi, m):
        return length(P - self.c) - self.r


class Ellipsoid(Node):
    """Approximate ellipsoid distance (Quilez). R rotates local axes."""

    def __init__(self, c, r, R=None):
        self.c = vec(c)
        self.r = vec(r)
        self.R = None if R is None else vec(R)
        if self.R is None:
            ext = self.r
        else:
            ext = np.sqrt(((self.R * self.r[None, :]) ** 2).sum(1))
        super().__init__(self.c - ext, self.c + ext)

    def f(self, P, blo, bhi, m):
        Q = P - self.c
        if self.R is not None:
            Q = Q @ self.R
        k0 = length(Q / self.r)
        k1 = length(Q / (self.r * self.r))
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


class RoundCone(Node):
    """Exact round cone between spheres (a, ra) and (b, rb)."""

    def __init__(self, a, b, ra, rb=None):
        rb = ra if rb is None else rb
        self.a, self.b = vec(a), vec(b)
        self.ra, self.rb = float(ra), float(rb)
        lo = np.minimum(self.a - ra, self.b - rb)
        hi = np.maximum(self.a + ra, self.b + rb)
        super().__init__(lo, hi)
        ba = self.b - self.a
        self.ba = ba
        self.l2 = float(ba @ ba)
        self.rr = self.ra - self.rb
        self.a2 = self.l2 - self.rr * self.rr
        self.il2 = 1.0 / max(self.l2, 1e-12)
        if self.a2 <= 0:   # one sphere swallows the other
            self.big = (self.a, self.ra) if self.ra > self.rb else (self.b, self.rb)

    def f(self, P, blo, bhi, m):
        if self.a2 <= 0:
            return length(P - self.big[0]) - self.big[1]
        pa = P - self.a
        y = pa @ self.ba
        z = y - self.l2
        q = pa * self.l2 - np.outer(y, self.ba)
        x2 = np.einsum('ij,ij->i', q, q)
        y2 = y * y * self.l2
        z2 = z * z * self.l2
        k = np.sign(self.rr) * self.rr * self.rr * x2
        d3 = (np.sqrt(x2 * self.a2 * self.il2) + y * self.rr) * self.il2 - self.ra
        d1 = np.sqrt(x2 + z2) * self.il2 - self.rb
        d2 = np.sqrt(x2 + y2) * self.il2 - self.ra
        out = np.where(np.sign(z) * self.a2 * z2 > k, d1,
                       np.where(np.sign(y) * self.a2 * y2 < k, d2, d3))
        return out


def Capsule(a, b, r):
    return RoundCone(a, b, r, r)


def catmull(points, n):
    """Centripetal-ish Catmull-Rom through control points, n samples."""
    P = vec(points)
    if len(P) == 2:
        t = np.linspace(0, 1, n)[:, None]
        return P[0] * (1 - t) + P[1] * t
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    segs = len(P) - 1
    out = []
    for i in range(segs):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        cnt = max(2, int(round(n / segs)))
        ts = np.linspace(0, 1, cnt, endpoint=(i == segs - 1))
        for t in ts:
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t +
                              (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return np.array(out)


def Tube(points, radii, n=None, k=0.0, smooth=True):
    """Tapered tube along a Catmull-Rom spline through `points`.
    radii: scalar or one radius per control point."""
    pts = vec(points)
    if np.isscalar(radii):
        radii = [radii] * len(pts)
    radii = vec(radii)
    if n is None:
        L = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()
        n = max(4, int(L / max(0.6, radii.min() * 0.6)))
    if smooth and len(pts) > 2:
        S = catmull(pts, n)
        # radius interpolated along arc length of control polygon
        cl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        sl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S, axis=0), axis=1))])
        R = np.interp(sl / sl[-1] * cl[-1], cl, radii)
    else:
        S, R = pts, radii
    segs = [RoundCone(S[i], S[i + 1], R[i], R[i + 1]) for i in range(len(S) - 1)]
    return Union(segs, k)


class RoundBox(Node):
    def __init__(self, c, half, r=0.0, R=None):
        self.c, self.h, self.r = vec(c), vec(half), float(r)
        self.R = None if R is None else vec(R)
        ext = self.h if self.R is None else np.abs(self.R) @ self.h
        super().__init__(self.c - ext, self.c + ext)

    def f(self, P, blo, bhi, m):
        Q = P - self.c
        if self.R is not None:
            Q = Q @ self.R
        q = np.abs(Q) - (self.h - self.r)
        out = length(np.maximum(q, 0.0)) + np.minimum(q.max(1), 0.0)
        return out - self.r


class Torus(Node):
    """Torus in the local XY plane (axis local Z)."""

    def __init__(self, c, R0, r, Rm=None, sx=1.0, sy=1.0):
        self.c, self.R0, self.r = vec(c), float(R0), float(r)
        self.Rm = np.eye(3) if Rm is None else vec(Rm)
        self.sx, self.sy = sx, sy
        e = R0 * max(sx, sy) + r
        ext = np.abs(self.Rm) @ vec(e, e, r)
        super().__init__(self.c - ext, self.c + ext)

    def f(self, P, blo, bhi, m):
        Q = (P - self.c) @ self.Rm
        rho = np.sqrt((Q[:, 0] / self.sx) ** 2 + (Q[:, 1] / self.sy) ** 2)
        a = (rho - self.R0) * min(self.sx, self.sy)
        return np.sqrt(a * a + Q[:, 2] ** 2) - self.r


class CappedCone(Node):
    """Exact capped cone (frustum) between a (radius ra) and b (radius rb),
    edges rounded by rr."""

    def __init__(self, a, b, ra, rb, rr=0.0):
        self.a, self.b = vec(a), vec(b)
        self.ra, self.rb, self.rr = ra - rr, rb - rr, rr
        e = max(ra, rb)
        lo = np.minimum(self.a, self.b) - e
        hi = np.maximum(self.a, self.b) + e
        super().__init__(lo, hi)
        ba = self.b - self.a
        self.ba = ba
        self.baba = float(ba @ ba)

    def f(self, P, blo, bhi, m):
        ra, rb, baba = self.ra, self.rb, self.baba
        rba = rb - ra
        pa = P - self.a
        papa = np.einsum('ij,ij->i', pa, pa)
        paba = (pa @ self.ba) / baba
        x = np.sqrt(np.maximum(papa - paba * paba * baba, 0.0))
        cax = np.maximum(0.0, x - np.where(paba < 0.5, ra, rb))
        cay = np.abs(paba - 0.5) - 0.5
        k = rba * rba + baba
        fcl = np.clip((rba * (x - ra) + paba * baba) / k, 0.0, 1.0)
        cbx = x - ra - fcl * rba
        cby = paba - fcl
        s = np.where((cbx < 0.0) & (cay < 0.0), -1.0, 1.0)
        d = s * np.sqrt(np.minimum(cax * cax + cay * cay * baba,
                                   cbx * cbx + cby * cby * baba))
        return d - self.rr


def Cylinder(a, b, r, rr=0.0):
    return CappedCone(a, b, r, r, rr)


# --------------------------------------------------------------------------
# 2D helpers (operate on u, v arrays)
# --------------------------------------------------------------------------

def sd2_ellipse(u, v, a, b):
    k0 = np.sqrt((u / a) ** 2 + (v / b) ** 2)
    k1 = np.sqrt((u / (a * a)) ** 2 + (v / (b * b)) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def sd2_segment(u, v, a, b, r=0.0):
    pa = np.stack([u - a[0], v - a[1]], 1)
    ba = np.array([b[0] - a[0], b[1] - a[1]], float)
    h = np.clip(pa @ ba / (ba @ ba), 0, 1)
    q = pa - np.outer(h, ba)
    return np.sqrt((q * q).sum(1)) - r


def sd2_polygon(u, v, verts):
    V = vec(verts)
    p = np.stack([u, v], 1)
    d = ((p - V[0]) ** 2).sum(1)
    s = np.ones(len(u))
    n = len(V)
    j = n - 1
    for i in range(n):
        e = V[j] - V[i]
        w = p - V[i]
        b = w - np.outer(np.clip(w @ e / (e @ e), 0, 1), e)
        d = np.minimum(d, (b * b).sum(1))
        c1 = p[:, 1] >= V[i][1]
        c2 = p[:, 1] < V[j][1]
        c3 = e[0] * w[:, 1] > e[1] * w[:, 0]
        flip = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        s = np.where(flip, -s, s)
        j = i
    return s * np.sqrt(d)


# --------------------------------------------------------------------------
# surface sampling (for wool, curls, straw)
# --------------------------------------------------------------------------

def surface_samples(node, spacing, voxel=None, seed=0, region=None):
    """Poisson-disc-ish samples on the zero set of `node`.
    Returns points (N, 3) and outward normals (N, 3)."""
    voxel = voxel or spacing / 3.0
    verts, faces = mc_raw(node, voxel, pad=voxel * 3)
    if len(verts) == 0:
        return np.zeros((0, 3)), np.zeros((0, 3))
    # vertex normals
    tri = verts[faces]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    vn = np.zeros_like(verts)
    for i in range(3):
        np.add.at(vn, faces[:, i], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    rs = np.random.RandomState(seed)
    order = rs.permutation(len(verts))
    if region is not None:
        order = order[region(verts[order])]
    tree = cKDTree(verts)
    taken = np.zeros(len(verts), bool)
    blocked = np.zeros(len(verts), bool)
    for i in order:
        if blocked[i]:
            continue
        taken[i] = True
        for j in tree.query_ball_point(verts[i], spacing):
            blocked[j] = True
    return verts[taken], vn[taken]


# --------------------------------------------------------------------------
# meshing
# --------------------------------------------------------------------------

def sample_volume(node, voxel, pad=1.5, block=40, clip_z0=True, verbose=False):
    """Evaluate the SDF on a grid. Returns (vol, origin). When clip_z0, the
    grid is offset so that z = 0 falls exactly half-way between samples,
    which puts the flat printing face exactly on z = 0."""
    lo = node.lo - pad
    hi = node.hi + pad
    if clip_z0:
        nz_below = 3
        lo[2] = -(nz_below + 0.5) * voxel
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    vol = np.empty(tuple(n), dtype=np.float32)
    xs = lo[0] + np.arange(n[0]) * voxel
    ys = lo[1] + np.arange(n[1]) * voxel
    zs = lo[2] + np.arange(n[2]) * voxel
    margin = 2.5 * voxel
    nb = 0
    for i0 in range(0, n[0], block):
        for j0 in range(0, n[1], block):
            for k0 in range(0, n[2], block):
                i1, j1, k1 = min(i0 + block, n[0]), min(j0 + block, n[1]), min(k0 + block, n[2])
                bx, by, bz = xs[i0:i1], ys[j0:j1], zs[k0:k1]
                blo = vec(bx[0], by[0], bz[0])
                bhi = vec(bx[-1], by[-1], bz[-1])
                g = node.gap(blo, bhi)
                if g > margin:
                    vol[i0:i1, j0:j1, k0:k1] = g
                    continue
                X, Y, Z = np.meshgrid(bx, by, bz, indexing='ij')
                P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
                d = node(P, blo, bhi, margin)
                if isinstance(d, float):
                    vol[i0:i1, j0:j1, k0:k1] = d
                else:
                    vol[i0:i1, j0:j1, k0:k1] = d.reshape(X.shape)
                nb += 1
    if verbose:
        print(f'    grid {tuple(n)} = {np.prod(n) / 1e6:.1f} M samples, {nb} active blocks')
    return vol, lo


def mc_raw(node, voxel, pad=1.5, clip_z0=False, verbose=False):
    vol, lo = sample_volume(node, voxel, pad=pad, clip_z0=clip_z0, verbose=verbose)
    # never let a sample sit exactly on the iso-level (avoids degenerate tris)
    vol[vol == 0.0] = 1e-6
    # make sure the padded border is outside so the surface is closed
    for ax in range(3):
        sl = [slice(None)] * 3
        for end in (0, -1):
            sl[ax] = end
            vol[tuple(sl)] = np.maximum(vol[tuple(sl)], 1e-3)
    if vol.min() >= 0:
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    # with inside negative, skimage's default 'descent' winds triangles outward
    verts, faces, _, _ = measure.marching_cubes(vol, level=0.0, method='lewiner',
                                                gradient_direction='descent',
                                                allow_degenerate=False)
    verts = lo + verts.astype(np.float64) * voxel
    return verts, faces


def vertex_adjacency(nv, faces):
    e = np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)).tocsr()
    A.data[:] = 1.0
    deg = np.asarray(A.sum(1)).ravel()
    return sparse.diags(1.0 / np.maximum(deg, 1)) @ A


def taubin(verts, faces, iters=4, lam=0.5, mu=-0.53, base_z=0.0):
    """Taubin smoothing (no shrinkage). Vertices on the printing face stay
    on z = base_z."""
    W = vertex_adjacency(len(verts), faces)
    v = verts.copy()
    on_base = np.abs(v[:, 2] - base_z) < 1e-6
    for _ in range(iters):
        for f in (lam, mu):
            v = v + f * (W @ v - v)
            v[on_base, 2] = base_z
    return v


def clean_mesh(verts, faces):
    """Merge duplicate vertices, drop degenerate / duplicate faces."""
    import trimesh
    m = trimesh.Trimesh(verts, faces, process=True, validate=False)
    m.merge_vertices()
    m.update_faces(m.nondegenerate_faces())
    m.update_faces(m.unique_faces())
    m.remove_unreferenced_vertices()
    return m


def _topology_ok(v, f, tol=1e-5):
    """True if the mesh stays 2-manifold after merging vertices that share a
    position (as slicers and trimesh do) and has no zero-area faces."""
    key = np.round(np.asarray(v) / tol).astype(np.int64)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    ff = inv[np.asarray(f)]
    if ((ff[:, 0] == ff[:, 1]) | (ff[:, 1] == ff[:, 2]) | (ff[:, 2] == ff[:, 0])).any():
        return False
    a = v[f[:, 1]] - v[f[:, 0]]
    b = v[f[:, 2]] - v[f[:, 0]]
    if (np.linalg.norm(np.cross(a, b), axis=1) < 1e-10).any():
        return False
    e = np.sort(np.concatenate([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1)
    _, cnt = np.unique(e, axis=0, return_counts=True)
    return bool((cnt == 2).all())


def decimate(verts, faces, target_faces, tol0=0.008, tol_max=0.06):
    """Edge-collapse simplification with manifold3d, which keeps the mesh
    2-manifold. The tolerance (mm of allowed deviation) grows until the
    triangle budget is met or tol_max is reached. Every step is checked: a
    step that would pinch two nearby surfaces together (coincident vertices
    on different sheets) or leave a zero-area face is rejected, and the last
    clean result is kept."""
    import manifold3d
    M = manifold3d.Manifold(manifold3d.Mesh(vert_properties=np.asarray(verts, np.float32),
                                            tri_verts=np.asarray(faces, np.uint32)))
    assert M.status() == manifold3d.Error.NoError, M.status()

    def arrays(S):
        mm = S.to_mesh()
        return (np.asarray(mm.vert_properties, np.float64)[:, :3],
                np.asarray(mm.tri_verts, np.int64))

    best = arrays(M)
    tol = tol0
    while len(best[1]) > target_faces and tol <= tol_max + 1e-9:
        cand = arrays(M.simplify(tol))
        if not _topology_ok(*cand):
            break
        best = cand
        tol *= 1.35
    return best


def make_mesh(node, voxel, target_height=None, target_faces=150000, smooth_iters=6,
              verbose=False, target_length=None, tol_max=0.06):
    """SDF -> watertight print-ready trimesh with its flat face on z = 0.

    1. cut flat at z = 0 and sample on a grid aligned so z = 0 sits between
       samples
    2. marching cubes (Lewiner), which gives a closed 2-manifold surface
    3. Taubin smoothing to remove voxel stepping, holding the base on z = 0
    4. quadric decimation to a sensible triangle budget
    5. uniform scale so the bounding-box height is exactly target_height
    """
    import trimesh
    root = ClipBelow(node, 0.0)
    v, f = mc_raw(root, voxel, pad=4 * voxel, clip_z0=True, verbose=verbose)
    v[np.abs(v[:, 2]) < 1e-4, 2] = 0.0
    v = taubin(v, f, iters=smooth_iters)
    m = clean_mesh(v, f)
    parts = m.split(only_watertight=False)
    dropped = []
    if len(parts) > 1:
        parts = sorted(parts, key=lambda p: -abs(p.volume))
        dropped = [abs(p.volume) for p in parts[1:]]
        m = parts[0]
    v, f = decimate(np.asarray(m.vertices), np.asarray(m.faces), target_faces, tol_max=tol_max)
    # simplification can nudge base vertices a few microns; snap them back
    v[v[:, 2] < 0.01, 2] = 0.0
    if target_height is not None:
        v = v * (target_height / v[:, 2].max())
    elif target_length is not None:
        v = v * (target_length / np.ptp(v[:, 0]))
    out = trimesh.Trimesh(v, f, process=True)
    out.merge_vertices()
    out.update_faces(out.nondegenerate_faces())
    out.remove_unreferenced_vertices()
    if out.volume < 0:
        out.invert()
    if verbose and dropped:
        print(f'    dropped {len(dropped)} detached specks, total {sum(dropped):.3f} mm^3')
    out.metadata['dropped_shells'] = dropped
    return out


class Offset(Node):
    """Grow (r > 0) or shrink a shape by r."""

    def __init__(self, child, r):
        self.c, self.r = child, float(r)
        lo, hi = _grow(child.lo, child.hi, max(r, 0.0))
        super().__init__(lo, hi)

    def f(self, P, blo, bhi, m):
        d = self.c(P, blo, bhi, m + abs(self.r))
        return d - self.r
