"""Master the final films: two-pass EBU R128 loudnorm to -14 LUFS, true peak -1.5 dBTP.

The video stream is copied untouched; audio is re-encoded to AAC 256k / 48 kHz.
Usage: python promo/tools/master.py <in.mp4> <out.mp4> [<in.mp4> <out.mp4> ...]
Prints the measured loudness of each output (the gate: -15..-13 LUFS, TP <= -1.0 dBTP).
"""
import json
import re
import subprocess
import sys

FFMPEG = r"C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe"
TARGET = "I=-14:TP=-1.5:LRA=11"


def measure(path: str) -> dict:
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", path, "-af", f"loudnorm={TARGET}:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    if not m:
        raise SystemExit(f"no loudnorm stats for {path}:\n{r.stderr[-800:]}")
    return json.loads(m.group(0))


def master(src: str, dst: str) -> dict:
    """Two-pass loudnorm; if AAC encoding overshoots the true-peak ceiling, redo pass 2 with a lower ceiling."""
    s = measure(src)
    tp = -1.5
    for _ in range(3):
        af = (
            f"loudnorm=I=-14:TP={tp}:LRA=11:measured_I={s['input_i']}:measured_TP={s['input_tp']}:measured_LRA={s['input_lra']}"
            f":measured_thresh={s['input_thresh']}:offset={s['target_offset']}:linear=true"
        )
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", src, "-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", dst], check=True)
        o = measure(dst)
        if float(o["input_tp"]) <= -1.0:
            break
        tp = round(tp - (float(o["input_tp"]) - tp) - 0.3, 2)
    return {"in_I": s["input_i"], "in_TP": s["input_tp"], "out_I": o["input_i"], "out_TP": o["input_tp"], "ceiling": tp}


def main(a):
    ok = True
    for src, dst in zip(a[0::2], a[1::2]):
        r = master(src, dst)
        good = -15.0 <= float(r["out_I"]) <= -13.0 and float(r["out_TP"]) <= -1.0
        ok &= good
        print(f"{dst}: in {r['in_I']} LUFS / {r['in_TP']} dBTP -> out {r['out_I']} LUFS / {r['out_TP']} dBTP (ceiling {r['ceiling']}) {'OK' if good else 'FAIL'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
