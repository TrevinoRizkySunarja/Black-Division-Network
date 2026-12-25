"""Faceless media: a smooth bust without a face, in a ring light."""
import math
import random

import props
from lib import *

KEY = 'faceless'
A, B = (rgb(h) for h in WORLDS[KEY])
# z, half width, half depth, centre y (minus is forward), squareness
SHAPE = np.array([
    (-.98, .34, .17, .07, 2.2), (-.94, .46, .21, .06, 2.3), (-.86, .60, .245, .055, 2.4), (-.76, .70, .255, .055, 2.35), (-.67, .715, .245, .06, 2.25), (-.60, .62, .225, .065, 2.1), (-.53, .44, .205, .07, 2.05), (-.46, .30, .19, .07, 2.0),
    (-.38, .222, .185, .06, 2.0), (-.29, .198, .185, .045, 2.0), (-.21, .198, .195, .03, 2.0), (-.15, .205, .235, -.015, 2.0), (-.10, .215, .285, -.06, 2.05), (-.03, .236, .315, -.065, 2.15), (.08, .268, .335, -.045, 2.15), (.20, .296, .355, -.02, 2.1),
    (.33, .312, .378, .015, 2.05), (.46, .306, .374, .035, 2.0), (.57, .272, .335, .045, 2.0), (.66, .212, .262, .05, 2.0), (.725, .13, .16, .05, 2.0), (.752, .07, .085, .05, 2.0), (.762, .0, .0, .05, 2.0)])
_S = spline(SHAPE, 500)


def features(x, z):
    """How far the front stands out: a ridge for the nose, soft hollows and a chin. Planes, not a face."""
    e = lambda v, c, s: math.exp(-((v - c) / s) ** 2)
    nose = .085 * e(x, 0, .034 + .05 * smooth(.3, .02, z)) * smooth(.31, .07, z) * smooth(-.005, .045, z)
    hollow = -.034 * (e(x, .115, .062) + e(x, -.115, .062)) * e(z, .185, .062)
    brow = .014 * e(x, 0, .17) * e(z, .275, .05)
    chin = .03 * e(x, 0, .085) * e(z, -.085, .05)
    return nose + hollow + brow + chin


def outline(z, i, n):
    """Point i of n on the outline at height z."""
    k = min(498.999, max(0, np.interp(z, _S[:, 0], np.arange(500))))
    a, b = _S[int(k)], _S[int(k) + 1]
    _, w, d, cy, e = a + (b - a) * (k - int(k))
    q = 2 * math.pi * i / n
    c, s = math.cos(q), math.sin(q)
    x = w * math.copysign(abs(c) ** (2 / e), c)
    y = d * math.copysign(abs(s) ** (2 / e), s) + cy
    if s < 0 and -.2 < z < .4:
        y -= features(x, z) * smooth(0, .5, -s)
    return x, y


def slice_(z0, z1, mat, cut, tilt0=(0, 0), tilt1=(0, 0)):
    """A solid piece of the bust between two slanted cuts. The cut faces get their own material."""
    n, k = pick(200, 72), pick(max(6, int((z1 - z0) * 110)), max(4, int((z1 - z0) * 36)))
    v, f = [], []
    for j in range(k + 1):
        t = j / k
        z = z0 + (z1 - z0) * t
        for i in range(n):
            p = outline(z, i, n)
            for _ in range(4):  # follow the outline to where the slanted plane really meets it
                zz = min(.762, max(-.98, z + sum((a * (1 - t) + b * t) * q for a, b, q in zip(tilt0, tilt1, p))))
                p = outline(zz, i, n)
            v.append((p[0], p[1], zz))
    for j in range(k):
        for i in range(n):
            f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    P = [obj('slice', v, f, mat, angle=60)]
    for j, z, up in ((0, z0, False), (k, z1, True)):
        if z > .75:
            continue
        loop = v[j * n:(j + 1) * n]
        c = np.mean(loop, axis=0)
        w = [tuple(c + (np.array(p) - c) * s) for s in (1, .9, .87) for p in loop]
        g = [(a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i) for a in range(2) for i in range(n)]
        P.append(obj('rim', w[:2 * n], g[:n], mat, fix=False, angle=60))
        P.append(obj('cut', w[2 * n:], [tuple(range(n))], cut, angle=60))
        P.append(obj('step', w[n:], g[:n], mat, angle=60))
    return P


# three parallel cuts, slanted to the side and to the front, make it a sculpture
_T, _N = (.42, .12), (.16, .1)
CUTS = [(-.98, -.30, (0, 0), _N), (-.294, .235, _N, _T), (.243, .5, _T, _T), (.506, .762, _T, (0, 0))]


def mats(lit=True):
    return dict(skin=satin((.2, .185, .235), .5, 'body', coat=.12), dark=metal((.052, .05, .058), .27), edge=metal((.25, .24, .28), .2, 'body', .3), acc=metal(mix(A, (.5, .35, 1), .3), .24, 'accent', .3),
                cut=glow(mix(A, (.35, .15, 1), .4), .75, 6), led=glow(mix(B, A, .45), .85, 9) if lit else satin((.09, .085, .1), .3), glass=glass((.95, .93, 1), .02, 1.45, .2), film=satin((.014, .012, .02), .25))


def bust(P, m, gap=(0, 0, 0)):
    """Four stacked pieces; gap lifts the upper three."""
    lift = 0
    for i, (z0, z1, t0, t1) in enumerate(CUTS):
        lift += gap[i - 1] if i else 0
        name = 'hero' if i == 0 else f'open_{i}'
        for o in P.add(name, *slice_(z0, z1, m['skin'], m['cut'], t0, t1)):
            o.matrix_world = X((0, 0, lift))
    # plinth
    P.add('hero', lathe([(0, -.03), (.26, -.03), (.26, .05), (0, .05)], m['dark'], X((0, .06, -1.02), (90, 0, 0), (1.55, 1, .8)), pick(144, 64), .012))
    P.add('hero', lathe([(.262, 0), (.27, 0), (.27, .016), (.262, .016)], m['acc'], X((0, .06, -1.03), (90, 0, 0), (1.55, 1, .8)), pick(144, 64), 0, closed=True))
    return P


def ringlight(P, name, m, R=1.05, M=None):
    s = pick(240, 96)
    M = M or X((0, .42, .02))
    P.add(name, lathe([(R - .1, -.05), (R - .1, .07), (R + .1, .07), (R + .1, -.05), (R + .078, -.05), (R + .078, -.02), (R - .078, -.02), (R - .078, -.05)], m['dark'], M, s, .008, closed=True))
    P.add(name, lathe([(R - .074, -.021), (R - .05, -.036), (R + .05, -.036), (R + .074, -.021)], m['led'], M, s, .01))
    P.add(name, ring(R + .104, .008, m['acc'], M @ X((0, .01, 0)), s, 8))
    for i in range(36):
        q = 2 * math.pi * i / 36
        P.add(name, box((.02, .1, .045), m['dark'], M @ Matrix.Rotation(q, 4, 'Y') @ X((0, .06, R + .1)), .005))
    for q in (0, 90, 180, 270):
        P.add(name, box((.16, .09, .08), m['edge'], M @ Matrix.Rotation(math.radians(q + 45), 4, 'Y') @ X((0, .03, R + .115)), .012))


def filmstrip(P, name, M, m, frames=3, bend=0.0, lit=1):
    """A strip of blank film with its row of holes, bent round a cylinder if asked."""
    w, h, holes = .42, .5, 6
    def put(x, z, a, b, mat, y=0.0, d=.012):
        q = x * bend
        L = (X((math.sin(q) / bend, -(1 - math.cos(q)) / bend, z), (0, 0, -math.degrees(q))) if bend else X((x, 0, z)))
        P.add(name, box((a, d, b), mat, M @ L @ X((0, y, 0)), .002 if film() else 0))
    for i in range(frames):
        x0 = (i - (frames - 1) / 2) * w
        put(x0, 0, w - .05, h * .62, glow(mix(A, (.2, .1, .7), .35), .5 + .25 * (i % 2), 2) if lit >= 0 and i % 2 == lit % 2 else satin((.05, .042, .08), .3), -.002, .006)
        for s in (-1, 1):
            put(x0, s * h * .345, w, .035, m['film'])
            put(x0, s * h * .485, w, .025, m['film'])
            for k in range(holes):
                put(x0 + (k - (holes - 1) / 2) * w / holes, s * h * .415, w / holes * .42, .06, m['film'])
        put(x0 + w / 2, 0, .05, h * .72, m['film'])
        if i == 0:
            put(x0 - w / 2, 0, .05, h * .72, m['film'])


def play(P, name, M, mat, rim):
    """The play mark: a thick rounded triangle."""
    pts, n = [], pick(10, 5)
    for k in range(3):
        a = math.radians(120 * k)
        c = Vector((.26 * math.cos(a), .26 * math.sin(a)))
        pts += [(c.x + .1 * math.cos(a + q), c.y + .1 * math.sin(a + q)) for q in np.linspace(-math.pi / 3, math.pi / 3, n)]
    P.add(name, prism(pts, .13, mat, M, .03, seg=pick(5, 3)))
    P.add(name, tube([(x * 1.01, 0, z * 1.01) for x, z in pts], .012, rim, M, closed=True, sides=pick(10, 6)))


def model():
    P, m = Parts(), mats()
    bust(P, m, (.02, .02, .02))
    ringlight(P, 'open_4', m)
    filmstrip(P, 'float_1', X((-.98, -.35, .55), (0, -14, 22), .62), m, 2)
    play(P, 'float_2', X((.95, -.4, .5), (0, 0, -18), .5), m['acc'], m['edge'])
    filmstrip(P, 'float_3', X((.95, -.2, -.45), (0, 12, -24), .55), m, 2)
    return P


def scene(shot):
    L = stage(KEY, key_power=1.3, rim=1.1, wall=.7, fill=2, gloss=.3)
    dim = shot == 'step-1'
    P, m = Parts(), mats(not dim)
    softbox((-3.6, -1.8, .8), (0, 0, .1), (1.2, 4.4), 1.5 if not dim else .7, B)
    if shot in ('cover', 'cover-phone', 'loop'):
        bust(P, m, (.004, .05, .004)).move(X((0, 0, 0), (0, 0, -52)))
        ringlight(P, 'r', m, 1.12)
        filmstrip(P, 'f', X((-1.2, -.35, -.62), (0, -10, 24), .7), m, 3, .5)
        filmstrip(P, 'f', X((1.45, .3, -.5), (0, 8, -28), .7), m, 3, .5)
        if shot == 'cover-phone':
            camera((-2.2, -7.9, .6), (0, .1, -.03), 60, 1.5, (0, -.3, .1), (0, -.13))
        else:
            c = camera((-2.6, -7.8, .6), (0, .1, -.03), 60, 1.5, (0, -.3, .1), (-.17 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (0, .1, -.03), 12)
    elif shot == 'step-1':  # the questions you get every week gather round the head
        from chatbots import small
        bust(P, dict(m, cut=m['skin'])).move(X((.1, .3, -.1), (0, 0, -40), .92))
        ringlight(P, 'r', m, 1.12, X((.1, .75, -.05)))
        lamp = glow(mix(B, A, .5), .85, 6)
        for i, (loc, r, s, f) in enumerate((((-1.15, -.5, .52), 22, .36, 1), ((1.18, -.45, .45), -20, .3, -1), ((-1.42, .1, -.42), 28, .27, 1), ((1.42, .3, -.28), -26, .24, -1), ((-.55, -1.0, -.72), 14, .2, 1))):
            M = X(loc, (0, 0, r), s)
            small(M, False, f, tint=(.86, .84, 1), split=0)
            if i < 3:
                for x in (-.42, 0, .42):
                    P.add('l', sphere(.12 if i else .14, lamp, M @ X((x, 0, 0)), 4))
        camera((-.9, -6.8, .5), (0, .1, -.02), 54, 1.8, (0, -.4, .1))
    elif shot == 'step-2':  # first the script: a page to read aloud, second by second along the strip
        form = paper((.76, .74, .8), .18, 'light', True)
        bust(P, dict(m, cut=m['skin'])).move(X((1.1, 1.0, -.05), (0, 0, -58), 1.0))
        M = X((-.55, -.35, .12), (-12, 0, 18))
        P.add('x', sheet(1.05, 1.42, form, M @ X((0, 0, 0), (90, 0, 0)), curl=.2, axis=86, wave=.01))
        P.add('x', box((1.2, .1, .05), m['dark'], M @ X((0, -.02, -.735)), .012), box((1.16, .012, .012), m['acc'], M @ X((0, -.075, -.725)), .003), cyl(.03, .62, m['edge'], M @ X((0, .08, -1.0), (90, 0, 0)), 40))
        P.add('x', prism(rrect(1.12, 1.46, .04, 6), .02, m['dark'], M @ X((0, .11, -.01)), .006))
        for i in range(8):  # one mark for each line that is read
            P.add('x', sphere(.016, m['cut'] if i < 3 else m['edge'], M @ X((-.6, -.03, .42 - i * .115)), 3))
        filmstrip(P, 'f', X((.55, -.95, -.78), (0, 0, 14), .8), m, 7, .16)
        camera((-.9, -6.5, .65), (.1, 0, -.1), 52, 1.6, (-.3, -.5, 0))
    else:  # picture, voice and label: the light is on, a microphone, the frames, and a tag on the picture
        bust(P, m, (.004, .05, .004)).move(X((-.3, .35, -.02), (0, 0, -46)))
        ringlight(P, 'r', m, 1.12, X((-.3, .8, .02)))
        props.microphone(P, 'x', X((-1.05, -.85, -.12), (0, 0, 20), .95), m)
        for i in range(17):  # the voice as a row of bars
            h = .06 + .34 * abs(math.sin(i * 1.05)) * math.sin(math.pi * (i + 1) / 18)
            P.add('x', prism(rrect(.03, h, .0149, 6), .03, glow(A, .8, 3), X((-.62 + i * .062, -1.15, -.72)), .003))
        F = X((1.12, -.3, .32), (0, 0, -22), 1.0)
        filmstrip(P, 'f', F, m, 2)
        filmstrip(P, 'f', X((1.18, .0, -.32), (0, 0, -22), .9), m, 2, 0, 0)
        props.label(P, 'x', F @ X((.24, -.12, -.46), (0, 12, 0), .82), glow(mix(B, A, .35), .75, 4), m['edge'])
        camera((-1.0, -7.0, .7), (.02, .1, -.04), 54, 1.8, (0, -.5, .0))
    return {'exposure': .1}
