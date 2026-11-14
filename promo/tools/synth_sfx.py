"""Procedural sound effects for the felt theatre (fallback when no audio model is available).

Writes 48 kHz 24-bit WAV files to promo/studio/public/sfx/. Every sound is deterministic.
Run: python promo/tools/synth_sfx.py
"""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48_000
OUT = Path(__file__).resolve().parents[1] / "studio" / "public" / "sfx"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(1234)


def t(sec: float) -> np.ndarray:
    return np.arange(int(sec * SR)) / SR


def env(n: int, a: float, d: float, sustain: float = 0.0, r: float = 0.0) -> np.ndarray:
    """Attack (s), exponential decay time constant (s)."""
    x = np.arange(n) / SR
    e = np.where(x < a, x / max(a, 1e-6), np.exp(-(x - a) / max(d, 1e-6)) * (1 - sustain) + sustain)
    return e


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def norm(x, peak=0.89):
    m = np.max(np.abs(x)) + 1e-9
    return x / m * peak


def save(name: str, x: np.ndarray, stereo_width: float = 0.0):
    x = np.asarray(x, np.float64)
    if x.ndim == 1:
        if stereo_width > 0:
            d = int(SR * 0.004 * stereo_width)
            l = x
            r = np.concatenate([np.zeros(d), x[: len(x) - d]]) if d > 0 else x
            x = np.stack([l, r], 1)
        else:
            x = np.stack([x, x], 1)
    x = np.clip(x, -1, 1)
    pcm = (x * (2**23 - 1)).astype(np.int32)
    b = np.zeros((pcm.shape[0], 2, 3), np.uint8)
    for c in range(2):
        v = pcm[:, c]
        b[:, c, 0] = v & 0xFF
        b[:, c, 1] = (v >> 8) & 0xFF
        b[:, c, 2] = (v >> 16) & 0xFF
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(3)
        w.setframerate(SR)
        w.writeframes(b.tobytes())


def reverb(x: np.ndarray, size: float = 0.35, mix: float = 0.18, damp: float = 6000) -> np.ndarray:
    """Small room: noise impulse response with exponential decay (convolution)."""
    n = int(SR * size * 2.2)
    ir = rng.normal(0, 1, n) * np.exp(-np.arange(n) / (SR * size * 0.42))
    ir = lp(ir, damp)
    ir[0] = 0
    ir /= np.sqrt(np.sum(ir**2)) + 1e-9
    wet = fftconvolve(x, ir)
    dry = np.concatenate([x, np.zeros(len(wet) - len(x))])
    return dry * (1 - mix) + wet * mix * 0.6


# ---------- sounds ----------

def coin(pitch=1.0, seed=0):
    """A small coin landing in a felt-lined jar: bright inharmonic ring, muffled by felt."""
    r = np.random.default_rng(seed)
    T = t(1.1)
    base = 2300 * pitch * (1 + r.uniform(-0.02, 0.02))
    partials = [(1.0, 1.0, 0.35), (2.76, 0.55, 0.22), (5.40, 0.35, 0.12), (8.93, 0.2, 0.07), (1.5, 0.3, 0.3)]
    x = np.zeros_like(T)
    for ratio, amp, dec in partials:
        x += amp * np.sin(2 * np.pi * base * ratio * T + r.uniform(0, 6.28)) * np.exp(-T / dec)
    click = r.normal(0, 1, len(T)) * np.exp(-T / 0.002)
    x = x * 0.6 + hp(click, 2000) * 0.5
    # second tiny bounce
    d = int(SR * 0.075)
    x2 = np.concatenate([np.zeros(d), x[: len(x) - d]]) * 0.35
    x = x + x2
    return norm(reverb(lp(x, 9000), 0.25, 0.15))


def felt_thump(pitch=1.0, seed=0, dur=0.45):
    """A felt puppet landing on a wooden stage: soft low body + cloth noise."""
    r = np.random.default_rng(seed)
    T = t(dur)
    f0 = 95 * pitch
    sweep = f0 * (1 + 0.6 * np.exp(-T / 0.03))
    body = np.sin(2 * np.pi * np.cumsum(sweep) / SR) * np.exp(-T / 0.09)
    cloth = lp(r.normal(0, 1, len(T)), 1800) * np.exp(-T / 0.035)
    x = body * 0.9 + cloth * 0.35
    return norm(reverb(x, 0.3, 0.12), 0.8)


def pluck(freq=440.0, dur=1.6, bright=0.5, seed=0):
    """Karplus-Strong pizzicato."""
    r = np.random.default_rng(seed)
    n = int(SR * dur)
    p = int(SR / freq)
    buf = r.uniform(-1, 1, p)
    buf = lp(buf, 1500 + 6000 * bright, 1)
    out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.996 * 0.5 * (buf[i % p] + buf[(i + 1) % p])
    return out * env(n, 0.002, dur * 0.4)


def bell(freq=880.0, dur=2.2, seed=0):
    """Music-box / celesta tine: FM bell."""
    T = t(dur)
    mod = np.sin(2 * np.pi * freq * 3.5 * T) * 2.2 * np.exp(-T / 0.25)
    x = np.sin(2 * np.pi * freq * T + mod) * np.exp(-T / (dur * 0.33))
    x += 0.25 * np.sin(2 * np.pi * freq * 2 * T) * np.exp(-T / 0.3)
    click = np.random.default_rng(seed).normal(0, 1, len(T)) * np.exp(-T / 0.0015)
    return x + hp(click, 3000) * 0.08


def whoosh(dur=0.7, up=True, seed=0):
    r = np.random.default_rng(seed)
    T = t(dur)
    n = r.normal(0, 1, len(T))
    # moving band-pass via short-time blocks
    out = np.zeros_like(n)
    blocks = 40
    L = len(n) // blocks
    for b in range(blocks):
        k = b / (blocks - 1)
        fc = 300 * (1 - k) + 3000 * k if up else 3000 * (1 - k) + 300 * k
        seg = n[b * L : (b + 1) * L + 400]
        y = bp(seg, fc * 0.6, min(fc * 1.6, 20000))
        out[b * L : b * L + len(y)] += y * np.hanning(len(y))
    shape = np.sin(np.pi * np.clip(T / dur, 0, 1)) ** 1.5
    return norm(out * shape, 0.7)


def pop(seed=0):
    """Felt pop / cork: fast pitch drop."""
    T = t(0.18)
    f = 900 * np.exp(-T / 0.02) + 180
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-T / 0.03)
    return norm(reverb(x, 0.2, 0.1), 0.7)


def tick(seed=0, freq=3200):
    """A brass bulb switch / meter tick."""
    T = t(0.12)
    x = np.sin(2 * np.pi * freq * T) * np.exp(-T / 0.008) + np.random.default_rng(seed).normal(0, 1, len(T)) * np.exp(-T / 0.003) * 0.4
    return norm(hp(x, 800), 0.6)


def candle_out(seed=0):
    """A small breath snuffing a candle."""
    r = np.random.default_rng(seed)
    T = t(0.6)
    n = r.normal(0, 1, len(T))
    x = bp(n, 300, 2200) * (np.sin(np.pi * np.clip(T / 0.35, 0, 1)) ** 2)
    return norm(x, 0.55)


def quill_scratch(dur=1.2, seed=0):
    r = np.random.default_rng(seed)
    T = t(dur)
    n = r.normal(0, 1, len(T))
    strokes = (np.sin(2 * np.pi * 7 * T + r.uniform(0, 6)) > 0.2).astype(float)
    strokes = lp(strokes, 30)
    x = bp(n, 2500, 9000) * strokes * 0.6
    return norm(x, 0.5)


def creak(dur=0.9, seed=0):
    """A small wooden door creak: friction pulses through a resonant filter."""
    r = np.random.default_rng(seed)
    T = t(dur)
    rate = 55 + 40 * np.sin(np.pi * T / dur) + r.normal(0, 3, len(T)).cumsum() / SR * 10
    phase = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(phase), prepend=0) > 0).astype(float)
    x = np.zeros_like(T)
    for fc, q in ((420, 18), (1150, 12), (2300, 10)):
        x += bp(pulses, fc * (1 - 1 / q), fc * (1 + 1 / q), 2)
    x *= np.sin(np.pi * np.clip(T / dur, 0, 1)) ** 0.7
    return norm(reverb(x, 0.3, 0.15), 0.6)


def shh(dur=0.9, seed=0):
    r = np.random.default_rng(seed)
    T = t(dur)
    x = bp(r.normal(0, 1, len(T)), 2200, 7000) * np.sin(np.pi * np.clip(T / dur, 0, 1)) ** 1.2
    return norm(x, 0.5)


if __name__ == "__main__":
    for i, p in enumerate([1.0, 1.06, 0.94, 1.12, 0.89, 1.0]):
        save(f"coin-{i}", coin(p, seed=i), 0.6)
    for i, p in enumerate([1.0, 0.85, 1.2]):
        save(f"thump-{i}", felt_thump(p, seed=i))
    notes = {"c5": 523.25, "e5": 659.25, "g5": 783.99, "a5": 880.0, "c6": 1046.5, "d6": 1174.66, "e6": 1318.5, "g4": 392.0}
    for k, f in notes.items():
        save(f"bell-{k}", norm(reverb(bell(f), 0.6, 0.25), 0.7), 0.4)
        save(f"pluck-{k}", norm(reverb(pluck(f / 2), 0.5, 0.2), 0.7), 0.3)
    save("whoosh-up", whoosh(0.7, True))
    save("whoosh-down", whoosh(0.7, False, 1))
    save("pop-0", pop())
    for i in range(3):
        save(f"tick-{i}", tick(i, 3000 + i * 300))
    save("candle-out", candle_out())
    save("quill", quill_scratch())
    save("creak", creak())
    save("shh", shh())
    print("ok", OUT)
