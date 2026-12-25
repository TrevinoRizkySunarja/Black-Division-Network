"""Trading (paper only): a canyon of candles. It shows searching and testing, never a promise of profit."""
import math
import random

import props
from lib import *

KEY = 'trading'
A, R = (rgb(h) for h in WORLDS[KEY])
B = (.8, .92, .86)  # a neutral second light; the red belongs to the falling candles


def mats():
    return dict(up=metal(mix(A, (.0, .5, .25), .4), .24, 'accent', .3, coat=.5), down=metal(mix(R, (.6, .03, .02), .4), .26, 'light', .3, coat=.5), dark=metal((.05, .054, .052), .28), edge=metal((.22, .24, .23), .2, 'body', .3),
                hup=glow(mix(A, (0, .9, .4), .3), .8, 4), hdown=glow(mix(R, (1, .08, .03), .4), .75, 4), dim_up=metal((.02, .07, .045), .34, 'accent', .3), dim_down=metal((.09, .025, .02), .34, 'light', .3),
                line=glow(B, .95, 4), glass=glass((.95, 1, .97), .015, 1.45, .2))


def candle(P, name, M, body, wick, w=.13, lo=0.0, hi=.5, tail=.12, nose=.14):
    """One candle standing along Z: a bevelled body with its two wicks."""
    P.add(name, box((w, w, hi - lo), body, M @ X((0, 0, (lo + hi) / 2)), w * .1, seg=pick(3, 1)))
    r = w * .07
    for a, b in ((lo - tail, lo), (hi, hi + nose)):
        if b - a > .01:
            P.add(name, cyl(r, b - a, wick, M @ X((0, 0, (a + b) / 2), (90, 0, 0)), pick(16, 8), r * .4))


def walk(n, seed, drift=0.0, vol=.12):
    """A made-up price path as (open, close, low, high)."""
    rnd = random.Random(seed)
    p, out = 0.0, []
    for i in range(n):
        q = p + rnd.gauss(drift, vol) - p * .12
        out.append((p, q, min(p, q) - abs(rnd.gauss(0, vol * .5)), max(p, q) + abs(rnd.gauss(0, vol * .5))))
        p = q
    return out


def wall(P, name, m, side, row, n, pitch, base, seed, lit=.12, w=.13, vol=.12, tall=0.0):
    """One row of candles along Y. Outer rows stand higher and make the canyon."""
    rnd = random.Random(seed)
    x = side * (.42 + row * .24)
    for i, (o, c, lo, hi) in enumerate(walk(n, seed, 0, vol)):
        y = (i - (n - 1) / 2) * pitch
        up = c >= o
        z = base + row * .3 + .18 * math.sin(i * .5 + row + side)
        a, b = min(o, c), max(o, c) + .1
        k = rnd.random()
        body = m['hup' if up else 'hdown'] if k < lit else m['up' if up else 'down'] if k < (.92 if tall else .62) else m['dim_up' if up else 'dim_down']
        candle(P, name, X((x, y, z)), body, m['edge'], w, a, b + .12 + row * .1 + tall * (1 + row * .5), a - lo + .06, hi - b + .16)


def path(P, name, m, n, pitch, base, w=.5):
    L = n * pitch
    P.add(name, box((w, L, .05), m['dark'], X((0, 0, base)), .012))
    for s in (-1, 1):
        P.add(name, box((.014, L * .98, .012), m['hup'], X((s * (w / 2 - .035), 0, base + .028)), .003))
    for i in range(n):
        P.add(name, box((w * (.5 if i % 4 else .78), .008, .008), m['edge'], X((0, (i - (n - 1) / 2) * pitch, base + .027)), 0))


def priceline(P, name, m, side, n, pitch, base, seed, r=.009):
    pts = [(side * .29, (i - (n - 1) / 2) * pitch, base + .32 + .8 * (o + c) / 2) for i, (o, c, _, _) in enumerate(walk(n, seed))]
    P.add(name, tube(spline(pts, pick(n * 6, n * 3)), r, m['line'], sides=pick(10, 6)))


def model():
    P, m = Parts(), mats()
    n, pitch, base = 9, .19, -.55
    path(P, 'hero', m, n, pitch, base)
    wall(P, 'hero', m, -1, 0, n, pitch, base + .3, 3)
    wall(P, 'hero', m, 1, 0, n, pitch, base + .3, 8)
    wall(P, 'open_1', m, -1, 1, n, pitch, base + .3, 5)
    wall(P, 'open_2', m, 1, 1, n, pitch, base + .3, 6)
    wall(P, 'open_3', m, -1, 2, n, pitch, base + .3, 11)
    wall(P, 'open_4', m, 1, 2, n, pitch, base + .3, 14)
    priceline(P, 'hero', m, 1, n, pitch, base, 21)
    candle(P, 'float_1', X((-.42, -1.0, .55), (0, 14, 0)), m['up'], m['edge'], .13, 0, .3)
    candle(P, 'float_2', X((.45, -1.05, .3), (0, -12, 0)), m['down'], m['edge'], .13, 0, .24)
    P.add('float_3', tube([(-.2 + .1 * i, -1.05, -.2 + .1 * [0, 1, .4, 1.6, 1.2][i]) for i in range(5)], .012, m['line']), *[sphere(.026, m['edge'], X((-.2 + .1 * i, -1.05, -.2 + .1 * [0, 1, .4, 1.6, 1.2][i])), 2) for i in range(5)])
    return P


def scene(shot):
    L = stage(KEY, second=B, key_power=.7, rim=.6, wall=.7, fill=1.0, gloss=.32)
    P, m = Parts(), mats()
    base = -1.2
    if shot in ('cover', 'cover-phone', 'loop'):
        # one run of candles in depth: large and near at the right, small and far towards the middle
        bodies = [(.35, 1.0), (1.0, .6), (.6, 1.25), (1.25, .8), (.8, 1.4), (1.4, 1.05), (1.05, 1.5)]
        line = []
        for i, (o, c) in enumerate(bodies):
            up = c > o
            loc = Vector((1.12 - .375 * i, -1.35 + .6 * i, base - .1))
            body = m['up' if up else 'down']
            candle(P, 'x', X(loc, (0, 0, 24)), body, m['edge'], .36, min(o, c), max(o, c), .16 + .05 * (i % 3), .15 + .06 * ((i + 1) % 3))
            P.add('x', box((.44, .44, .03), m['dark'], X((loc.x, loc.y, base + .0), (0, 0, 24)), .008))
            line.append((loc.x - .3, loc.y - .3, loc.z + (o + c) / 2))
        P.add('x', tube(spline(line, 90), .012, m['line']))
        softbox((-2.6, 5.4, .6), (0, 1, -.2), (5.4, 3.6), 1.6, mix(A, B, .2))
        for o in (softbox((-3.4, -6.5, 1.6), (0, 0, -.3), (4.5, 5), 1.7, B), softbox((3.8, -4.6, .6), (0, 0, -.3), (2.2, 5), 1.3, mix(A, B, .5))):
            o.light_linking.receiver_collection = bpy.data.collections['floor off']
        if shot == 'cover-phone':
            camera((-1.9, -8.0, 1.15), (.38, .3, -.28), 50, 2.6, (.7, -.9, -.4), (0, -.13))
        else:
            c = camera((-1.9, -7.2, 1.05), (.35, .3, -.25), 52, 2.6, (.7, -.9, -.4), (-.17 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.35, .3, -.25), 9)
    elif shot == 'step-1':  # from price to candle: the line runs into one candle, with a ring for each of the four prices
        o, c, lo, hi = -.42, .34, -.86, .82
        candle(P, 'x', X((.62, 0, 0), (0, 0, 26)), m['up'], m['edge'], .46, o, c, o - lo, hi - c)
        for z, r in ((lo, .1), (o, .36), (c, .36), (hi, .1)):
            P.add('x', ring(r, .009, m['line'], X((.62, 0, z), (90, 0, 0)), 128, 10), tube([(.62 + r, 0, z), (1.42, 0, z)], .0045, m['line']), sphere(.026, m['edge'], X((1.44, 0, z)), 4))
        rnd = random.Random(14)
        marks = [(-2.1, -.3), (-1.8, o), (-1.62, -.6), (-1.42, -.3), (-1.24, lo + .06), (-1.02, -.44), (-.84, -.1), (-.66, .1), (-.5, -.12), (-.3, .46), (-.12, hi - .06), (.06, .5), (.2, c), (.34, c)]
        P.add('x', tube(spline([(x, 0, z) for x, z in marks], 160), .013, m['hup']))
        for x, z in marks[1:-1]:
            P.add('x', sphere(.02, m['edge'], X((x, 0, z)), 4))
        P.add('x', box((4.4, .5, .04), m['dark'], X((-.3, .1, base)), .01))
        softbox((-3.2, -5.0, 1.6), (0, 0, 0), (3.6, 4), 1.5, B)
        camera((-1.7, -6.4, .5), (-.18, 0, -.05), 50, 1.8, (.1, -.3, 0))
    elif shot == 'step-2':  # a rule set on known prices (solid), let loose on the part it has never seen (glass)
        m.update(up=satin((.0, .34, .17), .3), down=satin((.5, .035, .02), .3))
        n, pitch = 12, .36
        steps = [-.45, .05, -.2, .25, -.05, .32, .1, .42, .15, .5, .28, .62, .4, .72]
        data = [(a, b, min(a, b) - .1 - .05 * (i % 3), max(a, b) + .1 + .06 * ((i + 1) % 3)) for i, (a, b) in enumerate(zip(steps, steps[1:n + 1]))]
        for i, (o, c, lo, hi) in enumerate(data):
            up, x = c >= o, (i - (n - 1) / 2) * pitch
            seen = x < .0
            a, b = min(o, c), max(o, c) + .06
            candle(P, 'x', X((x, 0, -.3)), m[('up' if up else 'down')] if seen else m['glass'], m['edge'] if seen else m['line'], .24, a, b, a - lo, hi - b)
            if not seen:  # a thin lit rim, so the unseen part reads as empty candles
                for z in (a, b):
                    P.add('x', frame(rrect(.25, .25, .03, 6), rrect(.235, .235, .025, 6), .008, m['line'], X((x, 0, -.3 + z), (90, 0, 0)), .001))
        P.add('x', frame(rrect(1.0, 1.9, .08, 10), rrect(.88, 1.78, .05, 10), .06, m['dark'], X((0, 0, -.1), (0, 0, 90)), .012))
        P.add('x', frame(rrect(.885, 1.785, .05, 10), rrect(.862, 1.762, .045, 10), .02, m['line'], X((0, 0, -.1), (0, 0, 90)), .003))
        P.add('x', box((4.8, .5, .05), m['dark'], X((0, 0, -1.2)), .012))
        for s in (-1, 1):
            P.add('x', box((4.7, .012, .012), m['edge'], X((0, s * .17, -1.17)), .003))
        point((.1, -.1, .2), 12, B, .2)
        softbox((3.4, -4.4, 1.4), (0, 0, -.2), (3.4, 4), 3, B)
        softbox((-2.4, -5.4, .6), (0, 0, -.2), (3.4, 4), 2, B)
        L['rim_b'].visible_glossy = L['rim_a'].visible_glossy = False
        camera((2.6, -5.8, .9), (.05, 0, -.25), 50, 2, (.1, -.2, -.1))
    else:  # how strong is the proof: many tries, a bar set high, and almost nothing reaches it
        m.update(up=glow(mix(A, (0, .8, .4), .4), .8, 3), dim_up=satin((.008, .1, .055), .34), dim_down=satin((.14, .018, .012), .34))
        rnd = random.Random(17)
        bar = .34
        for i in range(11):
            for j in range(5):
                x, y = (i - 5) * .33, (j - 1.4) * .42
                h = .22 + .62 * rnd.random() ** 1.6
                hit = (i, j) == (7, 1)
                h = 1.62 if hit else h + .25 * (rnd.random() < .12)
                up = hit or rnd.random() < .5
                candle(P, 'x', X((x, y, base + .12)), m['up'] if hit else m['dim_up' if up else 'dim_down'], m['edge'], .17, 0, h, .06, .1)
        P.add('x', box((4.1, 2.5, .05), m['dark'], X((0, .25, base)), .014))
        G = X((0, .25, bar))
        P.add('x', prism(rrect(4.0, 2.4, .05, 8), .018, glass((.92, 1, .96), .03, 1.35, 0), G @ X((0, 0, 0), (90, 0, 0)), .004), frame(rrect(4.02, 2.42, .05, 8), rrect(3.98, 2.38, .035, 8), .024, m['line'], G @ X((0, 0, 0), (90, 0, 0)), .003))
        for x in (-2.0, 2.0):
            for y in (-.95, 1.45):
                P.add('x', cyl(.02, bar - base, m['edge'], X((x, y, (bar + base) / 2), (90, 0, 0)), 24))
        P.add('x', ring(.2, .01, m['hup'], X(((7 - 5) * .33, (1 - 1.4) * .42, bar + .02), (90, 0, 0)), 96, 10))
        softbox((-3.4, -4.4, 1.8), (0, 0, -.4), (4.6, 5), 4, B)
        softbox((2.8, -5.4, 1.2), (0, 0, -.4), (3.4, 4), 2.4, mix(A, B, .5))
        L['rim_b'].visible_glossy = L['rim_a'].visible_glossy = L['top'].visible_glossy = False
        camera((-1.8, -6.6, 1.25), (.02, .1, -.38), 48, 2, (.4, -.5, -.2))
    return {'exposure': .4}
