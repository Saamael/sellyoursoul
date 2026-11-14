# Makes the layers of the ball's felt-puppet rig (assets/js/anim.js plays it at rest, after the rise).
# Run from the repo root, after make-anim.mjs crystal-ball and make-ball-rest.py:
#   python design/round-2/landing/tools/make-ball-rig.py
#
# Layers, all in one box R (clip px of the 640 x 800 still):
#   rig-bg.webp     the clouds behind the ghost: clip frame 8 (before the ghost appears, registered to the
#                   plate by make-anim.mjs), only inside the ghost's core, with a smooth colour correction
#                   (a membrane fill of still minus frame 8 from the core's edge), so it meets the still
#                   around it with no seam. Alpha 0 outside the core.
#   rig-core.png    the core: the ghost's silhouette grown 3 px (binary). The background shows only here.
#   rig-matte.png   the ghost sprite's matte: the core, a 2 px feather outside it, and the hidden lower body.
#   rig-ext.webp    the hidden lower body: below the ghost's cut edge, each column of the body carried down
#                   EXT px (the colour of the body just above the edge, smoothed, with the felt's grain from
#                   the forehead), behind the front clouds. When the ghost rises it comes out of the clouds.
#   rig-front.png   the front clouds' matte: the clouds in front of the ghost's lower body, feathered 1.5 px
#                   into the ghost. The player redraws the still's own pixels through it, over the ghost.
# The sprite itself is made in the browser from the still (already loaded), the eyeless face patch
# (rest-noeyes.png) and rig-ext.webp, cut by rig-matte.png, so at rest the rig draws the still exactly.
# The silhouette: the still against frame 8 (where they differ), inside a hand-traced outline; the cut edge
# is traced by hand on a contrast-stretched 6x crop (the front clouds and the body are both cream felt).
# Writes tools/ball-rig.json (box, pivot, contact points of the cut edge, the motion cap) and, for review,
# shots/ball-rig-layers.png.
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
A = os.path.join(ROOT, 'assets', 'img', 'anim', 'crystal-ball')
EXT, GROW, FEATHER, FFEATHER = 24, 3, 2.0, 1.5
# The ghost's outline (a little outside its edge) and the top of the front clouds, clip px.
OUTLINE = [(221, 296), (226, 287), (240, 284), (252, 287), (259, 292), (260, 262), (263, 245), (268, 232), (275, 218), (285, 206), (300, 198), (320, 195), (340, 196), (358, 201), (375, 208), (388, 220), (396, 235), (401, 255), (403, 280), (405, 305), (406, 322)]
CUT = [(470, 312), (440, 318), (415, 323), (405, 325), (393, 326), (382, 330), (372, 338), (360, 350), (343, 357), (325, 368), (310, 383), (305, 397), (298, 383), (295, 368), (288, 360), (275, 353), (262, 340), (259, 326), (250, 323), (205, 323)]
DOME = (320, 320, 250)          # the inside of the glass: everything the rig draws is clipped to it

man = json.load(open(os.path.join(A, 'anim.json')))
b = man['box']
T = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'img', 'prop-crystal-ball.webp')).convert('RGBA')).astype(np.float32) / 255
H, W = T.shape[:2]
M = np.zeros((H, W), np.float32)
M[b['y']:b['y'] + b['h'], b['x']:b['x'] + b['w']] = np.asarray(Image.open(os.path.join(A, 'mask.png')).convert('RGBA'))[..., 3] / 255
O = np.zeros_like(T)
O[b['y']:b['y'] + b['h'], b['x']:b['x'] + b['w']] = np.asarray(Image.open(os.path.join(A, man['files']['8'])).convert('RGBA')).astype(np.float32) / 255
Tp, Ta = T[..., :3] * T[..., 3:], T[..., 3]
f8p = Tp * (1 - M[..., None]) + O[..., :3] * O[..., 3:]          # frame 8 as the player draws it
f8a = Ta * (1 - M) + O[..., 3]

def poly(pts):
    im = Image.new('L', (W, H), 0); ImageDraw.Draw(im).polygon(pts, fill=1); return np.asarray(im).astype(bool)
front = poly(CUT + [(205, 440), (470, 440)])
outline = poly(OUTLINE + CUT[3:-2] + [(250, 320), (235, 321), (224, 316), (220, 306)]) & ~front
Db = ndimage.gaussian_filter(np.abs(Tp - f8p).sum(-1) * 255, 1.2)
outer = ndimage.binary_dilation(outline, iterations=2) & ~front
inner = ndimage.binary_erosion(outline, iterations=3)
sil = ndimage.binary_fill_holes((Db > 45) & outer | inner) & ~front
sil = ndimage.binary_closing(ndimage.binary_opening(sil, iterations=1), iterations=2) & ~front
yy, xx = np.mgrid[0:H, 0:W]
# Close the hairline between the silhouette and the cut edge: within the outline, a column of the body
# runs down to the front cloud.
for x in range(W):
    ys = np.where(sil[:, x])[0]
    if not len(ys): continue
    yb = ys.max()
    below = np.where(front[yb + 1:yb + 6, x])[0]
    if len(below): sil[yb + 1:yb + 1 + below[0], x] = True

# The hidden lower body: per column, EXT px below the lowest silhouette pixel that sits on a front cloud.
ext = np.zeros((H, W), bool)
extc = np.zeros((H, W, 3), np.float32)
body = Tp / np.maximum(Ta[..., None], 1e-6)
edge_rows = {}
for x in range(W):
    ys = np.where(sil[:, x])[0]
    if not len(ys): continue
    yb = ys.max()
    if yb + 1 >= H or not front[yb + 1, x]: continue
    edge_rows[x] = int(yb)
    top = max(ys.min(), yb - 3)
    col = body[top:yb + 1, x].mean(0)
    for k in range(1, EXT + 1):
        y = yb + k
        if y >= H or not front[y, x]: break
        ext[y, x] = True; extc[y, x] = col
# Smooth the columns sideways (no streaks), then the felt grain from a plain patch of forehead.
wgt = ndimage.gaussian_filter(ext.astype(np.float32), (0.6, 2.5))
for c in range(3): extc[..., c] = ndimage.gaussian_filter(extc[..., c], (0.6, 2.5)) / np.maximum(wgt, 1e-6)
detail = body - np.stack([ndimage.gaussian_filter(body[..., c], 2.2) for c in range(3)], -1)
tile = detail[226:246, 296:316]
grain = np.tile(tile, (H // 20 + 1, W // 20 + 1, 1))[:H, :W]
extc = np.clip(extc + grain, 0, 1)

core = ndimage.binary_dilation(sil, iterations=GROW) & ~front
d_out = ndimage.distance_transform_edt(~core)
G = np.clip(1 - (d_out - 0) / FEATHER, 0, 1)
G[core] = 1
G[front & ~ext] = np.minimum(G[front & ~ext], 1)       # the feather may fall on front clouds: they cover it
G[ext] = 1
d_f = ndimage.distance_transform_edt(~front)
Fm = np.clip(1 - d_f / FFEATHER, 0, 1); Fm[front] = 1

# Background in the core: frame 8, corrected so it meets the still at the core's edge.
ring = ndimage.binary_dilation(core, iterations=1) & ~core
diff = np.concatenate([Tp - f8p, (Ta - f8a)[..., None]], -1)
ys, xs = np.where(ndimage.binary_dilation(core, iterations=3))
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
Cc = np.zeros((y1 - y0, x1 - x0, 4), np.float32)
hole = core[y0:y1, x0:x1]
fixed = ring[y0:y1, x0:x1]
Cc[fixed] = diff[y0:y1, x0:x1][fixed]
for _ in range(2500):
    avg = (np.roll(Cc, 1, 0) + np.roll(Cc, -1, 0) + np.roll(Cc, 1, 1) + np.roll(Cc, -1, 1)) / 4
    Cc[hole] = avg[hole]
Bp = f8p.copy(); Ba = f8a.copy()
Bp[y0:y1, x0:x1][hole] += Cc[..., :3][hole]; Ba[y0:y1, x0:x1][hole] += Cc[..., 3][hole]
Ba = np.clip(Ba, 0, 1); Bp = np.clip(Bp, 0, Ba[..., None])

# The box: everything that can change, plus the eye box.
L = json.load(open(os.path.join(HERE, 'ball-rest.json')))
eb = L['box']
any_ = (G > 0) | ext
ry, rx = np.where(any_)
rx0, ry0 = min(rx.min(), eb['x']) - 1, min(ry.min(), eb['y']) - 1
rx1, ry1 = max(rx.max(), eb['x'] + eb['w']) + 2, max(ry.max(), eb['y'] + eb['h']) + 2
Rb = {'x': int(rx0), 'y': int(ry0), 'w': int(rx1 - rx0), 'h': int(ry1 - ry0)}
inb = np.zeros((H, W), bool); inb[b['y']:b['y'] + b['h'], b['x']:b['x'] + b['w']] = True
inR = np.zeros((H, W), bool); inR[ry0:ry1, rx0:rx1] = True
bad = inR & ~inb & (Fm < 1)
assert not bad.any(), f'{bad.sum()} px of the rig box lie outside the clip box and are not front cloud'
assert (np.hypot(xx - DOME[0], yy - DOME[1]) < DOME[2] - 30)[any_].all(), 'the ghost reaches the glass'

# Contact points: silhouette pixels on a front cloud, away from the ends of the cut edge (where a sideways
# move rightly shows the clouds behind the ghost's side).
xsE = sorted(edge_rows)
lo, hi = xsE[0] + 9, xsE[-1] - 9
contact = [[x, edge_rows[x]] for x in xsE if lo <= x <= hi][::3]
pivot = [float(np.mean([p[0] for p in contact])), float(max(p[1] for p in contact) - 10)]

def crop(a): return a[ry0:ry1, rx0:rx1]
def save_alpha(a, name):
    im = np.zeros(a.shape + (4,), np.uint8); im[..., 3] = np.round(np.clip(a, 0, 1) * 255)
    Image.fromarray(im).save(os.path.join(A, name), optimize=True)
bgc = np.zeros((ry1 - ry0, rx1 - rx0, 4), np.float32)
cm = crop(core)
bgc[..., :3] = crop(Bp / np.maximum(Ba[..., None], 1e-6)); bgc[..., 3] = crop(Ba)
bgc[~cm] = 0
Image.fromarray(np.round(bgc * 255).astype(np.uint8)).save(os.path.join(A, 'rig-bg.webp'), quality=82, method=6)
save_alpha(crop(core.astype(np.float32)), 'rig-core.png')
save_alpha(crop(G), 'rig-matte.png')
save_alpha(crop(Fm), 'rig-front.png')
ec = np.zeros((ry1 - ry0, rx1 - rx0, 4), np.float32); ec[..., :3] = crop(extc); ec[..., 3] = crop(ext.astype(np.float32))
Image.fromarray(np.round(ec * 255).astype(np.uint8)).save(os.path.join(A, 'rig-ext.webp'), quality=85, method=6)
files = ['rig-bg.webp', 'rig-core.png', 'rig-matte.png', 'rig-front.png', 'rig-ext.webp']
out = {
    'note': 'Made by tools/make-ball-rig.py; read by tools/make-anim.mjs into anim.json "rig".',
    'box': Rb, 'bg': files[0], 'core': files[1], 'matte': files[2], 'front': files[3], 'ext': files[4],
    'pivot': [round(pivot[0], 1), round(pivot[1], 1)], 'dome': DOME, 'ext_px': EXT, 'cap_px': EXT - 3,
    'contact': contact,
}
json.dump(out, open(os.path.join(HERE, 'ball-rig.json'), 'w'), indent=1)

# Review sheet: the still, the background alone, the sprite alone (on magenta), the front clouds.
cream = np.array([251, 241, 225], np.float32) / 255
def on(p, a, bgcol=cream): return np.clip((p + bgcol * (1 - a[..., None])) * 255, 0, 255).astype(np.uint8)
spr_p = Tp * G[..., None]; spr_a = Ta * G
spr_p[ext] = extc[ext]; spr_a[ext] = 1
B_full_p = np.where(core[..., None], Bp, Tp); B_full_a = np.where(core, Ba, Ta)
panels = [on(Tp, Ta), on(B_full_p, B_full_a), on(spr_p, spr_a, np.array([1, 0, 1], np.float32)), on(Tp * Fm[..., None], Ta * Fm, np.array([1, 0, 1], np.float32))]
K = 2
ims = [Image.fromarray(crop(p)).resize((Rb['w'] * K, Rb['h'] * K), Image.NEAREST) for p in panels]
sheet = Image.new('RGB', (Rb['w'] * K * 4 + 30, Rb['h'] * K + 24), (251, 241, 225))
dr = ImageDraw.Draw(sheet)
for i, (im, t) in enumerate(zip(ims, ['the still', 'background: frame 8 in the core', 'ghost sprite (hidden body below)', 'front clouds'])):
    sheet.paste(im, (i * (Rb['w'] * K + 10), 22)); dr.text((i * (Rb['w'] * K + 10) + 4, 5), t, fill=(42, 27, 61))
sheet.save(os.path.join(ROOT, 'shots', 'ball-rig-layers.png'))
print(json.dumps({'box': Rb, 'pivot': out['pivot'], 'contact': len(contact), 'silPx': int(sil.sum()), 'extPx': int(ext.sum()),
                  'bytes': {f: os.path.getsize(os.path.join(A, f)) for f in files}}))
