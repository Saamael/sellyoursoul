"""Procedural textures for the launch films: felt fibre sheets and film-grain tiles.

Writes to promo/studio/public/tex/:
- felt-<n>.png  2400x2400 grey felt (mid-grey 128 = no change), used with soft-light/overlay
- grain-<n>.png 512x512 tileable grain tiles, cycled at 12 fps for a living image
Run: python promo/tools/make_textures.py
"""
from pathlib import Path

import cv2
import numpy as np

OUT = Path(__file__).resolve().parents[1] / "studio" / "public" / "tex"
OUT.mkdir(parents=True, exist_ok=True)


def line_kernel(length: int, angle: float) -> np.ndarray:
    k = np.zeros((length + 2, length + 2), np.float32)
    c = (length + 1) / 2
    dx, dy = np.cos(angle) * length / 2, np.sin(angle) * length / 2
    cv2.line(k, (int(round((c - dx) * 8)), int(round((c - dy) * 8))), (int(round((c + dx) * 8)), int(round((c + dy) * 8))),
             1.0, 1, cv2.LINE_AA, shift=3)
    return k / max(1e-6, k.sum()) * length * 0.5


def felt(seed: int, size: int = 2400) -> np.ndarray:
    rng = np.random.default_rng(seed)
    img = np.zeros((size, size), np.float32)
    # Fibres: sparse impulses smeared along short lines, in 18 directions and 3 lengths.
    for k in range(18):
        ang = k * np.pi / 18 + rng.uniform(-0.05, 0.05)
        for length, dens, amp in ((7, 0.010, 0.05), (15, 0.004, 0.07), (27, 0.0012, 0.08)):
            imp = (rng.random((size, size)) < dens).astype(np.float32)
            imp *= rng.choice([-1.0, 1.0], (size, size), p=[0.45, 0.55]).astype(np.float32) * amp
            pad = length + 2
            big = np.pad(imp, pad, mode="wrap")
            img += cv2.filter2D(big, -1, line_kernel(length, ang))[pad:-pad, pad:-pad]
    img = cv2.GaussianBlur(img, (0, 0), 0.6)
    # Density mottling (felt is uneven).
    low = rng.normal(0, 1, (size // 16, size // 16)).astype(np.float32)
    low = cv2.resize(low, (size, size), interpolation=cv2.INTER_CUBIC)
    low = cv2.GaussianBlur(low, (0, 0), 28)
    low = low / (np.abs(low).max() + 1e-6) * 0.05
    mid = rng.normal(0, 1, (size // 4, size // 4)).astype(np.float32)
    mid = cv2.resize(mid, (size, size), interpolation=cv2.INTER_CUBIC)
    mid = cv2.GaussianBlur(mid, (0, 0), 5)
    mid = mid / (np.abs(mid).max() + 1e-6) * 0.035
    fine = rng.normal(0, 0.012, (size, size)).astype(np.float32)
    v = 0.5 + np.clip(img, -0.25, 0.25) * 0.9 + low + mid + fine
    return np.clip(v * 255, 0, 255).astype(np.uint8)


def grain(seed: int, size: int = 512) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, (size, size)).astype(np.float32)
    # tileable: blur with wrap so edges match
    big = np.pad(n, 8, mode="wrap")
    n = cv2.GaussianBlur(big, (0, 0), 0.7)[8:-8, 8:-8]
    n = n / (n.std() + 1e-6)
    v = 128 + n * 34
    return np.clip(v, 0, 255).astype(np.uint8)


if __name__ == "__main__":
    for s in range(6):
        cv2.imwrite(str(OUT / f"grain-{s}.png"), grain(100 + s))
    for s in range(2):
        cv2.imwrite(str(OUT / f"felt-{s}.png"), felt(7 + s))
        print("felt", s)
    print("ok", OUT)
