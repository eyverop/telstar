"""Original score for the film, made only with arithmetic: no samples and nobody else's music. python music.py out.wav"""
import sys, wave
import numpy as np
SR, D = 48000, 20.0
N = int(SR * D); L = np.zeros(N); R = np.zeros(N); WET = np.zeros(N)
rng = np.random.default_rng(1962)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def put(x, at, pan=0., gain=1., wet=0.):
    i = int(at * SR); x = x[:max(0, N - i)] * gain
    L[i:i+len(x)] += x * np.cos((pan + 1) * np.pi / 4); R[i:i+len(x)] += x * np.sin((pan + 1) * np.pi / 4); WET[i:i+len(x)] += x * wet

def low(x, f):  # one-pole low-pass by FFT: steep enough and exact
    X = np.fft.rfft(x); w = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (w / f) ** 4) ** .5, len(x))

def env(n, a, d): t = np.arange(n) / SR; return np.clip(t / a, 0, 1) * np.exp(-np.maximum(t - a, 0) / d)
def t_(d): return np.arange(int(d * SR)) / SR

def pluck(m, d=.9):   # the electric organ-bell of early space-age records
    t = t_(d); f = hz(m); return (np.sin(2*np.pi*f*t + 1.6*np.exp(-t*7)*np.sin(2*np.pi*2*f*t)) + .25*np.sin(4*np.pi*f*t)) * env(len(t), .003, .26)
def pad(ms, d):
    t = t_(d); x = np.zeros(len(t))
    for m in ms:
        for det in (-.07, 0, .08): f = hz(m + det); x += sum(np.sin(2*np.pi*f*h*t + rng.random()*6) / h**1.7 for h in range(1, 6))
    return low(x, 1500) * np.clip(t/.5, 0, 1) * np.clip((d - t)/.7, 0, 1) / len(ms)
def bass(m, d): t = t_(d); f = hz(m); return np.tanh(1.6*np.sin(2*np.pi*f*t) + .4*np.sin(4*np.pi*f*t)) * env(len(t), .006, d*.55) * np.clip((d-t)/.02, 0, 1)
def kick(): t = t_(.32); return np.sin(2*np.pi*(48*t + 95/34*(1-np.exp(-34*t)))) * np.exp(-t*11)
def tick(d=.05): t = t_(d); x = rng.standard_normal(len(t)); return (x - low(x, 6500)) * np.exp(-t*85)
def noise(d, f0, f1, shape):
    x = rng.standard_normal(int(d*SR)); a, b = low(x, f0), low(x, f1); u = np.linspace(0, 1, len(x)); return (a*(1-u) + b*u) * shape(u)

B = 60 / 120  # 120 beats a minute: cuts at 2.5, 5.5, 10, 13.5, 17.5
# 0-2.5 the computer struggles: a stuck, uneven tick and a low hum
for i, at in enumerate((.3, .66, 1.0, 1.42, 1.8, 2.05)): put(pluck(45, .3), at, -.2, .16); put(tick(), at, .3, .22)
put(pad((33, 40), 2.7), 0, 0, .10)
put(noise(.62, 500, 9000, lambda u: u**2.2 * np.clip((1-u)*30, 0, 1)), 2.0, 0, .55, .3)
chords = [(3.0, (45, 52, 57, 60, 64)), (5.0, (41, 48, 57, 60, 65)), (7.0, (48, 55, 60, 64, 67)), (9.0, (43, 50, 59, 62, 67)), (11.0, (45, 52, 57, 60, 64)), (13.0, (41, 48, 57, 60, 65)), (15.0, (43, 50, 59, 62, 67)), (17.0, (48, 55, 60, 64, 67))]
for at, c in chords:
    last = at == 17.; put(pad(c[1:], 3.0 if last else 2.45), at - .1, 0, .13, .5)
    for j in range(4 if not last else 2): put(bass(c[0] - 12, .42), at + j*B, 0, .30)
    seq = [c[2], c[3], c[4], c[3]+12, c[4], c[3], c[2]+12, c[4]]   # the signal: eighths that climb and come back
    for j in range(16 if at >= 7 and not last else 8 if not last else 0):
        step = B/2 if at < 7 else B/4
        put(pluck(seq[j % 8] + 12, .7), at + j*step, .55*np.sin(j*1.3), .10 if at < 7 else .075, .5)
    if at >= 5 and not last:
        for j in range(4): put(kick(), at + j*B, 0, .52); put(tick(), at + j*B + B/2, .25, .20)
# the motif: up a fifth, up an octave, and home
for at, m in ((3.5, 69), (3.75, 76), (4.0, 81), (11.5, 81), (11.75, 76), (12.0, 69), (17.5, 72), (17.75, 79), (18.0, 84)): put(pluck(m, 1.6), at, 0, .24, .8)
put(noise(.75, 300, 7000, lambda u: np.sin(np.pi*u)**2), 2.6, -.2, .22, .5); put(noise(.8, 7000, 300, lambda u: np.sin(np.pi*u)**2), 12.0, .3, .2, .5)
put(kick(), 17.5, 0, .7, .3)
for i in range(38): put(tick(.02), 14.9 + i*1.35/38, .1, .09)     # typing the line
# a small hall: decaying noise, different on each side
t = t_(1.9)
for side in (L, R):
    ir = rng.standard_normal(len(t)) * np.exp(-t*3.4); ir = low(ir, 4200); n = 1 << int(np.ceil(np.log2(N + len(ir))))
    side += np.fft.irfft(np.fft.rfft(WET, n) * np.fft.rfft(ir, n), n)[:N] * .030
x = np.stack([L, R], 1); x -= x.mean(0); fade = np.clip((D - np.arange(N)/SR) / 1.1, 0, 1)[:, None]
x = np.tanh(x * 1.15) * fade; x *= .89 / np.abs(x).max()
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
