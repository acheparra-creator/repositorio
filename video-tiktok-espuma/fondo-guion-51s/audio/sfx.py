"""Genera la pista de efectos de sonido (53 s) sincronizada con animacion.html.
Todo es sintetizado: no usa muestras de terceros.  Uso: python3 sfx.py salida.wav"""
import sys, wave, numpy as np
SR = 48000; DUR = 53.0
rng = np.random.default_rng(3)
out = np.zeros(int(SR*DUR))

def t_(d): return np.arange(int(SR*d))/SR
def env(n, a=0.005, r=None):
    e = np.ones(n); na = max(1, int(a*SR)); e[:na] = np.linspace(0, 1, na)
    if r: nr = min(n, int(r*SR)); e[-nr:] *= np.linspace(1, 0, nr)
    return e
def onepole(x, fc, hp=False):
    a = np.exp(-2*np.pi*np.asarray(fc)/SR) * np.ones(len(x)); y = np.zeros(len(x)); s = 0.0
    for i in range(len(x)): s = (1-a[i])*x[i] + a[i]*s; y[i] = s
    return x - y if hp else y
def add(sig, at, gain=1.0):
    i = int(at*SR); j = min(len(out), i+len(sig)); out[i:j] += sig[:j-i]*gain

def bubble(f0=700, d=0.06):
    t = t_(d); f = f0*(1+ 3.0*t/d*0.35)            # el tono sube, como una burbuja real
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/(d*0.35))
def pop(f0=650, d=0.09):
    t = t_(d); f = f0*np.exp(-t*25)+180
    s = np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*40)
    s[:int(0.004*SR)] += rng.normal(0, .5, int(0.004*SR)); return s
def tick(hi=True):
    t = t_(0.03); n = rng.normal(0, 1, len(t)); n = onepole(n, 3000, hp=True)
    return (0.6*n + np.sin(2*np.pi*(2400 if hi else 1800)*t))*np.exp(-t*220)
def ding(f=1320, d=1.1):
    t = t_(d); s = sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t*k) for m, a, k in [(1, 1, 4), (2.76, .35, 7), (5.4, .15, 11)])
    return s*env(len(t), 0.002)
def whoosh(d=0.45, f1=400, f2=2500):
    n = rng.normal(0, 1, int(d*SR)); fc = np.geomspace(f1, f2, len(n))
    s = onepole(n, fc) - onepole(n, fc/4); e = np.sin(np.pi*np.linspace(0, 1, len(n)))**2
    return s*e*2.2
def thump():
    t = t_(0.25); s = np.sin(2*np.pi*(70+60*np.exp(-t*30))*t)*np.exp(-t*14)
    n = onepole(rng.normal(0, 1, len(t)), 900)*np.exp(-t*60)*3
    return s + n
def fizz(d, dens=45, flo=500, fhi=1600, g=1.0):
    s = np.zeros(int(d*SR)); m = int(d*dens)
    for at in rng.uniform(0, d-0.08, m):
        b = bubble(rng.uniform(flo, fhi), rng.uniform(0.03, 0.07)); i = int(at*SR); s[i:i+len(b)] += b*rng.uniform(.3, 1)
    hiss = onepole(rng.normal(0, 1, len(s)), 5000, hp=True)*0.05
    return (s*0.35 + hiss)*env(len(s), 0.08, 0.3)*g
def pour(d):
    n = rng.normal(0, 1, int(d*SR)); s = onepole(n, 2500) - onepole(n, 350)
    am = 1 + 0.35*onepole(rng.normal(0, 1, len(n)), 12)*20
    return s*am*1.6*env(len(n), 0.12, 0.25) + fizz(d, 25, 300, 900, 0.8)
def sweep(d=1.2, f1=300, f2=900):
    t = t_(d); f = np.geomspace(f1, f2, len(t)); return 0.5*np.sin(2*np.pi*np.cumsum(f)/SR)*env(len(t), 0.05, 0.2)
def buzz():
    t = t_(0.16); s = np.sign(np.sin(2*np.pi*170*t)); s = onepole(s, 1200)*env(len(t), 0.005, 0.04)
    return np.concatenate([s, np.zeros(int(0.07*SR)), s])
def zipper(d=1.0):
    s = np.zeros(int(d*SR))
    for k, at in enumerate(np.linspace(0, d-0.03, 22)):
        c = tick(k % 2 == 0)*0.5; i = int(at*SR); s[i:i+len(c)] += c
    return s
def ticking(a, b, rate=6, g=0.35):
    for k, at in enumerate(np.arange(a, b, 1/rate)): add(tick(k % 2 == 0), at, g)

# ---------- línea de tiempo (segundos absolutos del video de 53 s) ----------
# 0–4 s gancho: taza con espuma burbujeante y reloj
add(fizz(2.6, 60, 450, 1500), 0.0, 0.9)
add(pop(520), 2.0, 0.6); ticking(2.3, 3.9, 5, 0.55); add(ding(1568, 0.6), 2.35, 0.25)
# 4–10 s: artículo y 85 muestras
add(whoosh(0.5, 300, 2200), 3.95, 0.5); add(thump(), 4.95, 0.55); add(ding(1760, 0.9), 5.0, 0.2)
add(whoosh(0.45), 6.95, 0.4); add(fizz(1.4, 18, 160, 320, 1.0), 7.2, 0.8)
for k, at in enumerate(np.linspace(7.6, 8.95, 18)): add(tick(k % 2 == 0), at, 0.25)
add(ding(1320), 9.0, 0.35)
# 10–24 s: método
add(whoosh(0.5), 9.95, 0.45)
for at in (10.7, 11.05, 11.4): add(pop(700), at, 0.45); add(ding(2093, 0.4), at+0.12, 0.12)
add(whoosh(0.45), 12.75, 0.4); add(fizz(1.7, 22, 180, 420, 0.9), 13.0, 0.7); add(sweep(1.5, 250, 700), 13.0, 0.25)
add(ding(1175, 1.0), 14.2, 0.3)
add(pop(480), 15.8, 0.55)
add(pour(2.3), 16.6, 0.3); add(fizz(2.6, 55, 500, 1600), 16.8, 0.7)
add(pop(600), 19.8, 0.45); ticking(20.9, 23.2, 8, 0.7)
for at in rng.uniform(20.9, 23.0, 14): add(bubble(rng.uniform(900, 1500), 0.035), at, 0.25)
add(ding(1320), 23.25, 0.3)
# 24–31 s: relación con la proteína
add(whoosh(0.45), 23.95, 0.4); add(pop(560), 24.4, 0.45); add(whoosh(0.35, 800, 3000), 25.0, 0.35)
add(whoosh(0.45), 27.55, 0.4); add(sweep(1.2, 300, 950), 28.0, 0.2); add(ding(1568), 29.3, 0.35)
# 31–35 s: cuatro cilindros, espuma creciente (cada uno más intenso)
add(whoosh(0.45), 30.95, 0.4)
for k, at in enumerate((31.4, 31.75, 32.1, 32.45)): add(fizz(0.9, 20+15*k, 500, 1500), at, 0.35+0.2*k)
# 35–44 s: van de la mano / no sustituye
add(whoosh(0.45), 34.95, 0.4); add(pop(500), 35.3, 0.5); add(zipper(1.0), 36.0, 0.5); add(ding(1047, 1.2), 36.6, 0.3)
add(whoosh(0.45), 39.45, 0.4); add(buzz(), 39.9, 0.3); add(ding(1568, 0.6), 40.6, 0.3)
# 44–53 s: pide el examen si…
for at in (44.2, 46.0, 46.8): add(pop(650), at, 0.45); add(ding(1760, 0.5), at+0.1, 0.18)
add(whoosh(0.45), 48.55, 0.4); add(pop(520), 48.8, 0.5)
add(ding(1047, 1.5), 49.9, 0.3); add(ding(1319, 1.5), 50.0, 0.25); add(ding(1568, 1.8), 50.1, 0.25)

out = out/np.max(np.abs(out))*10**(-6/20)        # pico a −6 dBFS
out[-int(0.3*SR):] *= np.linspace(1, 0, int(0.3*SR))
pcm = (np.stack([out, out], 1)*32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', len(out)/SR, 's')
