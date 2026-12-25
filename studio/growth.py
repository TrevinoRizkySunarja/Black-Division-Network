"""Research, marketing en sales: a machined lens that gathers scattered points into one beam."""
import math
import random

import props
from lib import *

KEY = 'growth'
A, B = (rgb(h) for h in WORLDS[KEY])


def mats():
    return dict(dark=metal((.05, .047, .045), .27), edge=metal((.24, .22, .21), .2, 'body', .3, .3), acc=metal(mix(A, (1, .7, .5), .15), .22, 'accent', .3),
                glass=glass((1, .97, .94), .0, 1.52, .5, film_nm=380), hot=glow(mix(A, B, .3), 1.3, 8), rub=satin((.012, .012, .012), .5, grain=.3))


def element(r, bulge, back, mat, y):
    """A glass lens between two arcs."""
    n = pick(26, 14)
    front = [(r * math.sin(math.pi / 2 * i / n), y - bulge * math.cos(math.pi / 2 * i / n) - .02) for i in range(n + 1)]
    rear = [(r * math.sin(math.pi / 2 * i / n), y + back * math.cos(math.pi / 2 * i / n) + .02) for i in range(n, -1, -1)]
    return lathe(front + rear, mat, None, pick(160, 64), 0, angle=30)


def knurl(n, depth):
    return lambda a, r, y: r - depth * (.5 + .5 * math.cos(a * n)) ** 3 if r > .5 else r


def barrel(R, r, y0, y1, mat, lip=.0, **k):
    return lathe([(r, y0), (R + lip, y0), (R + lip, y0 + .05), (R, y0 + .06), (R, y1 - .04), (R - .02, y1 - .03), (R - .02, y1), (r, y1)], mat, None, k.pop('segs', None), .008, closed=True, **k)


def lens(P, m, gap=0.0, blades=True):
    """The optical axis is Y; light enters at -Y. gap pulls the groups apart."""
    s = pick(160, 72)
    # front group
    y = -.62 - 2 * gap
    P.add('open_1', barrel(.8, .69, y, y + .26, m['dark'], .035, segs=s), barrel(.745, .685, y - .012, y + .1, m['acc'], segs=s))
    P.add('open_1', element(.69, .17, .07, m['glass'], y + .13))
    for i in range(12):
        q = 2 * math.pi * i / 12
        P.add('open_1', screw(.018, m['edge'], X((.79 * math.cos(q), y - .006, .79 * math.sin(q)))))
    # focus ring with a grip
    y = -.33 - gap
    P.add('open_2', lathe([(.7, y), (.83, y), (.83, y + .27), (.7, y + .27)], m['rub'], None, pick(720, 144), .014, closed=True, wave=knurl(72, .022)))
    P.add('open_2', ring(.822, .012, m['acc'], X((0, y - .016, 0)), s), ring(.822, .012, m['edge'], X((0, y + .286, 0)), s))
    P.add('open_2', element(.6, .06, .12, m['glass'], y + .12))
    P.add('open_2', lathe([(.6, y + .06), (.7, y + .06), (.7, y + .18), (.6, y + .18)], m['dark'], None, s, .006, closed=True))
    # body with a scale and the iris
    P.add('hero', barrel(.76, .56, -.02, .36, m['dark'], segs=s), barrel(.79, .7, .1, .2, m['edge'], segs=s))
    for i in range(48):
        q = 2 * math.pi * i / 48
        big = i % 6 == 0
        P.add('hero', box((.008, .06 if big else .03, .012), m['hot'] if big else m['edge'], Matrix.Rotation(q, 4, 'Y') @ X((0, .29 - (.015 if big else 0), .762)), .002))
    if blades:
        for i in range(9):
            q = 2 * math.pi * i / 9
            pts = [(.2, .0), (.56, -.1), (.6, .16), (.42, .3), (.24, .2)]
            P.add('hero', prism(pts, .008, m['edge'], Matrix.Rotation(q, 4, 'Y') @ X((0, .06 + .004 * (i % 2), 0), (0, 0, 3)), .002))
    # rear group and mount
    y = .4 + gap
    P.add('open_3', barrel(.66, .47, y, y + .22, m['dark'], .03, segs=s))
    P.add('open_3', element(.48, .1, .1, m['glass'], y + .1))
    P.add('open_3', lathe([(.665, y + .07), (.69, y + .07), (.69, y + .17), (.665, y + .17)], m['rub'], None, pick(480, 120), .006, closed=True, wave=knurl(48, .012)))
    y = .66 + 2 * gap
    P.add('open_4', barrel(.56, .3, y, y + .1, m['edge'], segs=s), barrel(.44, .12, y + .1, y + .2, m['acc'], segs=s))
    for i in range(4):
        q = 2 * math.pi * (i + .5) / 4
        P.add('open_4', box((.16, .04, .05), m['edge'], Matrix.Rotation(q, 4, 'Y') @ X((0, y + .13, .47)), .008))
        P.add('open_4', screw(.022, m['dark'], Matrix.Rotation(q + .5, 4, 'Y') @ X((0, y + .1, .5), (180, 0, 0))))
    return P


def card(P, name, M, m, on=False):
    """A blank contact card: a round mark and three bars."""
    P.add(name, prism(rrect(.62, .4, .05, pick(8, 4)), .026, satin((.03, .028, .027), .35), M, .006))
    P.add(name, frame(rrect(.62, .4, .05, pick(8, 4)), rrect(.6, .38, .042, pick(8, 4)), .03, m['acc'] if on else m['edge'], M, .003))
    lit, dim = (m['hot'], glow(A, .6, 2)) if on else (satin((.16, .14, .13), .4), satin((.09, .08, .075), .4))
    P.add(name, cyl(.075, .02, lit, M @ X((-.18, -.018, .05)), pick(48, 24)))
    for x, z, w in ((.1, .09, .24), (.07, .02, .18), (-.02, -.11, .44)):
        P.add(name, prism(rrect(w, .032, .015, 4), .014, dim, M @ X((x, -.016, z)), .002))


def pin(P, name, M, m, on=False):
    """A place mark."""
    a = m['acc'] if not on else glow(A, 1, 6)
    prof = [(0, -.42)] + [(.006 + .2 * smooth(0, 1, t) ** .9, -.42 + .36 * t) for t in np.linspace(.04, 1, 12)] + [(.21 * math.cos(q), -.04 + .21 * math.sin(q)) for q in np.linspace(.1, math.pi / 2, 12)]
    R = M @ X((0, 0, 0), (90, 0, 0))
    P.add(name, lathe(prof, a, R, pick(72, 28), 0, angle=60))
    P.add(name, ring(.2, .014, m['edge'], R @ X((0, -.03, 0)), pick(72, 32)))


def points(P, name, m, count, seed, box_, size=.018, lit=.35):
    rnd = random.Random(seed)
    out = []
    a, b = sphere(1, m['hot'], X((0, 0, -60)), pick(3, 2)), sphere(1, m['acc'], X((0, 0, -60)), pick(3, 2))
    for i in range(count):
        p = Vector([rnd.uniform(lo, hi) for lo, hi in box_])
        o = copy(a if rnd.random() < lit else b, X(p, scale=size * rnd.uniform(.5, 1.5)))
        P.add(name, o)
        out.append(p)
    for o in (a, b):
        bpy.data.objects.remove(o)
    return out


AIM = X((0, 0, 0), (0, 0, -58))  # the axis: light enters at the left, leaves to the right and away


def light(P, m, pts, gap, end, r=.05):
    """Rays from the points to the front glass, narrowing through the lens, and the beam that leaves it."""
    ray = beam(mix(A, B, .3), .34)
    for p in pts:
        hit = Vector((p.x * .46, -.6 - 2 * gap, p.z * .46))  # in order: no ray crosses another
        P.add('ray', tube([p, hit], .0045, ray, sides=8))
        P.add('ray', tube([hit, (hit.x * .5, .1, hit.z * .5), (hit.x * .05, .8 + 2 * gap, hit.z * .05)], .0038, ray, sides=8))
    P.add('ray', tube([(0, .8 + 2 * gap, 0), end], r * .36, glow(mix(A, B, .5), 1.6, 5), sides=16))
    P.add('ray', tube([(0, .8 + 2 * gap, 0), end], r * 1.9, beam(A, .5), sides=32))


def model():
    P, m = Parts(), mats()
    lens(P, m, .05)
    P.add('hero', cyl(.03, .5, m['hot'], X((0, 1.2, 0)), 16, 0))
    P.move(AIM)
    card(P, 'float_1', X((-.72, -.95, .62), (0, 0, 14), .7), m, True)
    pin(P, 'float_2', X((.95, -.3, .78), (0, 10, 0), .7), m)
    points(P, 'float_3', m, 26, 4, ((-1.35, -.75), (-.9, -.2), (-.75, .5)), .03)
    return P


def scene(shot):
    L = stage(KEY, key_power=.8, rim=.9, wall=.7)
    m, P = mats(), Parts()
    if shot in ('cover', 'cover-phone', 'loop'):
        lens(P, m, .05)
        pts = points(P, 'pts', m, 34, 3, ((-.95, .95), (-2.0, -1.15), (-.85, 1.0)))
        light(P, m, pts[:26], .05, (0, 7, 0))
        P.move(AIM)
        points(P, 'far', m, 40, 6, ((-1.9, -.5), (-1.2, 2.4), (-.9, 1.4)), .013)
        if shot == 'cover-phone':
            camera((-2.4, -7.6, 1.5), (0, 0, 0), 60, 1.4, (-.5, -.5, 0), (0, -.13))
        else:
            c = camera((-2.0, -6.6, 1.3), (0, 0, 0), 60, 1.4, (-.5, -.5, 0), (-.2 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (0, 0, 0), 10)
    elif shot == 'step-1':  # reading what is already there: the lens over your own papers
        form = paper((.8, .74, .68), .1, 'light', True)
        rnd = random.Random(5)
        for i in range(13):
            P.add('x', sheet(.74, 1.02, form, X((rnd.uniform(-1.7, 1.8), rnd.uniform(-.9, 1.7), -1.2 + .014 * i), (rnd.uniform(-2, 2), rnd.uniform(-2, 2), rnd.uniform(-40, 40))), curl=.12, axis=rnd.uniform(0, 90), wave=.008, seed=i, lift=.05))
        P.add('x', sheet(.74, 1.02, form, X((.02, -.05, -1.0), (0, 0, 8), 1.05), curl=.1, axis=80, wave=.006))
        Q = Parts()
        lens(Q, m, 0, False).move(X((.3, .25, .12), (0, 0, -34), .58) @ X((0, 0, 0), (52, 0, 0)))
        spot((.12, .12, .1), (.02, -.05, -1.05), 58, 90, mix(A, B, .5), .12, .35)
        for loc, r in (((-1.35, -.55, -.62), 22), ((1.35, -.35, -.5), -24)):
            card(P, 'c', X(loc, (-30, 0, r), .8), m)
        camera((-1.5, -5.6, 1.7), (.05, 0, -.45), 50, 1.6, (0, -.2, -.5))
    elif shot == 'step-2':  # three groups of customers, one of them chosen
        rnd = random.Random(9)
        for k, (x, y) in enumerate(((-1.55, .5), (0, -.25), (1.6, .65))):
            on = k == 1
            P.add('x', lathe([(0, -.05), (.62, -.05), (.62, .05), (0, .05)], m['dark'], X((x, y, -1.18), (90, 0, 0)), 128, .014), ring(.625, .01, m['hot'] if on else m['edge'], X((x, y, -1.13), (90, 0, 0)), 128, 10))
            spots = [(0, 0)] + [(.43 * math.cos(q + k), .43 * math.sin(q + k)) for q in np.linspace(0, 2 * math.pi, 7)[:-1]]
            for i, (a, b) in enumerate(spots):
                body = m['acc'] if on else metal((.10, .085, .08), .34)
                pin(P, 'c', X((x + a, y + b, -.84 + (.16 if on and i == 0 else 0)), (0, 0, 20 * i), .68 if i else .95), dict(m, acc=body), on and i == 0)
        lens(P2 := Parts(), m, 0).move(X((0, 1.0, 1.0), (-52, 0, 180), .42))
        shaft(toward((0, .8, .74), (0, -.25, -1.2)), .16, .62, 2.1, mix(A, B, .3), .5, .7)
        spot((0, .8, .76), (0, -.25, -1.2), 30, 260, mix(A, B, .4), .08, .3)
        camera((-1.3, -6.6, 1.6), (.02, .1, -.38), 50, 1.8, (0, -.3, -.6))
    else:  # we write, you send: letters ready in a row, the first one leaves
        form = paper((.8, .74, .68), .15, 'light', True)
        body = satin((.42, .3, .23), .45)
        for i in range(5):
            props.envelope(P, 'x', X((-1.35 + .5 * i, .95 - .36 * i, -.86 + .0 * i), (-10, 0, -28), 1.15), body, m['acc'])
            P.add('x', sheet(.62, .5, form, X((-1.35 + .5 * i + .02, 1.03 - .36 * i, -.56), (80, 0, -28), 1.1), curl=.12, axis=0))
        P.add('x', box((3.2, .5, .06), m['dark'], X((-.35, .25, -1.2), (0, 0, -35.8)), .012))
        props.plane(P, 'x', X((1.12, -.55, .5), (-24, 18, 128), 1.25), form)
        pts = spline([(.5, -.6, -.5), (.2, -.9, -.05), (.45, -.9, .28), (.82, -.68, .42)], 60)
        P.add('x', tube(pts, .007, m['hot'], taper=lambda t: .2 + .8 * t))
        camera((-.9, -6.6, 1.0), (.0, 0, -.28), 54, 1.5, (.4, -.6, -.1))
    return {'exposure': .15}
