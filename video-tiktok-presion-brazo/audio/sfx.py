"""Genera la pista de efectos de sonido (53 s) sincronizada con animacion.html
(video: ¿la presión en el brazo izquierdo?). Todo es sintetizado: no usa muestras
de terceros.  Uso: python3 sfx.py salida.wav"""
import sys, wave, numpy as np
SR = 48000; DUR = 53.0
rng = np.random.default_rng(7)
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

def puff(d=0.22):
    """bombeo del manguito: soplo de aire filtrado + golpe suave"""
    n = rng.normal(0, 1, int(d*SR)); s = onepole(n, 1800) - onepole(n, 250)
    e = np.exp(-np.linspace(0, 6, len(n))); t = t_(d)
    return s*e*1.4 + np.sin(2*np.pi*90*t)*np.exp(-t*30)*0.6
def beep(f=2000, d=0.09):
    t = t_(d); return np.sin(2*np.pi*f*t)*env(len(t), 0.003, 0.01)*0.6
def alert():
    return np.concatenate([beep(880, 0.14), np.zeros(int(0.05*SR)), beep(660, 0.18)])

# ---------- línea de tiempo (segundos absolutos) ----------
# 0–4 s gancho: manguito que se infla en el brazo izquierdo, "?"
for at in (0.15, 0.5, 0.85, 1.2, 1.55, 1.9): add(puff(), at, 0.55)
add(whoosh(0.35, 600, 2500), 1.85, 0.3); add(pop(620), 2.05, 0.6); add(ding(1568, 0.7), 2.15, 0.25)
add(beep(2000), 2.4, 0.25); add(beep(2000), 2.75, 0.25)
# 4–10 s: creencia popular y guías
add(whoosh(0.5, 300, 2200), 3.9, 0.45); add(pop(520), 4.35, 0.55)
for k, at in enumerate(np.arange(4.8, 5.4, 0.12)): add(pop(700+60*k, 0.06), at, 0.3)
add(whoosh(0.45), 6.25, 0.4)
for at in (6.5, 7.0, 7.5): add(thump(), at, 0.55); add(buzz(), at+0.3, 0.16)
add(ding(1320), 8.4, 0.35)
# 10–18 s: los dos brazos
add(whoosh(0.5), 9.95, 0.45); add(pop(600), 10.85, 0.4); add(pop(640), 11.15, 0.4)
for at in np.arange(11.5, 14.4, 0.34): add(puff(0.2), at, 0.45)
for k, at in enumerate(np.linspace(12.6, 14.5, 16)): add(tick(k % 2 == 0), at, 0.2)
add(beep(2100), 14.7, 0.35); add(beep(2100), 14.85, 0.35)
add(ding(1760, 0.6), 15.25, 0.2)
# 18–27 s: diferencia normal / repetir
add(whoosh(0.5), 17.95, 0.45)
for k, at in enumerate(np.linspace(18.4, 19.3, 6)): add(tick(k % 2 == 0), at, 0.3)
add(ding(1568), 19.35, 0.35)
for k, at in enumerate(np.linspace(21.6, 22.75, 10)): add(tick(k % 2 == 0), at, 0.35)
add(alert(), 22.65, 0.35)
add(whoosh(0.6, 2500, 400), 23.8, 0.4); add(sweep(0.8, 900, 400), 23.9, 0.18); add(pop(560), 24.3, 0.35)
# 27–36 s: el brazo más alto
add(whoosh(0.5), 26.95, 0.45); add(pop(560), 27.25, 0.4); add(pop(600), 27.45, 0.4)
add(ding(1568), 28.0, 0.35)
add(whoosh(0.6, 500, 2600), 30.6, 0.45); add(whoosh(0.6, 2600, 500), 32.0, 0.45)
add(pop(640), 30.35, 0.3)
add(ding(1047, 1.4), 33.45, 0.3); add(ding(1319, 1.4), 33.55, 0.25); add(ding(1568, 1.6), 33.65, 0.22)
# 36–45 s: riesgo y arteria estrecha
add(whoosh(0.5), 35.95, 0.45)
for at in np.arange(36.4, 40.4, 0.8): add(thump(), at, 0.7); add(thump(), at+0.18, 0.45)
add(sweep(1.2, 300, 950), 37.4, 0.25)
add(whoosh(0.5), 40.55, 0.45)
fl = onepole(rng.normal(0, 1, int(4.3*SR)), 500)*env(int(4.3*SR), 0.4, 0.6)
fl *= 1 + 0.5*np.sin(2*np.pi*1.25*t_(4.3)); add(fl*3.0, 40.9, 0.5)
add(sweep(1.0, 600, 250), 41.3, 0.25); add(thump(), 42.3, 0.4); add(ding(1175, 0.8), 42.5, 0.22)
# 45–53 s: mide siempre en ese; coméntalo con tu médico
add(whoosh(0.5), 44.95, 0.45)
for at in np.arange(45.6, 46.8, 0.3): add(puff(0.2), at, 0.45)
add(beep(2100), 46.25, 0.35); add(beep(2100), 46.4, 0.35); add(pop(620), 47.6, 0.4); add(ding(1760, 0.6), 47.7, 0.25)
add(whoosh(0.5), 49.05, 0.45); add(pop(520), 49.45, 0.5)
add(ding(1047, 1.5), 50.2, 0.3); add(ding(1319, 1.5), 50.3, 0.25); add(ding(1568, 1.8), 50.4, 0.25)

out = out/np.max(np.abs(out))*10**(-6/20)        # pico a −6 dBFS
out[-int(0.3*SR):] *= np.linspace(1, 0, int(0.3*SR))
pcm = (np.stack([out, out], 1)*32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', len(out)/SR, 's')
