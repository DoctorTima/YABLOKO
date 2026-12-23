# Новая архитектура проекта «Кремль для всех» — то, чего нет в атласе:
# благоустройство стены (настил, стеклянное ограждение, точки для фото, лифты),
# единый стеклянный павильон над раскопами, ярмарка (Соборная + Ивановская), стелы у стены.
# Пишет raw/extra.bin в формате атласа (x,y,z,nx,ny,nz,цвет|вид,id) и raw/extra.json (имена, справки, точки).
# Все размеры — в единицах атласа (≈ метры); в модель уходят с масштабом 1/8.
import json, math, struct, sys
import numpy as np
sys.path.insert(0, '/home/claude/work')
from lvl import level, LINE, HW

S = 0.125
V = []          # вершины
def mat(hexv, kind=0):
    return ((hexv >> 16) & 255) | (((hexv >> 8) & 255) << 8) | ((hexv & 255) << 16) | (kind << 24)

GLASS, GLASS_L = 240, 241   # стекло плотнее / стекло легче (крыша) — отдельный прозрачный материал
C = dict(
    deck=mat(0xdcd5c6), deck2=mat(0xcfc7b6), bronze=mat(0xb8793f, 2), bronzeD=mat(0x8a5a33, 2), steel=mat(0xc9cdd0, 5),
    shoe=mat(0x6b6f6d), glass=mat(0xa9dfe6, GLASS), glassL=mat(0xcdeef2, GLASS_L), white=mat(0xe9e5dc), whiteD=mat(0xd9d4c8),
    granite=mat(0xcfc8ba), soil=mat(0xa58b6a, 9), soilD=mat(0x8c7558, 9), pitwall=mat(0xa8957a), stone=mat(0xead8b8, 11),
    stoneG=mat(0xafa38f), brick=mat(0xa8553f), wood=mat(0xb27948, 16), woodD=mat(0x925439, 16), roofG=mat(0x355d5e), roofR=mat(0x8c3628),
    lamp=mat(0xffe6ac, 18), fir=mat(0x2f6650), fir2=mat(0x3b7a5c), trunk=mat(0x6f5842), gold=mat(0xe9a42e, 2), ice=mat(0xe3f1f4), iceL=mat(0xf4fbfc),
    red=mat(0xc0392b, 18), cabin=mat(0xf1ead9),
)

def tri(a, b, c, col, i):
    a, b, c = np.asarray(a, float), np.asarray(b, float), np.asarray(c, float)
    n = np.cross(b - a, c - a); l = np.linalg.norm(n)
    if l < 1e-9: return
    n /= l
    for p in (a, b, c):
        V.append((p[0] * S, p[1] * S, p[2] * S, n[0], n[1], n[2], col, i))
def quad(a, b, c, d, col, i): tri(a, b, c, col, i); tri(a, c, d, col, i)

class F:
    "Локальная система: x — вдоль, z — поперёк, как at() в атласе: локальная z → (-sin a, cos a)."
    def __init__(s, x, y, z, a): s.x, s.y, s.z, s.c, s.s = x, y, z, math.cos(a), math.sin(a)
    def P(s, lx, ly, lz): return (s.x + lx * s.c - lz * s.s, s.y + ly, s.z + lx * s.s + lz * s.c)

def box(f, x0, x1, y0, y1, z0, z1, col, i, top=None, skip=''):
    p = lambda x, y, z: f.P(x, y, z)
    A, B, Cc, D = p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)
    E, Fq, G, H = p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)
    if 't' not in skip: quad(E, H, G, Fq, top if top is not None else col, i)
    if 'b' not in skip: quad(A, B, Cc, D, col, i)
    quad(A, E, Fq, B, col, i); quad(D, Cc, G, H, col, i); quad(A, D, H, E, col, i); quad(B, Fq, G, Cc, col, i)

def vquad(f, x0, z0, x1, z1, y0, y1, col, i):
    quad(f.P(x0, y0, z0), f.P(x1, y0, z1), f.P(x1, y1, z1), f.P(x0, y1, z0), col, i)

def disc(f, cx, cz, r, y, col, i, a0=0, a1=2 * math.pi, n=24, r0=0):
    for k in range(n):
        t0, t1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        o0, o1 = (cx + r * math.cos(t0), cz + r * math.sin(t0)), (cx + r * math.cos(t1), cz + r * math.sin(t1))
        if r0 > 0:
            i0, i1 = (cx + r0 * math.cos(t0), cz + r0 * math.sin(t0)), (cx + r0 * math.cos(t1), cz + r0 * math.sin(t1))
            quad(f.P(i0[0], y, i0[1]), f.P(i1[0], y, i1[1]), f.P(o1[0], y, o1[1]), f.P(o0[0], y, o0[1]), col, i)
        else:
            tri(f.P(cx, y, cz), f.P(o1[0], y, o1[1]), f.P(o0[0], y, o0[1]), col, i)

def cyl(f, cx, cz, r0, r1, y0, y1, col, i, n=14, a0=0, a1=2 * math.pi, cap=True):
    for k in range(n):
        t0, t1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        c0, s0, c1, s1 = math.cos(t0), math.sin(t0), math.cos(t1), math.sin(t1)
        quad(f.P(cx + r0 * c0, y0, cz + r0 * s0), f.P(cx + r0 * c1, y0, cz + r0 * s1), f.P(cx + r1 * c1, y1, cz + r1 * s1), f.P(cx + r1 * c0, y1, cz + r1 * s0), col, i)
    if cap and r1 > 0.01: disc(f, cx, cz, r1, y1, col, i, a0, a1, n)

IDS = dict(walkdeck=201, photo=202, lift=203, pavilion=204, dig=205, fairsob=206, fairiv=207, steles=208, walkarch=212)
META = {}
SPOTS = []

# ---------------------------------------------------------------- стена
bounds = json.load(open('/home/claude/work/raw/bounds.json'))
towers = [[v * 8 for v in bounds[str(t)]['2030']] for t in range(3, 22)]
def in_tower(x, z, pad=0.6):
    return any(b[0] - pad < x < b[3] + pad and b[2] - pad < z < b[5] + pad for b in towers)

GAPS = [[-181.6, -85.6, 7.82], [15.8, -331.9, 6.76], [242.1, -112.3, 8.33], [-313.5, 289.4, 6.26]]
WIDTH = 4.52
pieces = []     # (frame, длина, h, середина)
cen = np.mean(np.array(LINE[:-1]), axis=0)
for i in range(1, len(LINE)):
    (x, z), (X, Z) = LINE[i - 1], LINE[i]
    for u, v, gap in GAPS:
        t = math.hypot(X - x, Z - z)
        if t < .001: break
        ux, uz = (X - x) / t, (Z - z) / t
        if math.hypot(u - x, v - z) < gap:
            f = min(t, gap + (u - x) * ux + (v - z) * uz); x += ux * f; z += uz * f
        if math.hypot(u - X, v - Z) < gap:
            f = min(math.hypot(X - x, Z - z), gap + (X - u) * ux + (Z - v) * uz); X -= ux * f; Z -= uz * f
    if math.hypot(X - x, Z - z) < .1: continue
    dx, dz = X - x, Z - z; l = math.hypot(dx, dz); a = math.atan2(dz, dx); m = math.ceil(l / 10)
    for j in range(m):
        t = (j + .5) / m; u, v = x + dx * t, z + dz * t
        h = HW[i - 1] * (1 - t) + HW[i] * t
        pieces.append((F(u, level(u, v) + .29, v, a), l / m, h, (u, v), a))
# зубцы — на +z; проверим, что это наружная сторона
outs = sum(1 for f, L, h, (u, v), a in pieces if ((u - cen[0]) * (-math.sin(a)) + (v - cen[1]) * math.cos(a)) > 0)
print('pieces', len(pieces), 'teeth outside for', outs)

WD = IDS['walkdeck']
ZI, ZO = -2.2, 1.28      # внутренняя кромка (стекло) и граница у зубцов
ZP = -.45                # ось маршрута
# Настил — одна непрерывная лента по всему кольцу: кладка под ним идёт ступенями по 10 м, настил сглаживает их в пандус.
# Высота на стыке — по верхней из двух соседних ступеней, поэтому лента нигде не проваливается в стену.
NP = len(pieces)
def ends(p): f, L, h, mid, a = p; return f.P(-L / 2, 0, 0)[::2], f.P(L / 2, 0, 0)[::2]
nodes = []               # (x, z, y, угол, низ ограждения-подшивки, пролёт до следующего узла — мост через ворота?)
for i in range(NP):
    f, L, h, mid, a = pieces[i]; g, L2, h2, mid2, a2 = pieces[(i + 1) % NP]
    e0, e1 = ends(pieces[i])[1], ends(pieces[(i + 1) % NP])[0]
    ti, tj = f.y + h - 1.2, g.y + h2 - 1.2
    if math.hypot(e1[0] - e0[0], e1[1] - e0[1]) > 3:       # проём ворот: два узла и мостик между ними
        nodes.append([*e0, ti, i, True]); nodes.append([*e1, tj, i + 1, False])
    else: nodes.append([(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2, max(ti, tj), i, False])
# крутые участки у ворот: сглаживаем высоты, не опускаясь ниже кладки
yn = np.array([n[2] for n in nodes]); base = yn.copy()
for _ in range(30): yn = np.maximum(base, .25 * np.roll(yn, 1) + .5 * yn + .25 * np.roll(yn, -1))
NN = len(nodes); XZ = np.array([[n[0], n[1]] for n in nodes])
dv = np.roll(XZ, -1, 0) - XZ; dv /= np.hypot(dv[:, 0], dv[:, 1])[:, None]
nv = np.c_[-dv[:, 1], dv[:, 0]]                                # нормаль к зубцам (+z)
mv = nv + np.roll(nv, 1, 0); mv /= np.hypot(mv[:, 0], mv[:, 1])[:, None]
mv /= np.maximum(.6, (mv * nv).sum(1))[:, None]
def low(k):                                                     # верх кладки под пролётом k → k+1
    i = nodes[(k + 1) % NN][3] % NP; f, L, h, *_ = pieces[i]; return f.y + h - 1.2
def rib(o0, y0, o1, y1, col, sel=lambda k: True, down=False):
    "лента вдоль стены между смещениями o0 и o1; down — нижний край опустить до кладки"
    for k in range(NN):
        if not sel(k): continue
        q = (k + 1) % NN
        P = lambda n, o, y: (XZ[n, 0] + mv[n, 0] * o, y, XZ[n, 1] + mv[n, 1] * o)
        yk, yq = (low(k) - .02 - .07,) * 2 if down and not nodes[k][4] else (yn[k] + y1, yn[q] + y1)
        if down and nodes[k][4]: yk, yq = yn[k] - .35, yn[q] - .35
        quad(P(k, o0, yn[k] + y0), P(q, o0, yn[q] + y0), P(q, o1, yq), P(k, o1, yk), col, WD)
rib(ZI, .07, ZI, 0, C['shoe'], down=True); rib(ZO, .07, ZO, 0, C['deck2'], down=True)                                  # подшивка до кладки
gate = lambda k: nodes[k][4]
def turn(k): u, w = dv[k - 1], dv[k % NN]; return abs(math.atan2(u[0] * w[1] - u[1] * w[0], u @ w))
# в угловых башнях лента резко поворачивает: перила там не нужны, стены и так вокруг
corner = lambda k: in_tower(*((XZ[k] + XZ[(k + 1) % NN]) / 2)) and not gate(k) and max(turn(k), turn((k + 1) % NN)) > .3
rib(ZI, -.35, ZO, -.35, C['deck2'], gate)                                                                             # низ мостика над воротами
def deck_h(i):                                                  # высота ленты над серединой ступени i, в терминах «h»
    k = [q for q in range(NN) if nodes[q][3] == i][0]; f, L, h, *_ = pieces[i]
    return (yn[k] + yn[k - 1]) / 2 - f.y + 1.2
live = [(f, L, max(h, deck_h(i)), mid, a) for i, (f, L, h, mid, a) in enumerate(pieces) if not in_tower(*mid)]
# маршрут прогулки: ось ленты, сглаженная на поворотах; начало — там же, где раньше
AX = XZ + mv * ZP
def corner_arc(k):
    "вершина оси → точки дуги: в угловых башнях поворот по радиусу 3,4 м, на мелких изломах — по большому"
    p, a_, b_ = AX[k], AX[k - 1], AX[(k + 1) % NN]; u, w = p - a_, b_ - p; lu, lw = np.hypot(*u), np.hypot(*w); u, w = u / lu, w / lw
    th = math.atan2(u[0] * w[1] - u[1] * w[0], float(u @ w)); t = abs(math.tan(th / 2))
    if t < .02: return [(p, 0.)]
    tw = min(((abs(p[0] - (g[0] + g[3]) / 2) + abs(p[1] - (g[2] + g[5]) / 2)), i + 3) for i, g in enumerate(towers))[1]
    R = min({3: 3., 9: 2.4, 16: 4.6}.get(tw, 3.4) if abs(th) > .9 else 9., .46 * min(lu, lw) / t); q = R * t; n = max(2, int(abs(th) / .16)); sg = 1 if th > 0 else -1
    c = p - u * q + np.array([-u[1], u[0]]) * R * sg; r0 = p - u * q - c; out = []
    for i in range(n + 1):
        f = th * i / n; out.append((c + np.array([r0[0] * math.cos(f) - r0[1] * math.sin(f), r0[0] * math.sin(f) + r0[1] * math.cos(f)]), (i / n * 2 - 1) * q))
    return out
line = []                                                         # (точка, высота)
for k in range(NN):
    q0, q1 = (k - 1) % NN, (k + 1) % NN; l0, l1 = np.hypot(*(AX[k] - AX[q0])), np.hypot(*(AX[q1] - AX[k]))
    for p, o in corner_arc(k): line.append((*p, yn[k] + ((yn[q1] - yn[k]) * o / l1 if o > 0 else (yn[k] - yn[q0]) * o / l0) + .07))
line = np.array(line); dl = np.hypot(*(np.roll(line[:, :2], -1, 0) - line[:, :2]).T); cu = np.r_[0, np.cumsum(dl)]; n_ = int(cu[-1]); sm = np.linspace(0, cu[-1], n_, endpoint=False); ring = np.vstack([line, line[:1]])
pts = np.c_[[np.interp(sm, cu, ring[:, i]) for i in range(3)]].T
pts = np.array(pts); rawy = pts[:, 2].copy()
def smooth_ring(v, sig):
    n = int(sig * 3); w = np.exp(-.5 * (np.arange(-n, n + 1) / sig) ** 2); w /= w.sum()
    return sum(np.roll(v, r, 0) * w[r + n] for r in range(-n, n + 1))
pts[:, :2] = smooth_ring(pts[:, :2], .8); pts[:, 2] = np.maximum(smooth_ring(pts[:, 2], 5), pts[:, 2] - .12)
old = json.load(open('/home/claude/work/raw/wallpath.v4.json'))
s0 = np.argmin(np.hypot(pts[:, 0] - old[0][0] * 8, pts[:, 1] - old[0][2] * 8)); pts = np.roll(pts, -s0, 0); rawy = np.roll(rawy, -s0)
s1 = np.argmin(np.hypot(pts[:, 0] - old[20][0] * 8, pts[:, 1] - old[20][2] * 8))
if s1 > len(pts) / 2: pts = np.roll(pts[::-1], 1, 0); rawy = np.roll(rawy[::-1], 1)
print('маршрут', len(pts), 'точек; наибольший уклон', round(float(np.abs(np.diff(pts[:, 2])).max()), 3))
json.dump([[round(x * S, 3), round(y * S, 3), round(z * S, 3)] for x, z, y in pts[::2]], open('/home/claude/work/raw/wallpath.json', 'w'), separators=(',', ':'))

# ---------------------------------------------------------------- проходы сквозь башни
# Настоящие неподвижные арки: белокаменный портал, кирпичные стены, белёный свод, фонари. По ним же convert5.mjs
# вырезает проём в самой башне (raw/tunnels.json), поэтому из прохода не видно изнанки.
from shapely.geometry import MultiPoint, Point as _Pt
from shapely import contains_xy as _in
WA = IDS['walkarch']
TW, TH, TR = 1.5, 1.72, .34                                       # полуширина, высота до пяты свода, толщина обделки
BR = mat(0xb34a36); PL = mat(0xffe8c2); ST = mat(0xe6dcc6, 11); STW = mat(0xfff0d4)
_F = np.fromfile('/home/claude/work/raw5/2030.fin.bin', dtype=np.float32).reshape(-1, 3, 8); _id = _F[:, 0, 7].astype(int)
PX, PZ, PY = pts[:, 0], pts[:, 1], pts[:, 2]; NPT = len(pts); FL = np.maximum(PY, rawy) + .012
def hull(tid, y0, sel=None):
    q = _F[_id == tid if sel is None else sel][:, :, :3].astype(float) * 8; out = []
    for h in (.35, 1.2, 2.2, 3.1):
        y = y0 + h; m = (q[:, :, 1].min(1) < y) & (q[:, :, 1].max(1) > y)
        for t in q[m]:
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                if (a[1] - y) * (b[1] - y) < 0: k = (y - a[1]) / (b[1] - a[1]); out.append((a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k))
    return MultiPoint(out).convex_hull if len(out) > 3 else None
tan = np.roll(pts[:, :2], -2, 0) - np.roll(pts[:, :2], 2, 0); tan /= np.hypot(*tan.T)[:, None]; nor = np.c_[-tan[:, 1], tan[:, 0]]
TUN = []
def arc(w, h, n=14): return [(-w, h)] + [(-w * math.cos(math.pi * k / n), h + w * math.sin(math.pi * k / n)) for k in range(1, n)] + [(w, h)]
for tid in range(3, 22):
    if tid == 12: continue                                        # Царская башенка стоит на столбах, проходить сквозь стену там не нужно
    bx = towers[tid - 3]; near = [i for i in range(NPT) if bx[0] - 3 < PX[i] < bx[3] + 3 and bx[2] - 3 < PZ[i] < bx[5] + 3]
    if not near: continue
    hl = hull(tid, float(np.median(FL[near])))
    if hl is None or hl.geom_type != 'Polygon': continue
    hs = [hl]
    if tid == 18:
        c_ = _F[:, :, [0, 2]].mean(1) * 8; w_ = (_id == 105) & (np.hypot(c_[:, 0] + 180, c_[:, 1] + 112) < 24); h2 = hull(tid, float(np.median(FL[near])), w_)
        if h2 is not None and h2.geom_type == 'Polygon': hs.append(h2)
    inn = np.zeros((3, NPT), bool)
    for r, o in enumerate((-TW - TR, 0, TW + TR)): inn[r] = np.any([_in(g, PX + nor[:, 0] * o, PZ + nor[:, 1] * o) for g in hs], 0)
    k = np.nonzero(inn[1])[0]
    if len(k) < 2: continue
    # непрерывный участок вокруг середины
    any_ = inn.any(0); all_ = inn.all(0); c = int(k[len(k) // 2]); i0 = c
    if k[-1] - k[0] > NPT / 2: c = int(k[0]); i0 = c
    while any_[(i0 - 1) % NPT]: i0 -= 1
    i1 = c
    while any_[(i1 + 1) % NPT]: i1 += 1
    f0 = i0
    while not all_[f0 % NPT] and f0 < c: f0 += 1
    f1 = i1
    while not all_[f1 % NPT] and f1 > c: f1 -= 1
    i0 -= 1; i1 += 1                                              # портал выступает из стены
    idx = list(range(i0, i1 + 1)); P2 = np.array([[PX[i % NPT], PZ[i % NPT]] for i in idx]); Yf = np.array([FL[i % NPT] for i in idx])
    d = P2[1:] - P2[:-1]; L = np.hypot(*d.T); d /= L[:, None]; n2 = np.c_[-d[:, 1], d[:, 0]]
    M = np.vstack([n2[:1], n2[:-1] + n2[1:], n2[-1:]]); M /= np.hypot(*M.T)[:, None]; M[1:-1] /= np.maximum(.7, (M[1:-1] * n2[1:]).sum(1))[:, None]
    Q = lambda j, v, y: (P2[j, 0] + M[j, 0] * v, Yf[j] + y, P2[j, 1] + M[j, 1] * v)
    m = len(idx) - 1
    def sweep(prof, col, j0=0, j1=None):
        for j in range(j0, m if j1 is None else j1):
            for (v0, y0), (v1, y1) in zip(prof, prof[1:]): quad(Q(j, v0, y0), Q(j, v1, y1), Q(j + 1, v1, y1), Q(j + 1, v0, y0), col, WA)
    A = arc(TW, TH)
    sweep([(-TW, 0), (TW, 0)], mat(0xf2dfbd))                          # пол, бронзовая линия, световые полосы у стен
    for v0, v1, yy, col in ((-.07, .07, .02, C['bronze']), (-TW + .05, -TW + .15, .02, C['lamp']), (TW - .15, TW - .05, .02, C['lamp'])): sweep([(v0, yy), (v1, yy)], col)
    for s_ in (-1, 1):
        sweep([(s_ * TW, 0), (s_ * TW, TH)], BR)
        sweep([(s_ * TW, 0), (s_ * (TW - .06), 0), (s_ * (TW - .06), .34), (s_ * TW, .36)], ST)          # цоколь
        sweep([(s_ * TW, TH - .1), (s_ * (TW - .08), TH - .06), (s_ * (TW - .08), TH + .03), (s_ * TW, TH + .05)], STW)   # тяга под сводом
    sweep(A, PL)
    B = [(-TW - TR, -.25)] + arc(TW + TR, TH) + [(TW + TR, -.25)]   # наружная обделка — там, где портал выступает из стены
    sweep(B, BR, 0, max(1, f0 - i0 + 1)); sweep(B, BR, min(m - 1, f1 - i0), m)
    for j, sg in ((0, -1), (m, 1)):                                # порталы: архивольт, замковый камень, база
        t = d[0] * sg if j == 0 else d[-1] * sg
        R_ = lambda v, y, e: (P2[j, 0] + n2[0 if j == 0 else -1][0] * v + t[0] * e, Yf[j] + y, P2[j, 1] + n2[0 if j == 0 else -1][1] * v + t[1] * e)
        for r0, r1, e0, e1, col in ((TW - .015, TW + .24, .0, .1, STW), (TW + .24, TW + TR + .1, -.12, .04, ST)):
            I = [(-r0, 0)] + arc(r0, TH) + [(r0, 0)]; O = [(-r1, 0)] + arc(r1, TH) + [(r1, 0)]
            for (a0, a1), (b0, b1), (c0, c1), (g0, g1) in zip(I, I[1:], O, O[1:]):
                quad(R_(a0, a1, e1), R_(b0, b1, e1), R_(g0, g1, e1), R_(c0, c1, e1), col, WA)
                quad(R_(a0, a1, e1), R_(b0, b1, e1), R_(b0, b1, e0 - .3), R_(a0, a1, e0 - .3), col, WA)
                quad(R_(c0, c1, e1), R_(g0, g1, e1), R_(g0, g1, e0 - .3), R_(c0, c1, e0 - .3), col, WA)
        fr = lambda x0, x1, y0, y1, e1, col: [quad(R_(x0, y0, e1), R_(x1, y0, e1), R_(x1, y1, e1), R_(x0, y1, e1), col, WA), quad(R_(x0, y0, e1), R_(x0, y1, e1), R_(x0, y1, -.1), R_(x0, y0, -.1), col, WA), quad(R_(x1, y0, e1), R_(x1, y1, e1), R_(x1, y1, -.1), R_(x1, y0, -.1), col, WA), quad(R_(x0, y1, e1), R_(x1, y1, e1), R_(x1, y1, -.1), R_(x0, y1, -.1), col, WA), quad(R_(x0, y0, e1), R_(x1, y0, e1), R_(x1, y0, -.1), R_(x0, y0, -.1), col, WA)]
        fr(-.17, .17, TH + TW - .06, TH + TW + .42, .17, STW)
        for s_ in (-1, 1): x0, x1 = sorted((s_ * (TW - .015), s_ * (TW + .3))); fr(x0, x1, 0, .3, .15, ST); fr(x0, x1, TH - .11, TH + .06, .14, STW)
    # рёбра свода и фонари
    cum = np.r_[0, np.cumsum(L)]; tot = cum[-1]; nr = max(1, int(round(tot / 3.6)))
    for r in range(nr):
        sm = tot * (r + .5) / nr; j = min(m - 1, int(np.searchsorted(cum, sm) - 1)); u = (sm - cum[j]) / L[j]
        c_ = P2[j] + d[j] * (sm - cum[j]); y_ = Yf[j] + (Yf[j + 1] - Yf[j]) * u; w_ = TW
        R2 = lambda v, y, e: (c_[0] + n2[j][0] * v + d[j][0] * e, y_ + y, c_[1] + n2[j][1] * v + d[j][1] * e)
        I = arc(TW - .1, TH); O = arc(TW + .02, TH)
        for (a0, a1), (b0, b1), (c0, c1), (g0, g1) in zip(I, I[1:], O, O[1:]):
            quad(R2(a0, a1, -.16), R2(b0, b1, -.16), R2(b0, b1, .16), R2(a0, a1, .16), STW, WA)
            for e in (-.16, .16): quad(R2(a0, a1, e), R2(b0, b1, e), R2(g0, g1, e), R2(c0, c1, e), STW, WA)
        for s_ in (-1, 1):
            g = F(c_[0] + n2[j][0] * s_ * (TW - .13), y_, c_[1] + n2[j][1] * s_ * (TW - .13), math.atan2(d[j][1], d[j][0]))
            box(g, -.05, .05, 1.12, 1.46, -.05, .05, C['lamp'], WA); box(g, -.075, .075, 1.46, 1.5, -.075, .075, C['bronzeD'], WA); box(g, -.075, .075, 1.08, 1.12, -.075, .075, C['bronzeD'], WA)
    TUN.append(dict(id=tid, w=TW + .2, h=TH, seg=[[*P2[j].round(3).tolist(), round(float(Yf[j]), 3), *d[j].round(5).tolist(), round(float(L[j]), 3), round(float((Yf[j + 1] - Yf[j]) / L[j]), 5)] for j in range(m)]))
    print('проход', tid, 'длина', round(float(tot), 1), 'поворот', round(math.degrees(sum(abs(math.asin(max(-1, min(1, d[q][0] * d[q + 1][1] - d[q][1] * d[q + 1][0])))) for q in range(m - 1)))))
json.dump(TUN, open('/home/claude/work/raw/tunnels.json', 'w'), separators=(',', ':'))
def rail(o0, y0, o1, y1, col, sel=lambda k: True, zone=None):
    "то же, что rib, но мелким шагом и с пропуском внутри проходов сквозь башни"
    for k in range(NN):
        if not sel(k): continue
        q = (k + 1) % NN; A0, A1 = XZ[k] + mv[k] * o0, XZ[q] + mv[q] * o0; B0, B1 = XZ[k] + mv[k] * o1, XZ[q] + mv[q] * o1; n = max(1, int(np.hypot(*(A1 - A0)) / .7)); run = None
        def put(i, j):
            f, g = i / n, j / n; ya, yb = yn[k] + (yn[q] - yn[k]) * f, yn[k] + (yn[q] - yn[k]) * g; a, b, c, d = A0 + (A1 - A0) * f, A0 + (A1 - A0) * g, B0 + (B1 - B0) * g, B0 + (B1 - B0) * f
            quad((a[0], ya + y0, a[1]), (b[0], yb + y0, b[1]), (c[0], yb + y1, c[1]), (d[0], ya + y1, d[1]), col, WD)
        for i in range(n + 1):
            free = i < n and not (zone or TZONE).contains(_Pt(*(A0 + (A1 - A0) * (i + .5) / n)))
            if free and run is None: run = i
            if not free and run is not None: put(run, i); run = None
from shapely.geometry import LineString as _LS
from shapely.ops import unary_union as _uu
TZONE = _uu([_LS([(g[0], g[1]) for g in t['seg']] + [(t['seg'][-1][0] + t['seg'][-1][3] * t['seg'][-1][5], t['seg'][-1][1] + t['seg'][-1][4] * t['seg'][-1][5])]).buffer(2.0, cap_style='flat') for t in TUN])
for z_, sel in ((ZI, lambda k: not corner(k)), (ZO, gate)):
    rail(z_ - .06, .18, z_ + .06, .18, C['shoe'], sel); rail(z_ - .06, .07, z_ - .06, .18, C['shoe'], sel); rail(z_ + .06, .07, z_ + .06, .18, C['shoe'], sel)
    rail(z_, .18, z_, 1.2, C['glass'], sel)
    for o0, y0, o1, y1 in ((-.05, 1.2, -.05, 1.26), (-.05, 1.26, .05, 1.26), (.05, 1.26, .05, 1.2), (.05, 1.2, -.05, 1.2)): rail(z_ + o0, y0, z_ + o1, y1, C['steel'], sel)
def trim(l, d):
    from shapely.ops import substring
    return substring(l, d, l.length - d)
DZONE = _uu([trim(_LS([(g[0], g[1]) for g in t['seg']]), 1.1).buffer(2.6, cap_style='flat') for t in TUN])      # внутри проходов у настила свой пол
rail(ZI, .07, ZI + .12, .07, C['deck'], zone=DZONE); rail(ZI + .3, .07, -.52, .07, C['deck'], zone=DZONE); rail(-.38, .07, ZO, .07, C['deck'], zone=DZONE); rail(-.52, .07, -.38, .07, C['bronze'], zone=DZONE)   # настил и бронзовая направляющая
rail(ZI + .12, .07, ZI + .3, .07, C['lamp'], zone=DZONE)                                                                            # световая линия у стекла
META[str(WA)] = dict(k='walkarch', t='Проход сквозь башню', d='Идея для обсуждения', s='Проект', g='Открытый город', h='Боевой ход ведёт сквозь башни. В проекте в каждой сделан сводчатый проход с фонарями: по стене можно обойти весь Кремль, не спускаясь.')

# точки для фото: полукруглые стеклянные балконы внутрь Кремля
PH = IDS['photo']
def photo_spot(f, h, title):
    y = h - 1.2; R = 3.4
    cyl(f, 0, ZI, R, R, y - .22, y + .07, C['whiteD'], PH, n=20, a0=math.pi, a1=2 * math.pi, cap=False)
    disc(f, 0, ZI, R, y + .07, C['deck2'], PH, math.pi, 2 * math.pi, 20)
    disc(f, 0, ZI, R, y - .22, C['whiteD'], PH, math.pi, 2 * math.pi, 20)
    disc(f, 0, ZI - 1.5, 1.05, y + .085, C['bronze'], PH, n=20, r0=.85)                           # «стой здесь»
    n = 14
    for k in range(n):                                                                           # стекло по дуге
        t0, t1 = math.pi + math.pi * k / n, math.pi + math.pi * (k + 1) / n
        p0, p1 = (R * math.cos(t0), ZI + R * math.sin(t0)), (R * math.cos(t1), ZI + R * math.sin(t1))
        vquad(f, p0[0], p0[1], p1[0], p1[1], y + .07, y + 1.2, C['glass'], PH)
        quad(f.P(p0[0], y + 1.2, p0[1]), f.P(p1[0], y + 1.2, p1[1]), f.P(p1[0] * .985, y + 1.26, ZI + (p1[1] - ZI) * .985), f.P(p0[0] * .985, y + 1.26, ZI + (p0[1] - ZI) * .985), C['steel'], PH)
    box(f, -.09, .09, y + .07, y + 3.4, ZI - R + .5, ZI - R + .68, C['bronze'], PH)                # стойка-указатель
    box(f, -.5, .5, y + 2.7, y + 3.4, ZI - R + .48, ZI - R + .7, C['bronzeD'], PH)
    # подиум у зубцов: с него вид поверх стены
    box(f, -2.2, 2.2, y + .07, y + .5, ZO - 1.5, ZO, C['deck2'], PH, skip='b')
    box(f, -2.2, 2.2, y + .5, y + .52, ZO - 1.5, ZO - 1.38, C['bronze'], PH, skip='b')

def nearest_piece(mx, mz):
    return min(live, key=lambda p: (p[3][0] - mx * 8) ** 2 + (p[3][1] - mz * 8) ** 2)
for (mx, mz, title) in [(-8, 34.6, 'Москва-река и Замоскворечье'), (29, 25.6, 'Большой Москворецкий мост и Зарядье'),
                        (36, 0.2, 'Храм Василия Блаженного'), (9.4, -34.8, 'Красная площадь и ГУМ'),
                        (-19.3, -20.6, 'Александровский сад и Манеж'), (-34.5, 21, 'Боровицкий холм и Большой Каменный мост')]:
    f, L, h, mid, a = nearest_piece(mx, mz)
    photo_spot(f, h, title)
    SPOTS.append(dict(t=title, p=[round(mid[0] * S, 2), round((f.y + h - 1.2) * S, 2), round(mid[1] * S, 2)]))

# стеклянные лифты у внутренней грани стены
LF = IDS['lift']
def lift(f, h):
    top = h - 1.2 + 2.9
    z0, z1 = ZI - 2.9, ZI - .1
    g = min(level(*f.P(0, 0, z)[::2]) for z in (z0, z1)) + .2 - f.y
    for (x, z) in [(-1.4, z0), (1.4, z0), (-1.4, z1), (1.4, z1)]:
        box(f, x - .09, x + .09, g, top, z - .09, z + .09, C['steel'], LF)
    box(f, -1.5, 1.5, top, top + .18, z0 - .1, z1 + .1, C['white'], LF)
    box(f, -1.5, 1.5, g, g + .25, z0 - .1, z1 + .1, C['granite'], LF)
    vquad(f, -1.4, z0, 1.4, z0, g + .25, top, C['glass'], LF); vquad(f, -1.4, z0, -1.4, z1, g + .25, top, C['glass'], LF); vquad(f, 1.4, z0, 1.4, z1, g + .25, top, C['glass'], LF)
    mid = g + (h - 1.2 - g) * .55
    box(f, -1.1, 1.1, mid, mid + 2.3, z0 + .3, z1 - .3, C['cabin'], LF)                           # кабина
    box(f, -1.1, 1.1, mid + 2.3, mid + 2.36, z0 + .3, z1 - .3, C['bronze'], LF)
for (mx, mz) in [(16.5, 27.2), (35.8, -1.5), (-27.5, 2.8), (-11.5, -40.3)]:
    f, L, h, mid, a = nearest_piece(mx, mz); lift(f, h)

META[str(WD)] = dict(k='walkdeck', t='Променад на стене', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Боевой ход стены становится прогулочным маршрутом длиной 2,2 км. Новый настил лежит поверх кладки и не крепится к ней, с внутренней стороны — стеклянное ограждение без стоек, вдоль него идёт световая линия. Зубцы остаются как есть.')
META[str(PH)] = dict(k='photo', t='Точка для фото', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Шесть стеклянных балконов выходят внутрь Кремля, чтобы не трогать наружный вид стены. Напротив каждого — ступень-подиум у зубцов, с которой открывается вид на город.')
META[str(LF)] = dict(k='lift', t='Стеклянный лифт', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Четыре лифта у внутренней грани стены поднимают на променад людей в колясках и с детскими колясками. Шахты стеклянные и стоят отдельно от кладки.')

# ---------------------------------------------------------------- павильон над раскопами
PV, DG = IDS['pavilion'], IDS['dig']
YAW = math.radians(-34)
c0 = (17 * 8, -7 * 8); ax = (math.cos(YAW), math.sin(YAW))
A0, A1, HZ = -49.6, 41.6, 23.0                     # вдоль оси: от … до …; половина ширины
pc = (c0[0] + (A0 + A1) / 2 * ax[0], c0[1] + (A0 + A1) / 2 * ax[1]); HX = (A1 - A0) / 2
f0 = F(pc[0], 0, pc[1], YAW)
lv = [level(*f0.P(x, 0, z)[::2]) for x in (-HX, 0, HX) for z in (-HZ, 0, HZ)]
Y0 = max(lv) + .45; f = F(pc[0], Y0, pc[1], YAW)
H = 11.5
print('pavilion centre', [round(v * S, 2) for v in pc], 'floor', round(Y0 * S, 3), 'ground', round(min(lv) * S, 3), round(max(lv) * S, 3))
# стилобат кольцом, внутри — раскоп
M, G = 1.6, 6.0                                    # вынос стилобата, ширина галереи
yb = min(lv) - 1.2 - Y0
PXh, PZh = HX - G, HZ - G                          # половины раскопа
for (x0, x1, z0, z1) in [(-HX - M, HX + M, -HZ - M, -PZh), (-HX - M, HX + M, PZh, HZ + M), (-HX - M, -PXh, -PZh, PZh), (PXh, HX + M, -PZh, PZh)]:
    box(f, x0, x1, yb, 0, z0, z1, C['granite'], PV, skip='b')
D = -3.4                                           # дно раскопа
quad(f.P(-PXh, D, -PZh), f.P(-PXh, D, PZh), f.P(PXh, D, PZh), f.P(PXh, D, -PZh), C['soil'], DG)
for (x0, z0, x1, z1) in [(-PXh, -PZh, PXh, -PZh), (PXh, -PZh, PXh, PZh), (PXh, PZh, -PXh, PZh), (-PXh, PZh, -PXh, -PZh)]:
    vquad(f, x0, z0, x1, z1, D, 0, C['pitwall'], DG)
rs = np.random.RandomState(7)
for k in range(9):                                 # слои грунта пятнами
    x, z = rs.uniform(-PXh + 4, PXh - 4), rs.uniform(-PZh + 3, PZh - 3); disc(f, x, z, rs.uniform(2.5, 5), D + .03, C['soilD'], DG, n=9)
def wall(x0, z0, x1, z1, h, col, t=1.2):
    dx, dz = x1 - x0, z1 - z0; l = math.hypot(dx, dz); a = math.atan2(dz, dx)
    wp = f.P((x0 + x1) / 2, D, (z0 + z1) / 2); g = F(wp[0], wp[1], wp[2], YAW + a)
    box(g, -l / 2 - t / 2, l / 2 + t / 2, 0, h, -t / 2, t / 2, col, DG, skip='b')
# фундаменты собора: четверик, три апсиды, четыре столпа
cx, cz = -20, -1
for (a_, b_) in [((cx - 11, cz - 8), (cx + 11, cz - 8)), ((cx - 11, cz + 8), (cx + 11, cz + 8)), ((cx - 11, cz - 8), (cx - 11, cz + 8)), ((cx + 11, cz - 8), (cx + 11, cz - 2.6)), ((cx + 11, cz + 2.6), (cx + 11, cz + 8))]:
    wall(a_[0], a_[1], b_[0], b_[1], 1.7, C['stone'], 1.5)
for (az, r) in [(0, 3.6), (-5.6, 2.5), (5.6, 2.5)]:
    cyl(f, cx + 11, cz + az, r, r, D, D + 1.5, C['stone'], DG, n=10, a0=-math.pi / 2, a1=math.pi / 2, cap=False)
    disc(f, cx + 11, cz + az, r, D + 1.5, C['stone'], DG, -math.pi / 2, math.pi / 2, 10, r0=r - 1.1)
for (px, pz) in [(-4, -3.5), (-4, 3.5), (4, -3.5), (4, 3.5)]:
    box(f, cx + px - 1.1, cx + px + 1.1, D, D + 1.1, cz + pz - 1.1, cz + pz + 1.1, C['stone'], DG, skip='b')
# трапезная и кельи из кирпича
tx = 14
for z in (-9, 3):
    wall(tx - 16, z, tx + 16, z, 1.3, C['brick'], 1.0)
for x in (-16, -8, 0, 8, 16):
    wall(tx + x, -9, tx + x, 3, 1.3, C['brick'], 1.0)
for x in (-12, -4, 4, 12):
    box(f, tx + x - .7, tx + x + .7, D, D + .8, -3.7, -2.3, C['stoneG'], DG, skip='b')
# белокаменные надгробия некрополя и колодец
for k in range(7):
    box(f, -6 + k * 1.9, -6 + k * 1.9 + 1.0, D, D + .35, 9.2, 11.6, C['stoneG'], DG, skip='b')
cyl(f, 30, 10.5, 1.7, 1.7, D, D + .9, C['stone'], DG, n=12, cap=False); disc(f, 30, 10.5, 1.7, D + .9, C['stone'], DG, n=12, r0=1.0)
# мостки над раскопом
def bridge(x0, z0, x1, z1, w=3.0):
    dx, dz = x1 - x0, z1 - z0; l = math.hypot(dx, dz); a = math.atan2(dz, dx)
    wp = f.P((x0 + x1) / 2, 0, (z0 + z1) / 2); g = F(wp[0], wp[1], wp[2], YAW + a)
    box(g, -l / 2, l / 2, -.3, 0, -w / 2, w / 2, C['deck'], PV)
    for s_ in (-1, 1):
        vquad(g, -l / 2, s_ * w / 2, l / 2, s_ * w / 2, 0, 1.1, C['glass'], PV)
        box(g, -l / 2, l / 2, 1.1, 1.16, s_ * w / 2 - .05, s_ * w / 2 + .05, C['bronze'], PV)
bridge(-2, -PZh, -2, PZh); bridge(-PXh, 7.2, -2, 7.2); bridge(-2, -5.6, PXh, -5.6)
# ограждение галереи вокруг раскопа
for (x0, z0, x1, z1) in [(-PXh, -PZh, PXh, -PZh), (PXh, -PZh, PXh, PZh), (PXh, PZh, -PXh, PZh), (-PXh, PZh, -PXh, -PZh)]:
    vquad(f, x0, z0, x1, z1, 0, 1.1, C['glass'], PV)
# колонны, стекло, импосты
NX, NZ = 10, 5
xs = [-HX + 2 * HX * k / NX for k in range(NX + 1)]; zs = [-HZ + 2 * HZ * k / NZ for k in range(NZ + 1)]
col = lambda x, z: box(f, x - .32, x + .32, 0, H, z - .32, z + .32, C['white'], PV, skip='b')
for x in xs: col(x, -HZ); col(x, HZ)
for z in zs[1:-1]: col(-HX, z); col(HX, z)
def glazing(x0, z0, x1, z1, n, door=None):
    for k in range(n):
        a_, b_ = k / n, (k + 1) / n
        p0, p1 = (x0 + (x1 - x0) * a_, z0 + (z1 - z0) * a_), (x0 + (x1 - x0) * b_, z0 + (z1 - z0) * b_)
        vquad(f, p0[0], p0[1], p1[0], p1[1], .15, H, C['glass'], PV)
        if k: box(f, p0[0] - .07, p0[0] + .07, .15, H, p0[1] - .07, p0[1] + .07, C['steel'], PV, skip='tb')
    # цоколь и горизонтальный импост
    dx, dz = x1 - x0, z1 - z0; l = math.hypot(dx, dz); a = math.atan2(dz, dx)
    wp = f.P((x0 + x1) / 2, 0, (z0 + z1) / 2); g = F(wp[0], wp[1], wp[2], YAW + a)
    box(g, -l / 2, l / 2, 0, .15, -.1, .1, C['shoe'], PV, skip='b'); box(g, -l / 2, l / 2, 5.6, 5.72, -.06, .06, C['steel'], PV)
glazing(-HX, -HZ, HX, -HZ, NX * 2); glazing(HX, HZ, -HX, HZ, NX * 2); glazing(-HX, HZ, -HX, -HZ, NZ * 2); glazing(HX, -HZ, HX, HZ, NZ * 2)
# кровля: белая плита-рама с вылетом и стеклянные кессоны
OV = 2.8
for (x0, x1, z0, z1) in [(-HX - OV, HX + OV, -HZ - OV, -HZ + .5), (-HX - OV, HX + OV, HZ - .5, HZ + OV), (-HX - OV, -HX + .5, -HZ + .5, HZ - .5), (HX - .5, HX + OV, -HZ + .5, HZ - .5)]:
    box(f, x0, x1, H, H + 1.1, z0, z1, C['white'], PV)
for x in xs[1:-1]: box(f, x - .28, x + .28, H + .1, H + 1.0, -HZ + .5, HZ - .5, C['white'], PV)
for z in zs[1:-1]: box(f, -HX + .5, HX - .5, H + .1, H + 1.0, z - .28, z + .28, C['white'], PV)
for i_ in range(NX):
    for j_ in range(NZ):
        quad(f.P(xs[i_] + .28, H + .95, zs[j_] + .28), f.P(xs[i_] + .28, H + .95, zs[j_ + 1] - .28), f.P(xs[i_ + 1] - .28, H + .95, zs[j_ + 1] - .28), f.P(xs[i_ + 1] - .28, H + .95, zs[j_] + .28), C['glassL'], PV)
# главный вход — с верхней, северо-восточной стороны, в уровень с землёй: бронзовый портал
box(f, HX - .4, HX + 5.5, 4.6, 5.0, -6.5, 6.5, C['bronze'], PV)
for z in (-6.5, 6.3): box(f, HX - .4, HX + 5.5, 0, 4.6, z, z + .2, C['bronze'], PV, skip='b')
# к Ивановской площади рельеф падает на пять метров: туда спускается широкая лестница-амфитеатр
box(f, -HX - 5.5, -HX + .4, 4.6, 5.0, -6.5, 6.5, C['bronze'], PV)
for z in (-6.5, 6.3): box(f, -HX - 5.5, -HX + .4, 0, 4.6, z, z + .2, C['bronze'], PV, skip='b')
low = min(level(*f.P(-HX - M - 16, 0, z)[::2]) for z in (-11, 0, 11)) + .3 - Y0
NS = max(4, int(round(-low / .34))); RUN = 1.05
for k in range(NS):
    box(f, -HX - M - (k + 1) * RUN, -HX - M - k * RUN, yb - 3, -(k + 1) * (-low / NS) + (-low / NS) * 0, -11, 11, C['granite'], PV, skip='b') if False else \
    box(f, -HX - M - (k + 1) * RUN, -HX - M - k * RUN, yb - 3, -k * (-low / NS) - .02, -11, 11, C['granite'], PV, skip='b')
for k in range(0, NS, 2):                                                                       # места для сидения сбоку
    box(f, -HX - M - (k + 2) * RUN, -HX - M - k * RUN, -k * (-low / NS) - .02, -k * (-low / NS) + .42, 6.5, 11, C['wood'], PV, skip='b')
for s_ in (-11, 11):                                                                            # стеклянные перила лестницы
    quad(f.P(-HX - M, 0, s_), f.P(-HX - M - NS * RUN, low, s_), f.P(-HX - M - NS * RUN, low + 1.1, s_), f.P(-HX - M, 1.1, s_), C['glass'], PV)
STAIR = NS * RUN
print('stair steps', NS, 'rise', round(-low, 2))
pcm = f.P(0, 0, 0)
META[str(PV)] = dict(k='pavilion', t='Археологический павильон', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Один большой стеклянный зал, 91 на 46 метров и 12 метров в высоту, стоит на месте снесённого 14-го корпуса и накрывает весь раскоп сразу. Кровля тоже стеклянная, поэтому фундаменты видно и с променада на стене. Вход — со стороны Ивановской площади.')
META[str(DG)] = dict(k='dig', t='Раскоп под стеклом', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Внутри павильона открыт один общий раскоп: белокаменные фундаменты собора с апсидами, кирпичные стены трапезной и келий, надгробия монастырского некрополя. Над ними проходят мостки со стеклянным ограждением. Расположение кладок показано условно и требует заключения археологов.')

# ---------------------------------------------------------------- ярмарка
def chalet(g, i, roof, w=4.2, d=3.2):
    box(g, -w / 2, w / 2, 0, 2.5, -d / 2, d / 2, C['wood'], i, skip='b')
    box(g, -w / 2 + .35, w / 2 - .35, 1.0, 2.15, d / 2, d / 2 + .04, C['lamp'], i)                # освещённый прилавок
    box(g, -w / 2 - .1, w / 2 + .1, .92, 1.02, d / 2, d / 2 + .55, C['woodD'], i)
    e, r = .45, 3.75
    A_, B_ = (-w / 2 - e, 2.5, -d / 2 - e), (w / 2 + e, 2.5, -d / 2 - e); C_, D_ = (w / 2 + e, 2.5, d / 2 + e), (-w / 2 - e, 2.5, d / 2 + e)
    R0, R1 = (-w / 2 - e, r, 0), (w / 2 + e, r, 0)
    P = lambda p: g.P(*p)
    quad(P(A_), P(R0), P(R1), P(B_), roof, i); quad(P(D_), P(C_), P(R1), P(R0), roof, i)
    tri(P((-w / 2, 2.5, -d / 2)), P((-w / 2, 2.5, d / 2)), P((-w / 2, r - .1, 0)), C['woodD'], i); tri(P((w / 2, 2.5, -d / 2)), P((w / 2, r - .1, 0)), P((w / 2, 2.5, d / 2)), C['woodD'], i)
    box(g, -w / 2 - e, w / 2 + e, r - .02, r + .1, -.1, .1, C['lamp'], i)                           # гирлянда по коньку

def fir(g, i, Hh, R):
    cyl(g, 0, 0, R * .09, R * .08, 0, Hh * .12, C['trunk'], i, n=8, cap=False)
    tiers = 6
    for k in range(tiers):
        y0 = Hh * (.1 + .8 * k / tiers); y1 = Hh * (.1 + .8 * (k + 1.55) / tiers); r = R * (1 - k / (tiers + .6))
        cyl(g, 0, 0, r, r * .12, y0, min(y1, Hh * .97), C['fir'] if k % 2 == 0 else C['fir2'], i, n=14, cap=False)
        disc(g, 0, 0, r, y0, C['fir'], i, n=14)
        for q in range(10):                                                                     # огни
            t = 2 * math.pi * (q + .5 * k) / 10; rr = r * .93
            box(g, rr * math.cos(t) - .2, rr * math.cos(t) + .2, y0 + .15, y0 + .55, rr * math.sin(t) - .2, rr * math.sin(t) + .2, C['lamp'] if (q + k) % 3 else C['red'], i)
    cyl(g, 0, 0, .9, 0, Hh * .97, Hh * 1.06, C['gold'], i, n=5, cap=False); cyl(g, 0, 0, 0, .9, Hh * .9, Hh * .97, C['gold'], i, n=5, cap=False)

FS, FI = IDS['fairsob'], IDS['fairiv']
# Соборная площадь: большая ёлка и кольцо домиков
sx, sz = -1.3 * 8, 13.6 * 8
gs = F(sx, level(sx, sz) + .4, sz, 0)
cyl(gs, 0, 0, 8.6, 8.6, 0, .35, C['granite'], FS, n=24, cap=False); disc(gs, 0, 0, 8.6, .35, C['deck2'], FS, n=24); disc(gs, 0, 0, 8.6, .37, C['bronze'], FS, n=24, r0=8.25)
fir(F(sx, gs.y + .35, sz, 0), FS, 27, 7.2)
RS_ = 17.5
for k in range(10):
    t = 2 * math.pi * (k + .5) / 10
    if abs(math.sin(t)) < .2: continue                                                          # проходы с востока и запада
    x, z = sx + RS_ * math.cos(t), sz + RS_ * math.sin(t)
    chalet(F(x, level(x, z) + .4, z, math.atan2(sz - z, sx - x) - math.pi / 2), FS, C['roofG'] if k % 2 else C['roofR'], w=3.8, d=2.8)
META[str(FS)] = dict(k='fairsob', t='Ёлка на Соборной площади', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Главная кремлёвская ёлка каждый год стоит на Соборной площади. В проекте вокруг неё — кольцо из восьми небольших домиков, входы в соборы остаются свободными.')
# Ивановская площадь: каток и два ряда домиков
ix, iz, ia = 11.0 * 8, 5.6 * 8, math.radians(-16)
gi = F(ix, level(ix, iz) + .42, iz, ia)
box(gi, -17, 17, 0, .28, -8, 8, C['white'], FI, top=C['ice'], skip='b')
box(gi, -16.4, 16.4, .28, .3, -7.4, 7.4, C['iceL'], FI, skip='b')
for (x0, z0, x1, z1) in [(-17, -8, 17, -8), (17, -8, 17, 8), (17, 8, -17, 8), (-17, 8, -17, -8)]:
    vquad(gi, x0, z0, x1, z1, .28, 1.3, C['glass'], FI)
for (x0, x1, z0, z1) in [(-17, 17, -8.08, -7.92), (-17, 17, 7.92, 8.08), (-17.08, -16.92, -8, 8), (16.92, 17.08, -8, 8)]:
    box(gi, x0, x1, 1.3, 1.37, z0, z1, C['bronze'], FI)
for row in (-1, 1):
    for k in range(7):
        lx = -16.5 + k * 5.5; lz = row * 13.2
        wp = gi.P(lx, 0, lz)
        chalet(F(wp[0], level(wp[0], wp[2]) + .4, wp[2], ia + (math.pi if row > 0 else 0)), FI, C['roofG'] if (k + (row > 0)) % 2 else C['roofR'])
# входная арка и стеклянный павильон-чайная
for s_ in (-1, 1): box(gi, -23.3, -22.9, 0, 5.2, s_ * 4.2 - .2, s_ * 4.2 + .2, C['bronze'], FI, skip='b')
box(gi, -23.3, -22.9, 5.2, 5.6, -4.4, 4.4, C['bronze'], FI); box(gi, -23.35, -22.85, 4.9, 5.1, -4.0, 4.0, C['lamp'], FI)
box(gi, 21, 29, 0, .3, -4, 4, C['granite'], FI, skip='b')
for (x, z) in [(21.2, -3.8), (28.8, -3.8), (21.2, 3.8), (28.8, 3.8)]: box(gi, x - .12, x + .12, .3, 4.0, z - .12, z + .12, C['steel'], FI)
box(gi, 20.4, 29.6, 4.0, 4.35, -4.6, 4.6, C['white'], FI)
for (x0, z0, x1, z1) in [(21.2, -3.8, 28.8, -3.8), (28.8, -3.8, 28.8, 3.8), (28.8, 3.8, 21.2, 3.8), (21.2, 3.8, 21.2, -3.8)]:
    vquad(gi, x0, z0, x1, z1, .3, 4.0, C['glass'], FI)
box(gi, 23, 27, .3, 1.3, -1.2, 1.2, C['wood'], FI); box(gi, 23, 27, 1.3, 1.36, -1.3, 1.3, C['lamp'], FI)
for k in range(6):                                                                              # фонари вдоль катка
    for s_ in (-1, 1):
        x = -15 + k * 6
        box(gi, x - .07, x + .07, .28, 4.2, s_ * 9.6 - .07, s_ * 9.6 + .07, C['shoe'], FI); box(gi, x - .3, x + .3, 4.2, 4.6, s_ * 9.6 - .3, s_ * 9.6 + .3, C['lamp'], FI)
META[str(FI)] = dict(k='fairiv', t='Ярмарка и каток на Ивановской площади', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='Каток 34 на 16 метров со стеклянным бортом, по обе стороны — два ряда по семь домиков лицом ко льду. С запада — входная арка, с востока — стеклянный павильон-чайная. Всё сборное: весной площадь снова свободна.')

# ---------------------------------------------------------------- стелы на месте могил
ST = IDS['steles']
meta = json.load(open('/home/claude/work/models/meta.json'))
gp = [meta[str(t)]['c']['2030'] for t in range(119, 131)]
gp.sort(key=lambda c: c[0])
a_line = math.atan2(gp[-1][2] - gp[0][2], gp[-1][0] - gp[0][0])
for c in gp:
    x, z = c[0] * 8, c[2] * 8
    g = F(x, level(x, z) + .45, z, a_line)
    box(g, -.75, .75, 0, .12, -.3, .3, C['granite'], ST, skip='b')
    for s_ in (-.68, .62): box(g, s_, s_ + .06, .12, 2.3, -.05, .05, C['bronze'], ST)
    box(g, -.68, .68, 2.3, 2.36, -.05, .05, C['bronze'], ST)
    vquad(g, -.62, 0, .62, 0, .12, 2.3, C['glass'], ST)
    box(g, -.5, .5, 1.25, 1.95, -.02, .02, C['white'], ST)
mc = gp[len(gp) // 2]
META[str(ST)] = dict(k='steles', t='Двенадцать стел', d='Идея для обсуждения', s='Проект', g='Открытый город',
    h='На месте двенадцати могил за Мавзолеем — стеклянные стелы. На каждой написано, кто здесь лежал и что он сделал, со ссылками на документы.')

# газон-заплатка: показывается, когда павильон выключен (рельеф под ним вырезан)
LP = 209; IDS['lawnpatch'] = LP
x0_, x1_, hz_ = -HX - M - STAIR - .3, HX + M - .2, HZ + M - .2
nx_, nz_ = 28, 14
f00 = F(pc[0], 0, pc[1], YAW)
def gp_(i_, j_):
    lx, lz = x0_ + (x1_ - x0_) * i_ / nx_, -hz_ + 2 * hz_ * j_ / nz_
    wx, _, wz = f00.P(lx, 0, lz); return (wx, level(wx, wz) + .36, wz)
for i_ in range(nx_):
    for j_ in range(nz_):
        quad(gp_(i_, j_), gp_(i_, j_ + 1), gp_(i_ + 1, j_ + 1), gp_(i_ + 1, j_), mat(0xa6b979), LP)
META[str(LP)] = dict(k='lawnpatch', t='Сквер на месте 14-го корпуса', d='После 2016 года', s='Сквер', g='Сад и город', h='Сквер разбит на месте разобранного 14-го корпуса.')

# ---------------------------------------------------------------- посетители музея в Арсенале (масштабные фигуры)
PP = 210; IDS['people'] = PP
ATR = (-77, 24.77, -236, math.radians(-70))      # система двора Арсенала из атласа: x — вдоль двора, z — поперёк
def person(lx, lz, yaw, h=1.72, col=None, col2=None):
    col = col or mat(0xece7dc); col2 = col2 or mat(0xcfc8ba)
    f0 = F(*ATR); wx, wy, wz = f0.P(lx, .08, lz)
    f = F(wx, wy, wz, ATR[3] + math.radians(yaw)); k = h / 1.72
    for sx in (-.085, .085):
        box(f, (sx - .065) * k, (sx + .065) * k, 0, .86 * k, -.08 * k, .08 * k, col2, PP)
    box(f, -.2 * k, .2 * k, .86 * k, 1.44 * k, -.11 * k, .11 * k, col, PP)
    for sx in (-.25, .25):
        box(f, (sx - .045) * k, (sx + .045) * k, .88 * k, 1.42 * k, -.055 * k, .055 * k, col, PP)
    cyl(f, 0, 0, .05 * k, .05 * k, 1.44 * k, 1.5 * k, col2, PP, 6, cap=False)
    cyl(f, 0, 0, .1 * k, .105 * k, 1.5 * k, 1.63 * k, col2, PP, 8, cap=False)
    cyl(f, 0, 0, .105 * k, .07 * k, 1.63 * k, 1.73 * k, col2, PP, 8)
for lx, lz, yaw, h in [(-93.2, 6.4, 12, 1.74), (-89.3, -3.0, 95, 1.66), (-83.0, -2.3, 70, 1.8), (-80.1, -2.7, 88, 1.7), (-72.5, 2.9, 5, 1.76),
                       (-66.6, -.8, 110, 1.62), (-60.9, -4.4, 92, 1.71), (-58.5, -4.1, 80, 1.82), (-58.1, -3.7, 100, 1.2), (-53.7, -2.7, 84, 1.68),
                       (-54.6, 3.7, 185, 1.77), (-39.3, -2.6, 75, 1.73), (-21.4, -.5, 90, 1.7), (-12.4, .7, -88, 1.79), (-11.8, .4, -70, 1.25),
                       (2.6, .6, -92, 1.66), (17.2, -.4, 95, 1.75), (30.5, 1.2, 15, 1.7), (71.0, 2.4, 40, 1.72), (81.5, -1.2, -100, 1.64)]:
    person(lx, lz, yaw, h)
META[str(PP)] = dict(k='people', t='Музей истории ГУЛАГа и политических репрессий', d='Авторская концепция', s='Проект', g='Музейный проект',
    h='«Право на имя». Во дворе Арсенала под стеклянной кровлей — павильон на шесть залов, галерея предметов, лекторий и читальня.')

# ---------------------------------------------------------------- запись
arr = np.zeros(len(V), dtype=[('p', '<f4', 3), ('n', '<f4', 3), ('c', '<u4'), ('i', '<f4')])
for k, v in enumerate(V): arr[k] = ((v[0], v[1], v[2]), (v[3], v[4], v[5]), v[6], v[7])
arr.tofile('/home/claude/work/raw/extra.bin')
P = np.array([v[:3] for v in V]); I = np.array([v[7] for v in V])
for k, i in IDS.items():
    m = I == i; b = P[m]
    if not len(b): continue
    META[str(i)]['c'] = {'2030': [round(float((b[:, 0].min() + b[:, 0].max()) / 2), 2), round(float(b[:, 1].max()), 2), round(float((b[:, 2].min() + b[:, 2].max()) / 2), 2), round(float(max(np.ptp(b[:, 0]), np.ptp(b[:, 2]))), 1)]}
    print(k, i, 'tris', m.sum() // 3, META[str(i)]['c']['2030'])
META[str(WD)]['c']['2030'][:3] = [-4.6, 2.3, 34.1]
CLIP = dict(c=[pc[0] * S, pc[1] * S], yaw=YAW, x0=(-HX - M - STAIR - .3) * S, x1=(HX + M - .2) * S, hz=(HZ + M - .2) * S)
json.dump(dict(ids=IDS, meta=META, spots=SPOTS, clip=CLIP), open('/home/claude/work/raw/extra.json', 'w'), ensure_ascii=False)
print('verts', len(V))
