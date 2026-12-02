#!/usr/bin/env python3
"""
Render preview images of the earrings (run make_wildcat_earrings.py first).

  previews/all_designs.png   all five, side by side at true relative size
  previews/<design>.png      one design: front, tilted, and single-color print

Requires: pip install numpy pillow trimesh
"""
import os

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont

import make_wildcat_earrings as E

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'previews')
BG = (246, 246, 244)
PLA = '#D9D2C3'        # a neutral filament color for the single-color view
FONT_DIRS = ['/usr/share/fonts/opentype/inter', '/usr/share/fonts/truetype/dejavu']


def font(size, bold=False):
    names = (['Inter-Bold.otf', 'DejaVuSans-Bold.ttf'] if bold
             else ['Inter-Regular.otf', 'DejaVuSans.ttf'])
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64) / 255.0


def rot(tilt_deg, turn_deg):
    """Tilt the top of the earring away from the viewer, then turn it."""
    a, b = np.radians(tilt_deg), np.radians(turn_deg)
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    return ry @ rx


def render(parts, view, px_per_mm, pad_mm=2.0, ss=3, lit=True):
    """parts: [(trimesh, '#rrggbb')]. Orthographic, z-buffered, flat shaded.
    lit=False paints every face in its plain color (for color comparisons).
    Returns an RGBA image (transparent background)."""
    R = rot(*view)
    allv = np.vstack([(m.vertices @ R.T) for m, _ in parts])
    lo, hi = allv.min(0) - pad_mm, allv.max(0) + pad_mm
    s = px_per_mm * ss
    W, H = int(np.ceil((hi[0] - lo[0]) * s)), int(np.ceil((hi[1] - lo[1]) * s))
    zbuf = np.full((H, W), -np.inf)
    img = np.zeros((H, W, 3))
    light = np.array([-0.45, 0.55, 0.70]); light /= np.linalg.norm(light)
    fill = np.array([0.6, -0.2, 0.75]); fill /= np.linalg.norm(fill)
    half = light + np.array([0, 0, 1.0]); half /= np.linalg.norm(half)
    for mesh, col in parts:
        v = mesh.vertices @ R.T
        x = (v[:, 0] - lo[0]) * s
        y = (hi[1] - v[:, 1]) * s
        z = v[:, 2]
        n = mesh.face_normals @ R.T
        base = hex_rgb(col)
        diff = np.clip(n @ light, 0, 1)
        spec = np.clip(n @ half, 0, 1) ** 40
        shade = 0.42 + 0.50 * diff + 0.18 * np.clip(n @ fill, 0, 1)
        fcol = np.clip(base[None, :] * shade[:, None] + 0.22 * spec[:, None], 0, 1)
        if not lit:
            fcol = np.repeat(base[None, :], len(n), axis=0)
        for fi, (i0, i1, i2) in enumerate(mesh.faces):
            if n[fi, 2] <= 0:
                continue                       # facing away
            xs = (x[i0], x[i1], x[i2]); ys = (y[i0], y[i1], y[i2])
            x0, x1 = int(max(0, np.floor(min(xs)))), int(min(W - 1, np.ceil(max(xs))))
            y0, y1 = int(max(0, np.floor(min(ys)))), int(min(H - 1, np.ceil(max(ys))))
            if x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            ax_, ay_ = xs[0], ys[0]
            bx, by = xs[1] - ax_, ys[1] - ay_
            cx, cy = xs[2] - ax_, ys[2] - ay_
            den = bx * cy - cx * by
            if abs(den) < 1e-12:
                continue
            px_, py_ = gx - ax_, gy - ay_
            u = (px_ * cy - cx * py_) / den
            w = (bx * py_ - px_ * by) / den
            inside = (u >= -1e-6) & (w >= -1e-6) & (u + w <= 1 + 1e-6)
            if not inside.any():
                continue
            depth = z[i0] + u * (z[i1] - z[i0]) + w * (z[i2] - z[i0])
            sub_z = zbuf[y0:y1 + 1, x0:x1 + 1]
            upd = inside & (depth > sub_z)
            sub_z[upd] = depth[upd]
            img[y0:y1 + 1, x0:x1 + 1][upd] = fcol[fi]
    alpha = np.isfinite(zbuf).astype(np.float64)
    rgba = np.dstack([img, alpha])
    out = Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA')
    return out.resize((W // ss, H // ss), Image.LANCZOS)


def load_design(folder):
    stem = folder.split('_', 1)[1]
    d = os.path.join(HERE, folder)
    parts = []
    for c in E.COLOR_ORDER:
        p = os.path.join(d, 'parts', f'{stem}_{c}.stl')
        if os.path.exists(p):
            parts.append((trimesh.load(p), E.COLORS[c]))
    single = trimesh.load(os.path.join(d, f'{stem}_single_color.stl'))
    return parts, single


def shadowed(img, offset=(10, 14), blur=12, strength=70):
    """Put an RGBA render on the background with a soft drop shadow."""
    from PIL import ImageFilter
    pad = blur * 3
    W, H = img.size
    canvas = Image.new('RGBA', (W + 2 * pad, H + 2 * pad), BG + (255,))
    sh = Image.new('L', canvas.size, 0)
    sh.paste(img.split()[3].point(lambda a: strength if a > 0 else 0),
             (pad + offset[0], pad + offset[1]))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    canvas.paste(Image.new('RGBA', canvas.size, (40, 40, 40, 255)), (0, 0), sh)
    canvas.alpha_composite(img, (pad, pad))
    return canvas


def logo_comparison(parts, height_px=900):
    """The source logo next to the traced earring, straight on, at the same
    scale, in plain colors: previews/1_roaring_wildcat_vs_logo.png"""
    E.logo_regions()
    mm_per_src_px = E.logo_regions.transform[0] * 8      # trace works at 8x
    logo = Image.open(E.LOGO_PATH).convert('RGB')
    a = np.asarray(logo, dtype=np.int16)
    ink = (a.min(axis=2) < 235) | (np.ptp(a, axis=2) > 25)
    ys, xs = np.nonzero(ink)
    logo = logo.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = height_px / logo.height                          # display px per logo px
    logo = logo.resize((round(logo.width * k), height_px), Image.LANCZOS)
    model = render(parts, (0, 0), k / mm_per_src_px, pad_mm=0.5, lit=False)
    model = model.crop(model.getbbox())
    gap, top, foot = 120, 40, 90
    W = 60 + logo.width + gap + model.width + 60
    H = top + max(logo.height, model.height) + foot
    sheet = Image.new('RGB', (W, H), (255, 255, 255))
    base = top + max(logo.height, model.height)          # line up the bottoms
    sheet.paste(logo, (60, base - logo.height))
    mx = 60 + logo.width + gap
    sheet.paste(model, (mx, base - model.height), model)
    d = ImageDraw.Draw(sheet)
    for cap, x0, w in (('Your logo', 60, logo.width), ('Earring model', mx, model.width)):
        tw = d.textlength(cap, font=font(34, bold=True))
        d.text((x0 + (w - tw) / 2, base + 28), cap, fill=(60, 60, 60), font=font(34, bold=True))
    sheet.save(os.path.join(OUT, '1_roaring_wildcat_vs_logo.png'), optimize=True)
    print('rendered 1_roaring_wildcat_vs_logo')


def main():
    os.makedirs(OUT, exist_ok=True)
    scale = 14.0                                  # px per mm
    fronts = []
    for folder, title, _ in E.DESIGNS:
        parts, single = load_design(folder)
        front = render(parts, (-8, 0), scale)
        tilt = render(parts, (-38, -26), scale)
        plain = render([(single, PLA)], (-38, -26), scale)
        fronts.append((title, front, parts))
        tiles = [shadowed(front), shadowed(tilt), shadowed(plain)]
        gap = 10
        W = sum(t.size[0] for t in tiles) + gap * 4
        H = max(t.size[1] for t in tiles) + 90
        sheet = Image.new('RGBA', (W, H), BG + (255,))
        x = gap
        d = ImageDraw.Draw(sheet)
        captions = ['Multi-color', 'Tilted (relief)', 'Single-color print']
        for t, cap in zip(tiles, captions):
            sheet.alpha_composite(t, (x, 70 + (H - 90 - t.size[1]) // 2))
            tw = d.textlength(cap, font=font(22))
            d.text((x + (t.size[0] - tw) / 2, H - 34), cap, fill=(90, 90, 90), font=font(22))
            x += t.size[0] + gap
        d.text((gap + 10, 18), title, fill=(30, 30, 30), font=font(36, bold=True))
        sheet.convert('RGB').save(os.path.join(OUT, f'{folder}.png'), optimize=True)
        print('rendered', folder)

    # line-up at true relative size, all hanging from the same height
    tiles = [(t, shadowed(f, offset=(8, 10), blur=10)) for t, f, _ in fronts]
    gap = 26
    W = sum(im.size[0] for _, im in tiles) + gap * (len(tiles) + 1)
    top = 120
    H = top + max(im.size[1] for _, im in tiles) + 110
    sheet = Image.new('RGBA', (W, H), BG + (255,))
    d = ImageDraw.Draw(sheet)
    d.text((gap, 26), 'Wildcat baseball earrings', fill=(30, 30, 30), font=font(44, bold=True))
    d.text((gap, 80), 'Shown at the same scale  ·  scale bar = 10 mm', fill=(110, 110, 110),
           font=font(24))
    x = gap
    for i, (t, im) in enumerate(tiles):
        sheet.alpha_composite(im, (x, top))
        cap = f'{i + 1}. {t}'
        tw = d.textlength(cap, font=font(26, bold=True))
        d.text((x + (im.size[0] - tw) / 2, top + im.size[1] + 8), cap, fill=(40, 40, 40),
               font=font(26, bold=True))
        x += im.size[0] + gap
    bar = int(10 * scale)
    d.rectangle([W - gap - bar, 92, W - gap, 100], fill=(60, 60, 60))
    sheet.convert('RGB').save(os.path.join(OUT, 'all_designs.png'), optimize=True)
    print('rendered all_designs')
    logo_comparison(fronts[0][2])


if __name__ == '__main__':
    main()
