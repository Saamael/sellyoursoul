# Makes the ball's eyeless rest patch: the ghost in crystal ball b with its 2 painted eyes filled from
# the face's own felt. Run from the repo root:  python design/round-2/landing/tools/make-ball-rest.py
#
# Input:  assets/img/prop-crystal-ball.webp (640 x 800, the still; it keeps its painted eyes and stays
#         the reduced-motion and no-JS image).
# Steps: the dark bead of each eye (luminance under 100) found at its seed point; a first smooth face
#   without the eyes (OpenCV Navier-Stokes inpainting over the bead's ellipse grown 6 px); the real mask:
#   the pixels near each bead that differ from that face by more than 7 levels (bead, rim, highlight and
#   cast shadow), grown GROW px and feathered FEATHER px; the fill: a harmonic (membrane) fill from the
#   face around it, with the felt grain put back from a plain forehead patch (its high-pass detail, tiled).
#   Everything outside the feathered masks is the still, bit for bit.
# Output: assets/img/anim/crystal-ball/rest-noeyes.png, lossless, the patch over the eyes (PATCH box),
#         drawn by assets/js/anim.js over the still at rest; rest-eyes.png, the painted eyes cut out under
#         the same mask (the code eyes' sprite); tools/ball-rest.json (box and bead ellipses, for
#         make-anim.mjs); and, for review only, shots/ball-noeyes-1x.png,
#         shots/ball-noeyes-3x.png (still above, eyeless below) and shots/ball-noeyes-full.png.
# It prints the bead ellipses (moments of the dark blob), used for the code eyes in anim.json.
import json, os
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STILL = os.path.join(ROOT, 'assets', 'img', 'prop-crystal-ball.webp')
OUT = os.path.join(ROOT, 'assets', 'img', 'anim', 'crystal-ball', 'rest-noeyes.png')
EYES = os.path.join(ROOT, 'assets', 'img', 'anim', 'crystal-ball', 'rest-eyes.png')
SHOTS = os.path.join(ROOT, 'shots')
SEEDS = [(284, 268), (339, 270)]       # inside each painted eye, still px
GROW, FEATHER = 2, 4
PATCH = (262, 240, 104, 58)             # x, y, w, h: both eyes and their feathered edges
TEXTURE = (296, 230, 20)                # x, y, size: a plain patch of forehead felt between the eyes, the grain source

im = np.asarray(Image.open(STILL).convert('RGBA')).astype(np.float32)
rgb, alpha = im[..., :3], im[..., 3]
L = 0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2]
H, W = L.shape
dark = L < 100
lab, n = ndimage.label(dark)
yy, xx = np.mgrid[0:H, 0:W]
beads, mask = [], np.zeros((H, W), np.float32)
for (sx, sy) in SEEDS:
    i = lab[sy, sx]
    assert i, f'no dark bead at {sx},{sy}'
    b = lab == i
    ys, xs = np.where(b)
    # ellipse from second moments
    cx, cy = xs.mean(), ys.mean()
    cov = np.cov(np.stack([xs - cx, ys - cy]))
    ev, evec = np.linalg.eigh(cov)
    ry, rx = 2 * np.sqrt(ev[1]), 2 * np.sqrt(ev[0])          # major axis is vertical-ish
    ang = np.degrees(np.arctan2(evec[0, 1], evec[1, 1]))       # rotation of the major axis from vertical
    beads.append({'cx': cx, 'cy': cy, 'rx': rx, 'ry': ry, 'rot': -ang, 'px': int(b.sum())})
    # First guess: the bead's ellipse grown by 6 px (it covers the rim and the shadow under the bead).
    e = (((xx - cx) * np.cos(np.radians(ang)) - (yy - cy) * np.sin(np.radians(ang))) / (rx + 6)) ** 2 + \
        (((xx - cx) * np.sin(np.radians(ang)) + (yy - cy) * np.cos(np.radians(ang))) / (ry + 6)) ** 2 <= 1
    bead_e = e | ndimage.binary_dilation(b, iterations=6)
    beads[-1]['guess'] = bead_e
src = np.clip(rgb, 0, 255).astype(np.uint8)
blur = lambda a, s=2.2: cv2.GaussianBlur(a, (0, 0), s)
guess = np.zeros((H, W), bool)
for bd in beads: guess |= bd.pop('guess')
# A smooth face without the eyes, from the first guess; then the real mask: every pixel near a bead that
# differs from that face by more than 7 levels (the bead, its rim, its highlight and its cast shadow).
face0 = cv2.inpaint(src, guess.astype(np.uint8), 8, cv2.INPAINT_NS).astype(np.float32)
diff = np.abs(blur(rgb, 0.8) - blur(face0, 0.8)).max(-1)
core = ndimage.binary_dilation(dark & guess, iterations=1)
reach = ndimage.binary_propagation(core, mask=(diff > 7) & guess)
# The blush under each eye stays: pink felt (red well above green) below the beads is never filled.
pink = (rgb[..., 0] - rgb[..., 1] > 30) & (L > 150) & (yy > max(b['cy'] + b['ry'] for b in beads) + 1)
protect = ndimage.binary_dilation(pink, iterations=1)
reach &= ~protect
d = ndimage.distance_transform_edt(~reach)
mask = np.clip((GROW + FEATHER - d) / FEATHER, 0, 1)
mask[protect] = 0
hard = (mask > 0).astype(np.uint8)

# Smooth fill from the edge, over the hard mask grown 1 px.
# A harmonic (membrane) fill: each hole pixel the mean of its 4 neighbours, the face around it fixed.
# Smooth, and with no streaks; it starts from the inpainting, so it converges fast.
hole = cv2.dilate(hard, np.ones((3, 3), np.uint8)).astype(bool)
fill = cv2.inpaint(src, hole.astype(np.uint8), 8, cv2.INPAINT_TELEA).astype(np.float32)
base = blur(rgb, 1.0)                                    # the fixed edge, without the grain
fill[~hole] = base[~hole]
for _ in range(3000):
    avg = (np.roll(fill, 1, 0) + np.roll(fill, -1, 0) + np.roll(fill, 1, 1) + np.roll(fill, -1, 1)) / 4
    fill[hole] = avg[hole]
# Felt grain: the high-pass of a plain patch of the forehead, mirrored into a tile, laid over the fill.
detail = rgb - blur(rgb)
tx, ty, tw = TEXTURE                   # felt grain: a plain forehead patch, tiled (not mirrored)
tile = detail[ty:ty + tw, tx:tx + tw]
grain = np.tile(tile, (H // tw + 1, W // tw + 1, 1))[:H, :W]
filled = fill + grain
out = rgb * (1 - mask[..., None]) + filled * mask[..., None]
res = np.dstack([np.clip(np.round(out), 0, 255), alpha]).astype(np.uint8)
res[mask == 0] = im[mask == 0].astype(np.uint8)        # outside the masks: the still, bit for bit

if os.environ.get('BALL_DEBUG'):
    dbg = np.dstack([mask * 255, reach * 255, guess * 120]).astype(np.uint8)[230:310, 255:375]
    Image.fromarray(dbg).resize((120 * 4, 80 * 4), Image.NEAREST).save(os.environ['BALL_DEBUG'])
px, py, pw, ph = PATCH
os.makedirs(os.path.dirname(OUT), exist_ok=True)
Image.fromarray(res[py:py + ph, px:px + pw]).save(OUT, optimize=True)
# The painted eyes as a sprite: the still's own pixels under the feathered mask. Drawn over the eyeless
# patch at gaze 0 it gives back the still (the hand-over); the player moves and squashes it for gaze and blink.
print('alpha under the eyes', alpha[mask > 0].min(), np.percentile(alpha[mask > 0], 5))
assert alpha[mask > 0].min() >= 250, 'the eyes sit under part-transparent pixels'
# Its colour is un-blended against the patch, so that the sprite drawn over the patch gives back the
# still exactly (to rounding) in the feathered ring too: C = (still - (1 - a) * patch) / a, a = its alpha.
a8 = np.round(mask * 255)
a = a8 / 255
p = res[..., :3].astype(np.float32)
with np.errstate(divide='ignore', invalid='ignore'):
    col = np.where(a[..., None] > 0, (rgb - (1 - a[..., None]) * p) / np.maximum(a[..., None], 1e-6), rgb)
print('un-blend clipped px', int(((col < -0.5) | (col > 255.5)).any(-1).sum()))
sprite = np.dstack([np.clip(np.round(col), 0, 255), a8]).astype(np.uint8)[py:py + ph, px:px + pw]
Image.fromarray(sprite).save(EYES, optimize=True)
mid = (beads[0]['cx'] + beads[1]['cx']) / 2
json.dump({
    'note': 'Made by tools/make-ball-rest.py; read by tools/make-anim.mjs into anim.json "live".',
    'patch': 'rest-noeyes.png', 'sprite': 'rest-eyes.png', 'box': {'x': px, 'y': py, 'w': pw, 'h': ph}, 'split': round(mid - px),
    'eyes': [{'cx': round(b['cx'] / W, 5), 'cy': round(b['cy'] / H, 5), 'rx': round(b['rx'] / W, 5), 'ry': round(b['ry'] / H, 5), 'rot': round(b['rot'], 2)} for b in beads],
}, open(os.path.join(HERE, 'ball-rest.json'), 'w'), indent=1)
assert mask[:py].max() == 0 and mask[py + ph:].max() == 0 and mask[:, :px].max() == 0 and mask[:, px + pw:].max() == 0, 'mask outside the patch'

def on_cream(a):
    bg = Image.new('RGBA', (a.shape[1], a.shape[0]), (251, 241, 225, 255))
    bg.alpha_composite(Image.fromarray(a.astype(np.uint8)))
    return bg.convert('RGB')
still_c, rest_c = on_cream(im), on_cream(res)
rest_c.save(os.path.join(SHOTS, 'ball-noeyes-full.png'))
box = (px - 20, py - 20, px + pw + 20, py + ph + 30)
for k, name in ((1, 'ball-noeyes-1x.png'), (3, 'ball-noeyes-3x.png')):
    a, b = still_c.crop(box), rest_c.crop(box)
    w, h = a.size
    sheet = Image.new('RGB', (w * k, h * k * 2 + 6), (251, 241, 225))
    sheet.paste(a.resize((w * k, h * k), Image.NEAREST), (0, 0))
    sheet.paste(b.resize((w * k, h * k), Image.NEAREST), (0, h * k + 6))
    sheet.save(os.path.join(SHOTS, name))
print(json.dumps({'beads': [{k: round(v, 2) if isinstance(v, float) else v for k, v in b.items()} for b in beads],
                  'patch': PATCH, 'maskPx': int(hard.sum()), 'patchBytes': os.path.getsize(OUT)}))
