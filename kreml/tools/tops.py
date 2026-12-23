# Навершия башен крупным планом: рубиновые звёзды и двуглавые орлы.
# В атласе это условные фигуры из 50–300 треугольников; здесь они собраны подробно.
# Пишет raw/tops.bin (формат атласа: x,y,z,nx,ny,nz,цвет|вид,id — уже в единицах модели, 1 = 8 м)
# и raw/tops.json (центры и направления для камер).
#   id 300+t — звезда башни t (1938, сегодня, проект)
#   id 400+t — орёл на высоте шпиля 1913 года
#   id 500+t — орёл на высоте шпиля проекта
# Орёл — обобщённый образ гербового орла, не обмерная реконструкция конкретной башни.
import json, math
import numpy as np

V = []
def mat(hexv, kind=0):
    return ((hexv >> 16) & 255) | (((hexv >> 8) & 255) << 8) | ((hexv & 255) << 16) | (kind << 24)

GOLD, GOLD_L, GOLD_D, GOLD_DD = mat(0xe9a42e, 2), mat(0xf1ba58, 2), mat(0xcf8a25, 2), mat(0xb67520, 2)
RUBY, RUBY_L, RUBY_D = mat(0xb3141f, 5), mat(0xd02a2a, 5), mat(0x8f0d1a, 5)

class T:
    "Местная система навершия: x — вправо для зрителя снаружи, y — вверх, z — к зрителю (наружу от Кремля)."
    def __init__(s, o, n, k=1.0):
        s.o, s.k = np.array(o, float), k
        s.r = np.array([n[1], 0, -n[0]]); s.u = np.array([0, 1.0, 0]); s.f = np.array([n[0], 0, n[1]])
    def __call__(s, p):
        return s.o + s.k * (p[0] * s.r + p[1] * s.u + p[2] * s.f)

def tri(t, a, b, c, col, i):
    a, b, c = t(a), t(b), t(c)
    n = np.cross(b - a, c - a); l = np.linalg.norm(n)
    if l < 1e-12: return
    n /= l
    for p in (a, b, c): V.append((p[0], p[1], p[2], n[0], n[1], n[2], col, i))
def quad(t, a, b, c, d, col, i): tri(t, a, b, c, col, i); tri(t, a, c, d, col, i)

def lathe(t, cx, cz, prof, col, i, n=12, y0=0.0):
    "Тело вращения вокруг вертикали: prof — [(радиус, высота), …] снизу вверх."
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda r, h, a: (cx + r * math.cos(a), y0 + h, cz + r * math.sin(a))
            if r0 < 1e-6: tri(t, p(0, h0, 0), p(r1, h1, a1), p(r1, h1, a0), col, i)
            elif r1 < 1e-6: tri(t, p(r0, h0, a0), p(r0, h0, a1), p(0, h1, 0), col, i)
            else: quad(t, p(r0, h0, a0), p(r0, h0, a1), p(r1, h1, a1), p(r1, h1, a0), col, i)

def ellipsoid(t, c, r, col, i, nu=10, nv=6, rot=0.0, col2=None):
    "Эллипсоид; rot — поворот в плоскости фигуры (вокруг z), градусы."
    cr, sr = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    def p(a, b):  # a — долгота вокруг длинной оси x, b — вдоль x
        x, y, z = r[0] * math.cos(b), r[1] * math.sin(b) * math.cos(a), r[2] * math.sin(b) * math.sin(a)
        return (c[0] + x * cr - y * sr, c[1] + x * sr + y * cr, c[2] + z)
    for j in range(nv):
        b0, b1 = math.pi * j / nv, math.pi * (j + 1) / nv
        for k in range(nu):
            a0, a1 = 2 * math.pi * k / nu, 2 * math.pi * (k + 1) / nu
            cc = col2 if (col2 is not None and (j + k) % 2) else col
            if j == 0: tri(t, p(0, 0), p(a0, b1), p(a1, b1), cc, i)
            elif j == nv - 1: tri(t, p(a0, b0), p(0, math.pi), p(a1, b0), cc, i)
            else: quad(t, p(a0, b0), p(a0, b1), p(a1, b1), p(a1, b0), cc, i)

def tube(t, pts, rad, col, i, n=8, flat=1.0):
    "Трубка по ломаной в плоскости фигуры; flat < 1 сплющивает по толщине."
    pts = [np.array(p, float) for p in pts]
    rings = []
    for k, p in enumerate(pts):
        d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]; d /= np.linalg.norm(d)
        a = np.array([-d[1], d[0], 0.0]); nl = np.linalg.norm(a)
        a = a / nl if nl > 1e-9 else np.array([1.0, 0, 0])
        b = np.cross(d, a)
        rings.append([p + rad[k] * (math.cos(2 * math.pi * q / n) * a + flat * math.sin(2 * math.pi * q / n) * b) for q in range(n)])
    for k in range(len(rings) - 1):
        for q in range(n):
            quad(t, rings[k][q], rings[k][(q + 1) % n], rings[k + 1][(q + 1) % n], rings[k + 1][q], col, i)
    for ring, p, s in ((rings[0], pts[0], 1), (rings[-1], pts[-1], -1)):
        for q in range(n):
            if s > 0: tri(t, p, ring[(q + 1) % n], ring[q], col, i)
            else: tri(t, p, ring[q], ring[(q + 1) % n], col, i)

def bar(t, p, q, w, col, i):
    "Рёбрышко квадратного сечения между двумя точками."
    p, q = np.array(p, float), np.array(q, float)
    d = q - p; d /= np.linalg.norm(d)
    a = np.cross(d, [0, 0, 1.0]);
    if np.linalg.norm(a) < 1e-6: a = np.cross(d, [0, 1.0, 0])
    a /= np.linalg.norm(a); b = np.cross(d, a)
    c = [(a + b) * w / 2, (-a + b) * w / 2, (-a - b) * w / 2, (a - b) * w / 2]
    for k in range(4):
        quad(t, p + c[k], p + c[(k + 1) % 4], q + c[(k + 1) % 4], q + c[k], col, i)

def prism(t, poly, z0, z1, col, i, bulge=0.0, col_side=None, both=True):
    "Выпуклый контур в плоскости фигуры, выдавленный по толщине; bulge — «гребень» на лицевой и оборотной стороне."
    m = len(poly); cx, cy = sum(p[0] for p in poly) / m, sum(p[1] for p in poly) / m
    cs = col if col_side is None else col_side
    for k in range(m):
        a, b = poly[k], poly[(k + 1) % m]
        tri(t, (cx, cy, z1 + bulge), (a[0], a[1], z1), (b[0], b[1], z1), col, i)
        if both: tri(t, (cx, cy, z0 - bulge), (b[0], b[1], z0), (a[0], a[1], z0), col, i)
        quad(t, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), cs, i)

def leaf(t, base, ang, L, w, z0, z1, col, i, bulge=0.005, col_side=None, both=True):
    "Перо: вытянутый лист от основания по направлению ang (градусы)."
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    loc = [(0, -.3 * w), (.25 * L, -.5 * w), (.7 * L, -.42 * w), (.93 * L, -.2 * w), (L, 0), (.93 * L, .2 * w), (.7 * L, .42 * w), (.25 * L, .5 * w), (0, .3 * w)]
    poly = [(base[0] + u * c - v * s, base[1] + u * s + v * c) for u, v in loc]
    # гребень пера: веер из точки на оси
    m = len(poly); ax = (base[0] + .45 * L * c, base[1] + .45 * L * s)
    cs = col if col_side is None else col_side
    for k in range(m):
        a, b = poly[k], poly[(k + 1) % m]
        tri(t, (ax[0], ax[1], z1 + bulge), (a[0], a[1], z1), (b[0], b[1], z1), col, i)
        if both: tri(t, (ax[0], ax[1], z0 - bulge), (b[0], b[1], z0), (a[0], a[1], z0), col, i)
        quad(t, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), cs, i)

def cross(t, x, y, z, h, col, i, w=None):
    w = w or h * 0.16
    prism(t, [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)], z - w / 2, z + w / 2, col, i)
    prism(t, [(x - h * .3, y + h * .58), (x + h * .3, y + h * .58), (x + h * .3, y + h * .58 + w), (x - h * .3, y + h * .58 + w)], z - w / 2, z + w / 2, col, i)

# ---------------------------------------------------------------- звезда
def star(t, R, i):
    r = 0.382 * R; th = 0.2 * R; hc = r + 0.17
    # шпиль-подставка и шаровая опора
    lathe(t, 0, 0, [(.017, 0), (.017, .05), (.032, .058), (.038, .072), (.03, .086), (.014, .096), (.012, hc - r + .01)], GOLD, i, 10)
    C = (0, hc); out, inn = [], []
    for k in range(5):
        a = math.radians(90 + 72 * k); out.append((C[0] + R * math.cos(a), C[1] + R * math.sin(a)))
        a = math.radians(90 + 36 + 72 * k); inn.append((C[0] + r * math.cos(a), C[1] + r * math.sin(a)))
    for s in (1, -1):
        A = (C[0], C[1], s * th)
        for k in range(5):
            T0, N0, T1 = out[k], inn[k], out[(k + 1) % 5]
            p0, p1, p2 = (T0[0], T0[1], 0), (N0[0], N0[1], 0), (T1[0], T1[1], 0)
            if s > 0: tri(t, A, p0, p1, RUBY_L, i); tri(t, A, p1, p2, RUBY_D, i)
            else: tri(t, A, p1, p0, RUBY_D, i); tri(t, A, p2, p1, RUBY_L, i)
        # золочёный каркас: рёбра от центра к лучам и ко впадинам
        e = 1.012
        for k in range(5):
            bar(t, (A[0], A[1], A[2] * e), (out[k][0], out[k][1], 0), .0105, GOLD_L, i)
            bar(t, (A[0], A[1], A[2] * e), (inn[k][0], inn[k][1], 0), .007, GOLD, i)
        # розетка в центре
        lathe_z(t, C, s, th, i)
    for k in range(5):  # контур
        bar(t, (out[k][0], out[k][1], 0), (inn[k][0], inn[k][1], 0), .0125, GOLD, i)
        bar(t, (inn[k][0], inn[k][1], 0), (out[(k + 1) % 5][0], out[(k + 1) % 5][1], 0), .0125, GOLD, i)
        ellipsoid(t, (out[k][0], out[k][1], 0), (.011, .011, .011), GOLD_L, i, 6, 4)
    return hc

def lathe_z(t, C, s, th, i):
    "Золочёная розетка на вершине пирамиды звезды."
    n = 10; r0, r1 = .026, .0
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0 = (C[0] + r0 * math.cos(a0), C[1] + r0 * math.sin(a0), s * (th * .93))
        p1 = (C[0] + r0 * math.cos(a1), C[1] + r0 * math.sin(a1), s * (th * .93))
        ap = (C[0], C[1], s * (th * 1.09))
        if s > 0: tri(t, ap, p0, p1, GOLD_L, i)
        else: tri(t, ap, p1, p0, GOLD_L, i)

# ---------------------------------------------------------------- орёл
def crown(t, x, y, z, k, i, cross_h=.045):
    "Корона: обруч, пять дуг-долек, держава с крестом."
    lathe(t, x, z, [(.030 * k, 0), (.034 * k, .004 * k), (.034 * k, .016 * k), (.029 * k, .02 * k), (.036 * k, .034 * k), (.034 * k, .05 * k), (.022 * k, .064 * k), (.008 * k, .07 * k), (.012 * k, .078 * k), (.008 * k, .086 * k), (0, .088 * k)],
          GOLD_L, i, 10, y)
    cross(t, x, y + .086 * k, z, cross_h * k, GOLD_L, i)

def eagle(t, i):
    # подставка: стержень с перехватом и шар-«яблоко»
    lathe(t, 0, 0, [(.019, 0), (.019, .07), (.034, .078), (.04, .092), (.03, .104), (.016, .112), (.016, .14)], GOLD_D, i, 10)
    ellipsoid(t, (0, .185, 0), (.062, .062, .062), GOLD_L, i, 10, 6, 90, GOLD)
    # хвост
    for k in range(-3, 4):
        leaf(t, (0, .40), -90 + k * 16, .2 - abs(k) * .016, .074, -.012, .012, GOLD_D if k % 2 else GOLD, i, .006)
    for k in (-1, 0, 1):
        leaf(t, (0, .41), -90 + k * 20, .1, .06, .012, .026, GOLD_L, i, .005, both=False)
        leaf_back(t, (0, .41), -90 + k * 20, .1, .06, -.026, -.012, GOLD_L, i, .005)
    # крылья
    PA = [58, 46.5, 35, 23.5, 12, .5, -11, -22.5, -34]
    PL = [.36, .41, .44, .45, .44, .41, .37, .32, .27]
    for sg in (1, -1):
        sh = (sg * .125, .60)
        for k, (a, L) in enumerate(zip(PA, PL)):
            ang = a if sg > 0 else 180 - a
            c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            leaf(t, (sh[0] + .055 * c, sh[1] + .055 * s), ang, L, .082, -.011, .011, GOLD if k % 2 else GOLD_D, i, .007)
        for layer, (angs, L, w, st, z0, z1, col) in enumerate((
                ([52, 39, 26, 13, 0, -13, -26], .235, .074, .03, .011, .026, (GOLD_L, GOLD)),
                ([44, 28, 12, -4, -20], .14, .07, .012, .026, .04, (GOLD_L, GOLD_L)))):
            for k, a in enumerate(angs):
                ang = a if sg > 0 else 180 - a
                c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
                b = (sh[0] + st * c, sh[1] + st * s)
                leaf(t, b, ang, L, w, z0, z1, col[k % 2], i, .006, both=False)
                leaf_back(t, b, ang, L, w, -z1, -z0, col[k % 2], i, .006)
        ellipsoid(t, (sh[0] + sg * .02, sh[1] + .012, 0), (.105, .06, .052), GOLD_L, i, 8, 6, 24 * sg, GOLD)
    # лапы, скипетр и держава
    for sg in (1, -1):
        tube(t, [(sg * .05, .43, 0), (sg * .12, .36, 0), (sg * .185, .295, 0)], [.04, .028, .02], GOLD, i, 8, .8)
        for a in (-128, -92, -52):
            ang = a if sg > 0 else 180 - a
            leaf(t, (sg * .185, .30), ang, .075, .024, -.008, .008, GOLD_D, i, .004)
    tube(t, [(-.15, .225, .018), (-.305, .56, .018)], [.0095, .0095], GOLD_L, i, 6)
    ellipsoid(t, (-.312, .578, .018), (.03, .02, .02), GOLD_L, i, 8, 5, 115)
    cross(t, -.3215, .598, .018, .04, GOLD_L, i)
    ellipsoid(t, (.2, .245, .018), (.046, .046, .046), GOLD_L, i, 10, 6, 90, GOLD)
    lathe(t, .2, .018, [(.047, .24), (.049, .245), (.047, .25)], GOLD_D, i, 10)
    cross(t, .2, .29, .018, .055, GOLD_L, i)
    # тело и щит на груди
    ellipsoid(t, (0, .535, 0), (.18, .108, .062), GOLD, i, 12, 8, 90, GOLD_D)
    for s in (1, -1):
        shield = [(-.058, .615), (.058, .615), (.058, .525), (.03, .468), (0, .448), (-.03, .468), (-.058, .525)]
        inner = [(-.04, .6), (.04, .6), (.04, .53), (0, .472), (-.04, .53)]
        if s > 0:
            prism(t, shield, .05, .07, GOLD_L, i, .004, both=False); prism(t, inner, .07, .078, GOLD_DD, i, .006, both=False)
        else:
            prism_back(t, shield, -.07, -.05, GOLD_L, i, .004); prism_back(t, inner, -.078, -.07, GOLD_DD, i, .006)
    # шеи, головы, клювы, малые короны
    for sg in (1, -1):
        tube(t, [(sg * .03, .67, 0), (sg * .045, .76, 0), (sg * .075, .83, 0), (sg * .105, .868, 0)], [.054, .043, .037, .034], GOLD, i, 8, .95)
        ellipsoid(t, (sg * .122, .878, 0), (.054, .042, .044), GOLD_L, i, 10, 6, 6 * sg, GOLD)
        tube(t, [(sg * .162, .886, 0), (sg * .212, .882, 0), (sg * .243, .853, 0)], [.022, .014, .002], GOLD_D, i, 6)
        tube(t, [(sg * .16, .862, 0), (sg * .216, .838, 0)], [.014, .002], GOLD_D, i, 6)
        tube(t, [(sg * .17, .872, 0), (sg * .232, .876, 0)], [.004, .001], RUBY_L, i, 4)
        for z in (.037, -.037): ellipsoid(t, (sg * .14, .89, z), (.008, .008, .008), mat(0x3a2a14, 2), i, 6, 4)
        crown(t, sg * .115, .916, 0, .95, i)
    # большая корона и ленты
    crown(t, 0, .985, 0, 1.7, i, .05)
    for sg in (1, -1):
        tube(t, [(sg * .05, .995, 0), (sg * .1, .985, 0), (sg * .125, 1.015, 0), (sg * .105, 1.04, 0)], [.009, .008, .007, .003], GOLD, i, 5, .5)
    return .56

def leaf_back(t, base, ang, L, w, z0, z1, col, i, bulge):
    "Перо оборотной стороны: гребень смотрит назад."
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    loc = [(0, -.3 * w), (.25 * L, -.5 * w), (.7 * L, -.42 * w), (.93 * L, -.2 * w), (L, 0), (.93 * L, .2 * w), (.7 * L, .42 * w), (.25 * L, .5 * w), (0, .3 * w)]
    poly = [(base[0] + u * c - v * s, base[1] + u * s + v * c) for u, v in loc]
    m = len(poly); ax = (base[0] + .45 * L * c, base[1] + .45 * L * s)
    for k in range(m):
        a, b = poly[k], poly[(k + 1) % m]
        tri(t, (ax[0], ax[1], z0 - bulge), (b[0], b[1], z0), (a[0], a[1], z0), col, i)
        quad(t, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), col, i)

def prism_back(t, poly, z0, z1, col, i, bulge):
    m = len(poly); cx, cy = sum(p[0] for p in poly) / m, sum(p[1] for p in poly) / m
    for k in range(m):
        a, b = poly[k], poly[(k + 1) % m]
        tri(t, (cx, cy, z0 - bulge), (b[0], b[1], z0), (a[0], a[1], z0), col, i)
        quad(t, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), col, i)

# ---------------------------------------------------------------- расстановка по башням
def tops(year):
    a = np.fromfile(f'/home/claude/work/raw/{year}.bin', dtype=np.float32).reshape(-1, 8)
    out = {}
    for tid in (3, 13, 15, 18, 21):
        v = a[a[:, 7].astype(int) == tid]; top = v[:, 1].max(); s = v[v[:, 1] > top - .25]
        out[tid] = (float(np.median(s[:, 0])), float(top), float(np.median(s[:, 2])))
    return out

NAMES = {3: 'Водовзводная', 13: 'Спасская', 15: 'Никольская', 18: 'Троицкая', 21: 'Боровицкая'}
SPAN = {13: 3.75, 15: 3.75, 18: 3.5, 21: 3.2, 3: 3.0}      # размах лучей звёзд, м
ESC = {13: .37, 15: .37, 18: .35, 21: .33}                  # высота орла в единицах модели (около 3 м)
CENTER = (-4.0, 2.0)
t26, t13 = tops(2026), tops(1913)
INFO = {}
for tid in (3, 13, 15, 18, 21):
    x, top, z = t26[tid]
    n = np.array([x - CENTER[0], z - CENTER[1]]); n /= np.linalg.norm(n)
    base = top - .5
    R = SPAN[tid] / 1.902 / 8
    hc = star(T((x, base, z), n), R, 300 + tid)
    INFO[tid] = dict(name=NAMES[tid], n=[round(float(n[0]), 4), round(float(n[1]), 4)], star=[round(x, 3), round(base + hc, 3), round(z, 3)], r=round(R, 3))
    if tid in ESC:
        k = ESC[tid]
        x3, top3, z3 = t13[tid]
        eagle(T((x3, top3 - .45, z3), n, k), 400 + tid)
        cy = eagle(T((x, base, z), n, k), 500 + tid)
        INFO[tid]['eagle'] = [round(x, 3), round(base + cy * k, 3), round(z, 3)]
        INFO[tid]['h'] = round(1.15 * k, 3)

arr = np.zeros(len(V), dtype=[('p', '<f4', 3), ('n', '<f4', 3), ('c', '<u4'), ('i', '<f4')])
for k, v in enumerate(V): arr[k] = ((v[0], v[1], v[2]), (v[3], v[4], v[5]), v[6], v[7])
arr.tofile('/home/claude/work/raw/tops.bin')
json.dump(INFO, open('/home/claude/work/raw/tops.json', 'w'), ensure_ascii=False)
I = np.array([v[7] for v in V])
for i in sorted(set(I.tolist())): print(int(i), 'tris', int((I == i).sum() // 3))
print(json.dumps(INFO, ensure_ascii=False))
