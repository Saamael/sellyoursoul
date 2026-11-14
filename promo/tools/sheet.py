"""Contact sheet of chosen frames from a video.

Usage: python promo/tools/sheet.py <video> <out.jpg> <cols> <thumb_width> <frame> [<frame> ...]
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

FFMPEG = r"C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe"


def main(a):
    video, out, cols, tw = a[0], a[1], int(a[2]), int(a[3])
    frames = [int(x) for x in a[4:]]
    sel = "+".join(f"eq(n\\,{f})" for f in frames)
    with tempfile.TemporaryDirectory() as td:
        subprocess.run([FFMPEG, "-v", "error", "-i", video, "-vf", f"select='{sel}',scale={tw}:-1", "-vsync", "vfr", str(Path(td) / "f%03d.png")], check=True)
        files = sorted(Path(td).glob("f*.png"))
        thumbs = [Image.open(f).convert("RGB") for f in files]
    if not thumbs:
        print("no frames")
        return 1
    w, h = thumbs[0].size
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (w + 4) + 4, rows * (h + 4) + 4), (12, 8, 16))
    d = ImageDraw.Draw(sheet)
    for i, (im, fr) in enumerate(zip(thumbs, frames)):
        x, y = 4 + (i % cols) * (w + 4), 4 + (i // cols) * (h + 4)
        sheet.paste(im, (x, y))
        d.rectangle([x, y, x + 64, y + 22], fill=(0, 0, 0))
        d.text((x + 5, y + 5), f"f{fr}", fill=(255, 255, 255))
    sheet.save(out, quality=88)
    print(out, sheet.size)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
