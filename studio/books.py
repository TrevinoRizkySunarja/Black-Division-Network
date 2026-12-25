"""Boekverkoop: a book that opens while its pages take off."""
import math
import random

import props
from lib import *

KEY = 'books'
A, B = rgb('#F7A03C'), rgb(WORLDS[KEY][1])  # a touch deeper than the site accent: dark amber turns olive on film
DEEP = (.17, .048, .006)  # amber in deep shade: the cloth of the covers
W, H = .92, 1.28  # page width and height


def leaf_curve(t, base, side, n, open_=1.3, reach=.17, wob=0.0):
    """Cross-section of one page. It leaves the spine steeply and relaxes to the angle of its cover board."""
    x, z, pts = side * .012 * (1 - t), .03 + .05 * t, []
    for i in range(n):
        s = i / (n - 1)
        pts.append((x, z))
        a = base + open_ * t * math.exp(-s / reach) + wob * math.sin(s * 5) * s
        x += side * math.cos(a) * W / (n - 1)
        z += math.sin(a) * W / (n - 1)
    return pts


def leaf(pts, mat, M=None, inset=0.0, thick=0.0, twist=0.0):
    n = len(pts)

    def fn(u, v):
        i = min(n - 1, round(u * (n - 1)))
        x, z = pts[i]
        y = (v - .5) * (H - inset)
        return (x, y, z + twist * u * u * (v - .5))
    return grid(fn, n, pick(9, 8) if twist else 2, mat, M, thick)


def book(P, angle=14, fan=9, leaves=46, seed=1):
    """An open book lying on its back; the spine runs along Y. `angle` lifts the two boards."""
    rnd = random.Random(seed)
    pap = paper()
    edge = paper((.7, .62, .5), .15)
    cover, brass = cloth(DEEP), metal(mix(A, (1, .8, .5), .2), .24, 'accent', .3)
    n = pick(26, 20)
    a = math.radians(angle)
    count = pick(leaves, 24)
    for side in (-1, 1):
        for i in range(count):
            t = i / (count - 1)
            pts = leaf_curve(t, a + .02, side, n, wob=rnd.uniform(-.006, .006) if film() else 0)
            P.add('hero', leaf(pts, pap if i % 9 else edge, inset=rnd.uniform(0, .008), thick=pick(.0022, 0)))
        if not film():  # fill the block, so that the edges are closed
            top, low = leaf_curve(1, a + .02, side, n), leaf_curve(0, a + .02, side, n)
            for y in (-H / 2, H / 2):
                v = [(x, y, z) for x, z in top] + [(x, y, z) for x, z in low]
                P.add('hero', obj('cap', v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], pap))
            P.add('hero', obj('cap', [(top[-1][0], -H / 2, top[-1][1]), (top[-1][0], H / 2, top[-1][1]), (low[-1][0], H / 2, low[-1][1]), (low[-1][0], -H / 2, low[-1][1])], [(0, 1, 2, 3)], pap))
        # cover board, with metal corners
        name = 'open_1' if side < 0 else 'open_2'
        M = X((side * .06, 0, -.004), (0, -side * angle, 0)) @ X((side * (W / 2 + .02), 0, 0))
        P.add(name, box((W + .05, H + .09, .034), cover, M, .011, seg=pick(4, 2)))
        P.add(name, box((W - .01, H + .03, .004), paper((.5, .3, .13), 0), M @ X((-side * .01, 0, .0185)), 0))
        for e in (-1, 1):
            c = [(0, 0), (.13, 0), (0, .13)]
            tri = [(-side * x, z) for x, z in c]
            P.add(name, prism(tri, .046, brass, M @ X((side * (W / 2 + .028), e * (H / 2 + .048), 0)) @ Matrix.Rotation(math.radians(90), 4, 'X') @ X(scale=(1, 1, e)), .004))
    # spine: a curved shell with raised bands
    sp = lambda k: [(.085 * k * math.sin(q), .03 - .062 * k * math.cos(q)) for q in np.linspace(-1.35, 1.35, pick(20, 8))]
    v = [(x, y, z) for y in (-H / 2 - .045, H / 2 + .045) for k in (1, .8) for x, z in sp(k)]
    m = len(sp(1))
    f = []
    for i in range(m - 1):
        f += [(i, i + 1, 2 * m + i + 1, 2 * m + i), (m + i, 3 * m + i, 3 * m + i + 1, m + i + 1), (i, m + i, m + i + 1, i + 1), (2 * m + i, 2 * m + i + 1, 3 * m + i + 1, 3 * m + i)]
    P.add('open_4', obj('spine', v, f, cover, fix=True, angle=50))
    for y in (-.42, -.2, .2, .42):
        P.add('open_4', tube([(x * 1.03, y, z) for x, z in sp(1.02)], .011, brass, sides=pick(10, 4)))
    # the pages that stand up between the two halves
    for i in range(fan):
        t = (i + .5) / fan
        ang = math.radians(angle + 12 + (156 - 2 * angle) * t ** .9)
        side = 1
        x, z, pts = .004, .07, []
        for j in range(n):
            s = j / (n - 1)
            pts.append((x, z))
            q = ang + (.95 * (.5 - t)) * (math.exp(-s / .3) - .45 * s) * 1.1
            x += math.cos(q) * W / (n - 1)
            z += math.sin(q) * W / (n - 1)
        P.add('open_3', leaf(pts, pap, inset=.004, thick=pick(.0025, 0), twist=rnd.uniform(-.1, .1)))
    return P


def flight(P, name, count, seed=4, start=(.1, -.15, 1.12), reach=(2.5, 2.2, .52), size=.54):
    """Single pages on a rising arc out of the book, with air between them; they get smaller and further away."""
    rnd = random.Random(seed)
    pap = paper((.8, .76, .69), .45)
    for i in range(count):
        t = i / (count - 1)
        loc = (start[0] + reach[0] * t ** .8, start[1] + reach[1] * t ** 1.5, start[2] + reach[2] * math.sin(t * 1.75) + .05 * math.sin(i * 2.6))
        rot = (62 + 26 * math.sin(i * 1.9), -28 + 34 * math.sin(i * 1.3 + .6), -35 + 70 * t + rnd.uniform(-14, 14))
        P.add(name, sheet(W * .8, H * .8, pap, X(loc, rot, size * (1 - .5 * t)), curl=(1.1 + .5 * math.sin(i * 2.2)) * (1 if i % 3 else -1), axis=22 + 24 * math.sin(i), wave=.03, seed=i, lift=.05))
    return P


TILT = X((0, 0, -.35), (38, 0, 0))


def inner():
    """Light out of the fold of the book."""
    for y in (-.42, 0, .42):
        point(TILT @ Vector((.0, y, .36)), 6, A, .1)


def model():
    P = Parts()
    book(P, fan=6)
    for i in range(3):
        rnd = [(.52, .1, 1.02), (-.42, .2, 1.22), (.1, .34, 1.5)][i]
        P.add(f'float_{i + 1}', sheet(.36, .5, paper(), X(rnd, (50 + 20 * i, 30 - 32 * i, 25 * i)), curl=1.3 - .5 * i, axis=20 + 30 * i, wave=.02, lift=.03))
    return P.move(TILT)


def closed(M, color, h=.2, w=.98, d=1.36):
    """A finished, closed book. It lies flat; the spine is on the left."""
    P = Parts()
    c, br = cloth(color), metal(mix(A, (1, .8, .5), .2), .24, 'accent', .3)
    for z in (0, h):
        P.add('hero', box((w, d, .032), c, X((0, 0, z)), .01))
    P.add('hero', lathe([(h / 2 + .016, -d / 2), (h / 2 + .016, d / 2)], c, X((-w / 2 + .01, 0, h / 2), (0, 0, 0), (.42, 1, 1)), r=0))
    for y in (-.45, -.2, .2, .45):
        P.add('hero', ring(h / 2 + .018, .008, br, X((-w / 2 + .01, y, h / 2), (0, 0, 0), (.42, 1, 1))))
    for i in range(44):
        q = (random.random() - .5) * .006
        P.add('hero', box((w - .07 + q, d - .08 + q, .0024), paper((.74, .68, .58), .1), X((.0, 0, .02 + (h - .04) * (i + .5) / 44)), 0))
    for x, y in ((1, 1), (1, -1)):
        for z in (0, h):
            tri = [(0, 0), (-.13, 0), (0, -.13)]
            P.add('hero', prism(tri, .042, br, X((w / 2 + .005, y * (d / 2 + .005), z), (-90, 0, 0), (1, 1, y)), .004))
    return P.move(M)


def room(shot):
    stage(KEY, A, wall=.8)
    # one soft beam from high at the right, falling off through the dark towards the left
    a, z = (4.6, 5.0, 4.4), (-4.4, 3.4, -1.6)
    shaft(toward(a, z), .5, 2.6, 11.5, A, .05, 1.2)


def scene(shot):
    room(shot)
    if shot in ('cover', 'cover-phone', 'loop'):
        book(Parts(), leaves=52, fan=9).move(TILT)
        flight(Parts(), 'a', 6, start=(.0, -.15, 1.16))
        inner()
        if shot == 'cover-phone':
            camera((-2.0, -9.2, 3.0), (.25, 0, .55), 62, 1.6, (0, -.3, 0), (0, -.13))
        else:
            c = camera((-3.0, -9.0, 3.3), (.2, 0, .6), 62, 1.6, (0, -.3, 0), (-.15 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.2, 0, .6))
    elif shot == 'step-1':  # the manuscript: loose pages, a pencil, and a pile that is not a book yet
        rnd = random.Random(12)
        P, pap, form = Parts(), paper(through=.2), paper((.78, .74, .67), .2, 'light', True)
        base = -1.25
        for i in range(70):
            w = .012 if i < 55 else .06
            P.add('x', box((.96, 1.34, .0046), pap, X((rnd.uniform(-w, w), rnd.uniform(-w, w), base + .01 + i * .0062), (0, 0, 18 + rnd.uniform(-70, 70) * w)), 0))
        top = base + .455
        P.add('x', sheet(.96, 1.34, form, X((0, 0, top), (0, 0, 18)), curl=.06, axis=60, lift=.12))
        props.pencil(P, 'x', X((.12, -.18, top + .055), (0, 0, 52), 1.0), satin(DEEP, .3), metal(mix(A, (1, .8, .5), .2), .24, 'accent', .3), satin((.5, .33, .18), .6))
        for i, (loc, rot, c) in enumerate((((-.55, .2, -.1), (28, -24, 40), .9), ((.62, .5, .22), (40, 26, -20), -1.1), ((-1.35, -.35, -1.2), (0, 0, 34), .16), ((1.3, -.3, -1.21), (0, 0, -22), .14), ((-.15, 1.0, .7), (62, 12, 12), 1.0))):
            P.add('x', sheet(.96, 1.34, form if i % 2 else pap, X(loc, rot, .82), curl=c, axis=25 + 14 * i, wave=.02, seed=i, lift=.05))
        camera((-1.7, -6.2, 1.3), (0, 0, -.45), 52, 1.6, (0, -.5, -.75))
    elif shot == 'step-2':  # the page in the shop: the book upright in the light, the page behind it
        P, base = Parts(), -1.25
        br = metal(mix(A, (1, .8, .5), .2), .24, 'accent', .3)
        P.add('x', lathe([(0, -.09), (.78, -.09), (.78, .09), (0, .09)], metal((.055, .05, .045), .28), X((-.42, -.3, base + .07), (90, 0, 0)), 160, .02), ring(.785, .009, br, X((-.42, -.3, base + .15), (90, 0, 0)), 160, 10))
        closed(X((-.42, -.3, base + .87), (0, 0, 28)) @ X((0, 0, -.12), (90, 0, 0)), DEEP, .22)
        S = X((.95, .75, -.02), (0, 0, -14))
        P.add('x', prism(rrect(2.0, 2.0, .07, 8), .04, glass((1, .97, .92), .06, 1.4, 0), S, .008), prism(rrect(1.98, 1.98, .06, 8), .012, satin((.022, .017, .012), .35), S @ X((0, .04, 0)), .002))
        tile, soft, on = glow(mix(A, (.2, .1, .02), .7), .2, .6), glow(mix(A, (.2, .1, .02), .55), .38, 1), glow(A, .7, 3)
        def put(x, z, w, h, mat, r=.03):
            P.add('x', prism(rrect(w, h, min(r, h / 2.05), 6), .014, mat, S @ X((x, -.03, z)), .002))
        for i, w in enumerate((.72, .56)):
            put(.1 + (w - .72) / 2 + .1, .7 - i * .12, w, .06, on if i == 0 else soft)
        for i, w in enumerate((.86, .8, .84, .62, .78, .4)):
            put(.27 + (w - .86) / 2, .4 - i * .1, w, .028, soft)
        for i in range(3):
            put(-.0 + i * .3, -.32, .24, .09, tile, .045)
        put(.27, -.66, .86, .17, on, .085)
        spot((-.8, -2.6, 3.0), (-.42, -.3, -.4), 30, 520, B, .1, .5)
        camera((-1.5, -6.6, .7), (.18, 0, -.12), 52, 1.7, (-.4, -.6, -.3))
    else:  # price, upload and the first weeks: the printed copies, what is left per copy, four weeks to go
        base, P = -1.25, Parts()
        br, dark = metal(mix(A, (1, .8, .5), .2), .24, 'accent', .3), metal((.055, .05, .045), .28)
        for i, (r, c) in enumerate(((30, DEEP), (24, DEEP), (33, DEEP), (27, DEEP))):
            closed(X((-.62, .3, base + .02 + i * .235), (0, 0, r)), c, .19)
        for i, n in enumerate((11, 7, 3)):
            props.coins(P, 'x', X((.52 + i * .34, -.42 + i * .05, base)), metal((.75, .48, .16), .2, 'accent', .4), n, i, .145)
        for i in range(4):
            M = X((.5 + i * .42, .55 + i * .1, base + .42), (-8, 0, -10))
            P.add('x', prism(rrect(.36, .8, .04, 6), .035, dark, M, .008))
            for k in range(7):
                P.add('x', prism(rrect(.24, .05, .02, 5), .012, glow(A, .75, 2.5) if i == 0 or (i == 1 and k < 3) else satin((.1, .07, .04), .4), M @ X((0, -.022, .29 - k * .095)), .002))
        area((2.6, -4.2, .6), (0, 0, -.8), (1.2, 2.2), 60, B)
        camera((-.9, -6.0, 1.15), (.22, 0, -.68), 54, 1.7, (.1, -.4, -.8))
    return {'exposure': .35}
