"""
figures_people.py - the human figures of the nativity.

Each builder returns an SDF node in "figure space": millimetres, Z up, the
figure facing -Y, the base resting on z = 0. Heights here are approximate;
make_mesh() scales each piece so its bounding box hits the exact target
height.
"""
import numpy as np

from figure_kit import *  # noqa: F401,F403
from figure_kit import (curls, Profile, fold_wave, soft_abs_sin, cloak_layer, lathe, hanging_sleeve, drape, band, gauss, head, beard, hair_cap,
                        hand_open, hand_grip, hands_praying, sleeve, wrist, staff, base_slab,
                        local_frame, angle_dist)
from sculpt_sdf import (U, D, Union, Difference, Intersect, Displace, Xform, Func, Implicit,
                        Sphere, Ellipsoid, RoundCone, Capsule, Tube, RoundBox, Torus,
                        CappedCone, Cylinder, vec, norm, rot, rotxyz, smoothstep, smin, smax,
                        perlin, fbm, sd2_segment, sd2_polygon)


def place_head(node, center, tilt=0.0, turn=0.0, roll=0.0, s=1.0):
    """tilt: nod forward (+ looks down), turn: + turns toward figure's left (+X)."""
    R = rot('z', turn) @ rot('x', tilt) @ rot('y', roll)
    return Xform(node, R, center, s)


# ==========================================================================
# JOSEPH - standing, head cloth, bearded, holding a staff
# ==========================================================================

def joseph():
    zb = 3.4                       # top of base
    HC = vec(0, -0.4, 88.8)        # head centre
    TILT, TURN = 9.0, -6.0
    rows = [
        (2.6, 17.4, 13.4, 0, 0.6),
        (5.0, 16.4, 12.4, 0, 0.4),
        (12, 14.8, 10.8, 0, 0.2),
        (25, 13.3, 9.5, 0, 0.0),
        (40, 12.2, 8.8, 0, 0.0),
        (50, 11.5, 8.4, 0, 0.2),
        (58, 12.0, 8.9, 0, 0.1),
        (66, 12.7, 9.3, 0, 0.2),
        (72.0, 13.0, 8.9, 0, 0.5),
        (76.0, 12.4, 7.9, 0, 0.9),
        (79.5, 9.0, 6.0, 0, 0.9),
        (82.0, 4.6, 3.9, 0, 0.6),
    ]
    zbelt = 51.0

    def robe_extra(phi, z, P, r):
        below = np.clip((zbelt - z) / (zbelt - zb), 0, 1)
        cphi, sphi = np.cos(phi), np.sin(phi)
        var = 0.72 + 0.5 * perlin(np.stack([cphi * 1.4, sphi * 1.4, z * 0.045], 1), 3)
        A = (0.25 + 1.35 * below ** 0.85) * var
        f1 = fold_wave(phi, z, 13, seed=1.3, warp=0.8, drift=0.6)
        f2 = fold_wave(phi, z, 27, seed=4.1, warp=0.5)
        out = (A * f1 + 0.25 * A * f2) * smoothstep(zbelt + 1.5, zbelt - 0.5, z)
        up = smoothstep(zbelt, zbelt + 3, z) * (1 - smoothstep(64, 72, z))
        out = out + up * 0.45 * var * fold_wave(phi, z, 9, seed=2.2, warp=0.6)
        out = out + 0.55 * gauss(z - (zbelt + 2.2), 1.9)
        out = out + 0.7 * gauss(z - 66, 5) * gauss(cphi - 1, 0.6)
        out = out + 0.95 * band(z, zbelt - 1.5, zbelt + 1.0, 0.5)
        out = out + 1.1 * gauss(angle_dist(phi, 0.45), 0.5) * gauss(z - 30, 10)
        out = out + smoothstep(9, 3, z) * (0.6 + 0.5 * np.sin(7 * phi + 1.0))
        # collar
        out = out + 0.7 * band(z, 79.2, 81.2, 0.4)
        # ---- cloak: hangs straight on his right, wraps diagonally across
        # the front on his left (sweeping from the left shoulder to the
        # right knee) ----
        eR = 1.12 + 0.12 * smoothstep(70, 20, z) - 0.35 * smoothstep(70, 79, z) \
            + 0.06 * np.sin(z * 0.31)
        eL = 0.95 - 1.25 * smoothstep(68, 24, z) - 0.25 * smoothstep(70, 79, z)
        cover_R = smoothstep(eR - 0.1, eR + 0.1, -phi)      # phi < 0 side
        cover_L = smoothstep(eL - 0.1, eL + 0.1, phi)       # phi > 0 side (can cross 0)
        M = np.clip(np.where(phi < 0, np.maximum(cover_R, cover_L), cover_L), 0, 1)
        hem = 12.0 + 4.0 * cphi ** 2 + 5.0 * gauss(angle_dist(phi, 0.2), 0.7)
        M = M * smoothstep(hem - 1.0, hem + 1.0, z)
        wgt = 0.5 * (1 + np.cos(phi - 0.4))
        phic = phi - 0.022 * (z - 48) * wgt
        cf = fold_wave(phic, z, 11, seed=0.4, warp=0.9, drift=0.8)
        cA = (0.35 + 1.1 * np.clip((72 - z) / 55, 0, 1)) * var * (1 + 0.45 * cphi ** 2 * (cphi < 0))
        edge_d = np.minimum(np.abs(-phi - eR), np.abs(phi - eL))
        roll = 0.7 * gauss(edge_d - 0.12, 0.1) * smoothstep(hem, hem + 2, z)
        thick = 1.6 + cA * cf + roll
        return out + M * (thick + 0.6 - out * 0.7)

    robe = drape(rows, 1.0, 82.5, robe_extra, cap=1.0)

    # ---------------- head ------------------------------------------------
    hd = U(head('man', 'open', mouth=False), beard('full', 0.9, seed=0.7), k=0.5)
    shell = Ellipsoid((0, 1.0, 2.0), (6.5, 7.5, 6.9))

    def shell_folds(P):
        x, y, z = P[:, 0], P[:, 1] - 1.0, P[:, 2] - 2.0
        th = np.arctan2(x, y)
        w = th * 8 + 0.9 * np.sin(z * 0.45) + 0.5 * np.sin(th * 3)
        return 0.42 * (2 * soft_abs_sin(0.5 * w, 0.8) - 1) * smoothstep(5.5, -1.0, z)
    shell = Displace(shell, shell_folds, 0.42)

    def cloth_extra(phi, z, P, r):
        M = smoothstep(0.8, 1.1, np.abs(phi))
        fold = fold_wave(phi, z, 9, seed=3.3, warp=0.7) * 0.6 * np.clip((1 - z) / 14, 0, 1)
        return (M - 1) * r * 0.75 + fold

    hang = drape([(-14.5, 12.0, 9.0, 0, 2.6), (-11.0, 9.7, 8.4, 0, 2.2), (-7.0, 7.3, 7.7, 0, 1.6),
                  (-2.0, 6.7, 7.6, 0, 1.1), (2.0, 6.5, 7.5, 0, 1.0)],
                 -14.5, 2.0, cloth_extra, cap=0.8)
    cloth = U(shell, hang, k=1.2)
    cloth = D(cloth, Ellipsoid((0, -7.6, -2.6), (4.35, 5.3, 7.4)), k=0.7)
    cord = Torus((0, 0.7, 3.8), 1.0, 0.52, Rm=rot('x', 10), sx=6.35, sy=7.3)

    def twist(P):
        q = P - (0, 0.7, 3.8)
        th = np.arctan2(q[:, 1], q[:, 0])
        return 0.12 * np.sin(th * 34 + q[:, 2] * 6.0)
    cord = Displace(cord, twist, 0.12)
    hd = U(hd, cloth, cord, k=0.35)
    hd = place_head(hd, HC, tilt=TILT, turn=TURN, s=1.12)

    # ---------------- arms --------------------------------------------------
    staff_xy = vec(-17.6, -11.2)
    rS, rE, rW = vec(-11.2, 1.2, 75.0), vec(-15.8, 2.2, 61.5), vec(-17.2, -6.4, 60.4)
    r_arm = sleeve(rS, rE, rW, (4.1, 3.8, 4.3), seed=1)
    r_drop = Ellipsoid((-15.2, -2.5, 55.0), (3.0, 5.0, 6.0), R=rot('x', 15))
    grip_c = vec(staff_xy[0], staff_xy[1], 60.6)
    r_hand = hand_grip(grip_c, (0, 0, 1), (-0.45, -0.2, 0), 1.8, s=1.05)
    r_wrist = wrist(rW, rE, grip_c + (0.6, 2.2, 0), 1.9)

    lS, lE, lW = vec(11.2, 1.2, 75.0), vec(14.6, 2.6, 61.0), vec(9.6, -6.2, 64.0)
    l_arm = sleeve(lS, lE, lW, (4.1, 3.8, 4.3), seed=2)
    l_drop = Ellipsoid((13.0, -2.0, 57.0), (3.2, 5.0, 5.5), R=rot('x', 10))
    hand_c = vec(4.6, -9.85, 67.0)
    l_hand = hand_open(hand_c, (-0.5, 0.22, 0.84), (0.0, 1.0, 0.25), s=1.05, thumb_side=-1,
                       curl=0.1)
    l_wrist = wrist(lW, lE, hand_c + (2.2, 0.6, -2.6), 1.8)

    # ---------------- staff, feet, base -------------------------------------
    sx_, sy_ = staff_xy
    stf = staff([(sx_, sy_, 2.0), (sx_ - 0.4, sy_ + 0.2, 35), (sx_ + 0.3, sy_ - 0.1, 70),
                 (sx_ - 0.3, sy_ - 0.5, 90.0), (sx_ - 1.6, sy_ - 0.9, 95.5)], r=1.8, seed=5)
    feet = [Ellipsoid((sx * 4.0, -13.0, zb + 0.6), (2.2, 3.4, 1.55), R=rot('z', sx * 8)) for sx in (-1, 1)]
    base = base_slab(23.0, 19.5, -1.5, -2.2, h=zb, seed=11)

    body = U(robe, r_arm, r_drop, l_arm, l_drop, k=1.6)
    body = U(body, r_wrist, l_wrist, k=0.6)
    body = U(body, r_hand, l_hand, k=0.3)
    body = U(body, hd, k=1.0)
    fig = U(base, body, *feet, k=1.0)
    fig = U(fig, stf, k=1.2)
    return fig


def head_transform(center, tilt=0.0, turn=0.0, roll=0.0):
    return rot('z', turn) @ rot('x', tilt) @ rot('y', roll), vec(center)


def veil(HC, R, s, z_bottom, flare=(12.0, 8.5), open_w=4.3, seed=3.3, folds=0.6,
         front_cut=0.85, shell_r=(6.3, 7.3, 6.7)):
    """Veil / head cloth. The cap follows the head (head-local); the part
    that hangs to the shoulders is built upright in world space, so it
    flows straight into the body's cloak."""
    shell = Xform(Ellipsoid((0, 0.9, 1.9), shell_r), R, HC, s)
    top = HC + R @ vec(0, 0.9 * s, 1.0 * s)
    zt = top[2]
    cx, cy = top[0], top[1] + 0.6

    def ex(phi, z, P, r):
        M = smoothstep(front_cut, front_cut + 0.3, np.abs(phi))
        depth = np.clip((zt - z) / (zt - z_bottom), 0, 1)
        fold = fold_wave(phi, z, 9, seed=seed, warp=0.7) * folds * depth
        return (M - 1) * r * 0.7 + fold

    h = zt - z_bottom
    hang = drape([(z_bottom, flare[0], flare[1], cx, cy + 1.2),
                  (z_bottom + 0.3 * h, 0.8 * flare[0] + 1.2, 0.8 * flare[1] + 1.5, cx, cy + 0.8),
                  (z_bottom + 0.62 * h, shell_r[0] * s + 0.4, shell_r[1] * s * 0.98, cx, cy + 0.2),
                  (zt, shell_r[0] * s * 0.96, shell_r[1] * s * 0.95, cx, cy)],
                 z_bottom, zt, ex, cap=1.0)
    v = U(shell, hang, k=1.4)
    cut = Xform(Ellipsoid((0, -7.5, -2.8), (open_w, 5.4, 7.6)), R, HC, s)
    return D(v, cut, k=0.8)


# ==========================================================================
# MARY - kneeling, veiled, hands joined toward the manger
# ==========================================================================

def mary():
    zb = 3.2
    HC = vec(0, -2.6, 66.2)
    rows = [
        (2.2, 17.2, 21.0, 0, 2.5),
        (5.5, 16.2, 19.8, 0, 2.2),
        (9.0, 14.6, 16.6, 0, 1.0),
        (12.5, 13.0, 12.4, 0, -1.2),
        (18.0, 12.2, 10.2, 0, -2.0),
        (26.0, 11.6, 8.8, 0, -1.8),
        (33.0, 10.4, 7.6, 0, -1.4),
        (38.0, 9.6, 6.9, 0, -1.0),
        (45.0, 10.9, 7.7, 0, -0.8),
        (51.0, 11.4, 7.5, 0, -0.4),
        (55.5, 10.6, 6.7, 0, 0.0),
        (58.5, 7.0, 5.0, 0, 0.0),
        (61.0, 3.9, 3.5, 0, -0.4),
    ]
    zw = 38.0

    def ex(phi, z, P, r):
        cphi, sphi = np.cos(phi), np.sin(phi)
        var = 0.72 + 0.5 * perlin(np.stack([cphi * 1.3, sphi * 1.3, z * 0.05], 1), 8)
        below = np.clip((zw - z) / (zw - zb), 0, 1)
        A = (0.2 + 1.2 * below ** 0.8) * var
        out = A * fold_wave(phi, z, 12, seed=2.6, warp=0.8, drift=0.7) * smoothstep(zw + 1, zw - 1, z)
        out = out + 0.22 * A * fold_wave(phi, z, 25, seed=5.0)
        # gown bodice: gentle gathers above a high waist sash
        up = smoothstep(zw, zw + 3, z) * (1 - smoothstep(50, 56, z))
        out = out + up * 0.35 * var * fold_wave(phi, z, 10, seed=1.1, warp=0.5)
        out = out + 0.55 * band(z, zw - 1.0, zw + 1.0, 0.45)
        # knees under the gown
        out = out + 1.0 * gauss(angle_dist(phi, 0.0), 0.7) * gauss(z - 9, 3.5)
        out = out + smoothstep(7, 2.5, z) * (0.5 + 0.4 * np.sin(6 * phi + 0.5))
        out = out + 0.5 * band(z, 57.5, 59.5, 0.4)
        # ---- mantle from the veil: down the back and pooling behind ----
        eR = 1.25 - 0.45 * smoothstep(52, 58, z) + 0.15 * smoothstep(40, 10, z)
        eL = eR + 0.05 * np.sin(z * 0.3)
        hem = 2.0 + 10.0 * smoothstep(1.9, 1.2, np.abs(phi))
        M, th = cloak_layer(phi, z, eR, eL, hem, 0.35 + 1.2 * np.clip((56 - z) / 45, 0, 1),
                            thick=1.7, nf=12, seed=1.9, var=var)
        # train spreading on the ground behind her
        train = 3.5 * smoothstep(1.9, 3.1, np.abs(phi)) * smoothstep(12, 3, z)
        return out + M * (th + train + 0.6 - out * 0.7)

    robe = drape(rows, 1.0, 61.5, ex, cap=1.0)

    R, _ = head_transform(HC, tilt=20, turn=4)
    hd = Xform(head('woman', 'down', ears=False), R, HC, 1.05)
    vl = veil(HC, R, 1.05, z_bottom=50.0, flare=(11.4, 8.2), open_w=4.2)
    hd = U(hd, vl, k=0.4)

    # arms: sleeves hang in deep folds, hands joined in prayer
    hand_c = vec(0.0, -12.4, 47.6)
    arms = []
    for sx in (-1, 1):
        S = vec(sx * 10.0, -0.4, 54.0)
        E = vec(sx * 10.4, -2.6, 42.0)
        W = vec(sx * 4.4, -9.6, 45.2)
        arms.append(sleeve(S, E, W, (3.5, 3.3, 3.4), cuff_flare=0.45, seed=3 + sx))
        arms.append(wrist(W, E, hand_c + (sx * 1.1, 1.0, -1.6), 1.5))
    hands = hands_praying(hand_c, (0, -0.42, 0.9), (0, -0.9, -0.42), s=0.98)

    base = base_slab(21.0, 24.5, 0.0, 2.0, h=zb, seed=21)
    body = U(robe, *arms, k=1.4)
    body = U(body, hands, k=0.35)
    body = U(body, hd, k=0.9)
    return U(base, body, k=1.0)


# ==========================================================================
# generic robed figure
# ==========================================================================

def scaled_rows(rows, zk=1.0, wk=1.0, z_off=0.0):
    return [(z * zk + z_off, a * wk, b * wk, cx, cy) for z, a, b, cx, cy in rows]


STAND_ROWS = [   # Joseph-like standing body, neck at z = 82
    (2.6, 17.4, 13.4, 0, 0.6), (5.0, 16.4, 12.4, 0, 0.4), (12, 14.8, 10.8, 0, 0.2),
    (25, 13.3, 9.5, 0, 0.0), (40, 12.2, 8.8, 0, 0.0), (50, 11.5, 8.4, 0, 0.2),
    (58, 12.0, 8.9, 0, 0.1), (66, 12.7, 9.3, 0, 0.2), (72.0, 13.0, 8.9, 0, 0.5),
    (76.0, 12.4, 7.9, 0, 0.9), (79.5, 9.0, 6.0, 0, 0.9), (82.0, 4.6, 3.9, 0, 0.6)]


def robed_extra(cfg):
    zb = cfg.get('zb', 3.4)
    zw = cfg['zwaist']
    n1, n2 = cfg.get('folds', (13, 27))
    amp0, amp1 = cfg.get('amp', (0.25, 1.35))
    seed = cfg.get('seed', 1.0)
    cl = cfg.get('cloak')

    def ex(phi, z, P, r):
        cphi, sphi = np.cos(phi), np.sin(phi)
        var = 0.72 + 0.5 * perlin(np.stack([cphi * 1.4, sphi * 1.4, z * 0.045], 1), int(seed * 7))
        below = np.clip((zw - z) / (zw - zb), 0, 1)
        A = (amp0 + amp1 * below ** 0.85) * var
        out = (A * fold_wave(phi, z, n1, seed=seed, warp=0.8, drift=0.6)
               + 0.25 * A * fold_wave(phi, z, n2, seed=seed + 2.8, warp=0.5))
        out = out * smoothstep(zw + 1.5, zw - 0.5, z)
        top = cfg.get('chest_top', zw + 15)
        up = smoothstep(zw, zw + 3, z) * (1 - smoothstep(top - 4, top + 4, z))
        out = out + up * 0.45 * var * fold_wave(phi, z, 9, seed=seed + 1.1, warp=0.6)
        if cfg.get('belt', True):
            out = out + 0.55 * gauss(z - (zw + 2.2), 1.9)
            out = out + cfg.get('belt_amp', 0.95) * band(z, zw - 1.5, zw + 1.0, 0.5)
        for (pk, zk, ak, wk) in cfg.get('knees', []):
            out = out + ak * gauss(angle_dist(phi, pk), 0.5) * gauss(z - zk, wk)
        out = out + smoothstep(zb + 6, zb, z) * (0.6 + 0.5 * np.sin(7 * phi + seed))
        if 'hem_band' in cfg:
            h0, h1, ha = cfg['hem_band']
            dots = np.maximum(0, np.cos(phi * 34)) ** 8 * gauss(z - 0.5 * (h0 + h1), 0.45)
            out = out + ha * band(z, h0, h1, 0.4) + 0.4 * dots
        if 'collar' in cfg:
            c0, c1, ca = cfg['collar']
            out = out + ca * band(z, c0, c1, 0.45)
        if 'sash' in cfg:      # diagonal sash: z0 at x=0, slope dz/dx
            z0, slope, w, sa = cfg['sash']
            q = z - slope * P[:, 0]
            out = out + sa * band(q, z0 - w, z0 + w, 0.45) * (cphi > -0.2)
        if cl:
            eR = cl['eR'](z)
            eL = cl['eL'](z)
            M, th = cloak_layer(phi, z, eR, eL, cl['hem'](phi), cl['amp'](z),
                                thick=cl.get('thick', 1.6), nf=cl.get('nf', 11),
                                seed=seed + 0.4, slant=cl.get('slant', 0.0) * (z - zw),
                                var=var, border=cl.get('border', 0.0))
            out = out + M * (th + 0.6 - out * 0.7)
        if 'extra' in cfg:
            out = out + cfg['extra'](phi, z, P, r)
        return out
    return ex


def build_arm(a, seed=0):
    S, E, W = vec(a['S']), vec(a['E']), vec(a['W'])
    parts = [sleeve(S, E, W, a.get('r', (4.1, 3.8, 4.3)), cuff_flare=a.get('cuff', 0.8),
                    hollow=a.get('hollow', True), seed=seed)]
    if 'drop' in a:
        if isinstance(a['drop'], (int, float)):
            parts.append(hanging_sleeve(E, W, depth=a['drop'], thick=a.get('drop_t', 2.4)))
        else:
            c, rr, ang = a['drop']
            parts.append(Ellipsoid(c, rr, R=rot('x', ang)))
    h = a.get('hand')
    hand = None
    if h is not None:
        kind = h[0]
        if kind == 'open':
            _, c, fingers, palm, ts, curl = h[:6]
            hs = h[6] if len(h) > 6 else 1.0
            hand = hand_open(vec(c), fingers, palm, s=hs, thumb_side=ts, curl=curl)
            hc = vec(c)
        elif kind == 'grip':
            _, c, axis, knuck, rod_r = h[:5]
            hand = hand_grip(vec(c), axis, knuck, rod_r, s=h[5] if len(h) > 5 else 1.0)
            hc = vec(c)
        wt = vec(a.get('wrist_to', hc))
        arm = U(*parts, wrist(W, E, wt, a.get('wrist_r', 1.8)), k=0.6)
        return arm, hand
    if 'wrist_to' in a:
        parts.append(wrist(W, E, vec(a['wrist_to']), a.get('wrist_r', 1.6)))
    return U(*parts, k=0.6), None


def robed_figure(cfg):
    """Standing/kneeling robed figure from a config dict."""
    zb = cfg.get('zb', 3.4)
    robe = drape(cfg['rows'], 1.0, cfg['rows'][-1][0] + 0.5, robed_extra(cfg), cap=1.0)
    HC = vec(cfg['head_c'])
    R, _ = head_transform(HC, cfg.get('tilt', 0), cfg.get('turn', 0), cfg.get('roll', 0))
    hs = cfg.get('head_s', 1.1)
    hk = cfg.get('head_kind', 'man')
    hd = head(hk, cfg.get('eyes', 'open'), ears=cfg.get('ears', False),
              mouth=cfg.get('beard') is None)
    if cfg.get('beard'):
        style, L = cfg['beard']
        hd = U(hd, beard(style, L, seed=cfg.get('seed', 1.0)), k=0.5)
    hd = Xform(hd, R, HC, hs)
    hw = cfg['headwear'](HC, R, hs) if cfg.get('headwear') else None
    if hw is not None:
        hd = U(hd, hw, k=cfg.get('headwear_k', 0.4))
    arms, hands = [], []
    for i, a in enumerate(cfg.get('arms', [])):
        arm, hand = build_arm(a, seed=i + 1)
        arms.append(arm)
        if hand is not None:
            hands.append(hand)
    body = U(robe, *arms, k=1.5)
    if hands:
        body = U(body, *hands, k=0.3)
    body = U(body, hd, k=0.9)
    for node, kk in cfg.get('props', []):
        body = U(body, node, k=kk)
    ax, ay, bx, by = cfg['base']
    base = base_slab(ax, ay, bx, by, h=zb, seed=cfg.get('base_seed', 5))
    parts = [base, body] + cfg.get('feet', [])
    fig = U(*parts, k=1.0)
    for node, kk in cfg.get('late_props', []):
        fig = U(fig, node, k=kk)
    return fig


# ==========================================================================
# headwear (world space, given head centre HC, rotation R and scale s)
# ==========================================================================

def _turban_wraps(c, rx, ry, h, n=3, r=1.25, seed=0.0, cross=14.0, lump=1.0):
    """Wrapped cloth bands; alternate bands cross at an angle so they read
    as separate turns of cloth."""
    rings = []
    for i in range(n):
        t = i / max(1, n - 1)
        ang = cross * (1 if i % 2 == 0 else -1)
        rings.append(Torus((c[0], c[1], c[2] + t * h), 1.0, r * (1 - 0.12 * t),
                           Rm=rot('x', -5) @ rot('y', ang),
                           sx=rx * (1 - 0.1 * t), sy=ry * (1 - 0.1 * t)))
    m = U(*rings, k=0.55)

    def cloth(P):
        q = P - c
        th = np.arctan2(q[:, 1], q[:, 0])
        return lump * (0.12 * np.sin(th * 13 + q[:, 2] * 1.4 + seed) + 0.05 * perlin(P * 0.8, 4))
    return Displace(m, cloth, 0.18 * lump)


def crown_tall(HC, R, s):
    """Melchior: tall pointed crown over a wrapped turban band."""
    band_ = _turban_wraps(vec(0, 0.9, 4.0), 6.35, 7.2, 1.6, n=2, r=1.25, seed=1.0, cross=10)
    cap = Ellipsoid((0, 0.9, 4.6), (5.7, 6.4, 5.0))
    zc0, zc1, npts = 4.8, 12.6, 7
    c = vec(0, 0.9, 0)
    rbase = 5.5

    def F(P):
        q = P - c
        rho = np.hypot(q[:, 0], q[:, 1] / 1.1)
        z = q[:, 2]
        th = np.arctan2(q[:, 1], q[:, 0])
        rr = rbase + 0.09 * (z - zc0)
        tri = np.abs(((th * npts / (2 * np.pi)) % 1.0) - 0.5) * 2
        top = zc1 - 3.6 * (1 - tri) ** 1.15
        wall = np.abs(rho - rr) - 1.1
        return smax(smax(wall, zc0 - z, 0.4), z - top, 0.35)

    crown = Implicit(F, (-8, -7.5, zc0 - 0.5), (8, 9.5, zc1 + 0.5))
    inner = Ellipsoid((0, 0.9, 7.6), (4.9, 5.4, 4.2))
    fin = []
    for i in range(npts):
        th = (i + 0.5) * 2 * np.pi / npts
        rr = rbase + 0.09 * (zc1 - zc0)
        fin.append(Sphere((rr * np.cos(th), 0.9 + 1.1 * rr * np.sin(th), zc1 + 0.1), 0.9))
    jewels = [Ellipsoid(((rbase + 1.15) * np.cos(t), 0.9 + 1.1 * (rbase + 1.15) * np.sin(t), 7.0),
                        (0.7, 0.7, 0.85)) for t in np.radians([-90, -50, -130, -12, -168])]
    m = U(band_, cap, k=0.8)
    m = U(m, crown, inner, k=0.5)
    m = U(m, *fin, *jewels, k=0.3)
    return Xform(m, R, HC, s)


def turban_onion(HC, R, s):
    """Balthazar: wrapped turban with a fluted onion-dome top and a jewel."""
    base_ = _turban_wraps(vec(0, 0.9, 4.0), 6.6, 7.4, 3.4, n=3, r=1.5, seed=2.0, cross=16)
    fill = Ellipsoid((0, 0.9, 5.6), (6.2, 6.9, 4.2))
    dome = lathe([(6.5, 5.5), (8.6, 5.8), (10.8, 4.7), (12.6, 2.6), (14.0, 1.1), (15.0, 0.6)],
                 vec(0, 0.9, 0), flutes=10, flute_amp=0.35)
    tip = Sphere((0, 0.9, 15.4), 0.95)
    jewel = Ellipsoid((0, -6.95, 6.2), (1.1, 0.85, 1.4))
    setting = Torus((0, -6.55, 6.2), 1.3, 0.4, Rm=rot('x', 90))
    plume = Ellipsoid((0, -5.9, 8.8), (1.0, 0.95, 2.3), R=rot('x', -14))
    m = U(base_, fill, k=1.0)
    m = U(m, dome, k=1.2)
    m = U(m, tip, jewel, setting, plume, k=0.35)
    return Xform(m, R, HC, s)


def crown_circlet(HC, R, s):
    """Caspar (young, kneeling): long hair under a pointed circlet crown."""
    hair = hair_cap(seed=1.3, length=7.0)
    npts = 9
    c = vec(0, 0.9, 0)

    def F(P):
        q = P - c
        rho = np.hypot(q[:, 0], q[:, 1] / 1.12)
        z = q[:, 2]
        th = np.arctan2(q[:, 1], q[:, 0])
        tri = np.abs(((th * npts / (2 * np.pi)) % 1.0) - 0.5) * 2
        top = 7.4 - 2.6 * (1 - tri) ** 1.2
        wall = np.abs(rho - 6.1) - 1.05
        return smax(smax(wall, 2.4 - z, 0.35), z - top, 0.3)

    crown = Implicit(F, (-8, -7.5, 1.5), (8, 9.5, 8.5))
    cap = Ellipsoid((0, 1.0, 3.0), (5.6, 6.3, 5.4))
    gems = [Sphere((6.9 * np.cos(t), 0.9 + 7.7 * np.sin(t), 3.8), 0.6)
            for t in np.radians([-90, -50, -130, -10, -170])]
    m = U(hair, cap, k=0.6)
    m = U(m, crown, k=0.5)
    m = U(m, *gems, k=0.3)
    return Xform(m, R, HC, s)


# ==========================================================================
# gifts
# ==========================================================================

def gold_chest(c, R=None, w=12.0, d=8.4, h=6.6):
    """Casket with domed lid, metal straps, feet and a finial (local frame:
    x = width, y = depth, z up; c = centre of the box bottom)."""
    body = RoundBox((0, 0, h * 0.5), (w / 2, d / 2, h / 2), 0.6)
    lid = Intersect(Cylinder((-w / 2, 0, h - 0.6), (w / 2, 0, h - 0.6), d / 2 + 0.35, 0.5),
                    RoundBox((0, 0, h + 2.4), (w / 2 + 0.3, d / 2 + 0.4, 3.0), 0.0))
    rim = RoundBox((0, 0, h + 0.05), (w / 2 + 0.35, d / 2 + 0.35, 0.55), 0.3)
    straps = [Intersect(Cylinder((sx - 0.55, 0, h - 0.6), (sx + 0.55, 0, h - 0.6), d / 2 + 0.75, 0.2),
                        RoundBox((sx, 0, h + 2.0), (0.6, d / 2 + 0.8, 3.0), 0.0)) for sx in (-w / 3, w / 3)]
    vstraps = [RoundBox((sx, 0, h / 2), (0.55, d / 2 + 0.35, h / 2 - 0.2), 0.25) for sx in (-w / 3, w / 3)]
    lock = RoundBox((0, -d / 2 - 0.2, h * 0.62), (1.0, 0.5, 1.2), 0.3)
    knob = U(Sphere((0, 0, h + d / 2 + 0.9), 1.0), Cylinder((0, 0, h + d / 2 - 0.5), (0, 0, h + d / 2 + 0.6), 0.6), k=0.3)
    feet = [Sphere((sx, sy, 0.55), 0.9) for sx in (-w / 2 + 1.1, w / 2 - 1.1) for sy in (-d / 2 + 1.1, d / 2 - 1.1)]
    m = U(body, lid, k=0.3)
    m = U(m, rim, *straps, *vstraps, lock, knob, *feet, k=0.25)
    return Xform(m, R, c)


def censer_vessel(c, R=None):
    """Tall lidded vessel (frankincense)."""
    body = lathe([(0.0, 2.6), (0.9, 2.5), (1.6, 1.3), (2.8, 1.5), (5.0, 3.9), (7.2, 4.4),
                  (9.2, 3.6), (10.4, 2.1), (11.2, 2.5), (11.9, 3.0), (13.0, 2.6), (14.4, 1.4),
                  (15.4, 0.75)], vec(0, 0, 0), flutes=12, flute_amp=0.3)
    knob = Sphere((0, 0, 15.8), 1.0)
    band_ = Torus((0, 0, 7.2), 4.45, 0.45)
    return Xform(U(body, knob, band_, k=0.3), R, c)


def myrrh_jar(c, R=None):
    jar = lathe([(0.0, 2.9), (0.8, 2.8), (1.6, 2.2), (3.5, 3.8), (6.5, 4.2), (9.0, 3.4),
                 (10.6, 2.0), (11.4, 2.3), (12.0, 2.6), (13.4, 2.0), (14.4, 0.9)], vec(0, 0, 0))
    knob = Sphere((0, 0, 14.6), 0.95)
    rings = [Torus((0, 0, z), r, 0.38) for z, r in ((6.6, 4.22), (3.6, 3.8))]
    return Xform(U(jar, knob, *rings, k=0.3), R, c)


# ==========================================================================
# WISE MAN 1 - Melchior: tall crown, long beard, holds a gold chest
# ==========================================================================

def wise_man_1():
    zk = 0.915
    rows = scaled_rows(STAND_ROWS, zk, 1.02)
    zw = 50 * zk
    neck = rows[-1][0]
    HC = vec(0, -0.6, neck + 6.2)
    chest_c = vec(0, -15.6, 52.8)
    cfg = dict(
        zb=3.4, rows=rows, zwaist=zw, seed=1.7, folds=(14, 29),
        belt=True, belt_amp=0.8,
        hem_band=(4.6, 8.2, 0.7), collar=(neck - 3.0, neck - 1.0, 1.0),
        knees=[(-0.4, 28, 1.0, 9)],
        cloak=dict(eR=lambda z: 0.92 + 0.2 * smoothstep(60, 20, z) - 0.3 * smoothstep(62, 72, z),
                   eL=lambda z: 0.92 + 0.2 * smoothstep(60, 20, z) - 0.3 * smoothstep(62, 72, z),
                   hem=lambda phi: 3.0 + 4.0 * np.cos(phi) ** 2,
                   amp=lambda z: 0.35 + 1.25 * np.clip((66 - z) / 55, 0, 1),
                   thick=1.8, nf=12, border=0.55),
        head_c=HC, tilt=6, turn=0, head_s=1.1, beard=('long', 1.25),
        headwear=crown_tall,
        arms=[dict(S=(-11.4, 1.0, 68.6), E=(-14.0, 1.6, 55.2), W=(-9.2, -9.6, 52.6),
                   drop=6.0,
                   hand=('open', (-6.9, -13.9, 51.6), (0.15, -1, 0.25), (0.45, 0.0, 1), 1, 0.35),
                   wrist_to=(-7.4, -12.2, 51.6)),
              dict(S=(11.4, 1.0, 68.6), E=(14.0, 1.6, 55.2), W=(9.2, -9.6, 52.6),
                   drop=6.0,
                   hand=('open', (6.9, -13.9, 51.6), (-0.15, -1, 0.25), (-0.45, 0.0, 1), -1, 0.35),
                   wrist_to=(7.4, -12.2, 51.6))],
        props=[(gold_chest(chest_c, rot('z', 0)), 0.5)],
        base=(23.0, 20.0, 0.0, -2.8), base_seed=31,
        feet=[Ellipsoid((sx * 4.2, -13.2, 4.0), (2.3, 3.4, 1.6), R=rot('z', sx * 8)) for sx in (-1, 1)],
    )
    return robed_figure(cfg)


# ==========================================================================
# WISE MAN 2 - Balthazar: onion turban, pointed beard, holds a censer
# ==========================================================================

def wise_man_2():
    zk = 0.93
    rows = scaled_rows(STAND_ROWS, zk, 1.0)
    zw = 50 * zk
    neck = rows[-1][0]
    HC = vec(0, -0.5, neck + 6.3)
    vessel_base = vec(6.6, -15.0, 55.0)
    cfg = dict(
        zb=3.4, rows=rows, zwaist=zw, seed=2.9, folds=(12, 25),
        belt=True, belt_amp=1.1, sash=(60.0, -0.55, 1.7, 0.9),
        hem_band=(4.2, 6.6, 0.6), collar=(neck - 2.6, neck - 0.6, 0.9),
        knees=[(0.5, 29, 1.2, 9)],
        cloak=dict(eR=lambda z: 1.1 + 0.15 * smoothstep(60, 20, z) - 0.3 * smoothstep(62, 73, z),
                   eL=lambda z: 0.95 - 1.15 * smoothstep(64, 24, z) - 0.25 * smoothstep(64, 73, z),
                   hem=lambda phi: 10.0 + 4.0 * np.cos(phi) ** 2 + 5.0 * gauss(angle_dist(phi, 0.2), 0.7),
                   amp=lambda z: 0.35 + 1.1 * np.clip((68 - z) / 55, 0, 1),
                   thick=1.7, nf=11, slant=0.02, border=0.5),
        head_c=HC, tilt=4, turn=8, head_s=1.1, beard=('pointed', 1.0),
        headwear=turban_onion,
        arms=[dict(S=(-11.2, 1.0, 69.6), E=(-13.6, 1.0, 56.0), W=(-6.0, -10.0, 58.4),
                   drop=6.0,
                   hand=('open', (3.6, -14.5, 62.4), (0.6, -0.1, 0.8), (1, 0.0, -0.1), 1, 0.45),
                   wrist_to=(1.6, -13.6, 60.2)),
              dict(S=(11.2, 1.0, 69.6), E=(13.8, 1.8, 56.0), W=(9.6, -9.4, 53.2),
                   drop=6.0,
                   hand=('open', (6.8, -14.6, 53.6), (-0.35, -1, 0.1), (0, 0, 1), -1, 0.5),
                   wrist_to=(7.6, -12.6, 53.8))],
        props=[(censer_vessel(vessel_base + (0, 0, 1.0)), 0.45)],
        base=(23.0, 20.0, 0.0, -2.8), base_seed=41,
        feet=[Ellipsoid((sx * 4.2, -13.0, 4.0), (2.3, 3.4, 1.6), R=rot('z', sx * 8)) for sx in (-1, 1)],
    )
    return robed_figure(cfg)


# ==========================================================================
# WISE MAN 3 - Caspar: young, kneeling on one knee, offering myrrh
# ==========================================================================

def wise_man_3():
    zb = 3.2
    rows = [
        (2.2, 18.0, 22.0, 0, 1.5),
        (6.0, 16.6, 20.2, 0, 0.8),
        (12.0, 14.4, 17.0, 0, -0.8),
        (20.0, 13.0, 14.6, 0, -2.6),
        (27.0, 12.2, 12.4, 0, -2.0),
        (32.0, 11.0, 8.4, 0, 0.4),
        (37.0, 10.2, 7.4, 0, 0.6),
        (44.0, 11.3, 8.3, 0, 0.2),
        (50.0, 12.0, 8.2, 0, 0.0),
        (54.0, 11.6, 7.4, 0, 0.3),
        (57.0, 8.2, 5.6, 0, 0.4),
        (59.5, 4.3, 3.7, 0, 0.0),
    ]
    zw = 36.0
    HC = vec(0, -1.6, 65.4)
    jar_base = vec(5.6, -19.2, 30.2)

    def extra(phi, z, P, r):
        # raised left knee (figure's left, +X) under the robe, and the
        # cloth falling from it to the ground like a tent
        knee = 4.2 * gauss(angle_dist(phi, 0.42), 0.42) * gauss(z - 26.5, 4.2)
        tent = 3.0 * gauss(angle_dist(phi, 0.42), 0.5) * smoothstep(27, 6, z) * smoothstep(1, 6, z)
        return knee + tent

    cfg = dict(
        zb=zb, rows=rows, zwaist=zw, seed=3.7, folds=(13, 27), amp=(0.2, 1.3),
        belt=True, belt_amp=0.8, hem_band=(3.6, 5.6, 0.5), collar=(56.0, 58.0, 0.8),
        extra=extra,
        cloak=dict(eR=lambda z: 1.0 + 0.3 * smoothstep(50, 15, z) - 0.25 * smoothstep(50, 57, z),
                   eL=lambda z: 1.05 + 0.3 * smoothstep(50, 15, z) - 0.25 * smoothstep(50, 57, z),
                   hem=lambda phi: 2.0 + 9.0 * np.cos(phi) ** 2 * (np.cos(phi) > 0),
                   amp=lambda z: 0.4 + 1.2 * np.clip((54 - z) / 45, 0, 1),
                   thick=1.8, nf=12, border=0.5),
        head_c=HC, tilt=14, turn=-4, head_s=1.06, head_kind='youth', beard=('short', 0.6),
        headwear=crown_circlet,
        arms=[dict(S=(-10.6, -0.2, 52.6), E=(-12.4, -6.4, 41.0), W=(-6.4, -15.4, 38.6),
                   drop=6.0,
                   hand=('open', (1.4, -18.9, 38.8), (0.3, -0.25, 0.92), (1, 0.0, -0.05), 1, 0.4),
                   wrist_to=(-1.4, -17.8, 37.8)),
              dict(S=(10.6, -0.2, 52.6), E=(13.2, -5.0, 41.0), W=(10.6, -15.0, 37.0),
                   drop=6.0,
                   hand=('open', (9.6, -19.0, 36.2), (-0.35, -0.2, 0.9), (-1, 0.0, 0.05), -1, 0.4),
                   wrist_to=(10.0, -17.4, 36.6))],
        props=[(myrrh_jar(jar_base), 0.45)],
        base=(22.0, 25.0, 0.0, 1.0), base_seed=51,
        feet=[Ellipsoid((5.6, -18.8, 3.9), (2.3, 3.6, 1.6), R=rot('z', 6))],
    )
    return robed_figure(cfg)


# ==========================================================================
# SHEPHERD - tunic, fleece cloak and hood, crook, a lamb in his arm
# ==========================================================================

def crook(base_xy, z0, z_top, hook_dir=(1, 0), r=1.65, seed=7):
    bx, by = base_xy
    hx, hy = norm(vec(hook_dir[0], hook_dir[1], 0))[:2]
    top = vec(bx, by, z_top - 7.5)
    pts = [(bx, by, z0), (bx + 0.3, by - 0.2, (z0 + z_top) * 0.45), tuple(top),
           tuple(top + vec(-hx * 0.4, -hy * 0.4, 3.8)),
           tuple(top + vec(hx * 1.6, hy * 1.6, 6.6)),
           tuple(top + vec(hx * 4.6, hy * 4.6, 7.2)),
           tuple(top + vec(hx * 7.0, hy * 7.0, 5.4)),
           tuple(top + vec(hx * 7.4, hy * 7.4, 2.6))]
    shaft = Tube(pts, r, smooth=True)

    def grain(P):
        return 0.2 * perlin(P * vec(1.2, 1.2, 0.14), seed) + 0.08 * perlin(P * 0.7, seed + 2)
    return Displace(shaft, grain, 0.28)


def shepherd():
    zb = 3.4
    hem = 25.0
    rows = [
        (hem - 1.6, 15.4, 12.2, 0, 0.2), (hem + 2, 14.6, 11.2, 0, 0.1), (34, 13.2, 9.8, 0, 0.0),
        (44, 12.0, 8.8, 0, 0.0), (50, 11.4, 8.4, 0, 0.2), (58, 12.0, 8.9, 0, 0.1),
        (66, 12.7, 9.3, 0, 0.2), (72.0, 13.0, 8.9, 0, 0.5), (76.0, 12.4, 7.9, 0, 0.9),
        (79.5, 9.0, 6.0, 0, 0.9), (82.0, 4.6, 3.9, 0, 0.6)]
    rows = scaled_rows(rows, 0.98, 0.98)
    zw = 49.0
    HC = vec(0, -0.6, 87.0)

    def extra(phi, z, P, r):
        # rough fleece texture on the cloak region is added via the cloak's
        # thickness; here: hem wave of the short tunic
        return 0.6 * smoothstep(hem + 4, hem, z) * np.sin(5 * phi + 0.7)

    def fleece_hem(phi):
        return 34.0 + 6.0 * np.cos(phi) ** 2 * (np.cos(phi) > 0) + 2.0 * np.sin(5 * phi)

    cfg = dict(
        zb=zb, rows=rows, zwaist=zw, seed=4.4, folds=(11, 23), amp=(0.25, 1.1),
        belt=True, belt_amp=1.25, extra=extra,
        cloak=dict(eR=lambda z: 1.25 - 0.35 * smoothstep(66, 76, z),
                   eL=lambda z: 1.25 - 0.35 * smoothstep(66, 76, z),
                   hem=fleece_hem,
                   amp=lambda z: 0.25 + 0.5 * np.clip((72 - z) / 40, 0, 1),
                   thick=2.4, nf=16, border=0.0),
        head_c=HC, tilt=5, turn=10, head_s=1.1, beard=('short', 0.7),
        headwear=lambda HC_, R_, s_: veil(HC_, R_, s_, z_bottom=73.0, flare=(12.0, 9.0), open_w=4.5,
                                          seed=6.1, folds=0.8, shell_r=(6.6, 7.6, 7.0)),
        arms=[dict(S=(-11.2, 1.0, 73.6), E=(-15.0, 1.8, 60.5), W=(-16.6, -6.4, 59.6),
                   r=(4.0, 3.6, 3.7), cuff=0.5, drop=5.0,
                   hand=('grip', (-17.2, -11.0, 60.2), (0, 0, 1), (-0.4, -0.25, 0), 1.65, 1.05),
                   wrist_to=(-16.6, -8.8, 60.2)),
              dict(S=(11.2, 1.0, 73.6), E=(13.8, 2.6, 60.0), W=(7.2, -7.8, 58.2),
                   r=(4.0, 3.6, 3.7), cuff=0.5,
                   hand=('open', (2.4, -11.6, 60.6), (-0.95, -0.1, 0.2), (0, 0.35, 1), -1, 0.4),
                   wrist_to=(4.6, -10.4, 59.4))],
        base=(23.0, 19.5, -1.4, -2.0), base_seed=61,
    )
    fig = robed_figure(cfg)

    # legs below the tunic: wrapped leggings and sandals
    legs = []
    for sx in (-1, 1):
        k0 = vec(sx * 4.6, 0.4, hem + 2)
        ank = vec(sx * 4.4 + sx * 0.6, -0.8, zb + 3.0)
        leg = RoundCone(ank, k0, 2.5, 3.6)

        def wraps(P, sx=sx):
            q = P - vec(sx * 4.6, 0, 0)
            th = np.arctan2(q[:, 1], q[:, 0])
            return 0.28 * np.sin(q[:, 2] * 2.3 + 2 * th * sx)
        legs.append(Displace(leg, wraps, 0.28))
        legs.append(Ellipsoid((sx * 5.2, -3.6, zb + 1.2), (2.6, 4.6, 1.9), R=rot('z', sx * 6)))
        legs.append(Torus((sx * 5.0, -0.8, zb + 3.2), 2.75, 0.45))
    legs = U(*legs, k=0.6)

    # the lamb, held in the crook of his left arm
    lamb = Xform(lamb_body(), rot('z', 205) @ rot('y', -8), (5.0, -13.2, 57.2), 0.78)
    stf = crook((-17.2, -11.0), 2.0, 98.0, hook_dir=(0.85, 0.5))
    fig = U(fig, legs, k=1.2)
    fig = U(fig, lamb, k=0.7)
    return U(fig, stf, k=1.0)


def lamb_body():
    """Small lamb (local: body along +x, head at +x, z up) with curly wool."""
    from figures_animals import wool, sheep_head
    body = Ellipsoid((0, 0, 0), (9.0, 5.6, 5.4))
    rump = Ellipsoid((-4.5, 0, 0.2), (5.2, 5.4, 5.0))
    torso = U(body, rump, k=2.0)
    fleece = wool(torso, spacing=1.9, r=1.15, seed=5)
    head = sheep_head(vec(9.8, 0, 3.2), 0.62, tilt=-10)
    legs = [Capsule((sx, sy * 2.6, -3.5), (sx + 1.8, sy * 2.9, -7.0), 1.15) for sx in (-4.5, 5.0) for sy in (-1, 1)]
    return U(fleece, head, *legs, k=0.6)


# ==========================================================================
# ANGEL - flowing robe, curly hair, tall feathered wings swept back
# ==========================================================================

def _feather_sdf(u, v, B, T, W, round_tip=False):
    """2D (u, v) distance-like field of a feather from base B to tip T with
    maximum half-width W. Returns (d2, s, m): s in [0, 1] along the feather,
    m the signed offset from its shaft."""
    B, T = np.asarray(B, float), np.asarray(T, float)
    ax = T - B
    L = float(np.hypot(*ax))
    ax = ax / L
    du, dv = u - B[0], v - B[1]
    l = du * ax[0] + dv * ax[1]
    m = -du * ax[1] + dv * ax[0]
    s = np.clip(l / L, 0.0, 1.0)
    if round_tip:
        hw = W * np.sqrt(np.clip(np.sin(np.pi * (0.5 + 0.5 * s)) * 1.0, 0, 1)) * np.clip(s * 4, 0, 1) ** 0.5
        hw = W * np.sqrt(np.clip(1 - s * s, 0, 1)) * np.clip(s * 3 + 0.25, 0, 1)
    else:
        hw = W * np.clip(s * 3.0 + 0.2, 0, 1) * np.clip((1 - s) * 2.4, 0, 1) ** 0.65
    d2 = np.maximum(np.abs(m) - hw, np.maximum(l - L, -l))
    return d2, s, m


def wing(origin, side, spread=40.0, seed=0, lean=0.08, twist=14.0, top=95.0):
    """Folded, swept-back wing rooted on the figure's back. side = -1 (figure's
    right) or +1 (left). Built in (u, v, w): u runs along the wing away from
    the back, v is height above `origin`, w is the thickness direction (the
    outer, feathered face is +w). The wing rises to an arched wrist near the
    head, then the long primaries sweep down and taper to a tip that lands on
    the base behind the figure - so every edge either rises from the base or
    leans less than 25 degrees from vertical, and it prints without support.

    Feathers are separate overlapping plates in three layers (primaries,
    secondaries, coverts) so their edges step like carved feathers."""
    o = vec(origin)
    rs = np.random.RandomState(seed)
    k = top / 95.0
    feathers = []                     # (B, T, half width, layer w, round tip)
    for i in range(7):                # primaries: long, from the wrist down to the tip
        T = (10.0 - i * 1.55 + rs.uniform(-0.2, 0.2), (3.0 + i * 5.6) * k)
        B = (19.0 - i * 1.3, (85.0 - i * 1.4) * k)
        feathers.append((B, T, 3.3 - 0.08 * i, 0.45 * i, False))
    for j in range(5):                # secondaries: shorter, over the primaries
        T = (1.2 + j * 2.5 + rs.uniform(-0.2, 0.2), (43.0 + j * 3.4) * k)
        B = (2.0 + j * 2.7, 81.0 * k)
        feathers.append((B, T, 3.1, 3.0 + 0.4 * j, False))
    rows = ((86.5, 6, 4.8, 2.6), (80.5, 6, 5.2, 2.7), (74.5, 5, 5.4, 2.8))
    for r, (vr, n, hl, hw) in enumerate(rows):      # coverts: rounded scales
        u_hi = 17.5 - r * 2.2
        for j in range(n):
            u = 1.0 + j * (u_hi - 1.0) / (n - 1) + rs.uniform(-0.3, 0.3)
            vv = (vr - 0.012 * (u - 8) ** 2) * k
            feathers.append(((u - 0.4, vv + hl), (u + 0.5, vv - hl), hw, 6.2 - 0.5 * r - 0.08 * j, True))
    # leading edge: an arch from the shoulder blade over the wrist
    lead = np.array([(-3.0, 70.0), (2.0, 83.0), (8.0, 90.8), (13.6, 93.4), (18.6, 91.6), (21.6, 87.0),
                     (22.2, 82.0)])
    lead[:, 1] *= k
    # the 'arm' of the wing: a solid panel under the leading edge that the
    # coverts and primaries grow out of
    arm_poly = np.vstack([lead, [(21.0, 74.0 * k), (12.0, 70.0 * k), (-3.0, 60.0 * k)]])

    def field(P):
        v = P[:, 2] - o[2]
        b = np.radians(spread - twist * (1.0 - np.clip(v / top, 0, 1)))
        hx, hy = side * np.sin(b), np.cos(b)
        dx = P[:, 0] - o[0]
        dy = P[:, 1] - o[1] - lean * np.clip(v, 0, None)
        u = dx * hx + dy * hy
        w = side * (dx * hy - dy * hx)               # + is the outer (dorsal) face
        cup = 0.018 * (u - 11.0) ** 2 - 0.8          # edges curl toward the body
        wc = w + cup
        d = np.full(len(P), 1e3)
        for (B, T, W, lw, rt) in feathers:
            d2, s, m = _feather_sdf(u, v, B, T, W, rt)
            edge = np.clip(np.abs(m) / W, 0, 1)
            th = 1.0 + 0.55 * (1 - edge * edge) * (1.0 - 0.4 * s)
            shaft = 0.0 if rt else 0.22 * np.exp(-(m / 0.5) ** 2) * (1 - s)
            mid = lw * 0.5 + 0.1
            df = np.maximum(d2, np.abs(wc - mid) - th - shaft)
            d = np.minimum(d, df)
        # arm panel + rounded leading edge
        pa = sd2_polygon(u, v, arm_poly)
        panel = np.maximum(pa, np.abs(wc - 2.0) - 1.7)
        d = smin(d, panel, 0.5)
        best = np.full(len(P), 1e3)
        for a, c in zip(lead[:-2], lead[1:-1]):
            best = np.minimum(best, sd2_segment(u, v, a, c, 0.0))
        bone = np.sqrt(best ** 2 + ((wc - 2.4) * 0.9) ** 2) - 2.0
        d = smin(d, bone, 0.9)
        return d

    corners = []
    for vv in (-2.0, top + 4.0):
        bb = np.radians(spread - twist * (1.0 - np.clip(vv / top, 0, 1)))
        for uu in (-4.0, 26.0):
            for ww in (-5.0, 8.0):
                hx, hy = side * np.sin(bb), np.cos(bb)
                x = o[0] + uu * hx + side * ww * hy
                y = o[1] + uu * hy - side * ww * hx + lean * max(vv, 0)
                corners.append((x, y, o[2] + vv))
    corners = np.array(corners)
    return Func(field, corners.min(0) - 1.0, corners.max(0) + 1.0)


def angel():
    zb = 3.4
    rows = scaled_rows(STAND_ROWS, 0.95, 0.95)
    rows[0] = (2.6, 17.6, 14.0, 0, 0.8)
    rows[1] = (5.0, 16.4, 12.8, 0, 0.6)
    zw = 60.0
    neck = rows[-1][0]
    HC = vec(0, -0.8, neck + 6.4)

    def hair(HC_, R_, s_):
        lock = curls((0, 1.0, 1.6), (6.0, 7.0, 6.5), spacing=2.0, r=1.2, seed=3)
        back = Ellipsoid((0, 2.4, -3.8), (5.8, 4.6, 5.2))
        locks = Union([lock, back], 1.2)
        return Xform(locks, R_, HC_, s_)

    cfg = dict(
        zb=zb, rows=rows, zwaist=zw, seed=5.5, folds=(14, 29), amp=(0.3, 1.45),
        belt=True, belt_amp=0.9, collar=(neck - 2.6, neck - 0.6, 0.7),
        knees=[(0.4, 30, 1.0, 10)],
        head_c=HC, tilt=7, turn=0, head_s=1.08, head_kind='youth', eyes='open',
        headwear=hair, headwear_k=0.8,
        arms=[dict(S=(sx * 10.8, 0.6, neck - 7.5), E=(sx * 12.2, -1.6, neck - 21.0),
                   W=(sx * 4.9, -10.2, neck - 19.2), r=(3.7, 3.4, 3.4), cuff=0.6, drop=7.0, drop_t=2.6,
                   hollow=False, wrist_to=(sx * 1.3, -13.2, neck - 16.6)) for sx in (-1, 1)],
        props=[(hands_praying(vec(0, -14.4, neck - 13.0), (0, -0.3, 0.95), (0, -0.95, -0.3), s=1.0), 0.35)],
        base=(23.0, 24.0, 0.0, 2.8), base_seed=71,
        feet=[Ellipsoid((sx * 4.0, -13.6, 4.0), (2.2, 3.3, 1.5), R=rot('z', sx * 8)) for sx in (-1, 1)],
    )
    fig = robed_figure(cfg)
    wings = [wing((sx * 4.0, 6.0, 0.0), sx, spread=40, seed=9 + sx, top=neck + 13.0) for sx in (-1, 1)]
    return U(fig, *wings, k=1.2)


# ==========================================================================
# BABY JESUS IN THE MANGER
# ==========================================================================

def _plank(a, b, w, t, up, seed, r=0.45, amp=0.12):
    """Small board from a to b (grain along its length)."""
    a, b = vec(a), vec(b)
    L = float(np.linalg.norm(b - a))
    ex = (b - a) / L
    ez = vec(up) - (vec(up) @ ex) * ex
    ez = ez / np.linalg.norm(ez)
    R = np.stack([ex, np.cross(ez, ex), ez], axis=1)
    c = (a + b) / 2
    ph = np.random.RandomState(seed).uniform(0, 50, 3)

    def grain(P):
        q = (P - c) @ R
        warp = 1.2 * perlin(q * vec(0.08, 0.5, 0.5) + ph, 3)
        return amp * np.sin((q[:, 1] + q[:, 2] + 0.8 * warp) * 3.4) + 0.05 * perlin(q * 1.2 + ph, 4)
    return Displace(RoundBox(c, (L / 2, w / 2, t / 2), r, R=R), grain, amp + 0.06)


def baby_jesus_manger():
    zb = 2.2
    base = base_slab(20.0, 12.5, 0, 0, h=zb, seed=81, pebbles=0, edge=0.9)
    tan35 = np.tan(np.radians(35))
    zc = 10.6                      # where the X legs cross, and the trough's keel
    parts = []
    # X-shaped trestles outside each end board; the trough rests in their upper V
    for sx in (-1, 1):
        x = sx * 18.0
        for s in (-1, 1):
            z0, z1 = zb - 0.4, 21.6
            a = vec(x, s * (zc - z0) * tan35, z0)
            b = vec(x, -s * (z1 - zc) * tan35, z1)
            parts.append(_plank(a, b, 2.4, 2.2, (1, 0, 0), seed=10 + 3 * sx + s, r=0.55))
        parts.append(Sphere((x + sx * 1.2, 0, zc), 1.15))             # wooden peg
    # trough: side boards leaning out 35 degrees, a keel, rounded top rails
    for s in (-1, 1):
        a = vec(0, s * 1.15, zc + 0.2)
        b = vec(0, s * (1.15 + 8.4 * tan35), zc + 8.4)
        n = vec(0, s * np.cos(np.radians(35)), -np.sin(np.radians(35)))  # outward-down normal
        c = (a + b) / 2 + n * 0.0
        parts.append(_plank(c + vec(-16.4, 0, 0), c + vec(16.4, 0, 0), np.linalg.norm(b - a) + 1.6, 2.1, n,
                            seed=20 + s, r=0.6))
        parts.append(Capsule((-16.6, b[1] + s * 0.2, b[2] + 0.5), (16.6, b[1] + s * 0.2, b[2] + 0.5), 1.15))
    parts.append(_plank((-16.4, 0, zc - 0.2), (16.4, 0, zc - 0.2), 2.6, 2.4, (0, 0, 1), seed=30, r=0.6))
    for sx in (-1, 1):                 # end boards, trapezoids filling the V
        def wedge(P):
            return np.maximum(np.abs(P[:, 1]) - (1.2 + (P[:, 2] - zc) * tan35), P[:, 2] - (zc + 8.6))
        end = Intersect(_plank((sx * 16.3, -9, zc + 4.2), (sx * 16.3, 9, zc + 4.2), 9.6, 2.0, (1, 0, 0), seed=40 + sx),
                        Func(wedge, (-30, -30, -5), (30, 30, 40)))
        parts.append(end)
    manger = U(*parts, k=0.3)

    # hay: a pile under the trough (supports the keel), a mound in the trough
    def hay_tex(P):
        a = np.sin(P[:, 0] * 3.6 + P[:, 1] * 1.4 + 2.6 * perlin(P * 0.45, 9))
        b = np.sin(P[:, 0] * -2.2 + P[:, 1] * 3.4 + P[:, 2] * 1.6 + 2.4 * perlin(P * 0.4, 19))
        return 0.11 * (a + b) + 0.08 * perlin(P * 1.8, 10)
    under = Ellipsoid((0, 0, zb), (12.0, 5.6, zc - zb + 0.6))
    mound = Ellipsoid((0, 0, zc + 7.8), (15.6, 6.9, 3.6))
    hay = Displace(U(under, mound, k=0.5), hay_tex, 0.4)
    rs = np.random.RandomState(4)
    strands = []
    for i in range(16):                # a few long straws lying on the mound
        x = rs.uniform(-13, 13)
        y = rs.uniform(-5.0, 5.0)
        d = norm(vec(rs.uniform(-1, 1), rs.uniform(-0.6, 0.6), 0))
        ln = rs.uniform(1.6, 2.6)

        def top(px, py):
            q = 1 - (px / 15.6) ** 2 - (py / 6.9) ** 2
            return zc + 7.8 + 3.6 * np.sqrt(max(q, 0.0)) - 0.25
        p0 = vec(x, y, 0) - d * ln
        p1 = vec(x, y, 0) + d * ln
        p0[2], p1[2] = top(p0[0], p0[1]), top(p1[0], p1[1])
        strands.append(Capsule(p0, p1, 0.4))
    for i in range(14):                # straw on the ground
        c = vec(rs.uniform(-18, 18), rs.uniform(-10.5, 10.5), zb + 0.05)
        if abs(c[0]) < 14 and abs(c[1]) < 6:
            continue
        d = norm(vec(rs.uniform(-1, 1), rs.uniform(-1, 1), 0))
        ln = rs.uniform(1.4, 2.6)
        strands.append(Capsule(c - d * ln, c + d * ln, 0.42))
    straw = U(hay, Union(strands, 0.15), k=0.3)

    # the infant, swaddled, lying on the hay with head on a little pillow
    bz = zc + 12.6
    chest = Ellipsoid((0.5, 0, bz), (7.2, 4.5, 3.1))
    legs = Ellipsoid((8.4, 0, bz - 0.5), (5.4, 3.5, 2.5))
    swaddle = U(chest, legs, k=2.6)

    def wraps(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2] - bz
        q = x + 1.3 * np.arctan2(y, np.maximum(z, -1.0) + 3.0) * 2.4
        f = (q / 4.1) % 1.0
        h = 0.42 * smoothstep(0.0, 0.14, f) * (1.0 - f)
        return (h - 0.18) * smoothstep(-1.0, 2.0, x)
    swaddle = Displace(swaddle, wraps, 0.45)
    collar = Torus((-5.3, 0, bz + 0.2), 3.0, 1.25, Rm=rot('y', 90), sx=0.95, sy=1.25)
    fold = Capsule((-4.4, -3.4, bz + 1.9), (-1.2, 0.4, bz + 3.4), 0.75)       # blanket edge across the chest
    hands = [Ellipsoid((-3.0, sy * 1.5, bz + 3.0), (1.35, 1.05, 0.95), R=rot('z', sy * 25)) for sy in (-1, 1)]
    head_ = Xform(head('infant', 'down', ears=True, neck=False), rot('z', 90) @ rot('x', -76),
                  vec(-9.0, 0, bz + 1.5), 0.58)
    pillow = Ellipsoid((-9.6, -0.6, bz - 2.4), (4.4, 5.0, 1.7))
    baby = U(swaddle, collar, k=0.9)
    baby = U(baby, fold, *hands, k=0.45)
    baby = U(baby, head_, k=0.6)
    # roll the infant a little toward the viewer (front, -y) so the face shows
    pivot = vec(0, 0, bz - 2.0)
    baby = Xform(baby, rot('x', -16), pivot - rot('x', -16) @ pivot)

    fig = U(base, manger, k=0.8)
    fig = U(fig, straw, k=0.4)
    fig = U(fig, pillow, baby, k=0.7)
    return fig


FIGURES = {
    'joseph': dict(build=joseph, height=101.6, voxel=0.22, faces=180000),
    'mary': dict(build=mary, height=78.0, voxel=0.22, faces=170000),
    'wise_man_1': dict(build=wise_man_1, height=100.0, voxel=0.22, faces=190000),
    'wise_man_2': dict(build=wise_man_2, height=98.0, voxel=0.22, faces=190000),
    'wise_man_3': dict(build=wise_man_3, height=74.0, voxel=0.22, faces=180000),
    'shepherd': dict(build=shepherd, height=95.0, voxel=0.22, faces=190000),
    'angel': dict(build=angel, height=100.0, voxel=0.22, faces=200000),
    'baby_jesus_manger': dict(build=baby_jesus_manger, length=38.0, voxel=0.16, faces=150000),
}
