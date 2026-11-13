#!/usr/bin/env python3
"""Remove the lilac / violet rim-light fringe from the cast soul cut-outs, locally (no FLORA spend).

Run from the repo root:
    python design/round-2/mascot/tools/defringe.py            # fix PNGs, rebuild WebPs, check, contact sheet
    python design/round-2/mascot/tools/defringe.py --no-webp  # only the PNGs
    python design/round-2/mascot/tools/defringe.py --webp-only

What it does to each design/round-2/mascot/cutout/soul-<id>.png and soul-<id>-noeyes.png
(the 12 cast souls in landing/tools/souls.mjs; the house ghost, props and the wave Lightkeeper
are not touched):
  1. Pulls the solid edge of the alpha in about 2 px at 2048, with a 2 px soft ramp. The fringe is
     mostly background that bled into the edge. Fur hairs outside the solid shape keep their alpha,
     so the alpha bounds stay put (the script stops if they would move by more than 2 px).
  2. Edge colour: within 90 px of the silhouette, pixels that are more violet than the felt
     deeper inside get their chroma pulled towards that inner felt colour (luminance kept, so the
     texture stays). Only where the inner reference is cream felt: a lilac ribbon, a violet swatch or
     the teal headphones have no cream reference, so they are left alone.
  3. Within 14 px of the edge, dark halo pixels (background plum mixed in) are lifted to 90% of the
     nearby felt luminance.
A fixed PNG carries a text chunk `defringe=v1`, so a second run skips it and never erodes twice.

WebPs: the landing designer's own tool (landing/tools/make-souls.mjs) is run unchanged on a copy of
the folders inside design/round-2/mascot/tools/.rebuild (deleted afterwards), so the crop box, sizes,
eye patching and Kerning recolour are exactly what that tool makes. Only the soul-*.webp files are
copied to landing/assets/img; landing/tools/images.json is never written. The script then compares
the rebuild's soulBox, eyes and anchors with the real images.json and prints any drift.

Needs: Pillow, numpy, scipy, node and Playwright (as make-souls.mjs does).
"""
import argparse, json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image, PngImagePlugin, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
MASCOT = os.path.dirname(HERE)
ROUND2 = os.path.dirname(MASCOT)
REPO = os.path.dirname(os.path.dirname(ROUND2))
CUTOUT = os.path.join(MASCOT, 'cutout')
LANDING = os.path.join(ROUND2, 'landing')
IMG = os.path.join(LANDING, 'assets', 'img')
TOOLS = os.path.join(LANDING, 'tools')
IDS = ['lightkeeper', 'bevel', 'funnel-keeper', 'quiet-ledger', 'easing', 'golden-hour',
       'root-cause', 'mise-en-place', 'kerning', 'low-end', 'green-thumb', 'grain']
MARK = 'v1'


# ---------------------------------------------------------------- colour helpers
def rgb2ycc(rgb):
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    Y = 0.299 * R + 0.587 * G + 0.114 * B
    return Y, (B - Y) * 0.564, (R - Y) * 0.713


def ycc2rgb(Y, Cb, Cr):
    R = Y + Cr / 0.713
    B = Y + Cb / 0.564
    G = (Y - 0.299 * R - 0.114 * B) / 0.587
    return np.stack([R, G, B], -1)


def nconv(val, mask, sigma):
    m = mask.astype(float)
    num = ndi.gaussian_filter(val * m, sigma)
    den = ndi.gaussian_filter(m, sigma)
    return num / np.maximum(den, 1e-6), den


# ---------------------------------------------------------------- the fix
def defringe(im, shrink=2.0, d_full=14, d_end=90, lift=0.9):
    """im: float array HxWx4 (0..255). Returns the fixed float array."""
    rgb = im[..., :3]
    a0 = im[..., 3] / 255
    b = a0 > 0.5
    # Pull the solid edge in by `shrink` px with a 2 px soft ramp. Fur hairs outside the solid shape
    # (alpha below 0.5) keep their alpha, so the alpha bounds do not move.
    dist_in = ndi.distance_transform_edt(b)
    ramp = np.clip((dist_in - (shrink - 1.0)) / 2.0, 0, 1)
    an = np.where(b, a0 * ramp, a0)
    d = ndi.distance_transform_edt(an > 0.5)
    Y, Cb, Cr = rgb2ycc(rgb)
    s = rgb[..., 2] - rgb[..., 1]

    deep = d >= 40
    rCb, den = nconv(Cb, deep, 18)
    rCr, _ = nconv(Cr, deep, 18)
    rS, _ = nconv(s, deep, 18)
    # the reference must exist close by and be cream/pink felt (ghost body, scarf, hats...):
    # a lilac ribbon or a violet swatch has Cb > 0, a thin prop has no deep pixels near it.
    ok = (den > 0.04) & (rCb < 2) & (rCr > 8)
    okf = np.clip(ndi.gaussian_filter(ok.astype(float), 3) * 1.6 - 0.2, 0, 1)

    vs = np.clip((s - rS - 2) / 12, 0, 1)
    wd = np.clip((d_end - d) / (d_end - d_full), 0, 1)
    w = wd * vs * okf * (an > 0.02)
    Cb2 = Cb + (rCb - Cb) * w
    Cr2 = Cr + (rCr - Cr) * w

    band = (d >= 14) & (d <= 44) & (an > 0.9) & (Cr < 152)
    rY1, wy1 = nconv(Y, band, 8)
    rY2, _ = nconv(Y, band, 30)
    kk = np.clip(wy1 / 0.02, 0, 1)
    rY = kk * rY1 + (1 - kk) * rY2
    wy = np.clip((14 - d) / 10, 0, 1) * (an > 0.02) * okf
    Y2 = Y + np.maximum(0, rY * lift - Y) * wy

    out = np.clip(ycc2rgb(Y2, Cb2, Cr2), 0, 255)
    return np.dstack([out, an * 255])


def alpha_bbox(arr, thr=8):
    ys, xs = np.nonzero(arr[..., 3] > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def fix_png(path):
    img = Image.open(path)
    if getattr(img, 'text', {}).get('defringe') == MARK:
        return 'skip (already fixed)', None
    arr = np.asarray(img.convert('RGBA')).astype(float)
    before = alpha_bbox(arr)
    shrink = 2.0
    out = defringe(arr, shrink=shrink)
    after = alpha_bbox(out)
    shift = max(abs(a - b) for a, b in zip(before, after))
    if shift > 2:
        raise SystemExit(f'{path}: alpha bounds would move by {shift}px (limit 2), nothing written')
    info = PngImagePlugin.PngInfo()
    info.add_text('defringe', MARK)
    Image.fromarray(out.round().astype('uint8'), 'RGBA').save(path, pnginfo=info, optimize=False)
    return f'fixed (shrink {shrink}px)', (before, after, shift)


# ---------------------------------------------------------------- WebP rebuild with the designer's tool
def rebuild_webps():
    sb = os.path.join(HERE, '.rebuild')
    shutil.rmtree(sb, ignore_errors=True)
    try:
        os.makedirs(os.path.join(sb, 'mascot', 'cutout'))
        os.makedirs(os.path.join(sb, 'landing', 'assets', 'img'))
        os.makedirs(os.path.join(sb, 'landing', 'tools'))
        for i in IDS:
            for suffix in ('', '-noeyes'):
                f = f'soul-{i}{suffix}.png'
                shutil.copy(os.path.join(CUTOUT, f), os.path.join(sb, 'mascot', 'cutout', f))
        for f in ('souls.mjs', 'make-souls.mjs'):
            shutil.copy(os.path.join(TOOLS, f), os.path.join(sb, 'landing', 'tools', f))
        shutil.copy(os.path.join(TOOLS, 'images.json'), os.path.join(sb, 'landing', 'tools', 'images.json'))
        r = subprocess.run(['node', os.path.join(sb, 'landing', 'tools', 'make-souls.mjs')], cwd=REPO,
                           capture_output=True, text=True)
        if r.returncode:
            print(r.stdout[-2000:], r.stderr[-2000:])
            raise SystemExit('make-souls.mjs failed')
        new = json.load(open(os.path.join(sb, 'landing', 'tools', 'images.json')))
        old = json.load(open(os.path.join(TOOLS, 'images.json')))
        report = compare_json(old, new)
        changed = 0
        for i in IDS:
            for suffix in ('', '-noeyes'):
                f = f'soul-{i}{suffix}.webp'
                src = os.path.join(sb, 'landing', 'assets', 'img', f)
                if os.path.exists(src):
                    shutil.copy(src, os.path.join(IMG, f))
                    changed += 1
        return changed, report
    finally:
        shutil.rmtree(sb, ignore_errors=True)


def compare_json(old, new):
    lines = []
    if old.get('soulBox') != new.get('soulBox'):
        lines.append(f"soulBox changed: {old.get('soulBox')} -> {new.get('soulBox')}")
    else:
        lines.append('soulBox identical')
    eye_w = 0.0
    anchor_w = 0.0
    for o, n in zip(old.get('souls', []), new.get('souls', [])):
        if o['size'] != n['size']:
            lines.append(f"{o['id']}: size {o['size']} -> {n['size']}")
        for eo, en in zip(o.get('eyes') or [], n.get('eyes') or []):
            for k in ('cx', 'cy', 'rx', 'ry'):
                eye_w = max(eye_w, abs(eo[k] - en[k]))
        ao, an = o.get('anchor'), n.get('anchor')
        if ao and an:
            d = max(abs(ao['x'] - an['x']), abs(ao['y'] - an['y']))
            if d > anchor_w:
                anchor_w, anchor_id = d, o['id']
    lines.append(f'largest eye difference (fraction of the crop): {eye_w:.4f}  (x560 = {eye_w * 560:.2f} px)')
    lines.append(f'largest thread anchor difference: {anchor_w:.4f}  (x529 = {anchor_w * 529:.2f} px)')
    return lines


# ---------------------------------------------------------------- contact sheet (night)
def git_show(ref, relpath):
    r = subprocess.run(['git', 'show', f'{ref}:{relpath}'], cwd=REPO, capture_output=True)
    if r.returncode:
        raise SystemExit(f'git show {ref}:{relpath} failed')
    import io
    return Image.open(io.BytesIO(r.stdout)).convert('RGBA')


def contact_sheet(ref, out, scale=0.62):
    night = (42, 27, 61)
    box = (228, 116, 1892, 1688)
    tw, th = round((box[2] - box[0]) * scale * 0.34), round((box[3] - box[1]) * scale * 0.34)
    cols = 3
    rows = (len(IDS) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 2 * tw + (cols + 1) * 10, rows * th + (rows + 1) * 10), (120, 120, 120))
    d = ImageDraw.Draw(sheet)
    for n, i in enumerate(IDS):
        rel = f'design/round-2/mascot/cutout/soul-{i}.png'
        pair = (git_show(ref, rel), Image.open(os.path.join(CUTOUT, f'soul-{i}.png')).convert('RGBA'))
        for k, im in enumerate(pair):
            bg = Image.new('RGBA', im.size, night + (255,))
            bg.alpha_composite(im)
            t = bg.convert('RGB').crop(box).resize((tw, th), Image.LANCZOS)
            x = 10 + (n % cols) * (2 * tw + 10) + k * tw
            y = 10 + (n // cols) * (th + 10)
            sheet.paste(t, (x, y))
            d.rectangle((x, y, x + 120, y + 14), fill=(0, 0, 0))
            d.text((x + 3, y + 1), ('before ' if k == 0 else 'after ') + i, fill=(255, 255, 255))
    sheet.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-webp', action='store_true')
    ap.add_argument('--webp-only', action='store_true')
    ap.add_argument('--sheet', default=os.path.join(MASCOT, 'defringe-check-cast.png'))
    ap.add_argument('--before-ref', default='2100bfe', help='git ref holding the un-fixed PNGs, for the contact sheet')
    ap.add_argument('--no-sheet', action='store_true')
    a = ap.parse_args()
    if not a.webp_only:
        for i in IDS:
            for suffix in ('', '-noeyes'):
                p = os.path.join(CUTOUT, f'soul-{i}{suffix}.png')
                res, info = fix_png(p)
                extra = ''
                if info:
                    b, af, sh = info
                    extra = f'  alpha bounds {b} -> {af} (max shift {sh}px)'
                print(f'{os.path.basename(p)}: {res}{extra}')
    if not a.no_webp:
        n, rep = rebuild_webps()
        print(f'{n} WebPs written to {IMG}')
        print('\n'.join(rep))
    if not a.no_sheet:
        contact_sheet(a.before_ref, a.sheet)
        print('sheet:', a.sheet)


if __name__ == '__main__':
    sys.exit(main())
