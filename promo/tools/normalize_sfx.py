"""Peak-normalize every sound effect in studio/public/audio to -1 dBFS.

Originals are kept once in studio/public/audio/raw/ (never overwritten), and the
normalized copy replaces the file the films load. Music (f1-*, f2-*, f3-*) is left alone.
Usage: python promo/tools/normalize_sfx.py
"""
import re
import shutil
import subprocess
from pathlib import Path

FFMPEG = r"C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe"
AUDIO = Path(__file__).resolve().parents[1] / "studio" / "public" / "audio"
RAW = AUDIO / "raw"
TARGET = -1.0


def peak(p: Path) -> float:
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(p), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
    m = re.search(r"max_volume: (-?[\d.]+) dB", r.stderr)
    return float(m.group(1))


def main():
    RAW.mkdir(exist_ok=True)
    for p in sorted(AUDIO.glob("*.mp3")):
        if re.match(r"f\d-", p.name):
            continue
        raw = RAW / p.name
        if not raw.exists():
            shutil.copy2(p, raw)
        pk = peak(raw)
        gain = TARGET - pk
        tmp = p.with_suffix(".tmp.mp3")
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(raw), "-af", f"volume={gain:.2f}dB", "-c:a", "libmp3lame", "-b:a", "192k", str(tmp)], check=True)
        tmp.replace(p)
        print(f"{p.name:18s} peak {pk:6.1f} dB  gain {gain:+6.1f} dB  -> {peak(p):6.1f} dB")


if __name__ == "__main__":
    main()
