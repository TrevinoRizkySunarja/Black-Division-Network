"""Mesh kit for studio/base.py: thousands of small, flat-shaded parts collected in plain lists, one mesh at the end.

Coordinates are those of the website: x right, y up, z towards the water. `to_blender` turns them at the end.
Every face carries what the website's one material needs: module, deck, part, smooth or flat, and `inside` for the
faces that only show when a module is open."""
import math
import random

import bmesh
import numpy as np

(ROCK, CONC, STEEL, METAL, HULL, CANVAS, CLOTH, GLASS, STRIP, TRIM, COLLAR, LAMP, PAD, OPTIC, CORE, LINE, BEACON, DECK,
 INLIGHT, TARP, GRATE, MARK, FLOOR, SLIT, BASIN) = range(25)
STATIC, DISH, CRAFT = 9, 10, 11


def ry(a, at=(0, 0, 0), s=1.0):
    """Turn around the vertical axis like three.js does, then move."""
    c, n = math.cos(a) * s, math.sin(a) * s
    return np.array([[c, 0, n, at[0]], [0, s, 0, at[1]], [-n, 0, c, at[2]], [0, 0, 0, 1.0]])


def frame(o, x, y, z):
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
    return m


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) or 1)


# ---------------------------------------------------------------- outlines in plan, [(x, z)]

def rect(w, d, c=0.0, x=0.0, z=0.0):
    a, b = w / 2, d / 2
    o = [(-a, -b), (a, -b), (a, b), (-a, b)] if not c else [
        (-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
    return [(p + x, q + z) for p, q in o]


def ngon(n, r, phase=0.0, x=0.0, z=0.0):
    return [(x + math.cos(phase + i / n * math.tau) * r, z + math.sin(phase + i / n * math.tau) * r) for i in range(n)]


def scaled(o, s, x=0.0, z=0.0):
    return [(p * s + x, q * s + z) for p, q in o]


def inset(o, d):
    """Every edge of a convex or mildly concave outline moves inwards by d."""
    n = len(o)
    area = sum(o[i][0] * o[(i + 1) % n][1] - o[(i + 1) % n][0] * o[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    out = []
    for i, p in enumerate(o):
        a, b = o[i - 1], o[(i + 1) % n]
        e1, e2 = unit((p[0] - a[0], p[1] - a[1])), unit((b[0] - p[0], b[1] - p[1]))
        n1, n2 = np.array((-e1[1], e1[0])) * s, np.array((-e2[1], e2[0])) * s
        k = max(.25, 1 + n1 @ n2)
        out.append((p[0] + (n1[0] + n2[0]) / k * d, p[1] + (n1[1] + n2[1]) / k * d))
    return out


def far(p, poly):
    """Distance from a point to an outline: negative inside."""
    x, z = p
    best, inside = 1e9, False
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
        best = min(best, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t))
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]:
            inside = not inside
    return -best if inside else best


class Kit:
    def __init__(self, seed=5):
        self.v, self.f, self.tag, self.smooth, self.inside = [], [], [], [], []
        self.M = np.eye(4)
        self.module, self.deck, self.hidden = STATIC, 0, False
        self.r = random.Random(seed)

    # ------------------------------------------------------------ the one way in

    def add(self, pts, faces, part, smooth=False, centre=None):
        """Points are local. With `centre` every face is turned away from it."""
        P = np.asarray(pts, float) @ self.M[:3, :3].T + self.M[:3, 3]
        c = None if centre is None else self.M[:3, :3] @ np.asarray(centre, float) + self.M[:3, 3]
        base = len(self.v)
        self.v.extend(P.tolist())
        for f in faces:
            if c is not None:
                a, b, d = P[f[0]], P[f[1]], P[f[2]]
                if np.cross(b - a, d - a) @ (P[list(f)].mean(0) - c) < 0:
                    f = f[::-1]
            self.f.append([base + i for i in f])
            self.tag.append((self.module, self.deck, part))
            self.smooth.append(smooth)
            self.inside.append(self.hidden)

    # ------------------------------------------------------------ solids

    def patch(self, a, b, c, d, part, grid, centre):
        """A four-sided surface cut into cells of at most `grid`, so baked light has points to live on."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        n = max(1, math.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - d)) / grid - .2))
        m = max(1, math.ceil(max(np.linalg.norm(d - a), np.linalg.norm(c - b)) / grid - .2))
        pts = [(a * (1 - i / n) + b * i / n) * (1 - j / m) + (d * (1 - i / n) + c * i / n) * j / m for j in range(m + 1) for i in range(n + 1)]
        w = n + 1
        self.add(pts, [(j * w + i, j * w + i + 1, j * w + w + i + 1, j * w + w + i) for j in range(m) for i in range(n)], part, centre=centre)

    def flat(self, outline, y, part, grid=.5, up=True):
        """A lid of any outline, cut on a grid."""
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((x, z, 0)) for x, z in outline])
        lo, hi = np.min(outline, 0), np.max(outline, 0)
        for k in (0, 1):
            n = int((hi[k] - lo[k]) / grid)
            for i in range(1, n + 1):
                at = lo[k] + (hi[k] - lo[k]) * i / (n + 1)
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(at, 0, 0) if k == 0 else (0, at, 0),
                                       plane_no=(1, 0, 0) if k == 0 else (0, 1, 0), dist=1e-5)
        bm.verts.index_update()
        pts = [(v.co.x, y, v.co.y) for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        c = (0, y - 1000, 0) if up else (0, y + 1000, 0)
        self.add(pts, faces, part, centre=c)

    def prism(self, o, y0, y1, part, hi=None, ch=.02, top=True, bottom=False, grid=.5, lid=None, lid_grid=None):
        """An outline pulled up, tapering to `hi`, with a bevel along the top edge."""
        hi = hi or o
        n = len(o)
        mid = np.mean([(x, 0, z) for x, z in o], 0) + (0, (y0 + y1) / 2, 0)
        ym = y1 - ch if top else y1
        for i in range(n):
            j = (i + 1) % n
            self.patch((o[i][0], y0, o[i][1]), (o[j][0], y0, o[j][1]), (hi[j][0], ym, hi[j][1]), (hi[i][0], ym, hi[i][1]), part, grid, mid)
        if top:
            inner = inset(hi, ch) if ch else hi
            if ch:
                pts = [(x, ym, z) for x, z in hi] + [(x, y1, z) for x, z in inner]
                self.add(pts, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], part, centre=mid)
            self.flat(inner, y1, lid or part, lid_grid or grid)
        if bottom:
            self.flat(o, y0, part, grid, up=False)
        return hi

    def box(self, x, y, z, w, h, d, part, ch=0.0, back=True):
        """By its centre. Without `back` the side at -z is left out: for parts that sit on a wall."""
        a, b, c = w / 2, h / 2, d / 2
        if not ch:
            p = [(x + i * a, y + j * b, z + k * c) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
            f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3)] + ([(0, 2, 6, 4)] if back else [])
            self.add(p, f, part, centre=(x, y, z))
            return
        ch = min(ch, a * .8, b * .8, c * .8)
        p, f = [], []
        for i in (-1, 1):
            for j in (-1, 1):
                for k in (-1, 1):
                    p += [(x + i * a, y + j * (b - ch), z + k * (c - ch)), (x + i * (a - ch), y + j * b, z + k * (c - ch)), (x + i * (a - ch), y + j * (b - ch), z + k * c)]
        at = lambda i, j, k, q: ((i > 0) * 4 + (j > 0) * 2 + (k > 0)) * 3 + q
        for s in (-1, 1):
            f.append((at(s, -1, -1, 0), at(s, 1, -1, 0), at(s, 1, 1, 0), at(s, -1, 1, 0)))
            f.append((at(-1, s, -1, 1), at(1, s, -1, 1), at(1, s, 1, 1), at(-1, s, 1, 1)))
            if back or s > 0:
                f.append((at(-1, -1, s, 2), at(1, -1, s, 2), at(1, 1, s, 2), at(-1, 1, s, 2)))
        for s in (-1, 1):
            for t in (-1, 1):
                f.append((at(s, t, -1, 0), at(s, t, 1, 0), at(s, t, 1, 1), at(s, t, -1, 1)))
                f.append((at(s, -1, t, 0), at(s, 1, t, 0), at(s, 1, t, 2), at(s, -1, t, 2)))
                f.append((at(-1, s, t, 1), at(1, s, t, 1), at(1, s, t, 2), at(-1, s, t, 2)))
        for i in (-1, 1):
            for j in (-1, 1):
                for k in (-1, 1):
                    f.append(tuple(at(i, j, k, q) for q in range(3)))
        self.add(p, f, part, centre=(x, y, z))

    def bar(self, p, q, w, t, part, up=(0, 1, 0), ch=0.0):
        """A beam from p to q: w across, t along `up`."""
        p, q = np.asarray(p, float), np.asarray(q, float)
        L = np.linalg.norm(q - p)
        x = (q - p) / L
        z = unit(np.cross(x, unit(up)))
        y = np.cross(z, x)
        with self.at(frame((p + q) / 2, x, y, z)):
            self.box(0, 0, 0, L, t, w, part, ch)

    def tube(self, path, r, part, sides=6, caps=False):
        path = [np.asarray(p, float) for p in path]
        side = None
        rings = []
        for i, p in enumerate(path):
            t = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
            ref = side if side is not None else (np.array((0, 1.0, 0)) if abs(t[1]) < .9 else np.array((1.0, 0, 0)))
            a = unit(np.cross(t, np.cross(ref, t)))
            side, b = a, np.cross(t, a)
            rings.append([p + (a * math.cos(k / sides * math.tau) + b * math.sin(k / sides * math.tau)) * r for k in range(sides)])
        for i in range(len(path) - 1):
            pts = rings[i] + rings[i + 1]
            self.add(pts, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)], part, sides > 4, (path[i] + path[i + 1]) / 2)
        if caps:
            for ring, c in ((rings[0], path[1]), (rings[-1], path[-2])):
                self.add(ring, [tuple(range(sides))], part, centre=c)

    def cyl(self, p, q, r, part, sides=10, r2=None):
        """A closed round bar, or a cone frustum."""
        p, q = np.asarray(p, float), np.asarray(q, float)
        t = unit(q - p)
        a = unit(np.cross(t, (0, 1, 0) if abs(t[1]) < .9 else (1, 0, 0)))
        b = np.cross(t, a)
        ring = lambda c, s: [c + (a * math.cos(k / sides * math.tau) + b * math.sin(k / sides * math.tau)) * s for k in range(sides)]
        pts = ring(p, r) + ring(q, r if r2 is None else r2)
        mid = (p + q) / 2
        self.add(pts, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)], part, sides > 6, mid)
        self.add(pts, [tuple(range(sides)), tuple(range(sides, 2 * sides))], part, centre=mid)

    def lathe(self, profile, part, segs=24, smooth=True, centre=None):
        """[(radius, y)] turned around the vertical axis."""
        pts = [(r * math.cos(k / segs * math.tau), y, r * math.sin(k / segs * math.tau)) for r, y in profile for k in range(segs)]
        c = centre or (0, float(np.mean([y for _, y in profile])), 0)
        for i in range(len(profile) - 1):
            f = [(i * segs + k, i * segs + (k + 1) % segs, i * segs + segs + (k + 1) % segs, i * segs + segs + k) for k in range(segs)]
            self.add(pts, f, part, smooth, c)

    def surface(self, fn, nu, nv, part, centre, both=0.0):
        """fn(u, v) -> point. `both` adds the other side of the cloth, that far behind."""
        P = np.array([[fn(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], float)
        w = nu + 1
        faces = [(j * w + i, j * w + i + 1, j * w + w + i + 1, j * w + w + i) for j in range(nv) for i in range(nu)]
        self.add(P.reshape(-1, 3), faces, part, True, centre)
        if both:
            c = np.asarray(centre, float)
            Q = P.reshape(-1, 3)
            back = Q + (c - Q) / np.linalg.norm(c - Q, axis=1)[:, None] * both
            was = len(self.f)
            self.add(back, faces, part, True, centre)
            for k in range(was, len(self.f)):
                self.f[k] = self.f[k][::-1]

    # ------------------------------------------------------------ dressing

    def at(self, M):
        kit = self

        class Local:
            def __enter__(self):
                self.before = kit.M
                kit.M = kit.M @ M

            def __exit__(self, *_):
                kit.M = self.before
        return Local()

    def wall(self, p0, p1, p2, p3):
        """Local frame on a wall seen from outside: x along it, y up it, z out of it. Gives (frame, width, height)."""
        p0, p1, p2, p3 = (np.asarray(p, float) for p in (p0, p1, p2, p3))
        x = unit(p1 - p0)
        up = (p3 + p2) / 2 - (p0 + p1) / 2
        y = unit(up - x * (up @ x))
        return frame(p0, x, y, np.cross(x, y)), float(np.linalg.norm(p1 - p0)), float(np.linalg.norm(up))

    def plate(self, x, y, w, h, t, part=STEEL, ch=.012):
        """A thin plate with sloping edges on a wall, by its lower left corner."""
        c = min(ch, w * .3, h * .3)
        p = [(x, y, 0), (x + w, y, 0), (x + w, y + h, 0), (x, y + h, 0), (x + c, y + c, t), (x + w - c, y + c, t), (x + w - c, y + h - c, t), (x + c, y + h - c, t)]
        self.add(p, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], part, centre=(x + w / 2, y + h / 2, -1))

    def vent(self, x, y, w, h, part=METAL):
        self.plate(x, y, w, h, .012, STEEL)
        n = max(2, int(h / .045))
        for i in range(n):
            yy = y + .02 + (h - .04) * (i + .5) / n
            a, b, d = x + .02, x + w - .02, (h - .04) / n * .42
            self.add([(a, yy - d, .013), (b, yy - d, .013), (b, yy + d * .2, .034), (a, yy + d * .2, .034), (a, yy + d, .013), (b, yy + d, .013)],
                     [(0, 1, 2, 3), (3, 2, 5, 4)], part, centre=((a + b) / 2, yy, -1))

    def window(self, x, y, w, h, part=GLASS, frame_part=METAL):
        """A lit slot behind a heavy frame."""
        t = min(.018, h * .3)
        self.add([(x, y, .006), (x + w, y, .006), (x + w, y + h, .006), (x, y + h, .006)], [(0, 1, 2, 3)], part, centre=(x, y, -1))
        self.box(x + w / 2, y - t / 2, .018, w + 2 * t, t, .036, frame_part, back=False)
        self.box(x + w / 2, y + h + t / 2, .024, w + 2 * t, t, .048, frame_part, back=False)
        for s in (x - t / 2, x + w + t / 2):
            self.box(s, y + h / 2, .018, t, h, .036, frame_part, back=False)

    def greeble(self, W, H, density=.7, lit=0.0, cell=.34):
        """Fills a wall with plates, vents, hatches, pipes and boxes, on an uneven grid."""
        r = self.r
        cols = max(1, round(W / cell))
        xs = np.cumsum([0] + [r.uniform(.7, 1.3) for _ in range(cols)])
        xs = xs / xs[-1] * (W - .04) + .02
        for i in range(cols):
            y = .02
            while y < H - .07:
                h = min(H - .02 - y, r.choice((.1, .16, .22, .3)))
                x, w = xs[i] + .008, xs[i + 1] - xs[i] - .016
                k = r.random()
                if h < .05 or w < .05:
                    break
                if k < density * .62:
                    self.plate(x, y + .006, w, h - .012, r.choice((.01, .014, .02)), r.choice((STEEL, STEEL, STEEL, METAL)))
                    if k < density * .2 and h > .12:  # a hatch: hinges and a grip
                        self.box(x + w * .82, y + h * .5, .03, .014, h * .34, .02, METAL, back=False)
                        for q in (.25, .75):
                            self.box(x + .02, y + h * q, .024, .024, .024, .014, METAL, back=False)
                    elif h > .12 and w > .16:  # bolts
                        for a in (.1, .9):
                            for b in (.14, .86):
                                self.box(x + w * a, y + h * b, .02, .012, .012, .012, METAL, back=False)
                elif k < density * .78 and h > .09:
                    self.vent(x, y + .006, w, h - .012)
                elif k < density * .9 and h > .09:
                    self.box(x + w * .5, y + h * .5, .03, w * .5, h * .6, .06, METAL, .008, back=False)
                    self.box(x + w * .5, y + h * .15, .012, .018, h * .5, .02, METAL, back=False)
                elif k < density * .9 + lit * .3 and h > .09 and w > .12:
                    self.window(x + w * .16, y + h * .4, w * .68, min(.045, h * .3))
                y += h
        if H > .35 and r.random() < .5:  # one cable run from top to bottom
            x = r.uniform(.12, max(.13, W - .12))
            for q in (0, .024):
                self.box(x + q, H / 2, .02, .013, H - .03, .026, METAL, back=False)

    def rail(self, path, h=.24, part=METAL, gap=.42):
        """A handrail: two thin bars and posts."""
        path = [np.asarray(p, float) for p in path]
        for a, b in zip(path, path[1:]):
            n = max(1, round(np.linalg.norm(b - a) / gap))
            for i in range(n + 1):
                p = a + (b - a) * i / n
                self.box(p[0], p[1] + h / 2, p[2], .012, h, .012, part)
            for y in (h, h * .55):
                self.bar(a + (0, y, 0), b + (0, y, 0), .012, .012, part)

    def stairs(self, foot, head, width, part=GRATE):
        """Steps from foot to head, with stringers."""
        a, b = np.asarray(foot, float), np.asarray(head, float)
        n = max(2, round((b[1] - a[1]) / .062))
        run = unit(((b - a)[0], 0, (b - a)[2]))
        side = np.array((run[2], 0, -run[0]))
        for i in range(n):
            p = a + (b - a) * (i + .5) / n
            p[1] = a[1] + (b[1] - a[1]) * (i + 1) / n
            self.bar(p - side * width / 2, p + side * width / 2, np.linalg.norm((b - a)[[0, 2]]) / n * .95, .014, part)
        for s in (-1, 1):
            o = side * s * width / 2
            self.bar(a + o, b + o, .016, .07, METAL)
            self.rail([a + o, b + o], .24, gap=.4)


def to_blender(P):
    P = np.asarray(P, float)
    return np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
