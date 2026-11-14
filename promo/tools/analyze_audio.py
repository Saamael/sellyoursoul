"""Measure what we can't hear: tempo, beat phase, loudness, onsets and silence for audio files.

Usage: python promo/tools/analyze_audio.py <file> [<file> ...]
Prints per file: duration, integrated loudness estimate (RMS dBFS), estimated BPM and first-beat
offset, leading silence, and the strongest onsets (for syncing hits to frames at 24 fps).
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import find_peaks

FFMPEG = r"C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe"
SR = 22050


def load(path: str) -> np.ndarray:
    out = subprocess.run([FFMPEG, "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(out, np.float32)


def onset_env(x: np.ndarray, hop=256, n=1024):
    win = np.hanning(n)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (n // 2, n // 2)), n)[::hop] * win
    mag = np.abs(np.fft.rfft(frames, axis=1))
    mag = np.log1p(mag * 100)
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(1)
    flux = np.concatenate([[0], flux])
    flux = (flux - flux.mean()) / (flux.std() + 1e-9)
    return flux, SR / hop


def tempo(env: np.ndarray, fr: float, lo=70, hi=180):
    env = env - env.mean()
    ac = np.correlate(env, env, mode="full")[len(env) - 1:]
    lags = np.arange(len(ac)) / fr
    bpms = 60 / np.maximum(lags, 1e-9)
    mask = (bpms >= lo) & (bpms <= hi)
    i = np.argmax(np.where(mask, ac, -np.inf))
    bpm = bpms[i]
    period = fr * 60 / bpm
    # phase: best offset of a comb over the envelope
    best, off = -1e9, 0
    for o in np.arange(0, period, 0.5):
        idx = (o + np.arange(0, len(env) - o, period)).astype(int)
        s = env[idx].sum()
        if s > best:
            best, off = s, o
    return bpm, off / fr


def main(paths):
    for p in paths:
        x = load(p)
        dur = len(x) / SR
        rms = 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
        peak = 20 * np.log10(np.max(np.abs(x)) + 1e-12)
        env, fr = onset_env(x)
        bpm, first = tempo(env, fr)
        lead = np.argmax(np.abs(x) > 0.01) / SR
        pk, _ = find_peaks(env, height=2.5, distance=int(fr * 0.12))
        top = sorted(pk, key=lambda i: -env[i])[:8]
        hits = ", ".join(f"{i / fr:.2f}s(f{round(i / fr * 24)})" for i in sorted(top))
        print(f"{Path(p).name}: {dur:.2f}s rms {rms:.1f} dBFS peak {peak:.1f} | ~{bpm:.1f} BPM, beat0 {first:.3f}s | lead-in {lead:.2f}s | hits {hits}")


if __name__ == "__main__":
    main(sys.argv[1:])
