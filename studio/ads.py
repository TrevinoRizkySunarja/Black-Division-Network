"""Advertising: a heavy metal megaphone whose horn throws light."""
import math
import random

import props
from lib import *

KEY = 'ads'
A, B = (rgb(h) for h in WORLDS[KEY])


def mats():
    return dict(dark=metal((.055, .05, .052), .27), edge=metal((.27, .25, .255), .2, 'body', .3), acc=metal((.62, .035, .075), .26, 'accent', .4, coat=.6), rub=satin((.012, .011, .012), .5, grain=.35),
                hot=glow(mix(A, B, .45), 1.15, 14), red=glow(A, .9, 5))


def horn(t):
    """Radius of the horn along its length, 0 at the throat and 1 at the lip."""
    return .17 + .16 * t + .47 * t ** 3.2


def megaphone(P, m, lit=True):
    """The horn opens at -Y, the grip hangs below."""
    s, n = pick(200, 88), pick(40, 20)
    y0, y1 = .1, -1.0  # throat, lip
    outer = [(horn(i / n), y0 + (y1 - y0) * i / n) for i in range(n + 1)]
    inner = [(r - .022, y) for r, y in reversed(outer)]
    P.add('open_1', lathe(outer + inner, m['acc'], None, s, 0, closed=True, angle=40))
    # rolled lip, rings and ribs
    P.add('open_4', ring(horn(1) - .004, .034, m['edge'], X((0, y1, 0)), s, pick(20, 12)))
    P.add('open_4', lathe([(horn(1) + .024, y1 + .02), (horn(1) + .036, y1 + .02), (horn(1) + .0, y1 + .075), (horn(1) - .06, y1 + .075)], m['rub'], None, s, .004))
    for i in range(12):
        q = 2 * math.pi * i / 12
        P.add('open_4', screw(.014, m['dark'], X(((horn(1) - .004) * math.cos(q), y1 - .033, (horn(1) - .004) * math.sin(q)))))
    P.add('hero', lathe([(.14, y0 + .03), (.215, y0 + .03), (.215, y0 - .05), (.2, y0 - .06), (.2, y0 - .1), (.14, y0 - .1)], m['edge'], None, s, .008, closed=True))
    # body with cooling grooves
    prof = [(.12, .1), (.2, .1), (.24, .15)]
    for i in range(7):
        y = .18 + i * .05
        prof += [(.255, y), (.255, y + .03), (.232, y + .034), (.232, y + .046)]
    prof += [(.255, .54), (.255, .62), (.12, .62)]
    P.add('hero', lathe(prof, m['dark'], None, s, .005, closed=True))
    P.add('open_2', lathe([(.0, .8), (.13, .8), (.19, .77), (.25, .7), (.262, .64), (.262, .625), (.0, .625)], m['edge'], None, s, .012))
    P.add('open_2', ring(.17, .012, m['red'], X((0, .782, 0)), s, 10), cyl(.07, .03, m['rub'], X((0, .81, 0)), pick(64, 28)))
    for i in range(6):
        q = 2 * math.pi * i / 6
        P.add('open_2', screw(.016, m['dark'], X((.222 * math.cos(q), .748, .222 * math.sin(q)), (180, 0, 0))))
    # the driver inside: a bright ring round a machined plug
    P.add('hero', lathe([(0, -.42), (.012, -.4), (.05, -.27), (.09, -.12), (.1, -.0), (0, -.0)], m['edge'], None, pick(96, 40), .004))
    if lit:
        P.add('hero', lathe([(.105, -.02), (.16, -.02), (.16, .01), (.105, .01)], m['hot'], None, pick(96, 48), .004, closed=True))
        for r, y in ((.2, -.33), (.262, -.6)):
            P.add('hero', ring(r, .006, m['red'], X((0, y, 0)), s, 8))
    # grip, trigger, bracket
    grip = [(-.1, -.24), (.13, -.24), (.16, -.42), (.12, -.62), (.15, -.82), (.13, -.88), (-.06, -.88), (-.09, -.8), (-.06, -.6), (-.09, -.42)]
    side = [(y, z) for y, z in spline(grip + [grip[0]], pick(80, 40))[:-1]]
    turn = X((0, .34, 0), (0, 0, 90))
    P.add('open_3', prism(side, .13, m['rub'], turn, .028, seg=pick(5, 3), angle=50))
    P.add('open_3', box((.34, .16, .05), m['dark'], turn @ X((.0, 0, -.255)), .012))
    for i in range(6):
        P.add('open_3', box((.012, .138, .02), m['dark'], turn @ X((-.075 + .004 * i, 0, -.46 - .055 * i)), .004))
    P.add('open_3', tube([(0, .2 - .07 * math.sin(math.pi * t), -.28 - .17 * t) for t in np.linspace(0, 1, 14)], .02, m['acc'], sides=pick(14, 8)))
    P.add('open_3', tube([(0, .18 - .19 * math.sin(math.pi * t) ** .8, -.27 - .25 * t) for t in np.linspace(0, 1, 20)], .012, m['edge'], sides=pick(12, 7)))
    P.add('open_3', ring(.05, .011, m['edge'], X((0, .34, -.93), (0, 0, 90)), pick(48, 24)))
    # carrying loop above
    P.add('hero', tube([(0, .36 - .24 * math.cos(math.pi * t), .22 + .2 * math.sin(math.pi * t) ** .6) for t in np.linspace(0, 1, 24)], .019, m['edge'], sides=pick(14, 8)))
    return P


def poster(P, name, M, m, seed=0, on=False, w=.62, h=.86):
    """A frame with a plain composition of shapes, no words."""
    n = pick(6, 4)
    P.add(name, frame(rrect(w, h, .03, n), rrect(w - .06, h - .06, .015, n), .05, m['edge' if on else 'dark'], M, .006))
    back = glow(mix(A, (.25, .0, .03), .45), .55, 2.2) if on else satin((.03, .012, .016), .4)
    P.add(name, prism(rrect(w - .058, h - .058, .015, n), .016, back, M @ X((0, .012, 0)), 0))
    a, b = (glow(B, .85, 3), glow(A, .95, 3)) if on else (satin((.14, .1, .105), .4), satin((.2, .03, .05), .35))
    k = seed % 4
    if k == 0:
        P.add(name, cyl(.15, .014, a, M @ X((.04, -.004, .1)), pick(72, 32), .003), prism([(-.25, -.36), (.25, -.36), (.25, -.12), (-.25, -.24)], .012, b, M @ X((0, -.004, 0)), .002))
    elif k == 1:
        for i in range(4):
            P.add(name, box((.085, .014, .2 + .13 * i), b if i < 3 else a, M @ X((-.18 + .12 * i, -.004, -.3 + (.2 + .13 * i) / 2)), .003))
    elif k == 2:
        P.add(name, prism([(-.2, -.2), (.2, -.2), (0, .24)], .014, a, M @ X((0, -.004, .03)), .003), box((.44, .014, .05), b, M @ X((0, -.004, -.32)), .003))
    else:
        for i, r in enumerate((.21, .14, .07)):
            P.add(name, ring(r, .014, a if i == 1 else b, M @ X((0, -.004, .02)), pick(72, 32), 8))


def light(M, length=6.0, strength=.5):
    """What the horn throws: a beam through the air and the light it casts."""
    shaft(M @ X((0, -.55, 0)), .3, .8 + length * .3, length, mix(A, B, .12), strength, 2.2)
    spot(M @ Vector((0, .02, 0)), M @ Vector((0, -5, 0)), 58, 700, mix(A, B, .3), .1, .5)


def model():
    P, m = Parts(), mats()
    megaphone(P, m).move(X((0, .05, .1)) @ X((0, 0, 0), (-8, 0, -22)))
    for i, (loc, r) in enumerate((((.95, -.35, .62), (4, 0, -14)), ((-1.0, -.1, .55), (0, 6, 18)), ((.85, .1, -.6), (-6, -8, -20)))):
        poster(P, f'float_{i + 1}', X(loc, r, .46), m, i, i == 0)
    return P


def scene(shot):
    L = stage(KEY, key_power=.9, rim=1.1, gloss=.34, wall=.8, second=mix(B, (1, 1, 1), .3))
    P, m = Parts(), mats()
    softbox((-3.8, -.6, 1.0), (0, 0, 0), (1.1, 4.6), 2.4, B)
    softbox((2.6, -4.2, 2.6), (0, 0, 0), (3.6, 1.2), 1.6, B)
    if shot in ('cover', 'cover-phone', 'loop'):
        M = X((.15, .1, .05), (-7, 0, -40), .88)
        megaphone(P, m).move(M)
        light(M)
        if shot == 'cover-phone':
            camera((.3, -7.4, .4), (.08, 0, -.02), 62, 2.6, (-.1, -.5, 0), (0, -.13))
        else:
            c = camera((.5, -6.7, .35), (0, 0, 0), 62, 2.6, (-.1, -.5, 0), (-.16 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (0, 0, 0), 11)
    elif shot == 'step-1':  # five angles; the one without proof falls away
        M = X((-.05, 1.15, .5), (-10, 0, -6), .62)
        megaphone(P, m).move(M)
        light(M, 2.2, .22)
        for i in range(5):
            q = math.radians(-46 + 23 * i)
            loc = (2.0 * math.sin(q), .75 - 1.75 * math.cos(q) + .55, -.68)
            if i == 3:
                poster(P, 'p', X((loc[0] + .06, loc[1] - .42, -1.16), (-86, 0, -math.degrees(q) - 14), 1.1), m, 3)
            else:
                poster(P, 'p', X(loc, (-6, 0, -math.degrees(q)), 1.1), m, (0, 1, 2, 3, 3)[i], True)
        camera((-.9, -6.4, 1.5), (0, .1, -.38), 50, 1.8, (0, -.6, -.6))
    elif shot == 'step-2':  # two versions, side by side
        megaphone(P, m).move(X((.1, 2.6, .95), (-12, 0, -20), .7))
        for s, k in ((-1, 0), (1, 2)):
            M = X((s * .78, -.1 - .12 * s, .06), (-3, 0, 10 + 9 * s), 1.72)
            poster(P, 'p', M, m, k, True)
            for x in (-.24, .24):
                P.add('p', box((.02, .16, .02), m['edge'], M @ X((x, .06, -.43)), .004))
        P.add('x', box((3.4, 1.1, .05), m['dark'], X((0, 0, -.72), (0, 0, 10)), .012), box((3.36, .012, .012), m['red'], X((.095, -.54, -.70), (0, 0, 10)), .003))
        camera((-1.6, -6.6, .7), (0, 0, -.02), 52, 1.8, (0, -.3, 0))
    else:  # the test: both versions get the same pile of money, and the clock decides when it stops
        for s, k in ((-1, 0), (1, 2)):
            poster(P, 'p', X((s * .92, .62, -.36), (-5, 0, -s * 8), 1.35), m, k, True)
            props.coins(P, 'x', X((s * .92 + .16, -.38, -1.2)), metal((.55, .42, .4), .2, 'accent', .4), 9, 3 + k)
            props.coins(P, 'x', X((s * .92 - .16, -.32, -1.2)), metal((.55, .42, .4), .2, 'accent', .4), 9, 5 + k)
            P.add('x', prism(rrect(.95, .6, .05, 8), .04, m['dark'], X((s * .92, -.35, -1.215), (90, 0, 0)), .008))
        C = X((0, -.55, -.72), (-6, 0, 0), .95)
        P.add('x', lathe([(.0, .07), (.36, .07), (.42, .04), (.42, -.05), (.385, -.07), (.36, -.05), (0, -.05)], m['dark'], C, 144, .012), ring(.4, .014, m['edge'], C @ X((0, -.062, 0)), 144, 12))
        P.add('x', cyl(.35, .008, satin((.035, .02, .024), .35), C @ X((0, -.052, 0)), 128), cyl(.05, .1, m['edge'], C @ X((0, 0, .47), (90, 0, 0)), 48), cyl(.075, .07, m['edge'], C @ X((0, 0, .54), (90, 0, 0)), 48))
        for i in range(60):
            q = -2 * math.pi * i / 60
            P.add('x', box((.006 if i % 5 else .014, .006, .025 if i % 5 else .05), m['edge'], C @ Matrix.Rotation(q, 4, 'Y') @ X((0, -.06, .315)), .001))
        arc = [(.27 * math.sin(q), -.064, .27 * math.cos(q)) for q in np.linspace(0, math.radians(255), 70)]
        P.add('x', tube(arc, .011, m['red']), tube([(0, -.07, 0), (.25 * math.sin(math.radians(255)), -.07, .25 * math.cos(math.radians(255)))], .009, glow(B, .9, 3)), sphere(.026, m['edge'], C @ X((0, -.07, 0)), 4))
        for o in P['x'][-3:-1]:
            o.matrix_world = C
        camera((-.9, -6.2, .55), (0, 0, -.5), 54, 1.8, (0, -.4, -.6))
    return {'exposure': .4}
