"""Prepare the FLORA stills for the films (writes into promo/studio/public/gen/ and updates cut/manifest.json).

- plain-ghost / plain-ghost-shrug: trimmed with one shared box (so poses swap without a jump),
  eyes taken from the house ghost (the plain ghost is a registered edit of it).
- props: the prop sheet split into 4 cut-outs by alpha islands.
- blank page: trimmed cut-out.
- relit plates: the "wrong" plate registered to the "dusk" plate (phase correlation on edges),
  both resized to 2x output, plus masks: sky, rest (house and garden), and one mask per window,
  with each window marked lit or dark in the dusk plate.
- curtains: resized plates.
Run: python promo/tools/prep_gen.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "promo" / "gen" / "raw"
PUB = ROOT / "promo" / "studio" / "public"
GEN = PUB / "gen"
CUT = PUB / "cut"
GEN.mkdir(parents=True, exist_ok=True)


def rgba(p: Path) -> np.ndarray:
    return np.array(Image.open(p).convert("RGBA"))


def box_of(a: np.ndarray, thr=8):
    ys, xs = np.where(a > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def save_png(a: np.ndarray, path: Path, max_side=2048):
    im = Image.fromarray(a, "RGBA" if a.shape[2] == 4 else "RGB")
    s = min(1.0, max_side / max(im.size))
    if s < 1:
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(path, compress_level=3)
    return im.size


def main():
    manifest = json.loads((CUT / "manifest.json").read_text(encoding="utf-8"))

    # ---------- plain ghost poses ----------
    hg = manifest["house-ghost"]
    x0h, y0h, x1h, y1h = hg["srcBox"]
    cw, ch = x1h - x0h, y1h - y0h
    eyes4096 = [{"cx": x0h + e["cx"] * cw, "cy": y0h + e["cy"] * ch, "rx": e["rx"] * cw, "ry": e["ry"] * ch, "rot": e["rot"]} for e in hg["eyes"]]
    poses = {"plain-ghost": RAW / "cut-plain-ghost.png", "plain-ghost-shrug": RAW / "cut-plain-ghost-shrug.png"}
    arrs = {k: rgba(v) for k, v in poses.items()}
    boxes = [box_of(a[..., 3]) for a in arrs.values()]
    W = arrs["plain-ghost"].shape[1]
    pad = int(W * 0.02)
    bx0 = max(0, min(b[0] for b in boxes) - pad)
    by0 = max(0, min(b[1] for b in boxes) - pad)
    bx1 = min(W, max(b[2] for b in boxes) + pad)
    by1 = min(W, max(b[3] for b in boxes) + pad)
    bw, bh = bx1 - bx0, by1 - by0
    eyes = [{"cx": round((e["cx"] - bx0) / bw, 5), "cy": round((e["cy"] - by0) / bh, 5), "rx": round(e["rx"] / bw, 5),
             "ry": round(e["ry"] / bh, 5), "rot": e["rot"]} for e in eyes4096]
    for k, a in arrs.items():
        size = save_png(a[by0:by1, bx0:bx1], CUT / f"{k}-noeyes.png")
        # the eyed file is the same image: eyes are always drawn in code for these
        save_png(a[by0:by1, bx0:bx1], CUT / f"{k}.png")
        manifest[k] = {"file": f"cut/{k}.png", "noeyes": f"cut/{k}-noeyes.png", "w": size[0], "h": size[1],
                       "srcBox": [bx0, by0, bx1, by1], "srcSize": [W, W], "eyes": eyes}
        print(k, size)

    # ---------- props from the sheet ----------
    sheet = rgba(RAW / "cut-prop-sheet.png")
    a = (sheet[..., 3] > 40).astype(np.uint8)
    a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(a, 8)
    comps = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > 20000]
    names = {}
    for i in comps:
        cx, cy = cent[i]
        q = ("t" if cy < sheet.shape[0] / 2 else "b") + ("l" if cx < sheet.shape[1] / 2 else "r")
        names[q] = names.get(q, []) + [i]
    label = {"tl": "prop-seam-ripper", "tr": "prop-needle", "bl": "prop-scissors", "br": "prop-hook"}
    for q, ids in names.items():
        m = np.isin(lab, ids)
        m = cv2.dilate(m.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        piece = sheet.copy()
        piece[..., 3] = np.where(m, piece[..., 3], 0)
        x0, y0, x1, y1 = box_of(piece[..., 3])
        p = 24
        x0, y0, x1, y1 = max(0, x0 - p), max(0, y0 - p), min(sheet.shape[1], x1 + p), min(sheet.shape[0], y1 + p)
        size = save_png(piece[y0:y1, x0:x1], CUT / f"{label[q]}.png", 1600)
        manifest[label[q]] = {"file": f"cut/{label[q]}.png", "w": size[0], "h": size[1]}
        print(label[q], size)

    # ---------- blank page ----------
    page = rgba(RAW / "cut-blank-page.png")
    x0, y0, x1, y1 = box_of(page[..., 3])
    size = save_png(page[max(0, y0 - 20):y1 + 20, max(0, x0 - 20):x1 + 20], CUT / "prop-blank-page.png")
    manifest["prop-blank-page"] = {"file": "cut/prop-blank-page.png", "w": size[0], "h": size[1]}
    print("prop-blank-page", size)

    (CUT / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")

    # ---------- relit plates ----------
    relit = {}
    for fmt, dusk_f, wrong_f, out_w in (("v", "A2-relit-dusk-v.png", "B2-relit-wrong-v.png", 2160), ("h", "A3-relit-dusk-h.png", "B3-relit-wrong-h.png", 3840)):
        D = np.array(Image.open(RAW / dusk_f).convert("RGB")).astype(np.float32)
        Wr = np.array(Image.open(RAW / wrong_f).convert("RGB")).astype(np.float32)
        def edges(img):
            g = cv2.GaussianBlur(img.mean(-1), (0, 0), 2)
            return np.sqrt(cv2.Sobel(g, cv2.CV_32F, 1, 0) ** 2 + cv2.Sobel(g, cv2.CV_32F, 0, 1) ** 2)
        (dx, dy), resp = cv2.phaseCorrelate(edges(D), edges(Wr))
        M = np.float32([[1, 0, -dx], [0, 1, -dy]])
        Wa = cv2.warpAffine(Wr, M, (Wr.shape[1], Wr.shape[0]), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
        print(fmt, "registered shift", round(dx, 2), round(dy, 2), "response", round(resp, 3))
        H, Wd = D.shape[:2]
        s = out_w / Wd
        size = (out_w, round(H * s))
        Dr = cv2.resize(D, size, interpolation=cv2.INTER_AREA)
        Wrr = cv2.resize(Wa, size, interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(GEN / f"relit-{fmt}-dusk.jpg"), cv2.cvtColor(np.clip(Dr, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 95])
        cv2.imwrite(str(GEN / f"relit-{fmt}-wrong.jpg"), cv2.cvtColor(np.clip(Wrr, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 95])
        # masks at output size
        Lw = Wrr.mean(-1)
        hsvD = cv2.cvtColor(np.clip(Dr, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
        # sky: near-black in the wrong plate AND sky-coloured in the dusk plate (blue, or the warm
        # horizon glow), connected to the top edge; then grown into the horizon band behind the garden
        hue, sat, val = hsvD[..., 0].astype(int), hsvD[..., 1].astype(int), hsvD[..., 2].astype(int)
        skyish = ((hue >= 95) & (hue <= 128)) | ((hue <= 28) & (val > 120) & (sat > 60))
        cand = ((Lw < 18) & skyish).astype(np.uint8)
        cand = cv2.morphologyEx(cand, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        n, lab, stats, _ = cv2.connectedComponentsWithStats(cand, 8)
        top_ids = [i for i in range(1, n) if stats[i, cv2.CC_STAT_TOP] <= 2 and stats[i, cv2.CC_STAT_AREA] > 1000]
        sky0 = np.isin(lab, top_ids)
        sky0 = cv2.morphologyEx(sky0.astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)) > 128
        green = (hue >= 35) & (hue <= 95)
        cand2 = ((Lw < 20) & ~green).astype(np.uint8)
        cand2 = cv2.morphologyEx(cand2, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        n, lab, stats, _ = cv2.connectedComponentsWithStats(cand2, 8)
        seed = [i for i in np.unique(lab[sky0 & (cand2 > 0)]) if i > 0]
        housewarm = (hue <= 25) & (sat > 110) & (val < 150)
        sky = ((sky0 | np.isin(lab, seed)) & ~housewarm).astype(np.uint8) * 255
        sky = cv2.morphologyEx(sky, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        sky = cv2.GaussianBlur(sky, (0, 0), 1.5)
        # windows: cold bright blue in the wrong plate, roughly rectangular (path stones are not)
        R, G, B = Wrr[..., 0], Wrr[..., 1], Wrr[..., 2]
        win = ((B > R + 18) & (Wrr.mean(-1) > 150)).astype(np.uint8)
        win = cv2.morphologyEx(win, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        win = cv2.morphologyEx(win, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        n, lab, stats, cents = cv2.connectedComponentsWithStats(win, 8)
        windows = []
        for i in range(1, n):
            area = stats[i, cv2.CC_STAT_AREA]
            if area < size[0] * size[1] * 0.0003:
                continue
            bw_, bh_ = stats[i, cv2.CC_STAT_WIDTH], stats[i, cv2.CC_STAT_HEIGHT]
            if area / max(1, bw_ * bh_) < 0.62:
                continue
            m = (lab == i).astype(np.uint8) * 255
            m = cv2.dilate(m, np.ones((5, 5), np.uint8))
            ys, xs = np.where(m > 0)
            dr = Dr[ys, xs]
            warm = float((dr[:, 0] - dr[:, 2]).mean())
            lum = float(dr.mean())
            windows.append({"mask": m, "x": float(cents[i][0] / size[0]), "y": float(cents[i][1] / size[1]), "warm": warm, "lum": lum,
                            "lit": bool(warm > 25 and lum > 90), "area": int(area)})
        windows.sort(key=lambda w: (round(w["y"] * 6), w["x"]))
        lit_ids = []
        for k, w in enumerate(windows):
            m = cv2.GaussianBlur(w["mask"], (0, 0), 1.2)
            cv2.imwrite(str(GEN / f"relit-{fmt}-win{k}.png"), m)
            if w["lit"]:
                lit_ids.append(k)
        cv2.imwrite(str(GEN / f"relit-{fmt}-sky.png"), sky)
        relit[fmt] = {"w": size[0], "h": size[1], "windows": [{"i": k, "x": round(w["x"], 4), "y": round(w["y"], 4), "lit": w["lit"], "warm": round(w["warm"], 1), "lum": round(w["lum"], 1)} for k, w in enumerate(windows)]}
        print(fmt, "windows", len(windows), "lit", lit_ids, "sky%", round((sky > 128).mean() * 100, 1))
        # the honesty test from the answer: sky brighter than facade (dusk plate), windows warmer than sky
        house = (sky < 64)
        for k, w in enumerate(windows):
            house &= (w["mask"] == 0)
        sky_l = float(Dr[sky > 128].mean())
        rest_l = float(Dr[house].mean())
        print(fmt, f"dusk sky mean L {sky_l:.1f} vs house/garden mean L {rest_l:.1f}")
    (GEN / "relit.json").write_text(json.dumps(relit, indent=1), encoding="utf-8")

    # ---------- curtains ----------
    for fmt, f, out_w in (("v", "A4-curtain-v.png", 2160), ("h", "A5-curtain-h.png", 3840)):
        im = Image.open(RAW / f).convert("RGB")
        s = out_w / im.width
        im = im.resize((out_w, round(im.height * s)), Image.LANCZOS)
        im.save(GEN / f"curtain-{fmt}.jpg", quality=94)
        print("curtain", fmt, im.size)


if __name__ == "__main__":
    main()
