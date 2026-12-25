"""Small things the step pictures share: envelope, paper plane, coins, check mark, label, microphone, pencil, binder.
Everything is blank: no text, no marks."""
from lib import *


def edge_metal():
    return metal((.25, .245, .24), .2, 'body', .3)


def envelope(P, name, M, body, line, w=.7, h=.46, flap=True):
    """A closed envelope with its folds, facing -Y."""
    P.add(name, prism(rrect(w, h, .02, 5), .03, body, M, .006))
    f = lambda pts, y: P.add(name, prism(pts, .008, body, M @ X((0, y, 0)), .003))
    f([(-w / 2 + .01, -h / 2 + .01), (w / 2 - .01, -h / 2 + .01), (.03, .0), (-.03, .0)], -.018)
    if flap:
        f([(w / 2 - .01, h / 2 - .01), (-w / 2 + .01, h / 2 - .01), (-.035, -.03), (.035, -.03)], -.026)
        for s in (-1, 1):
            P.add(name, tube([(s * (w / 2 - .015), -.033, h / 2 - .015), (s * .03, -.033, -.032)], .0035, line, M))
        P.add(name, cyl(.034, .012, line, M @ X((0, -.034, -.035)), 40))
    return P


def plane(P, name, M, mat):
    """A folded paper plane; the nose points to -Y."""
    n, t = (0, -.62, 0), .03
    v = [n, (-.34, .34, .1), (-.03, .3, .06), (0, .3, -.13), (.03, .3, .06), (.34, .34, .1)]
    o = obj('plane', v, [(0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 5, 4)], mat, M, flat=True)
    s = o.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = .006
    return P.add(name, o)


def coins(P, name, M, mat, count, seed=0, r=.13):
    """A pile of blank coins."""
    rnd = random.Random(seed)
    prof = [(0, -.008), (r * .8, -.008), (r * .84, -.014), (r, -.014), (r, .014), (r * .84, .014), (r * .8, .008), (0, .008)]
    src = lathe(prof, mat, X((0, 0, -40)), 72, .003)
    for i in range(count):
        P.add(name, copy(src, M @ X((rnd.uniform(-.008, .008), rnd.uniform(-.008, .008), .016 + i * .0295), (90, 0, 0))))
    bpy.data.objects.remove(src)


def check(P, name, M, mat, r=.05):
    """A check mark from one round bar."""
    P.add(name, tube([(x, 0, z) for x, z in fillet([(-.26, .02), (-.08, -.17), (.28, .24)], .05, 8)], r, mat, M, sides=20))
    P.add(name, sphere(r, mat, M @ X((-.26, 0, .02)), 4), sphere(r, mat, M @ X((.28, 0, .24)), 4))


def label(P, name, M, body, rim, w=.5, h=.26):
    """A hang tag with a hole and a string."""
    out = [(w / 2, -h / 2), (w / 2, h / 2), (-w / 2 + .1, h / 2), (-w / 2, h / 2 - .1), (-w / 2, -h / 2 + .1), (-w / 2 + .1, -h / 2)]
    P.add(name, prism(out, .025, body, M, .008))
    P.add(name, ring(.03, .009, rim, M @ X((-w / 2 + .075, -.014, 0)), 48, 10))
    P.add(name, tube(spline([(-w / 2 + .075, -.02, 0), (-w / 2 - .06, -.03, .07), (-w / 2 - .1, 0, .24), (-w / 2 - .06, .03, .42)], 26), .006, rim, M))


def microphone(P, name, M, m):
    """A studio microphone with a woven head, standing up."""
    up = M @ X((0, 0, 0), (90, 0, 0))
    P.add(name, lathe([(0, .30), (.09, .28), (.13, .2), (.13, .02), (.0, .02)], m['dark'], up @ X((0, -.02, 0)), 96, .03))
    for i in range(11):
        P.add(name, ring(.132 * min(1, math.sqrt(max(.05, 1 - ((i - 5) / 7.5) ** 4))), .006, m['edge'], up @ X((0, .04 + i * .019, 0)), 96, 10))
    for i in range(24):
        q = 2 * math.pi * i / 24
        P.add(name, tube([(.133 * math.cos(q), .03, .133 * math.sin(q)), (.133 * math.cos(q), .22, .133 * math.sin(q)), (.09 * math.cos(q), .29, .09 * math.sin(q))], .004, m['edge'], up, sides=8))
    P.add(name, lathe([(0, .015), (.14, .015), (.14, -.03), (.115, -.05), (.1, -.38), (0, -.38)], m['dark'], up, 96, .012), ring(.142, .008, m['acc'], up @ X((0, -.008, 0)), 96, 10))
    P.add(name, cyl(.022, .5, m['edge'], up @ X((0, -.62, 0)), 32), cyl(.24, .03, m['dark'], up @ X((0, -.87, 0)), 96, .01))


def pencil(P, name, M, body, metal_, wood, r=.035, L=1.1):
    """A hexagonal pencil along X, sharpened at +X."""
    R = M @ X((0, 0, 0), (0, 0, -90))
    P.add(name, lathe([(0, -L / 2), (r, -L / 2), (r, L / 2 - .14)], body, R, 6, 0, flat=True))
    P.add(name, lathe([(r * .96, L / 2 - .14), (r * .25, L / 2 - .02)], wood, R, 36, 0), lathe([(r * .25, L / 2 - .02), (0, L / 2 + .02)], metal_, R, 24, 0))
    P.add(name, lathe([(r * 1.08, -L / 2 - .02), (r * 1.08, -L / 2 + .09)], metal_, R, 48, 0))


def binder(P, name, M, cover, rim, pages, w=.26, d=.8, h=1.0):
    """A ring binder, spine to the front."""
    for s in (-1, 1):
        P.add(name, box((.022, d, h), cover, M @ X((s * (w / 2 - .011), 0, 0)), .005))
    P.add(name, box((w, .022, h), cover, M @ X((0, -d / 2, 0)), .005), box((w - .07, d - .1, h - .08), pages, M, .002))
    P.add(name, lathe([(.028, -.012), (.05, -.012), (.05, .012), (.028, .012)], rim, M @ X((0, -d / 2 - .012, -h * .32)), 64, .004, closed=True), cyl(.028, .01, satin((.01, .01, .01), .4), M @ X((0, -d / 2 - .01, -h * .32)), 40))
    P.add(name, frame(rrect(w * .62, h * .3, .01, 4), rrect(w * .52, h * .27, .006, 4), .012, rim, M @ X((0, -d / 2 - .012, h * .2)), .002), prism(rrect(w * .53, h * .28, .008, 4), .006, pages, M @ X((0, -d / 2 - .012, h * .2)), 0))
