"""Prepare the felt art for the launch films (Remotion `promo/studio/public/`).

- Copies the house fonts.
- Trims every cut-out to its alpha box (plus a small margin), caps the long side at 2048 px,
  and writes PNG files to public/cut/.
- Measures the bead eyes on each eyed/eyeless pair (difference mask, two biggest blobs,
  ellipse fit) as fractions of the trimmed image, so code can draw, blink and aim them.
- Copies the stop-motion master frames (RGBA PNG) to public/anim/<clip>/.
- Writes public/cut/manifest.json with sizes, boxes and eyes.

Run: python promo/tools/prep_assets.py   (from the repo root)
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MASCOT = ROOT / "design" / "round-2" / "mascot"
CUT_SRC = MASCOT / "cutout"
FONTS_SRC = ROOT / "design" / "round-2" / "landing" / "assets" / "fonts"
PUB = ROOT / "promo" / "studio" / "public"
CUT_DST = PUB / "cut"
ANIM_DST = PUB / "anim"
MAX_SIDE = 2048
MARGIN = 0.02  # of the long side


def alpha_box(a: np.ndarray, thr: int = 8) -> tuple[int, int, int, int]:
    ys, xs = np.where(a > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def padded(box, w, h, pad):
    x0, y0, x1, y1 = box
    return max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)


def measure_eyes(eyed: np.ndarray, noeyes: np.ndarray) -> list[dict] | None:
    """Both RGBA arrays, same size. Returns two ellipses in pixels of these arrays."""
    a = (eyed[..., 3] > 200) & (noeyes[..., 3] > 200)
    d = np.abs(eyed[..., :3].astype(np.int16) - noeyes[..., :3].astype(np.int16)).sum(-1)
    lum = eyed[..., :3].astype(np.float32).mean(-1)
    mask = ((d > 90) & (lum < 90) & a).astype(np.uint8) * 255
    k = max(3, int(min(mask.shape) * 0.004) | 1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k * 3, k * 3)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    blobs = []
    h, w = mask.shape
    for c in contours:
        area = cv2.contourArea(c)
        if area < (w * h) * 0.0004 or len(c) < 5:
            continue
        (cx, cy), (ma, mi), ang = cv2.fitEllipse(c)
        x, y, bw, bh = cv2.boundingRect(c)
        aspect = bh / max(1, bw)
        if not (0.9 <= aspect <= 2.6):  # bead eyes are taller than wide
            continue
        blobs.append({"cx": cx, "cy": cy, "a": ma / 2, "b": mi / 2, "ang": ang, "area": area, "bw": bw, "bh": bh})
    if len(blobs) < 2:
        return None
    blobs.sort(key=lambda b: -b["area"])
    # best pair: similar height, similar size
    best = None
    for i in range(min(6, len(blobs))):
        for j in range(i + 1, min(6, len(blobs))):
            p, q = blobs[i], blobs[j]
            dy = abs(p["cy"] - q["cy"]) / h
            size = min(p["area"], q["area"]) / max(p["area"], q["area"])
            score = (p["area"] + q["area"]) * size * (1 - min(1, dy * 8))
            if best is None or score > best[0]:
                best = (score, p, q)
    _, p, q = best
    out = []
    for b in sorted([p, q], key=lambda b: b["cx"]):
        # cv2 angle: rotation of the first axis (width) from x; eyes are taller than wide.
        rx, ry = b["bw"] / 2, b["bh"] / 2
        ang = b["ang"]
        rot = ang if ang < 90 else ang - 180
        out.append({"cx": b["cx"], "cy": b["cy"], "rx": rx, "ry": ry, "rot": round(float(rot), 2)})
    return out


def main() -> int:
    CUT_DST.mkdir(parents=True, exist_ok=True)
    (PUB / "fonts").mkdir(parents=True, exist_ok=True)
    for f in FONTS_SRC.glob("*.woff2"):
        shutil.copy2(f, PUB / "fonts" / f.name)

    files = sorted(p for p in CUT_SRC.glob("*.png") if not p.stem.endswith("-sm"))
    by_stem = {p.stem: p for p in files}
    manifest: dict[str, dict] = {}
    done: set[str] = set()

    def load(p: Path) -> np.ndarray:
        return np.array(Image.open(p).convert("RGBA"))

    for p in files:
        stem = p.stem
        if stem in done:
            continue
        # pair eyed <-> eyeless
        if stem.endswith("-noeyes"):
            eyed_stem = stem[: -len("-noeyes")]
            if eyed_stem == "house-ghost-felt":
                eyed_stem = "house-ghost-b-felt"
            if eyed_stem in by_stem:
                continue  # handled with its eyed twin
            pair = None
        else:
            twin = stem + "-noeyes" if stem != "house-ghost-b-felt" else "house-ghost-felt-noeyes"
            pair = by_stem.get(twin)
        arr = load(p)
        h, w = arr.shape[:2]
        box = alpha_box(arr[..., 3])
        if pair is not None:
            arr2 = load(pair)
            if arr2.shape != arr.shape:
                print("size mismatch", stem, pair.stem, file=sys.stderr)
                pair = None
            else:
                b2 = alpha_box(arr2[..., 3])
                box = (min(box[0], b2[0]), min(box[1], b2[1]), max(box[2], b2[2]), max(box[3], b2[3]))
        pad = int(max(w, h) * MARGIN)
        x0, y0, x1, y1 = padded(box, w, h, pad)
        crop = arr[y0:y1, x0:x1]
        scale = min(1.0, MAX_SIDE / max(crop.shape[:2]))
        eyes = None
        if pair is not None:
            crop2 = arr2[y0:y1, x0:x1]
            e = measure_eyes(crop, crop2)
            if e:
                ch, cw = crop.shape[:2]
                eyes = [{"cx": round(v["cx"] / cw, 5), "cy": round(v["cy"] / ch, 5), "rx": round(v["rx"] / cw, 5),
                         "ry": round(v["ry"] / ch, 5), "rot": v["rot"]} for v in e]
        def save(a: np.ndarray, name: str) -> tuple[int, int]:
            im = Image.fromarray(a, "RGBA")
            if scale < 1:
                im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
            im.save(CUT_DST / f"{name}.png", optimize=False, compress_level=3)
            return im.width, im.height
        name = "house-ghost" if stem == "house-ghost-b-felt" else stem
        size = save(crop, name)
        entry = {"file": f"cut/{name}.png", "w": size[0], "h": size[1],
                 "srcBox": [x0, y0, x1, y1], "srcSize": [w, h]}
        if pair is not None:
            nname = "house-ghost-noeyes" if pair.stem == "house-ghost-felt-noeyes" else pair.stem
            save(arr2[y0:y1, x0:x1], nname)
            entry["noeyes"] = f"cut/{nname}.png"
            done.add(pair.stem)
        if eyes:
            entry["eyes"] = eyes
        manifest[name] = entry
        done.add(stem)
        print(f"{name:34s} {size[0]}x{size[1]} eyes={'yes' if eyes else '-'}")

    (CUT_DST / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")

    for clip in ["skeleton-closet", "skeleton-closet-exit", "crystal-ball"]:
        src = MASCOT / "anim" / clip / "frames"
        dst = ANIM_DST / clip
        dst.mkdir(parents=True, exist_ok=True)
        n = 0
        for f in sorted(src.glob("frame-*.png")):
            shutil.copy2(f, dst / f.name)
            n += 1
        print(f"anim {clip}: {n} frames")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
