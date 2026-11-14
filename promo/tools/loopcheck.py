"""Loop-seam check for the 9:16 films: is the jump from the last frame to frame 0 no bigger
than an ordinary cut-free frame step? Prints the seam difference against the median and the
95th percentile of frame-to-frame differences (mean absolute difference, 0-255, on a 270 px wide proxy).

Usage: python promo/tools/loopcheck.py <video.mp4> [...]
"""
import subprocess
import sys

import numpy as np

FFMPEG = r"C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe"


def frames(path, w=270):
    h = int(round(w * 16 / 9))
    raw = subprocess.run([FFMPEG, "-v", "error", "-i", path, "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.int16)


def main(paths):
    for p in paths:
        f = frames(p)
        steps = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
        seam = np.abs(f[0] - f[-1]).mean()
        print(f"{p}: frames {len(f)}, seam {seam:.2f}, step median {np.median(steps):.2f}, p95 {np.percentile(steps, 95):.2f}, max {steps.max():.2f} -> {'OK' if seam <= np.percentile(steps, 95) else 'CHECK'}")


if __name__ == "__main__":
    main(sys.argv[1:])
