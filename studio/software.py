"""Software en apps: a phone and a screen, pulled apart into their layers."""
import math
import random

import props
from lib import *

KEY = 'software'
A, B = (rgb(h) for h in WORLDS[KEY])
PW, PH = .8, 1.62
GRAPHITE = (.05, .053, .06)


def mats():
    return dict(dark=metal(GRAPHITE, .28), edge=metal((.2, .23, .28), .2, 'body', .3), acc=metal(mix(A, (.6, .75, 1), .2), .24, 'accent', .3),
                panel=satin((.012, .014, .02), .35), tile=satin((.045, .055, .08), .4), soft=glow(mix(A, (.01, .04, .16), .5), .42, .8), on=glow((.02, .17, .95), 1.0, 5, .8, white=.03), hi=glow(mix(B, A, .5), .6, 3), clear=glass((.97, .985, 1), .0, 1.4, 0))


def slab(w, h, r, d, mat, M, bevel=.004):
    return prism(rrect(w, h, r, pick(8, 4)), d, mat, M, bevel)


def interface(P, name, w, h, M, m, wide=False):
    """Plain blocks of an interface: cards, rows, a small chart, a switch. No letters."""
    def put(x, z, ww, hh, mat, y=0.0, r=.02):
        P.add(name, slab(ww, hh, min(r, hh / 2.01), .012, mat, M @ X((x, -.01 - y, z)), .002))
    L, T, pad = -w / 2, h / 2, w * .07
    if not wide:
        iw = w - 2 * pad
        put(0, T - .1, iw * .32, .022, m['tile'])
        put(L + pad + iw * .18, T - .2, iw * .36, .05, m['hi'])
        put(-L - pad - .05, T - .2, .1, .1, m['on'], r=.05)
        put(0, T - .48, iw, .4, m['tile'], r=.045)
        for i, k in enumerate((.25, .42, .34, .6, .5, .82, .7, 1)):
            hh = .28 * k
            put(L + pad + .075 + i * (iw - .15) / 7, T - .64 + hh / 2, .046, hh, m['on'] if i > 4 else m['soft'], .012, .012)
        for i in range(3):
            z = T - .81 - i * .185
            put(0, z, iw, .155, m['tile'], r=.035)
            put(L + pad + .085, z, .09, .09, m['on'] if i == 0 else m['soft'], .012, .045)
            put(L + pad + .3, z + .028, .24, .024, m['hi'] if i == 0 else m['soft'], .012, .012)
            put(L + pad + .26, z - .028, .16, .018, m['soft'], .012, .009)
        put(0, -T + .11, iw * .5, .085, m['on'], r=.042)
    else:
        put(L + .16, 0, .2, h - .12, m['tile'], r=.03)
        for i in range(6):
            put(L + .16, T - .16 - i * .13, .1 if i else .12, .05, m['on'] if i == 1 else m['soft'], .012, .025)
        put(.14, T - .13, w - .52, .1, m['tile'], r=.03)
        put(-.42, T - .13, .4, .03, m['hi'], .012)
        cw = (w - .56) / 3
        for i in range(3):
            x = L + .32 + cw / 2 + i * (cw + .02)
            put(x, T - .36, cw, .28, m['tile'], r=.03)
            put(x - cw * .22, T - .3, cw * .38, .028, m['soft'], .012, .014)
            put(x - cw * .1, T - .41, cw * .6, .06, m['hi'] if i == 1 else m['soft'], .012, .02)
        put(.14, -.21, w - .52, h - .72, m['tile'], r=.03)
        n = 18
        for i in range(n):
            k = .3 + .55 * (i / n) ** 1.3 + .16 * math.sin(i * 1.7)
            hh = (h - .84) * min(1, k)
            put(L + .4 + i * (w - .66) / (n - 1), -.21 - (h - .84) / 2 + hh / 2, .042, hh, m['on'] if i > 12 else m['soft'], .012, .012)


def phone(P, m, gap=0.0):
    """Layers from front to back along Y; gap 0 is a closed phone."""
    r = .13
    out, inn = rrect(PW, PH, r, pick(10, 5)), rrect(PW - .05, PH - .05, r - .022, pick(10, 5))
    y = lambda i: gap * i
    P.add('open_1', slab(PW - .03, PH - .03, r - .012, .014, m['clear'], X((0, y(-2) - .062, 0)), .004))
    P.add('open_1', frame(rrect(PW - .028, PH - .028, r - .012, pick(10, 5)), rrect(PW - .06, PH - .06, r - .026, pick(10, 5)), .006, m['edge'], X((0, y(-2) - .052, 0)), .002))
    P.add('open_2', slab(PW - .06, PH - .06, r - .026, .014, m['panel'], X((0, y(-1) - .04, 0))))
    interface(P, 'open_2', PW - .08, PH - .08, X((0, y(-1) - .045, 0)), m)
    # the frame, with its buttons and the works inside
    P.add('hero', frame(out, inn, .1, m['edge'], X(), .014))
    P.add('hero', slab(PW - .05, PH - .05, r - .022, .012, m['dark'], X((0, .02, 0))))
    for z, h in ((.36, .16), (.13, .16), (.32, .22)):
        s = -1 if h < .2 else 1
        P.add('hero', slab(.02, h, .009, .034, m['acc'], X((s * PW / 2, 0, z)), .003))
    P.add('hero', slab(.44, .74, .03, .04, satin((.02, .022, .03), .3), X((.1, 0, -.28)), .006))
    P.add('hero', slab(.3, .02, .009, .042, m['acc'], X((.1, 0, .02)), .002))
    P.add('hero', slab(.17, 1.3, .02, .012, satin((.01, .03, .05), .3), X((-.24, .006, -.02))))
    P.add('hero', slab(.44, .44, .02, .012, satin((.01, .03, .05), .3), X((.1, .006, .4))))
    rnd = random.Random(5)
    for i, (x, z, a, b) in enumerate(((.02, .44, .17, .17), (.22, .5, .12, .1), (.22, .34, .12, .15), (-.24, .5, .1, .12), (-.24, .3, .11, .17), (-.24, .02, .1, .1), (-.24, -.24, .1, .2), (-.24, -.52, .11, .11))):
        P.add('hero', slab(a, b, .008, .03, m['dark'] if i % 3 else m['acc'], X((x, -.008, z)), .004))
        for k in range(pick(7, 3)):
            P.add('hero', box((.008, .01, .02), m['edge'], X((x - a / 2 - .012, .0, z - b / 2 + b * (k + .5) / pick(7, 3))), .002))
    for i in range(pick(46, 14)):
        P.add('hero', box((.014, .014, .022), m['edge'] if i % 4 else m['on'], X((rnd.choice((-.31, -.17, .3, -.1)) + rnd.uniform(-.012, .012), 0, rnd.uniform(-.6, .62))), .002))
    P.add('hero', ring(.085, .012, m['acc'], X((-.02, .0, -.7), (0, 0, 0), (1.8, 1, .5)), pick(64, 24)))
    for x in (-.33, .33):
        for z in (-.72, .72):
            P.add('hero', screw(.017, m['edge'], X((x, -.03, z))))
    # the back, with a camera
    Y = y(1.2) + .055
    P.add('open_3', slab(PW - .012, PH - .012, r, .022, metal((.09, .14, .26), .32, 'accent', .2), X((0, Y, 0)), .007))
    P.add('open_3', slab(.36, .36, .08, .034, m['dark'], X((-.17, Y + .02, .55)), .01))
    for x, z in ((-.25, .63), (-.09, .47), (-.25, .47)):
        P.add('open_3', lathe([(0, .0), (.045, .0), (.05, .03), (.066, .03), (.066, -.02)], m['edge'], X((x, Y + .035, z)), pick(48, 24), .004))
    P.add('open_3', frame(rrect(.46, .46, .22, pick(10, 6)), rrect(.4, .4, .19, pick(10, 6)), .008, m['acc'], X((0, Y - .016, -.12)), .002))
    return P


def monitor(P, m, M, gap=0.0, stand=False):
    w, h = 2.05, 1.28
    P.add('hero', slab(w, h, .06, .05, m['dark'], M, .012))
    P.add('hero', frame(rrect(w, h, .06, pick(8, 5)), rrect(w - .04, h - .04, .045, pick(8, 5)), .07, m['edge'], M @ X((0, -.01, 0)), .008))
    P.add('open_4', slab(w - .06, h - .06, .04, .014, m['panel'], M @ X((0, -.035 - gap, 0)), .004))
    interface(P, 'open_4', w - .08, h - .08, M @ X((0, -.042 - gap, 0)), m, True)
    if stand:
        P.add('hero', box((.14, .06, .7), m['edge'], M @ X((0, .09, -h / 2 + .02)), .016))
        P.add('hero', slab(.7, .42, .06, .03, m['dark'], M @ X((0, .05, -h / 2 - .32), (90, 0, 0)), .01))


def keycap(mat, M, lit=None):
    """A blank key: a rounded square that narrows and has a shallow dish."""
    P = []
    rings = [(.5, 0), (.5, .06), (.45, .3), (.4, .5), (.36, .53), (.24, .515), (.1, .505)]
    n = pick(8, 4)
    v, f = [], []
    for s, y in rings:
        v += [(x, z, y) for x, z in rrect(2 * s, 2 * s, .16 * (s / .5) + .02, n)]
    m = len(v) // len(rings)
    for k in range(len(rings) - 1):
        f += [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for i in range(m)]
    f += [tuple(range((len(rings) - 1) * m, len(rings) * m)), tuple(range(m - 1, -1, -1))]
    P.append(obj('key', v, f, mat, M, fix=True, angle=42))
    if lit:
        P.append(obj('lit', [(x * .92, z * .92, -.05) for x, z in rrect(1, 1, .18, n)], [tuple(range(m))], lit, M))
    return P


def code(P, name, M, m, rows=6, seed=0, w=.62):
    """A slab with bars that step in and out like lines of code."""
    rnd = random.Random(seed)
    h = .1 * rows + .08
    P.add(name, slab(w, h, .035, .03, m['clear'], M, .006))
    P.add(name, slab(w - .02, h - .02, .03, .01, m['panel'], M @ X((0, .014, 0)), .002))
    ind = 0
    for i in range(rows):
        ind = max(0, min(3, ind + rnd.choice((-1, 0, 1, 1))))
        x = -w / 2 + .06 + ind * .06
        while x < w / 2 - .12:
            q = min(rnd.uniform(.07, .24), w / 2 - .05 - x)
            P.add(name, slab(q, .034, .016, .012, m[rnd.choice(('on', 'soft', 'soft', 'hi', 'tile'))], M @ X((x + q / 2, -.02, h / 2 - .09 - i * .1)), .002))
            x += q + .03
            if rnd.random() < .45:
                break


def screen(P, w, h, M, m, k):
    """Four different plain screens for the click-through."""
    def put(x, z, a, b, mat, y=0.0, r=.03):
        P.add('x', slab(a, b, min(r, b / 2.01), .012, mat, M @ X((x, -.01 - y, z)), .002))
    put(0, h / 2 - .09, w * .3, .02, m['tile'])
    put(-w * .18, h / 2 - .2, w * .4, .045, m['hi'])
    if k == 0:
        put(0, .18, w * .86, .5, m['tile'])
        P.add('x', cyl(.13, .012, m['soft'], M @ X((0, -.022, .2)), 64))
    elif k == 1:
        for i in range(4):
            put(0, .3 - i * .19, w * .86, .155, m['tile'])
            put(-w * .3, .3 - i * .19, .09, .09, m['on'] if i == 1 else m['soft'], .012, .045)
            put(.06, .3 - i * .19, .28, .024, m['soft'], .012)
    elif k == 2:
        for i in range(6):
            put((-1 if i % 2 else 1) * w * .22, .32 - (i // 2) * .27, w * .41, .24, m['tile'])
            put((-1 if i % 2 else 1) * w * .22, .3 - (i // 2) * .27, w * .26, .022, m['on'] if i == 3 else m['soft'], .012)
    else:
        put(0, .08, w * .86, .62, m['tile'])
        props.check(P, 'x', M @ X((0, -.05, .1), (0, 0, 0), .62), m['on'], .05)
    put(.12, -h / 2 + .17, w * .46, .1, m['on'], .0, .05)
    put(-.24, -h / 2 + .17, .1, .1, m['tile'], .0, .05)


def model():
    P, m = Parts(), mats()
    phone(P, m, .13).move(X((-.32, -.42, -.08)))
    monitor(P, m, X((.32, .42, .16)), .12)
    P.add('float_1', *keycap(m['dark'], X((-1.12, -.1, .62), (70, 20, 0), .2), m['on']))
    P.add('float_2', *keycap(m['acc'], X((1.1, -.5, -.62), (60, -25, 10), .22)))
    code(P, 'float_3', X((.72, -.62, -.2), (0, 0, 8), .62), m, 5, 3)
    return P


def scene(shot):
    L = stage(KEY, key_power=1.4, rim=1.5, wall=.6, fill=2)
    m = mats()
    softbox((-4.4, -.4, .6), (0, 0, 0), (1.6, 5), 2.4, B)
    softbox((-1.5, -5.2, 3.4), (0, 0, 0), (4.4, 1.6), 1.6, mix(A, B, .5))
    softbox((3.8, -2.6, .4), (0, 0, 0), (1.2, 4.6), 2.2, A)
    if shot in ('cover', 'cover-phone', 'loop'):
        P = Parts()
        phone(P, m, .3)
        P.move(X((-.2, -.55, -.05), (0, 0, 0)))
        Q = Parts()
        monitor(Q, m, X((.75, 1.15, .28)), .3)
        code(P, 'x', X((1.15, -.35, -.62), (0, 0, 6), .8), m, 5, 3)
        code(P, 'x', X((1.35, .35, 1.12), (0, 0, 4), .6), m, 4, 8)
        for loc, rot, s, k in (((.72, -1.25, .55), (75, 25, 10), .2, 'dark'), ((-.95, .2, -.9), (50, -30, 0), .16, 'acc'), ((1.75, -.4, .2), (110, 10, 30), .17, 'dark')):
            keycap(m[k], X(loc, rot, s), m['on'])
        if shot == 'cover-phone':
            camera((-5.2, -7.2, 2.5), (.25, .1, .1), 60, 1.8, (-.2, -.9, 0), (0, -.13))
        else:
            c = camera((-4.9, -6.2, 2.3), (.3, .1, .1), 58, 1.8, (-.2, -.9, 0), (-.13 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.3, .1, .1), 9)
    elif shot == 'step-1':  # one task out of the many: a table of dim cards, one lifted into the light
        P = Parts()
        rnd = random.Random(6)
        off = dict(m, on=m['tile'], hi=satin((.07, .08, .11), .4), soft=satin((.035, .042, .06), .4))
        for i in range(-4, 5):
            for j in range(-2, 5):
                if (i, j) == (0, 0):
                    continue
                code(P, 'x', X((i * .74 + (j % 2) * .1, j * .66, -1.2 + rnd.uniform(0, .02)), (-90, 0, rnd.uniform(-7, 7))), off, 4, i * 9 + j)
        code(P, 'x', X((0, -.28, -.42), (-38, 0, 8), 1.7), m, 4, 5)
        P.add('x', frame(rrect(.70, .56, .05, 8), rrect(.66, .52, .035, 8), .014, m['on'], X((0, 0, -1.17), (-90, 0, 0)), .002))
        L['rim_a'].visible_glossy = L['rim_b'].visible_glossy = False
        area((0, -.2, 2.2), (0, 0, -1.2), (.7, .6), 40, A, 50)
        props.pencil(P, 'x', X((.95, -.75, -1.13), (0, 0, 32)), m['acc'], m['edge'], satin((.4, .3, .2), .5))
        camera((-1.4, -5.6, 1.9), (.05, 0, -.72), 52, 1.6, (0, -.3, -.45))
    elif shot == 'step-2':  # click through the screens: every button leads on to the next one
        P = Parts()
        for i in range(4):
            M = X((-1.62 + i * 1.12, -.75 + i * .52, .04 + .04 * i), (0, 0, -24))
            k = m if i < 2 else dict(m, on=glow((.02, .17, .95), .5, 2, .8, white=.03))
            P.add('x', slab(.78, 1.5, .1, .03, m['clear'], M, .005), slab(.76, 1.48, .09, .014, m['panel'], M @ X((0, .024, 0)), .003))
            screen(P, .74, 1.46, M @ X((0, -.012, 0)), k, i)
            if i < 3:
                a, b = M @ Vector((.12, -.04, -.56)), X((-1.62 + (i + 1) * 1.12, -.75 + (i + 1) * .52, .04), (0, 0, -24)) @ Vector((-.34, -.04, .1))
                P.add('x', tube(spline([a, a + Vector((.3, -.12, -.02)), b + Vector((-.24, -.14, 0)), b], 40), .007, m['on']), sphere(.026, m['hi'], X(b), 4))
        P.add('x', ring(.085, .008, m['hi'], X((-1.62, -.75, .04), (0, 0, -24)) @ X((.12, -.07, -.56)), 64, 10))
        camera((-1.2, -7.4, .9), (.08, 0, -.02), 52, 1.8, (-.5, -.6, 0))
    else:  # built in small pieces: the parts slide into the app, the test list gets its ticks
        P = Parts()
        n = 10
        M = X((-.5, -.1, .02), (-6, 0, -14), 1.12)
        P.add('x', frame(rrect(PW, PH, .13, n), rrect(PW - .05, PH - .05, .108, n), .1, m['edge'], M, .014), slab(PW - .04, PH - .04, .11, .06, m['panel'], M, .004))
        rows = ((.62, .16, 0), (.33, .36, 0), (0.0, .22, 0), (-.27, .22, 1), (-.56, .26, 2))
        for i, (z, h, fly) in enumerate(rows):
            N = M @ (X((0, -.04, z)) if not fly else X((.28 * fly, -.5 * fly - .1, z + .1 * fly), (0, 0, -8 * fly)))
            P.add('x', slab(.68, h, .04, .03, m['tile'], N, .005))
            if i == 1:
                for k in range(7):
                    q = .06 + .035 * ((k * 5) % 7)
                    P.add('x', slab(.05, q, .014, .014, m['on'] if k > 4 else m['soft'], N @ X((-.26 + k * .087, -.02, -.14 + q / 2)), .002))
            else:
                P.add('x', cyl(.042, .014, m['on'] if fly or i == 0 else m['soft'], N @ X((-.25, -.02, 0)), 40), slab(.3, .026, .012, .014, m['hi'] if fly else m['soft'], N @ X((-.02, -.02, .025)), .002), slab(.2, .02, .009, .014, m['soft'], N @ X((-.07, -.02, -.03)), .002))
        T = X((1.15, .5, .06), (0, 0, -20), 1.05)
        P.add('x', slab(.86, 1.36, .05, .04, m['dark'], T, .008), slab(.8, 1.3, .04, .014, m['panel'], T @ X((0, -.02, 0)), .002))
        for i in range(5):
            z = .48 - i * .24
            P.add('x', frame(rrect(.13, .13, .03, 6), rrect(.105, .105, .02, 6), .016, m['edge'], T @ X((-.27, -.034, z)), .002), slab(.38 - .05 * (i % 3), .03, .014, .012, m['soft'], T @ X((.06, -.03, z)), .002))
            if i < 4:
                props.check(P, 'x', T @ X((-.27, -.06, z), (0, 0, 0), .24), m['on'], .055)
        camera((-1.2, -7.0, .7), (.2, 0, .02), 54, 1.8, (-.2, -.4, 0))
    return {'exposure': .8}
