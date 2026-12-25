"""Data-analyse en data science: a landscape of columns that rises out of a cloud of points."""
import math
import random

import props
from lib import *

KEY = 'data'
A, B = (rgb(h) for h in WORLDS[KEY])


def height(x, y):
    """The landscape, 0..1 over -1..1."""
    g = lambda a, b, s, k: k * math.exp(-((x - a) ** 2 + (y - b) ** 2) / s)
    r = g(.35, .3, .12, .95) + g(-.28, .5, .13, .7) + g(-.02, -.12, .09, .5) + g(.72, -.3, .08, .55) + g(-.62, -.2, .1, .42) + g(.2, -.7, .07, .32)
    return .09 + r + .05 * math.sin(x * 9 + y * 5) * (.3 + r) + .02 * math.sin(x * 23 - y * 17)


def mats():
    return dict(dark=metal((.05, .054, .057), .28), edge=metal((.22, .25, .26), .2, 'body', .3), mid=metal((.03, .13, .15), .26, 'accent', .3), acc=metal(mix(A, (.1, .75, .9), .3), .22, 'accent', .3),
                hot=glow(mix(A, (.1, .8, 1), .3), .95, 5), pt=glow(mix(A, B, .4), .95, 3), glass=glass((.93, .99, 1), .02, 1.45, .2))


_cols = {}


def column(w, mat, M):
    """A bevelled bar of height 1 standing on z = 0, shared by all columns of one material."""
    key = (w, mat.name, LOD, id(bpy.context.scene.collection))
    b = w * .09
    h = 1.0
    sc = M.to_scale().z
    c = min(b / max(sc, .01), .4)
    s = w / 2
    rings = [(s, 0), (s, h - c), (s - b * .35, h - c * .35), (s - b, h)]
    v, f = [], []
    for r, z in rings:
        k = min(b, r * .5)
        v += [(r - k, -r, z), (r, -r + k, z), (r, r - k, z), (r - k, r, z), (-r + k, r, z), (-r, r - k, z), (-r, -r + k, z), (-r + k, -r, z)] if film() else [(r, -r, z), (r, r, z), (-r, r, z), (-r, -r, z)]
    n = len(v) // len(rings)
    for j in range(len(rings) - 1):
        f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    f.append(tuple(range(3 * n, 4 * n)))
    return obj('column', v, f, mat, M, angle=28)


def field(P, m, n, size=1.0, rise=lambda x, y: 1.0, split=True, floor=0.0, peak=.62):
    """The columns. rise() scales the height per place; split puts the quarters in open_1..open_4."""
    pitch = 2 * size / n
    for i in range(n):
        for j in range(n):
            x, y = (i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1
            h = height(x, y)
            k = rise(x, y)
            z = max(.03, h * k * .95)
            mat = m['hot'] if h > peak and k > .8 and (i * 7 + j * 3) % 5 == 0 else m['acc'] if h * k > .5 else m['mid'] if h * k > .2 else m['dark']
            q = f'open_{1 + (x > 0) + 2 * (y > 0)}' if split else 'hero'
            P.add(q, column(pitch * .84, mat, X((x * size, y * size, floor), (0, 0, 0), (1, 1, z))))


def plate(P, m, size=1.0, floor=0.0):
    s = 2 * size + .12
    P.add('hero', prism(rrect(s, s, .07, pick(8, 5)), .07, m['dark'], X((0, 0, floor - .04), (90, 0, 0)), .012))
    P.add('hero', frame(rrect(s - .02, s - .02, .065, pick(8, 5)), rrect(s - .045, s - .045, .055, pick(8, 5)), .012, m['acc'], X((0, 0, floor - .002), (90, 0, 0)), .002))
    P.add('hero', prism(rrect(s - .2, s - .2, .05, pick(8, 5)), .05, m['edge'], X((0, 0, floor - .1), (90, 0, 0)), .01))
    for x in (-1, 1):
        for i in range(5):
            P.add('hero', screw(.013, m['edge'], X((x * (.2 + .2 * i) if False else (i - 2) * .42 * size, -s / 2 - .004, floor - .04))) if x < 0 else screw(.013, m['edge'], X((-s / 2 - .004, (i - 2) * .42 * size, floor - .04), (0, 0, -90))))


def cloud(P, name, m, count, seed, fn, size=.012):
    """Points at places given by fn(random)."""
    rnd = random.Random(seed)
    src = [sphere(1, k, X((0, 0, -60)), pick(3, 1)) for k in (m['pt'], m['edge'], m['hot'])]
    for _ in range(count):
        o = copy(src[rnd.choice((0, 0, 1, 2))], X(fn(rnd), scale=size * rnd.uniform(.45, 1.5)))
        P.add(name, o)
    for o in src:
        bpy.data.objects.remove(o)


def above(size, floor, lift, thin=1.6):
    """Points over the landscape: dense just above it, thinner higher up."""
    def fn(r):
        x, y = r.uniform(-1, 1), r.uniform(-1, 1)
        t = r.random() ** thin
        return ((x + r.uniform(-.1, .1) * t * 3) * size, (y + r.uniform(-.1, .1) * t * 3) * size, floor + height(x, y) * .95 + .05 + t * lift)
    return fn


def model():
    P, m = Parts(), mats()
    f = -.42
    plate(P, m, .92, f)
    field(P, m, 24, .92, floor=f)
    cloud(P, 'hero', m, 230, 3, above(.9, f, .75), .013)
    for i, (loc, k) in enumerate((((-1.0, -.2, .5), 3), ((1.02, -.1, .55), 4), ((.7, -.9, .42), 2))):
        for a in range(k):
            for b in range(k):
                P.add(f'float_{i + 1}', column(.06, m['hot'] if (a + b) % 4 == 3 else m['mid'], X((loc[0] + a * .07, loc[1] + b * .07, loc[2]), (0, 0, 0), (1, 1, .06 + .05 * ((a * 3 + b * 5) % 4)))))
        cloud(P, f'float_{i + 1}', m, 14, i, lambda r: (loc[0] + r.uniform(-.1, .3), loc[1] + r.uniform(-.1, .3), loc[2] + r.uniform(.1, .45)), .012)
    return P


def scene(shot):
    L = stage(KEY, key_power=1.3, rim=1.5, wall=.8, fill=3)
    P, m = Parts(), mats()
    softbox((-4.0, -1.0, 1.6), (0, 0, 0), (1.4, 4.6), 2.2, B)
    softbox((1.0, 4.4, 2.2), (0, 0, 0), (5, 2.2), 1.6, A)
    f, n, S = -.95, 44, 1.42
    if shot in ('cover', 'cover-phone', 'loop'):
        plate(P, m, S, f)
        # at the far left the ground is still made of loose points
        front = lambda x, y: smooth(-1.05, -.35, x + .25 * math.sin(y * 4))
        field(P, m, n, S, front, False, f)
        cloud(P, 'x', m, 620, 3, above(S, f, 1.25, 2.6), .0075)
        cloud(P, 'x', m, 380, 5, lambda r: (r.gauss(-1.0, .3) * S, r.uniform(-1, 1) * S, f + abs(r.gauss(.1, .42))), .009)
        if shot == 'cover-phone':
            camera((-2.6, -7.6, 2.6), (.1, .1, -.3), 58, 1.0, (.3, -.2, -.3), (0, -.12))
        else:
            c = camera((-2.6, -6.4, 1.75), (.1, .1, -.38), 60, 1.1, (.3, -.1, -.3), (-.17 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.1, .1, -.35), 12)
    elif shot == 'step-1':  # a cloud of a question, narrowed down to one column that can be answered
        plate(P, m, 1.1, f)
        for i in range(9):
            for j in range(9):
                if (i, j) != (4, 4):
                    P.add('x', column(.17, m['dark'], X(((i - 4) * .22, (j - 4) * .22, f), (0, 0, 0), (1, 1, .035))))
        P.add('x', column(.19, m['hot'], X((0, 0, f), (0, 0, 0), (1, 1, .52))))
        P.add('x', ring(.2, .008, m['pt'], X((0, 0, f + .05), (90, 0, 0)), 96, 10))

        def narrow(r):
            t = r.random() ** .62
            z = f + .62 + 1.75 * t
            R = .02 + 1.55 * smooth(0, 1, t) ** 1.15
            q, s = r.uniform(0, 2 * math.pi), math.sqrt(r.random())
            return (R * s * math.cos(q), R * s * math.sin(q) * .8, z)
        cloud(P, 'x', m, 1700, 3, narrow, .0105)
        shaft(toward((0, 0, 1.4), (0, 0, f)), .8, .08, 1.9, A, .12, .3)
        point((0, -.3, f + .75), 8, A, .1)
        camera((-1.7, -6.6, 1.25), (0, 0, -.08), 50, 1.4, (0, -.2, -.3))
    elif shot == 'step-2':  # cleaning: crooked and double rows on the left, straight ones after the bar of light
        plate(P, m, S, f)
        rnd = random.Random(8)
        for i in range(18):
            for j in range(11):
                x, y = (i - 8.5) * .152, (j - 5) * .24
                h = .16 + .3 * height(x / S, .25) + .05 * math.sin(j)
                clean = x > .02
                if clean:
                    P.add('x', column(.115, m['acc'] if h > .3 else m['mid'], X((x, y, f), (0, 0, 0), (1, 1, h))))
                else:
                    bad = rnd.random() < .16
                    P.add('x', column(.115, satin((.3, .12, .06), .4) if bad else m['edge'] if rnd.random() < .3 else m['dark'], X((x + rnd.uniform(-.04, .04), y + rnd.uniform(-.06, .06), f + (.42 if bad else 0) * rnd.random()), (rnd.uniform(-13, 13), rnd.uniform(-13, 13), rnd.uniform(-30, 30)), (1, 1, h * rnd.uniform(.4, 2.1)))))
        for y in (-1.5, 1.5):
            P.add('x', box((.12, .12, 1.15), m['dark'], X((.0, y, f + .5)), .016), box((.02, .02, 1.0), m['acc'], X((-.06, y - .06, f + .5)), .004))
        P.add('x', box((.16, 3.14, .12), m['dark'], X((0, 0, f + 1.1)), .018), box((.04, 2.86, .03), m['hot'], X((0, 0, f + 1.03)), .006))
        shaft(toward((0, 0, f + 1.02), (0, 0, f)), .05, .12, 1.0, A, .4, .4)
        area((0, 0, f + 1.0), (0, 0, f), (.05, 2.8), 60, B, 70)
        camera((2.1, -6.0, 2.0), (.0, 0, -.45), 50, 1.8, (0, -.6, -.6))
    else:  # calculating with the doubt in view: every column carries its spread, the line runs inside a glass band
        P.add('x', box((3.7, .9, .07), m['dark'], X((0, 0, f - .04)), .014), box((3.66, .012, .012), m['acc'], X((0, -.445, f)), .003))
        m.update(mid=satin((.02, .13, .16), .3), acc=satin((.03, .3, .36), .3), dark=satin((.05, .075, .085), .3))
        L['rim_a'].visible_glossy = False
        softbox((-3.2, -5.0, 1.4), (0, 0, -.4), (3.6, 4), 2, B)
        area((-2.6, -4.4, 1.6), (0, 0, -.6), (2, 2), 130, B)
        mean = lambda x: .62 + .34 * math.sin(x * 1.15 - .5) + .06 * x
        for i in range(12):
            x = -1.62 + i * .295
            h = mean(x) + .11 * math.sin(i * 2.4)
            d = .1 + .05 * abs(math.sin(i * 1.7))
            late = i > 8
            P.add('x', column(.2, m['mid'] if late else m['acc'] if i % 4 == 1 else m['dark'], X((x, 0, f), (0, 0, 0), (1, 1, h))))
            P.add('x', cyl(.008, 2 * d, m['pt'], X((x, 0, f + h), (90, 0, 0)), 16, 0))
            for s in (-1, 1):
                P.add('x', box((.09, .016, .014), m['pt'], X((x, 0, f + h + s * d)), .003))
        xs = np.linspace(-1.78, 1.78, 80)
        P.add('x', tube([(x, -.2, f + mean(x) + .02) for x in xs], .012, m['hot']))
        wide = lambda x: .1 + .1 * smooth(.6, 1.8, x)
        P.add('x', grid(lambda u, v: ((-1.78 + 3.56 * u), -.19 + .0 * v, f + mean(-1.78 + 3.56 * u) + .02 + (v * 2 - 1) * wide(-1.78 + 3.56 * u)), 90, 5, glass((.8, .97, 1), .08, 1.3, 0), None, .02))
        for s in (-1, 1):
            P.add('x', tube([(x, -.2, f + mean(x) + .02 + s * wide(x)) for x in xs], .004, m['pt']))
        camera((-1.7, -6.0, .95), (.02, 0, -.42), 50, 2, (0, -.3, -.3))
    return {'exposure': .3}
