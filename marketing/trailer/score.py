"""Original score for the trailer, synthesised from scratch (no samples, nothing to license). python score.py -> public/score.wav"""
import json, wave
import numpy as np
SR = 44100
T = json.load(open("src/timeline.json"))
BEAT, FPS = T["beat"], T["fps"]
N = int(T["total"] / FPS * SR)
dry, wet = np.zeros((2, N)), np.zeros((2, N))
rng = np.random.default_rng(7)
sec = lambda frame: frame / FPS
def add(sig, frame, gain=1.0, pan=0.0, send=0.3):
    i = int(sec(frame) * SR)
    if i >= N: return
    s = sig[: N - i] * gain
    for ch, g in enumerate((np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2))):
        dry[ch, i:i + len(s)] += s * g * 1.41; wet[ch, i:i + len(s)] += s * g * 1.41 * send
t_ = lambda d: np.arange(int(d * SR)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def low(x, cut):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (f / cut) ** 4), len(x))
def piano(m, d=3.0):
    t, f = t_(d), hz(m)
    s = sum(np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) * np.exp(-t * (1.1 + 0.55 * k)) / k ** 1.5 for k in range(1, 8))
    s *= np.minimum(1, t / 0.004); s[-2000:] *= np.linspace(1, 0, 2000); return s * 0.3
def strings(notes, d):
    t = t_(d); s = np.zeros(len(t))
    for m in notes:
        for det in (-0.07, 0.0, 0.06):
            f = hz(m + det); ph = rng.random() * 6.28
            s += sum(np.sin(2 * np.pi * f * k * t + ph * k + 0.12 * np.sin(2 * np.pi * 5 * t + ph)) / k ** 1.7 for k in range(1, 7))
    return s * np.minimum(1, t / (d * 0.35)) * np.minimum(1, (d - t) / (d * 0.2)) / (len(notes) * 5)
def bass(m, d=0.34):
    t = t_(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 5) * np.minimum(1, t / 0.005)
def kick():
    t = t_(0.4); return np.sin(2 * np.pi * (45 * t + 12 * (1 - np.exp(-t * 28)) / 4)) * np.exp(-t * 9)
def tick():
    t = t_(0.04); return rng.standard_normal(len(t)) * np.exp(-t * 180)
def tap():
    t = t_(0.09); return np.sin(2 * np.pi * 1250 * t) * np.exp(-t * 90) + 0.4 * np.sin(2 * np.pi * 420 * t) * np.exp(-t * 60)
def hit(d=4.0):
    t = t_(d); boom = np.sin(2 * np.pi * (36 * t + 6 * (1 - np.exp(-t * 14)))) * np.exp(-t * 1.5)
    return boom + low(rng.standard_normal(len(t)), 900) * np.exp(-t * 7) * 1.2

b = lambda n: n * BEAT
S = {k: v[0] for k, v in T["scenes"].items()}
QUIET = ("sunset", "yiyi", "blade", "oz", "louis", "blood", "paradiso")   # a line is on screen: the rhythm waits for it
# The first line plays over almost nothing; the second lifts when its translation arrives.
air = low(rng.standard_normal(int(sec(S["prestige"]) * SR)), 700) * 0.05; air[:SR] *= np.linspace(0, 1, SR); add(air, 0, 1, 0, 0.3)
add(piano(50, 5), 6, 0.6, 0, 0.9); add(piano(65, 5), b(3), 0.4, 0.2, 0.9)
add(strings([38, 45, 50, 57], 10), S["yiyi"], 0.6, 0, 0.7)
for n, m in ((0, 62), (3, 69), (4, 74), (6, 72)): add(piano(m, 4), S["yiyi"] + b(n), 0.42, 0.15, 0.8)
add(strings([34, 46, 53, 58], 6), S["blade"], 0.6, 0, 0.7)
for n, m in ((0, 70), (2, 65), (3, 62)): add(piano(m, 4), S["blade"] + b(n), 0.42, -0.15, 0.8)
# Body: Dm, Bb, F, C, eight beats each.
CH = [(38, [62, 65, 69, 74]), (34, [58, 62, 65, 70]), (41, [57, 60, 65, 69]), (36, [55, 60, 64, 67])]
start, stop = S["prestige"], S["montage"] + 108
quiet_at = lambda f: any(T["scenes"][k][0] <= f < T["scenes"][k][1] for k in QUIET)
for n in range((stop - start) // BEAT):
    f = start + b(n); root, notes = CH[(n // 8) % 4]; late = f >= S["blind"]
    if n % 8 == 0: add(strings([root + 12] + [x - 12 for x in notes[:3]] + ([notes[2]] if late else []), min(8 * BEAT, stop - f) / FPS + 0.4), f, 0.5 if late else 0.36, 0, 0.6)
    if quiet_at(f):
        if n % 2 == 0: add(piano(notes[(n // 2) % 4], 3), f, 0.3, 0, 0.8)
        continue
    for h in (0, 1): add(bass(root + (12 if h and n % 4 == 3 else 0)), f + h * 9, 0.42 if f >= S["film"] else 0.28, 0, 0.05)
    add(tick(), f + 9, 0.10 if late else 0.06, 0.35, 0.2)
    if f >= S["film"] and (n % 2 == 0 or late): add(kick(), f, 0.75 if late else 0.5, 0, 0.08)
    for q in range(2): add(piano(notes[(n * 2 + q) % 4] + (12 if late and n % 4 >= 2 else 0), 2.2), f + q * 9, 0.20 if late else 0.16, -0.3 + 0.6 * q, 0.5)
# Accents on the cuts, taps where the finger lands.
for name in ("prestige", "jaws", "hot", "t2", "bingo"): add(hit(1.6), S[name], 0.4, 0, 0.35)
for name in ("lines", "film", "send", "friends", "blind", "taste", "vote", "nadia", "montage"): add(hit(2.5), S[name], 0.36 if S[name] < S["blind"] else 0.5, 0, 0.3)
for f in T["taps"]: add(tap(), f, 0.16, 0.1, 0.25)
for f in T["drops"]: add(kick(), f, 0.45, 0, 0.2); add(tap(), f, 0.14, 0, 0.3)
# Montage: riser, doubled ticks, hard stop into silence.
d = 108 / FPS; tt = t_(d); ramp = (tt / d) ** 2
add(low(rng.standard_normal(len(tt)), 5000) * ramp * 0.22 + np.sin(2 * np.pi * np.cumsum(110 * 2 ** (tt / d * 2)) / SR) * ramp * 0.12, S["montage"], 1, 0, 0.2)
for n in range(12): add(kick(), S["montage"] + n * 9, 0.45 + 0.03 * n, 0, 0.05)
cut = int(sec(stop) * SR); fade = int(0.03 * SR)
for bus in (dry, wet): bus[:, cut - fade:cut] *= np.linspace(1, 0, fade); bus[:, cut:] = 0
# The app's gold ending: the logo warms up over a held chord, and the first note comes home as D major with the quote.
c = S["gold"]
add(strings([38, 50, 57], 5), c, 0.5, 0, 0.8); add(piano(50, 5), c + 6, 0.5, 0, 0.9); add(piano(57, 4), c + b(3), 0.35, 0, 0.9)
g = c + b(6); add(strings([38, 50, 57, 62, 66, 69], sec(T["total"] - g)), g, 1.0, 0, 0.7); add(hit(5), g, 0.45, 0, 0.6)
for n, m in ((0, 62), (1, 66), (2, 69), (4, 74), (6, 69), (8, 74)): add(piano(m, 4), g + b(n), 0.42, 0, 0.9)

ir_t = t_(2.8); L = N + len(ir_t); n = 1 << int(np.ceil(np.log2(L)))
for ch in (0, 1):
    ir = low(rng.standard_normal(len(ir_t)), 4500) * np.exp(-ir_t * 2.1); ir /= np.sqrt((ir ** 2).sum())
    dry[ch] += np.fft.irfft(np.fft.rfft(wet[ch], n) * np.fft.rfft(ir, n), n)[:N] * 0.55
gap = slice(cut + int(0.35 * SR), int(sec(c) * SR)); dry[:, gap] *= np.exp(-np.linspace(0, 6, gap.stop - gap.start))
end = int(1.2 * SR); dry[:, -end:] *= np.linspace(1, 0, end) ** 1.5
mix = np.tanh(dry / np.percentile(np.abs(dry), 99.7) * 0.8) * 0.89
assert np.isfinite(mix).all() and mix.shape == (2, N) and np.abs(mix).max() < 0.9
with wave.open("public/score.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix.T * 32767).astype("<i2").tobytes())
for k, v in T["scenes"].items():
    seg = mix[:, int(sec(v[0]) * SR):int(sec(v[1]) * SR)]; print(f"{k:9s} rms {20 * np.log10(np.sqrt((seg ** 2).mean()) + 1e-9):6.1f} dB")
