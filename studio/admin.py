"""Administratie: loose paper flies through a gate and lands as one exact stack."""
import math
import random

import props
from lib import *

KEY = 'admin'
A, B = (rgb(h) for h in WORLDS[KEY])
SW, SH = .74, 1.02  # a sheet


def mats():
    return dict(dark=metal((.052, .05, .047), .28), edge=metal((.26, .245, .22), .22, 'body', .3), acc=metal(mix(A, (.8, .62, .34), .55), .2, 'accent', .3),
                strip=glow(mix(A, (1, .8, .5), .4), .95, 9), pap=paper((.8, .77, .71), .3, 'light', True), plain=paper((.8, .77, .71), .3, 'light'), rub=satin((.012, .012, .012), .5, grain=.3))


def gate(P, m):
    """A machined frame with a light strip inside, rollers above and below, and a row of guides."""
    W, H, w, h, D = 1.72, 1.5, 1.24, 1.0, .3
    n = pick(12, 6)
    P.add('hero', frame(rrect(W, H, .2, n), rrect(w, h, .1, n), D, m['dark'], None, .016))
    for s in (-1, 1):
        P.add('hero', frame(rrect(W - .1, H - .1, .16, n), rrect(W - .13, H - .13, .148, n), .012, m['acc'], X((0, s * D / 2, 0)), .003))
        P.add('hero', frame(rrect(w + .1, h + .1, .14, n), rrect(w + .006, h + .006, .1, n), .02, m['edge'], X((0, s * D / 2, 0)), .005))
    P.add('hero', frame(rrect(w + .002, h + .002, .1, n), rrect(w - .024, h - .024, .09, n), .05, m['strip'], None, .004))
    # side plates that open
    for s, name in ((-1, 'open_1'), (1, 'open_2')):
        x = s * (W / 2 + .035)
        P.add(name, box((.05, D * .8, H * .72), m['dark'], X((x, 0, 0)), .012))
        P.add(name, box((.014, D * .5, H * .5), m['acc'], X((x + s * .026, 0, 0)), .004))
        for z in (-.46, .46):
            for y in (-.08, .08):
                P.add(name, screw(.022, m['edge'], X((x + s * .026, y, z), (0, 0, s * 90))))
    for z in (-1, 1):
        for y in (-.09, .09):
            P.add('hero', lathe([(0, -.6), (.02, -.6), (.02, -.54), (.036, -.54), (.036, .54), (.02, .54), (.02, .6), (0, .6)], m['rub'], X((0, y, z * (h / 2 - .035)), (0, 0, 90)), pick(48, 20), .004))
            for x in (-.36, 0, .36):
                P.add('hero', cyl(.041, .1, m['edge'], X((x, y, z * (h / 2 - .035)), (0, 0, 90)), pick(48, 20)))
    for x in (-1, 1):
        for z in (-1, 1):
            for s in (-1, 1):
                P.add('hero', screw(.032, m['edge'], X((x * (W / 2 - .13), s * (D / 2 + .008), z * (H / 2 - .13)), (0, 0, 0 if s < 0 else 180))))
        P.add('hero', prism([(-.13, -.12), (.13, -.12), (.07, .1), (-.07, .1)], D * 1.35, m['dark'], X((x * .58, 0, -H / 2 - .07)), .012))
    P.add('hero', box((1.6, D * 1.6, .05), m['dark'], X((0, 0, -H / 2 - .2)), .014))
    return P


def stack(P, name, m, count, M, tray=True, neat=1.0, seed=1):
    """An exact pile of paper in a metal corner. neat below 1 lets the sheets drift."""
    rnd = random.Random(seed)
    if tray:
        P.add(name, box((SW + .2, SH + .2, .035), m['dark'], M @ X((0, 0, -.02)), .01))
        P.add(name, box((SW + .2, .03, .16), m['edge'], M @ X((0, SH / 2 + .035, .06)), .008))
        P.add(name, box((.03, SH + .1, .16), m['edge'], M @ X((SW / 2 + .035, .02, .06)), .008))
        for x in (-.4, .4):
            P.add(name, screw(.02, m['acc'], M @ X((x * (SW + .1), -SH / 2 - .06, 0), (-90, 0, 0))))
    k = pick(count, max(6, count // 6))
    t = count * .0058 / k
    for i in range(k):
        q = (1 - neat) * .16
        r = pick(.0012, 0)
        P.add(name, box((SW, SH, t * .72), m['plain'], M @ X((rnd.uniform(-q, q) + rnd.uniform(-r, r), rnd.uniform(-q, q) + rnd.uniform(-r, r), t * (i + .5)), (0, 0, rnd.uniform(-20, 20) * (1 - neat))), 0))
    P.add(name, sheet(SW, SH, m['pap'], M @ X((0, 0, count * .0058 + .003))))


def clip(mat, M):
    """A paper clip: one bent wire."""
    pts = []
    def arc(cx, cz, r, a, b, n=pick(12, 6)):
        pts.extend((cx + r * math.cos(math.radians(a + (b - a) * i / n)), 0, cz + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1))
    pts.append((-.1, 0, .16))
    arc(0, -.24, .1, 180, 360)
    arc(-.02, .26, .12, 0, 180)
    arc(-.0, -.3, .14, 180, 360)
    pts.append((.14, 0, .2))
    return tube([(x, .02 * math.sin(i), z) for i, (x, _, z) in enumerate(pts)], .015, mat, M, sides=pick(12, 7))


def stream(P, name, m, count, seed, start=(.9, 3.0, 1.0), end=(0, .25, -.1), calm=1.0, scale=1.0):
    """Sheets on their way to the gate: wild when far, flat and in line when close."""
    rnd = random.Random(seed)
    for i in range(count):
        t = (i + .5) / count
        w = (1 - t) ** .8 * calm
        p = Vector(start).lerp(Vector(end), t) + Vector((rnd.uniform(-1, 1) * w * 1.0, rnd.uniform(-.3, .3) * w, rnd.uniform(-.8, .9) * w))
        rot = (rnd.uniform(-85, 85) * w + 6, rnd.uniform(-60, 60) * w, rnd.uniform(-90, 90) * w)
        P.add(name, sheet(SW, SH, m['pap'], X(p, rot, scale), curl=rnd.uniform(-1.9, 1.9) * w + .1, axis=rnd.uniform(0, 80), wave=.045 * w + .008, seed=i + seed, lift=.05 * w))


def model():
    P, m = Parts(), mats()
    gate(P, m)
    P.move(X((0, .25, .1)))
    stack(P, 'open_3', m, 50, X((0, -.72, -.82)))
    for i, (p, r, c) in enumerate((((.1, .35, .02), (6, 4, 4), .3), ((.42, .95, .3), (24, -20, 20), .9), ((-.3, 1.25, .5), (-30, 28, -30), -1.3))):
        P.add('open_4', sheet(SW, SH, m['pap'], X(p, r, .9), curl=c, axis=30, wave=.02, seed=i))
    P.add('float_1', sheet(SW, SH, m['pap'], X((1.0, -.2, .75), (50, -20, 20), .5), curl=1.4, axis=20, wave=.03))
    P.add('float_2', clip(m['acc'], X((-1.05, -.4, .5), (20, 30, 25), .62)))
    P.add('float_3', sheet(SW, SH, m['pap'], X((-.95, .3, .95), (40, 40, -20), .42), curl=-1.2, axis=50, wave=.03))
    return P


def scene(shot):
    L = stage(KEY, key_power=.55, rim=.7, wall=1.2)
    P, m = Parts(), mats()
    softbox((-3.6, -1.6, 1.2), (0, 0, 0), (1.0, 4.4), 2.5, B)
    base = -1.25
    if shot in ('cover', 'cover-phone', 'loop'):
        spot((.7, 4.2, 1.6), (0, 0, -.1), 42, 420, mix(A, (1, .75, .4), .5), .25, .6)
        gate(P, m).move(X((0, .4, -.26)))
        stack(P, 'stack', m, 46, X((0, -1.05, base + .1), (0, 0, 0)))
        P.add('x', sheet(SW, SH, m['pap'], X((0, -.42, -.52), (24, 0, 0)), curl=.5, axis=88), sheet(SW, SH, m['pap'], X((.01, -.98, -.72), (7, 1, 1)), curl=.35, axis=88))
        stream(P, 'x', m, 16, 5, end=(0, .5, -.2))
        if shot == 'cover-phone':
            camera((-2.9, -6.9, 1.9), (.05, .2, -.15), 58, 1.6, (0, -.3, -.3), (0, -.12))
        else:
            c = camera((-3.3, -7.2, 2.1), (.1, .1, -.32), 54, 1.6, (0, -.3, -.3), (-.16 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.1, .1, -.32), 9)
    elif shot == 'step-1':  # everything comes together on one pile
        rnd = random.Random(21)
        T = X((0, 0, base + .06), (0, 0, 24))
        stack(P, 'x', m, 34, T, True, .82, 3)
        slip = paper((.8, .72, .6), .25, 'light', True)
        for i in range(17):
            q, r = i * 2.4, 1.15 + .055 * i
            t = (i % 6) / 5
            loc = (math.cos(q) * r * (1 - .35 * t), math.sin(q) * r * .8 * (1 - .3 * t) + .3, -.72 + 1.75 * t + .1 * rnd.random())
            s = i % 3 == 0
            P.add('x', sheet(.34 if s else SW, .72 if s else SH, slip if s else m['pap'], X(loc, (rnd.uniform(-60, 60), rnd.uniform(-45, 45), rnd.uniform(0, 360)), .85), curl=rnd.uniform(-1.7, 1.7), axis=rnd.uniform(0, 90), wave=.04, seed=i, lift=.05))
        for loc, rot in (((-.72, -.95, -.35), (40, 20, 30)), ((.95, -.7, .3), (-30, 40, 70))):
            P.add('x', clip(m['acc'], X(loc, rot, .5)))
        camera((-1.3, -6.4, 1.5), (0, .1, -.32), 52, 1.5, (0, -.3, -.7))
    elif shot == 'step-2':  # the draft: every amount is tied to the slip it came from
        gate(P, m).move(X((.55, 1.7, -.2), (0, 0, -10), 1.1))
        M = X((-.12, -.25, .02), (-8, 0, 16))
        P.add('x', sheet(1.12, 1.56, m['plain'], M @ X((0, 0, 0), (90, 0, 0)), curl=.12, axis=88))
        ink, on = satin((.2, .19, .17), .6), glow(mix(A, (1, .62, .2), .55), .85, 4)
        bar = lambda x, z, w, h, mat: P.add('x', prism(rrect(w, h, min(.012, h / 2.1), 4), .008, mat, M @ X((x, -.03, z)), .001))
        bar(-.34, .6, .26, .14, ink)
        bar(.26, .62, .34, .028, ink)
        rows = (.22, .04, -.14)
        for i, z in enumerate(rows):
            bar(-.24, z, .4 - .07 * i, .03, ink)
            bar(.33, z, .2, .05, on)
            bar(0, z - .085, .9, .004, ink)
        bar(.28, -.46, .32, .09, ink)
        slip = paper((.8, .72, .6), .2, 'light', True)
        for i, (loc, r) in enumerate((((1.22, -.55, .62), -16), ((1.42, -.35, -.05), -22), ((1.18, -.6, -.68), -12))):
            S = X(loc, (-4, 0, r))
            P.add('x', sheet(.4, .56, slip, S @ X((0, 0, 0), (90, 0, 0)), curl=.4, axis=80 + 8 * i))
            a, b = M @ Vector((.45, -.035, rows[i])), S @ Vector((-.21, -.02, 0))
            P.add('x', tube(spline([a, a + Vector((.2, -.1, 0)), b + Vector((-.2, -.06, 0)), b], 36), .0055, on), sphere(.018, on, X(a), 4), sphere(.018, on, X(b), 4))
        camera((-1.0, -6.4, .5), (.3, 0, .0), 54, 1.6, (.1, -.4, 0))
    else:  # sent by you, and kept: one exact pile, the binders in line, one envelope on its way
        shelf = X((.35, .75, -.68), (0, 0, -14))
        cover = [satin((.05, .046, .04), .42), satin((.2, .16, .1), .42), satin((.035, .035, .036), .42)]
        for i in range(6):
            props.binder(P, 'x', shelf @ X((-.75 + i * .3, 0, 0)), cover[(0, 0, 1, 0, 2, 0)[i]], m['acc'], m['plain'])
        P.add('x', box((2.2, 1.0, .06), m['dark'], shelf @ X((0, 0, -.535)), .014))
        stack(P, 'x', m, 60, X((-.98, -.62, base + .06), (0, 0, 20), .92))
        P.add('x', clip(m['acc'], X((-1.05, -1.0, base + .06 + 60 * .0058 * .92 + .02), (90, 0, 46), .5)))
        props.envelope(P, 'x', X((1.02, -.75, .28), (-6, -14, -34), 1.05), satin((.62, .57, .47), .5), m['acc'])
        area((-2.4, -4.2, 1.8), (.3, 0, -.3), (2, 2), 60, B)
        P.add('x', tube(spline([(.1, -.7, -.62), (.35, -.8, -.3), (.56, -.72, .0), (.68, -.68, .08)], 40), .006, glow(mix(A, (1, .62, .2), .4), .7, 3), taper=lambda t: .2 + .8 * t))
        camera((-1.4, -6.6, .95), (.05, 0, -.42), 54, 1.6, (-.2, -.5, -.5))
    return {'exposure': .35}
