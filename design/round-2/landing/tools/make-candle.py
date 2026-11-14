#!/usr/bin/env python3
"""Makes the web copies of the summoning candle (task 1.20). Run from the repo root:

    python3 design/round-2/landing/tools/make-candle.py

Reads design/round-2/mascot/cutout/prop-buyer-candle-*.png and writes assets/img/prop-buyer-candle-*.webp.

- full, half and empty share ONE crop box (the union of their alpha bounds plus a 1.5% margin), so a
  cross-fade between states never shifts the layout and the edition-tag anchor sits at the same spot.
- the -sm versions keep their shared 256 px frame as it is.
- the ghost hero is cropped to its own alpha bounds.
- saturated violet is pulled toward plum with the same rule as tools/plum.js (make-props.mjs), so no
  render sits near Kiro's violet. Pillow and NumPy stand in for the Playwright canvas used there.

Prints sizes, kB, the shared crop and the tag anchor per render, for ANIMATION-LOG.md and images.json.
"""
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CUTOUT = os.path.normpath(os.path.join(HERE, '../../mascot/cutout'))
OUT = os.path.normpath(os.path.join(HERE, '../assets/img'))
Q = 82
STATE_WIDTH = 640
HERO_WIDTH = 720
ANCHOR = (0.75, 0.67)  # edition-tag anchor in the 2048 px frame (tasks.md 1.20)


def rgb_to_hsl(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = np.max(a[..., :3], axis=-1), np.min(a[..., :3], axis=-1)
    l = (mx + mn) / 2
    d = mx - mn
    s = np.where(d == 0, 0, np.where(l > 0.5, d / np.maximum(2 - mx - mn, 1e-9), d / np.maximum(mx + mn, 1e-9)))
    dd = np.maximum(d, 1e-9)
    h = np.where(mx == r, (g - b) / dd + np.where(g < b, 6, 0), np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4))
    h = np.where(d == 0, 0, h * 60)
    return h, s, l


def hsl_to_rgb(h, s, l):
    c = (1 - np.abs(2 * l - 1)) * s
    hp = h / 60
    x = c * (1 - np.abs((hp % 2) - 1))
    m = l - c / 2
    z = np.zeros_like(h)
    conds = [hp < 1, hp < 2, hp < 3, hp < 4, hp < 5]
    r = np.select(conds, [c, x, z, z, x], c)
    g = np.select(conds, [x, c, c, x, z], z)
    b = np.select(conds, [z, z, x, c, c], x)
    return np.stack([r + m, g + m, b + m], axis=-1)


def plum(img):
    """Port of window.plum in tools/plum.js. Returns (image, pixels changed)."""
    a = np.asarray(img).astype(np.float64)
    rgb = a[..., :3] / 255
    alpha = a[..., 3]
    h, s, l = rgb_to_hsl(rgb)
    mask = (alpha >= 16) & (h > 250) & (h < 312) & (s > 0.16)
    w = np.minimum(1, np.minimum((h - 250) / 12, (312 - h) / 12)) * np.minimum(1, (s - 0.16) / 0.1)
    w = np.where(mask, np.clip(w, 0, 1), 0)
    target = hsl_to_rgb(h + (322 - h) * 0.85, np.minimum(s, 0.2 + (s - 0.2) * 0.45), l * 0.96)
    out = rgb + (target - rgb) * w[..., None]
    a[..., :3] = np.clip(out * 255, 0, 255)
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA'), int(mask.sum())


def bbox(img, thr=24):
    al = np.asarray(img)[..., 3]
    ys, xs = np.where(al > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def save(img, name):
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=Q, method=6)
    return path, round(os.path.getsize(path) / 1024)


def main():
    results = []
    states = ['full', 'half', 'empty']
    src = {s: Image.open(os.path.join(CUTOUT, f'prop-buyer-candle-{s}.png')).convert('RGBA') for s in states}
    W, H = src['full'].size
    boxes = [bbox(im) for im in src.values()]
    m = round(0.015 * W)
    box = (max(0, min(b[0] for b in boxes) - m), max(0, min(b[1] for b in boxes) - m),
           min(W, max(b[2] for b in boxes) + m), min(H, max(b[3] for b in boxes) + m))
    bw, bh = box[2] - box[0], box[3] - box[1]
    size = (STATE_WIDTH, round(bh * STATE_WIDTH / bw))
    ax = round((ANCHOR[0] * W - box[0]) / bw, 4)
    ay = round((ANCHOR[1] * H - box[1]) / bh, 4)
    for s in states:
        im, changed = plum(src[s].crop(box))
        im = im.resize(size, Image.LANCZOS)
        _, kb = save(im, f'prop-buyer-candle-{s}')
        results.append({'id': f'buyer-candle-{s}', 'size': f'{size[0]}x{size[1]}', 'kb': kb,
                        'crop': [round(box[0] / W, 4), round(box[1] / H, 4), round(bw / W, 4), round(bh / H, 4)],
                        'tagAnchor': [ax, ay], 'violetChanged': changed})
        sm = Image.open(os.path.join(CUTOUT, f'prop-buyer-candle-{s}-sm.png')).convert('RGBA')
        sm, changed = plum(sm)
        _, kb = save(sm, f'prop-buyer-candle-{s}-sm')
        results.append({'id': f'buyer-candle-{s}-sm', 'size': f'{sm.size[0]}x{sm.size[1]}', 'kb': kb,
                        'crop': [0, 0, 1, 1], 'violetChanged': changed})
    hero = Image.open(os.path.join(CUTOUT, 'prop-buyer-candle-ghost-hero.png')).convert('RGBA')
    b = bbox(hero)
    hbox = (max(0, b[0] - m), max(0, b[1] - m), min(W, b[2] + m), min(H, b[3] + m))
    hw, hh = hbox[2] - hbox[0], hbox[3] - hbox[1]
    im, changed = plum(hero.crop(hbox))
    hsize = (HERO_WIDTH, round(hh * HERO_WIDTH / hw))
    im = im.resize(hsize, Image.LANCZOS)
    _, kb = save(im, 'prop-buyer-candle-ghost-hero')
    results.append({'id': 'buyer-candle-ghost-hero', 'size': f'{hsize[0]}x{hsize[1]}', 'kb': kb,
                    'crop': [round(hbox[0] / W, 4), round(hbox[1] / H, 4), round(hw / W, 4), round(hh / H, 4)],
                    'violetChanged': changed})
    print(json.dumps(results, indent=1))


if __name__ == '__main__':
    main()
