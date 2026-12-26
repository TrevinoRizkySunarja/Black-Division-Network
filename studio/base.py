"""The hidden night base of the homepage and the portal: one mesh, one material, light baked into its corners.

  blender -b --factory-startup -P studio/base.py -- [--samples 512] [--draft] [--out DIR]

Places come from web/src/three/hq/plan.json. The result is web/public/base/base.glb:
  TEXCOORD_0  module (0-8, 9 = the base itself, 10 = dish, 11 = craft) and deck, and the kind of surface
  COLOR_0     r = ambient occlusion, g = lamps, b = the coloured strips, a = the light of the command post (square roots)
Everything is our own design: no weapons, flags, signs or existing vehicles."""
import argparse
import json
import math
import random
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))
from base_kit import *  # noqa: E402,F403
from base_kit import frame, unit  # noqa: E402

PLAN = json.loads((ROOT / 'web/src/three/hq/plan.json').read_text(encoding='utf-8'))
WATER = PLAN['water']
KEYS = list(PLAN['modules'])
OPEN = .75  # how far the decks stand apart while the light inside them is baked
rad = math.radians


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- the rock: a field of basalt columns

MAIN = [(-8.7, -.2), (-8.4, 4.9), (-6.6, 7.4), (-3.2, 8.3), (3.1, 8.3), (4.6, 7.0), (7.3, 5.0), (9.4, 2.9), (9.8, -.4)]
LOW_L, LOW_R = [(-8.9, 0), (-8.6, 2.9), (-6.4, 3.4), (-5.4, 2.6), (-5.4, 0)], [(6.4, 2.1), (9.1, 2.4), (9.9, .9), (9.9, -1.4), (6.4, -1.4)]
MID = [(-6.2, .8), (-3.4, .8), (-2.2, -.5), (2.2, -.5), (3.6, .4), (6.7, .4), (7.2, -.4), (7.2, -3.4), (-6.2, -3.4)]
TOP_L, TOP_R = [(-8.8, -1.6), (-5.3, -1.6), (-4.9, -2.2), (-4.9, -5), (-8.8, -5)], [(6.0, -1.5), (9.3, -1.5), (9.6, -2.2), (9.6, -5), (6.0, -5)]
SLABS = [(MAIN, 0), (LOW_L, .55), (LOW_R, .55), (MID, 1.1), (TOP_L, 1.7), (TOP_R, 1.7)]
LOOKOUT = (-4.2, 20.6)  # where the nearest figure stands, with its back to the camera
OUTCROPS = [(-4.2, 20.7, 1.35, -.2), (-2.9, 21.3, 1.2, -.6), (6.0, 12.6, 1.5, -.45), (7.6, 11.6, 1.3, -.6), (-9.6, 10.6, 1.3, -.35),
            (-11.6, 8.2, 1.8, .05), (12.6, 7.6, 1.9, -.1), (11.6, 9.6, 1.2, -.5), (-14.5, 4.6, 2.0, .35), (4.4, 10.4, 1.1, -.62)]


def noise(x, z, s, seed=0):
    """Smooth value noise."""
    x, z = x * s + seed * 17.3, z * s + seed * 9.1
    i, j = math.floor(x), math.floor(z)
    u, w = x - i, z - j
    u, w = u * u * (3 - 2 * u), w * w * (3 - 2 * w)
    h = lambda a, b: (math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453) % 1
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w


def cliff(x, z):
    front = -4.9 + 6.5 * smooth(11, 21, x) - 2.5 * smooth(-10, -18, x)
    d = front - z
    if d < 0:
        return -9
    top = 8.6 + 4.6 * smooth(-3, 12, x) - 7.2 * smooth(-7, -18, x) - 5 * smooth(20, 30, x)
    # a wall of columns that stand shoulder to shoulder, broken off in a few tall steps
    a, b, c = 1.0 + 1.6 * noise(x, z, .3, 1), 2.4 + 2.4 * noise(x, z, .22, 5), 5.6 + 3 * noise(x, z, .2, 6)
    h = .16 * smooth(0, .8, d) + .34 * (d > a) + .32 * (d > b) + .18 * (d > c)
    return max(-.3, top * h * (.86 + .28 * noise(x, z, .3, 2)))


def shore(x, z):
    d = far((x, z), MAIN)
    if d < -.35:
        return -9
    h = -.12 - .62 * max(0, d) ** 1.15 + .42 * (noise(x, z, .9, 3) - .5)
    for ox, oz, r, top in OUTCROPS:
        q = math.hypot(x - ox, z - oz) / r
        if q < 1.25:
            h = max(h, top - .75 * q * q + .3 * (noise(x, z, 1.1, 4) - .5))
    return h


def rock(k):
    R = .43
    dx, dz = 1.5 * R, math.sqrt(3) * R
    H = {}
    lo, hi, near, back = -19, 27, 22.6, -12.5
    for i in range(int((hi - lo) / dx) + 1):
        for j in range(int((near - back) / dz) + 1):
            x, z = lo + i * dx, back + (j + .5 * (i % 2)) * dz
            if -2.6 < x < -.4 and 7.6 < z < 14.6:  # the slipway
                continue
            h = max(cliff(x, z), shore(x, z))
            if h > -1.35:
                flat = math.dist((x, z), LOOKOUT) < 1
                broken = k.r.uniform(.4, 1.5) if h > 2 and k.r.random() < .16 else 0
                H[i, j] = (x, z, -.2 if flat else h - broken + k.r.uniform(-.13, .13), flat)
    for (i, j), (x, z, h, flat) in H.items():
        o = i % 2
        ring = [(0, 1), (1, o), (1, o - 1), (0, -1), (-1, o - 1), (-1, o)]  # clockwise from +z
        r = R * k.r.uniform(1.02, 1.05)  # a little too wide, so no light comes through between two
        tilt = (0, 0) if flat else (k.r.uniform(-.1, .1), k.r.uniform(-.1, .1))
        turn = k.r.uniform(-.012, .012)
        P = [(math.sin(rad(60 * q + 30) + turn) * r, math.cos(rad(60 * q + 30) + turn) * r) for q in range(6)]
        ch = .035
        top = [(x + a, h + a * tilt[0] + b * tilt[1] - ch, z + b) for a, b in P]
        inner = [(x + a * .9, h + (a * tilt[0] + b * tilt[1]) * .9, z + b * .9) for a, b in P]
        c = (x, h - 1, z)
        k.add(inner, [tuple(range(6))], ROCK, centre=c)
        k.add(top + inner, [(q, (q + 1) % 6, 6 + (q + 1) % 6, 6 + q) for q in range(6)], ROCK, centre=c)
        for q in range(6):  # side q lies between the corners q-1 and q
            n = H.get((i + ring[q][0], j + ring[q][1]))
            low = max(-1.35, (n[2] if n else -1.35) - .16)
            if low > h - .03:
                continue
            # the far side of the cliff: nobody ever stands there
            if z < -4.5 and ring[q] == (0, -1) and h > 1:
                continue
            a, b = top[q - 1], top[q]
            seg = 1 if h - low < .9 else max(2, round((h - low) / 1.1))
            pts, last = [], None
            for s in range(seg + 1):
                t = s / seg
                off = 1 if s in (0, seg) else k.r.uniform(1, 1.06)  # only ever outwards, for the same reason
                pts += [(x + (p[0] - x) * off, p[1] + (low - p[1]) * t, z + (p[2] - z) * off) for p in (a, b)]
            k.add(pts, [(2 * s, 2 * s + 1, 2 * s + 3, 2 * s + 2) for s in range(seg)], ROCK, centre=c)

    # two dark sheets inside the rock: whatever still shows between two columns is black, never sky
    for depth in (-5.2, -8.6):
        row = []
        for i in range(int((hi - lo) / dx) + 1):
            x = lo + i * dx
            row.append((x, max(-1.35, min(cliff(x + a, depth + b) for a in (-dx, 0, dx) for b in (-dz, 0, dz)) - 1.9)))
        for (x0, h0), (x1, h1) in zip(row, row[1:]):
            if max(h0, h1) > -1:
                k.add([(x0, -1.35, depth), (x1, -1.35, depth), (x1, h1, depth), (x0, h0, depth)], [(0, 1, 2, 3)], ROCK, centre=(x0, 0, depth - 9))


# ---------------------------------------------------------------- decks, stairs, slipway

def ground(k):
    for poly, y in SLABS:
        thick = .34 if y == 0 else .62
        k.prism(poly, y - thick, y, CONC, ch=.035, lid=DECK, grid=.42, lid_grid=.25 if y == 0 else .28)
        # a steel edge with fender blocks
        o = inset(poly, -.012)
        for i, a in enumerate(o):
            b = o[(i + 1) % len(o)]
            L = math.dist(a, b)
            if y == 0 and (a[1] < 1 and b[1] < 1):
                continue
            k.bar((a[0], y - .07, a[1]), (b[0], y - .07, b[1]), .03, .05, METAL)
            if y == 0:
                for q in range(int(L / .62)):
                    t = (q + .5) / int(L / .62)
                    x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                    k.box(x, y - .19, z, .1, .24, .1, HULL, .015)
        if y > 0:
            for i, a in enumerate(poly):
                b = poly[(i + 1) % len(poly)]
                if max(a[1], b[1]) < -1.7 or math.dist(a, b) < .8:
                    continue
                m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                if abs(m[0]) < 1.5 and abs(m[1] + .5) < .2:
                    continue
                W, w, h = k.wall((a[0], y - .55, a[1]), (b[0], y - .55, b[1]), (b[0], y, b[1]), (a[0], y, a[1]))
                if W[:3, 2] @ (np.array((m[0], 0, m[1])) - np.append(np.mean(poly, 0), 0)[[0, 2, 1]]) < 0:
                    W, w, h = k.wall((b[0], y - .55, b[1]), (a[0], y - .55, a[1]), (a[0], y, a[1]), (b[0], y, b[1]))
                with k.at(W):
                    k.greeble(w, h * .9, .5, cell=.6)
                p, q = np.array(inset(poly, .07))[[i, (i + 1) % len(poly)]]
                k.rail([(p[0], y, p[1]), (q[0], y, q[1])], .22, gap=.55)
    # stairs from the deck to the forecourt, and small ones between the terraces
    for i in range(9):
        y = 1.1 - (i + .5) * 1.1 / 9
        k.box(0, y - .3, -.5 + (i + .5) * .15, 2.6 - .0 * i, .6 + 1.1 / 9, .15, CONC, .008)
    k.stairs((-5.5, .0, 5.0 - 1.3), (-5.5, .55, 3.0), .5)
    k.stairs((5.75, .0, 2.2), (6.35, .55, 1.55), .5)
    k.stairs((-5.85, .55, 1.6), (-5.55, 1.1, .75), .45)
    k.stairs((6.95, .55, -.35), (6.75, 1.1, -.9), .42)
    k.stairs((-5.0, 1.1, -1.9), (-5.7, 1.7, -2.2), .42)
    k.stairs((5.6, 1.1, -2.0), (6.3, 1.7, -2.2), .42)
    # painted lines and drains on the main deck
    for z in (3.0, 6.1):
        k.box(-.9, .003, z, 3.0, .004, .035, MARK)
        k.box(-.9, .004, z + .1, 3.0, .006, .05, GRATE)
    for x in (-2.55, -.45):
        k.box(x, .003, 5.0, .035, .004, 6.0, MARK)
    for i in range(7):
        with k.at(ry(rad(45), (-2.3 + i * .27, .0035, 7.9))):
            k.box(0, 0, 0, .05, .004, .3, MARK)
    # the slipway
    s = PLAN['slip']
    (x0, x1), (z0, y0), (z1, y1) = s['x'], s['from'], s['to']
    for x in np.arange(x0, x1 - .01, (x1 - x0) / 8):
        w = (x1 - x0) / 8
        k.patch((x, y0, z0), (x + w * .97, y0, z0), (x + w * .97, y1, z1), (x, y1, z1), CONC, .3, (x, -50, z0))
    k.patch((x0, y0 - .02, z0), (x1, y0 - .02, z0), (x1, y1 - .02, z1), (x0, y1 - .02, z1), METAL, 1, (0, -50, 0))
    for x in (x0 + .55, x1 - .55):
        k.bar((x, y0 + .03, z0 - .5), (x, y1 + .03, z1), .05, .06, METAL)
    for x in (x0 - .13, x1 + .13):  # side walls with steps down to the water
        k.patch((x - .13, .06, 7.9), (x + .13, .06, 7.9), (x + .13, .06, 12.3), (x - .13, .06, 12.3), CONC, .3, (x, -50, 9))
        for q in (-.13, .13):
            k.patch((x + q, .06, 7.9), (x + q, .06, 12.3), (x + q, -1.3, 12.3), (x + q, -1.3, 7.9), CONC, .3, (x, 0, 9))
        k.patch((x - .13, .06, 12.3), (x + .13, .06, 12.3), (x + .13, -1.3, 12.3), (x - .13, -1.3, 12.3), CONC, .3, (x, 0, 9))
        for z in (8.6, 9.7, 10.8, 11.9):  # bollards and ladders
            k.cyl((x, .06, z), (x, .17, z), .035, METAL, 8)
            k.box(x, .175, z, .15, .03, .05, METAL, .01)
        for y in np.arange(-.75, .05, .1):
            q = x + math.copysign(.15, x + 1.5) * -1
            k.box(q, y, 11.4, .02, .014, .16, METAL)
    for p in PLAN['basin']:  # the lamps under water
        k.box(p[0] + math.copysign(.16, -1.5 - p[0]) * 0, p[1], p[2], .12, .12, .3, BASIN, .02)


# ---------------------------------------------------------------- the nine modules. Local +z is the front.

def feet(k, o, y=.14):
    c = np.mean(o, 0)
    for p in inset(o, .12)[::max(1, len(o) // 6)]:
        k.box(p[0], y / 2, p[1], .13, y, .13, METAL, .02)
        k.box(p[0], .012, p[1], .2, .024, .2, METAL)
    k.hidden = False
    # hover line and approval collar, on the ground around the feet
    for grow, part, w in ((-.075, TRIM, .02), (-.13, COLLAR, .028)):
        a, b = inset(o, grow), inset(o, grow - w)
        n = len(o)
        k.add([(x, .008, z) for x, z in a] + [(x, .008, z) for x, z in b], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], part, centre=(c[0], -50, c[1]))


def section(k, d, o, y0, y1, hi=None, part=STEEL, density=.7, lit=.6, roof=False, dress=True, skip=(), greeb=None):
    """One deck of a module: shell, floor sunk into its top, gear on it, and a dark gap under the next one."""
    k.deck = d
    hi = hi or o
    gap = .022
    if not roof:
        y1 -= gap
    c = np.mean(o, 0)
    n = len(o)
    k.prism(o, y0, y1, part, hi, ch=.02, top=roof, bottom=False, grid=.3)
    k.hidden = d > 0
    k.flat(inset(o, .015), y0 + .001, INLIGHT if d else METAL, .4, up=False)
    k.hidden = False
    if dress:
        for i in range(n):
            j = (i + 1) % n
            if i in skip or math.dist(o[i], o[j]) < .3:
                continue
            a, b, e, f = (*o[i], y0), (*o[j], y0), (*hi[j], y1), (*hi[i], y1)
            q = [np.array((p[0], p[2], p[1])) for p in (a, b, e, f)]
            W, w, h = k.wall(*q)
            if W[:3, 2] @ ((q[0] + q[1]) / 2 - np.array((c[0], y0, c[1]))) < 0:
                W, w, h = k.wall(q[1], q[0], q[3], q[2])
            with k.at(W):
                k.greeble(w, h, density, lit, greeb or .34)
    if roof:
        return
    # rim, sunken floor, gap
    k.hidden = True
    inner = inset(hi, .055)
    k.add([(x, y1, z) for x, z in hi] + [(x, y1, z) for x, z in inner], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], METAL, centre=(c[0], -50, c[1]))
    k.add([(x, y1, z) for x, z in inner] + [(x, y1 - .06, z) for x, z in inner], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], METAL, centre=None)
    k.flat(inner, y1 - .06, FLOOR, .2)
    m = inset(hi, .12)
    for i in range(n):  # racks along the back wall
        a, b = np.array(m[i]), np.array(m[(i + 1) % n])
        if math.dist(a, b) < .3 or (a + b)[1] / 2 > c[1] - .15:
            continue
        for t in (.25, .5, .75):
            p = a + (b - a) * t
            k.box(p[0], y1 - .06 + .09, p[1], .16, .18, .1, METAL, .01)
            k.box(p[0], y1 + .02, p[1] + .052, .11, .012, .004, GLASS)
    k.hidden = False
    gapo = inset(hi, .05)
    k.add([(x, y, z) for y in (y1 - .002, y1 + gap) for x, z in gapo], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], HULL, centre=(c[0], y1, c[1]))


def strip(k, p, q, w=.034, up=(0, 0, 1), house=.075):
    """The coloured light of a module in a dark housing."""
    p, q, up = np.asarray(p, float), np.asarray(q, float), unit(up)
    e = unit(q - p) * .015
    k.bar(p - e, q + e, house, .03, METAL, up, .008)
    k.bar(p + up * .016, q + up * .016, w, .014, STRIP, up)


def edge(o, x, side=1):
    """Where the wall of an outline stands at plan position x, on the +z side."""
    best = -9
    for i, a in enumerate(o):
        b = o[(i + 1) % len(o)]
        if (a[0] - x) * (b[0] - x) <= 0 and a[0] != b[0]:
            best = max(best, side * (a[1] + (x - a[0]) / (b[0] - a[0]) * (b[1] - a[1])))
    return best * side


def chatbots(k, cuts, H):
    """A round listening drum: a ring of light, a dome, two ears."""
    o = ngon(20, .92, math.pi / 20)
    feet(k, ngon(10, .92))
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [H])):
        k.deck = d
        if d < 3:
            section(k, d, o, a, b, dress=False)
            for i in range(20):
                an = (i + .5) / 20 * math.tau
                M = frame((math.cos(an) * .908, a, math.sin(an) * .908), (-math.sin(an), 0, math.cos(an)), (0, 1, 0), (math.cos(an), 0, math.sin(an)))
                M[:3, 0] *= -1
                with k.at(M):
                    h = b - a - .03
                    r = k.r.random()
                    k.box(.145, h / 2, .02, .03, h, .06, METAL, .008, back=False)
                    if r < .45:
                        k.plate(-.1, .05, .2, h - .1, .016)
                    elif r < .62:
                        k.vent(-.1, .08, .2, h - .18)
                    elif r < .8:
                        k.window(-.09, h * .55, .18, .04)
        else:
            k.prism(o, a, a + .1, STEEL, inset(o, .02), ch=.015)
            k.hidden = True
            k.flat(inset(o, .02), a + .001, INLIGHT, .4, up=False)
            k.hidden = False
            for i in range(20):  # the ring of light
                p, q = inset(o, -.012)[i], inset(o, -.012)[(i + 1) % 20]
                n = unit((p[0] + q[0], 0, p[1] + q[1]))
                k.bar((p[0], a + .052, p[1]), (q[0], a + .052, q[1]), .032, .016, STRIP, n)
            k.lathe([(.8, a + .1), (.79, a + .15), (.72, a + .26), (.56, a + .36), (.34, a + .42), (.12, a + .445), (.001, a + .447)], STEEL, 28)
            for i in range(7):  # ribs over the dome
                an = i / 7 * math.pi
                pts = [(math.cos(t) * .81 * math.cos(an), a + .1 + math.sin(t) * .355, math.cos(t) * .81 * math.sin(an)) for t in np.linspace(.05, math.pi - .05, 13)]
                k.tube(pts, .012, METAL, 5)
            for s in (-1, 1):  # ears
                with k.at(frame((s * .62, a + .2, .55), unit((.8, 0, -.6 * s)), (0, 1, 0), unit((.6 * s, 0, .8)))):
                    k.cyl((0, 0, -.1), (0, 0, .06), .05, METAL, 10)
                    k.cyl((0, 0, .06), (0, 0, .16), .06, STEEL, 16, .17)
                    k.cyl((0, 0, .1), (0, 0, .2), .014, METAL, 6)


def software(k, cuts, H):
    """Four freight blocks, each a step aside of the one below."""
    B = [(*size, *aside) for size, aside in zip(((1.85, 1.35), (1.35, 1.7), (1.8, 1.2), (1.2, 1.45)), PLAN['modules']['software']['shift'])]
    feet(k, rect(1.85, 1.35, .05))
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [H])):
        w, l, x, z = B[d]
        o = rect(w, l, .04, x, z)
        section(k, d, o, a, b, roof=d == 3, dress=False)
        for i, (s, t) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):  # corrugated walls between corner castings
            W = w if t else l
            n = np.array((s, 0, t), float)
            M = frame(np.array((x, a, z)) + n * ((l if t else w) / 2 - .001), np.cross((0, 1, 0), n), (0, 1, 0), n)
            with k.at(M):
                h = b - a - .02
                if i == 0:
                    k.window(-W * .3, h * .56, W * .26, .06)
                    k.vent(W * .08, h * .3, W * .26, h * .44)
                else:
                    c = round(W / .1)
                    for q in range(c):
                        k.box((q + .5) / c * (W - .16) - W / 2 + .08, h / 2, .012, .05, h - .09, .024, STEEL, back=False)
                for e in (-1, 1):
                    k.box(e * (W / 2 - .04), h / 2, .014, .07, h, .036, METAL, .008, back=False)
        k.deck = d
        f = z + l / 2 + .022
        strip(k, (x - w / 2 + .1, a + .05, f), (x + w / 2 - .1, a + .05, f))
        if d < 3:  # one step up at the side
            strip(k, (x - w / 2 - .022, a + .05, z + l / 2 - .1), (x - w / 2 - .022, a + .05, z - l / 2 + .2), up=(-1, 0, 0))
    k.deck = 3
    for i in range(3):
        k.box(.05 + i * .22, H + .05, -.3, .16, .1, .34, METAL, .012)
    k.tube([(.55, H, .3), (.55, H + .5, .3)], .008, METAL, 4)


def growth(k, cuts, H):
    """The lookout: a slim tower that carries a long lens."""
    A, T = rect(1.5, 1.5, .24), rect(.92, .92, .2)
    feet(k, A)
    section(k, 0, A, cuts[0], cuts[1], scaled(A, .94))
    section(k, 1, scaled(A, .9), cuts[1], cuts[2], scaled(A, .7))
    section(k, 2, T, cuts[2], cuts[3], lit=.9)
    k.deck = 3
    y = cuts[3]
    section(k, 3, scaled(T, 1.14), y, y + .2, scaled(T, 1.2), roof=True, dress=False)
    k.cyl((0, y + .2, 0), (0, y + .3, 0), .3, METAL, 18)
    for s in (-1, 1):  # the yoke
        k.prism([(s * .27 - .05, -.17), (s * .27 + .05, -.17), (s * .27 + .05, .17), (s * .27 - .05, .17)], y + .28, y + .72, STEEL, ch=.02)
        k.cyl((s * .2, y + .62, 0), (s * .36, y + .62, 0), .09, METAL, 12)
    t = rad(12)
    with k.at(frame((0, y + .62, 0), (1, 0, 0), (0, math.cos(t), -math.sin(t)), (0, math.sin(t), math.cos(t)))):
        k.cyl((0, 0, -.62), (0, 0, .3), .155, STEEL, 22)
        k.cyl((0, 0, .26), (0, 0, .66), .175, STEEL, 22, .225)
        for z in (-.5, -.2, .1, .3):
            k.cyl((0, 0, z), (0, 0, z + .035), .185, METAL, 22)
        k.cyl((0, 0, .6), (0, 0, .672), .235, METAL, 24)
        ring = [(math.cos(i / 24 * math.tau), math.sin(i / 24 * math.tau)) for i in range(24)]  # the lens and its ring of light
        k.add([(a * .205, b * .205, .675) for a, b in ring] + [(a * .165, b * .165, .675) for a, b in ring],
              [(i, (i + 1) % 24, 24 + (i + 1) % 24, 24 + i) for i in range(24)], STRIP, centre=(0, 0, 0))
        k.add([(a * .165, b * .165, .674) for a, b in ring], [tuple(range(24))], HULL, centre=(0, 0, 0))
        k.box(0, .2, -.1, .05, .06, .5, METAL, .01)
    for d, (a, b, z) in enumerate(((cuts[0], cuts[1], .75), (cuts[1], cuts[2], .675), (cuts[2], cuts[3], .46))):
        k.deck = d
        top = z * (.94 if d == 0 else .78 if d == 1 else 1)
        strip(k, (0, a + .03, z + .02), (0, b - .04, top + .02), up=(0, 0, 1))


def admin(k, cuts, H):
    """The archive: low, heavy, closed, with drawers of light."""
    feet(k, rect(2.0, 1.75, .06))
    B = [2.0, 1.96, 1.66, 1.3]
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [H])):
        w = B[d]
        o = rect(w, w * .87, .06)
        section(k, d, o, a, b, scaled(o, .985), roof=d == 3, dress=False)
        l = w * .87
        for i, (s, t) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
            W = (w if t else l) - .14
            n = np.array((s, 0, t), float)
            with k.at(frame(np.array((0, a, 0)) + n * ((l if t else w) / 2 - .004), np.cross((0, 1, 0), n), (0, 1, 0), n)):
                h = b - a - .02
                c = 4 if i % 2 == 0 else 3
                for q in range(c):  # drawers
                    x = -W / 2 + W * q / c
                    k.plate(x + .012, .03, W / c - .024, h * .42, .022, STEEL)
                    k.plate(x + .012, .05 + h * .42, W / c - .024, h * .4, .022, STEEL)
                    for y in (.03 + h * .21, .05 + h * .62):
                        k.box(x + W / c / 2, y, .032, W / c * .34, .014, .02, METAL, back=False)
        k.deck = d
        if d < 3:
            strip(k, (-w * .34, b - .052, l / 2 + .02), (w * .34, b - .052, l / 2 + .02), .026, house=.05)
    k.deck = 3
    for x in (-.35, .1):
        k.box(x, H + .06, -.1, .34, .12, .4, METAL, .015)
    k.rail([(-.55, H, .48), (.55, H, .48)], .16)


def ads(k, cuts, H):
    """The horn: a loud, square mouth on a quiet block."""
    A = rect(1.55, 1.45, .16)
    feet(k, A)
    section(k, 0, A, cuts[0], cuts[1], scaled(A, .97))
    section(k, 1, scaled(A, .95), cuts[1], cuts[2], scaled(A, .9))
    section(k, 2, scaled(A, .82), cuts[2], cuts[3], scaled(A, .8))
    k.deck = 3
    y = cuts[3]
    section(k, 3, scaled(A, .62), y, y + .14, roof=True, dress=False)
    t = rad(9)
    with k.at(frame((0, y + .5, -.1), (1, 0, 0), (0, math.cos(t), -math.sin(t)), (0, math.sin(t), math.cos(t)))):
        k.cyl((0, 0, -.62), (0, 0, -.3), .2, STEEL, 8)
        k.cyl((0, 0, -.68), (0, 0, -.6), .16, METAL, 8)
        S = [(-.3, .15, .13), (.05, .24, .17), (.4, .42, .28), (.7, .72, .42)]
        ring = lambda z, w, h: [(-w, -h, z), (w, -h, z), (w, h, z), (-w, h, z)]
        for (z0, w0, h0), (z1, w1, h1) in zip(S, S[1:]):
            k.add(ring(z0, w0, h0) + ring(z1, w1, h1), [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], STEEL, centre=(0, 0, z0))
            q = len(k.f)
            k.add(ring(z0, w0 * .9, h0 * .9) + ring(z1, w1 * .93, h1 * .9), [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], METAL, centre=(0, 0, z0))
            for f in range(q, len(k.f)):
                k.f[f] = k.f[f][::-1]
            for i in range(4):  # ribs along the corners
                k.bar(ring(z0, w0, h0)[i], ring(z1, w1, h1)[i], .03, .03, METAL)
        z, w, h = S[-1]
        k.add([(-w * .3, -h * .3, .1), (w * .3, -h * .3, .1), (w * .3, h * .3, .1), (-w * .3, h * .3, .1)], [(0, 1, 2, 3)], INLIGHT, centre=(0, 0, -5))
        c = ring(z + .01, w, h)
        for i in range(4):
            strip(k, c[i], c[(i + 1) % 4], .036, (0, 0, 1), .08)
        for s in (-1, 1):
            k.bar((s * .3, -.5, -.05), (s * .34, -.16, .1), .05, .06, METAL, (0, 0, 1))
    k.deck = 0


def faceless(k, cuts, H):
    """A hooded monolith without a face: one thin slit."""
    S = [(0, 1.42, 1.3), (.3, 1.34, 1.22), (.62, 1.2, 1.12), (.86, 1.16, 1.22), (1, .82, .86)]

    def at(y):
        t = (y - cuts[0]) / (H - cuts[0])
        for (a, w0, l0), (b, w1, l1) in zip(S, S[1:]):
            if t <= b + 1e-6:
                u = (t - a) / (b - a)
                w, l = w0 + (w1 - w0) * u, l0 + (l1 - l0) * u
                return rect(w, l, w * .27, 0, (l - 1.25) * .45)
    feet(k, at(cuts[0]))
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [H])):
        if d < 3:
            section(k, d, at(a), a, b, at(b - .022), density=.42, lit=.12, greeb=.6)
        else:
            m = cuts[0] + .86 * (H - cuts[0])
            k.deck = 3
            section(k, 3, at(a), a, m, at(m), roof=True, dress=False)
            k.prism(at(m), m, H, STEEL, at(H), ch=.03)
            # the brow of the hood and the dark under it
            f = edge(at(m), 0)
            k.prism([(-.42, f - .1), (.42, f - .1), (.34, f + .16), (-.34, f + .16)], m - .04, m + .1, STEEL, [(-.36, f - .16), (.36, f - .16), (.26, f + .06), (-.26, f + .06)], ch=.015, bottom=True)
        k.deck = d
        b2 = b - .04 if d < 3 else cuts[0] + .84 * (H - cuts[0])
        p, q = edge(at(a), 0), edge(at(b2), 0)
        strip(k, (0, a + .02, p + .012), (0, b2, q + .012), .022, (0, 0, 1), .11)


def data(k, cuts, H):
    """A silo with cooling fins, and a mast that listens."""
    feet(k, ngon(6, .98, math.pi / 6))
    R = [(.98, .93), (.88, .84), (.79, .75), (.68, .6)]
    top = cuts[3] + .42
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [top])):
        o, hi = ngon(6, R[d][0], math.pi / 6), ngon(6, R[d][1], math.pi / 6)
        section(k, d, o, a, b, hi, roof=d == 3, dress=d in (0, 3), lit=.8)
        k.deck = d
        if d in (1, 2):
            n = round((b - a) / .062)
            for i in range(1, n):
                t = i / n
                r = R[d][0] + (R[d][1] - R[d][0]) * t
                k.prism(ngon(6, r + .055, math.pi / 6), a + (b - a) * t, a + (b - a) * t + .016, METAL, ch=0, bottom=True, grid=2)
        for i in (0, 1, 2, 4):  # light on the corners
            an = math.pi / 6 + i / 6 * math.tau
            if i == 4:
                continue
            u = (math.cos(an), 0, math.sin(an))
            g = .075 if d in (1, 2) else .015
            r0, r1 = R[d][0] + g, R[d][1] + g
            strip(k, (u[0] * r0, a + .02, u[2] * r0), (u[0] * r1, b - .04, u[2] * r1), .026, u, .06)
    k.deck = 3
    k.cyl((0, top, 0), (0, top + .08, 0), .22, METAL, 12)
    k.cyl((0, top, 0), (0, H + .5, 0), .03, METAL, 8, .012)
    for i, (y, r) in enumerate(((.16, .2), (.26, .16), (.36, .12), (.52, .08))):
        k.cyl((0, top + y, 0), (0, top + y + .018, 0), r, METAL, 14)
    k.box(0, H + .5, 0, .03, .03, .03, STRIP)


def books(k, cuts, H):
    """Two covers with pages between them, and light where they open."""
    L, Rr = rect(.52, 1.5, .05, -.62, 0), rect(.52, 1.5, .05, .62, 0)
    h2 = H - .3
    feet(k, rect(1.76, 1.5, .05))
    for d, (a, b) in enumerate(zip(cuts, cuts[1:] + [H])):
        for o, s in ((L, -1), (Rr, 1)):
            e = b if d < 3 else (H if s < 0 else h2)
            section(k, d, o, a, e, roof=d == 3, density=.6, lit=.7)
        k.deck = d
        e = b - .02 if d < 3 else h2 - .12
        for i in range(7):  # pages
            x = -.3 + .1 * i
            z = .62 - .1 * abs(i - 3) ** 1.2 * .5
            k.box(x, (a + e) / 2, -.02, .03, e - a, z * 2, CONC if i % 2 else METAL, .006)
        strip(k, (0, a + .02, .66), (0, e - .02, .66), .05, (0, 0, 1), .1)
        for s in (-1, 1):  # raised bands on the covers
            k.box(s * .62, a + (b - a) * .5, .756, .3, .035, .03, METAL, .006)
    k.deck = 0


def trading(k, cuts, H):
    """A ridge of columns, each higher than the last."""
    A = rect(1.8, 1.5, .12)
    feet(k, A)
    section(k, 0, A, cuts[0], cuts[1], scaled(A, .97))
    section(k, 1, scaled(A, .93), cuts[1], cuts[2], scaled(A, .9))
    section(k, 2, scaled(A, .84), cuts[2], cuts[3], scaled(A, .82))
    y = cuts[3]
    k.deck = 3
    section(k, 3, scaled(A, .78), y, y + .1, roof=True, dress=False)
    tops = [.26, .46, .36, .66, .92]
    for i, t in enumerate(tops):
        x = -.52 + .26 * i
        o = rect(.2, .74, .03, x, 0)
        k.prism(o, y + .08, y + t, STEEL, ch=.018, grid=.3)
        for q in range(1, int(t / .12)):
            k.box(x, y + .08 + q * .12, 0, .215, .012, .76, METAL)
        k.cyl((x, y + t, 0), (x, y + t + .14, 0), .012, METAL, 6)
        strip(k, (x, y + .1, .385), (x, y + t - .03, .385), .05, (0, 0, 1), .1)
    for d in range(3):
        k.deck = d
        z = .75 * (.97, .93, .84)[d]
        strip(k, (-.5 + d * .26, cuts[d + 1] - .06, z + .022), (.0 + d * .26, cuts[d + 1] - .06, z + .022), .026, (0, 0, 1), .055)


SHAPES = dict(chatbots=chatbots, software=software, growth=growth, admin=admin, ads=ads, faceless=faceless, data=data, books=books, trading=trading)


def modules(k):
    for i, key in enumerate(KEYS):
        m = PLAN['modules'][key]
        k.module = i
        k.r.seed(40 + i)
        with k.at(ry(rad(m['face']), m['at'])):
            SHAPES[key](k, m['cuts'], m['height'])
        k.module, k.deck = STATIC, 0


# ---------------------------------------------------------------- the command post, dug into the rock

def command(k):
    k.r.seed(9)
    y0, z0 = PLAN['core']['at'][1], PLAN['core']['at'][2]
    top = PLAN['core']['roof']
    # two wings with sloping fronts
    for s in (-1, 1):
        lo = [(s * .95, z0 + .1), (s * 3.55, z0 - .5), (s * 4.1, z0 - 1.6), (s * 4.1, -7), (s * .95, -7)]
        hi = [(s * .95, z0 - .55), (s * 3.0, z0 - 1.05), (s * 3.5, z0 - 1.9), (s * 3.5, -7), (s * .95, -7)]
        k.prism(lo, y0, y0 + .34, CONC, ch=.03, grid=.35)
        lo2 = [(s * .95, z0 + .02), (s * 3.45, z0 - .56), (s * 3.98, z0 - 1.62), (s * 3.98, -7), (s * .95, -7)]
        k.prism(lo2, y0 + .32, top, STEEL, hi, ch=.05, grid=.35)
        for i in range(2):  # long plates and one long slit window on every facet
            a, b, c, d = lo2[i], lo2[i + 1], hi[i + 1], hi[i]
            q = [np.array((p[0], y, p[1])) for p, y in ((a, y0 + .32), (b, y0 + .32), (c, top), (d, top))]
            W, w, h = k.wall(*q)
            if W[2, 2] < 0:
                W, w, h = k.wall(q[1], q[0], q[3], q[2])
            with k.at(W):
                m = .1
                k.plate(m, .08, w - 2 * m, h * .3, .03)
                for n in range(int((w - 2 * m) / .5)):
                    k.plate(m + .03 + n * .5, .11, .44, h * .3 - .06, .046, METAL if k.r.random() < .3 else STEEL)
                yy = h * .46
                k.box(w / 2, yy + .05, .02, w - .2, .22, .06, METAL, .02, back=False)
                k.add([(.18, yy + .012, .052), (w - .18, yy + .012, .052), (w - .18, yy + .085, .052), (.18, yy + .085, .052)], [(0, 1, 2, 3)], SLIT, centre=(1, 0, -5))
                for n in range(1, int(w / .32)):
                    k.box(n * .32, yy + .05, .055, .02, .1, .02, METAL, back=False)
                k.box(w / 2, yy + .15, .09, w - .2, .025, .16, STEEL, .006)
                with k.at(frame((0, h * .62, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))):
                    k.greeble(w, h * .34, .8, cell=.42)
    # the gate: two heavy leaves around a tall slit of light
    w, h, zf = PLAN['core']['width'], PLAN['core']['height'], z0 + .34
    k.box(0, top + .1, z0 - .2, 2.3, .5, 1.1, STEEL, .06)
    k.box(0, top - .22, zf - .02, 2.0, .16, .14, METAL, .02)
    for s in (-1, 1):
        k.prism([(s * .8, zf + .12), (s * 1.12, zf + .02), (s * 1.12, z0 - 1), (s * .8, z0 - 1)], y0, top + .1, STEEL,
                [(s * .8, zf - .1), (s * 1.08, zf - .18), (s * 1.08, z0 - 1), (s * .8, z0 - 1)], ch=.04, grid=.35)
        x0, x1 = w / 2, .82
        k.box(s * (x0 + x1) / 2, y0 + h / 2 + .12, zf - .24, x1 - x0, h + .3, .2, STEEL, .03)
        for i in range(5):
            k.box(s * (x0 + x1) / 2, y0 + .2 + i * .42, zf - .13, x1 - x0 - .06, .3, .05, METAL if i % 2 else STEEL, .02)
        k.box(s * (x0 + .03), y0 + h / 2 + .1, zf - .12, .05, h + .2, .07, METAL, .01)
        for i in range(6):  # ribs of light in the passage behind the gate
            z = zf - .5 - i * .3
            k.box(s * .52, y0 + h / 2, z, .1, h + .1, .12, METAL, .02)
            k.box(s * .5, y0 + h / 2, z - .15, .04, h, .1, CORE)
    zz = zf - 2.4
    k.add([(-.6, y0, zz), (.6, y0, zz), (.6, y0 + h + .3, zz), (-.6, y0 + h + .3, zz)], [(0, 1, 2, 3)], CORE, centre=(0, 1, -50))
    k.patch((-.6, y0 + .01, zf), (.6, y0 + .01, zf), (.6, y0 + .01, zz), (-.6, y0 + .01, zz), DECK, .25, (0, -50, 0))
    k.patch((-.6, y0 + h + .25, zf), (.6, y0 + h + .25, zf), (.6, y0 + h + .25, zz), (-.6, y0 + h + .25, zz), METAL, .4, (0, 50, 0))
    # the roof: vents, hatches, pipes, a rail, the dish
    for x, z, a, b, c in ((-1.6, -4.4, .7, .3, .6), (1.5, -4.0, .5, .24, .5), (2.5, -5.0, .8, .4, .6), (.0, -4.6, .9, .34, .9), (-2.9, -5.2, .5, .5, .5), (1.6, -5.6, .4, .7, .4)):
        k.box(x, top + b / 2, z, a, b, c, METAL, .03)
        k.box(x, top + b + .03, z, a * .7, .06, c * .7, STEEL, .012)
    k.rail([(-3.2, top, -3.3), (-1.1, top, -2.85)], .22)
    k.rail([(1.1, top, -2.85), (3.2, top, -3.3)], .22)
    k.module = DISH
    with k.at(frame((2.35, top + .62, -3.75), (1, 0, 0), (0, 1, 0), (0, 0, 1))):
        t = rad(58)
        with k.at(frame((0, .1, 0), (1, 0, 0), (0, math.cos(t), math.sin(t)), (0, -math.sin(t), math.cos(t)))):
            prof = [(r, .34 * r * r / .55 ** 2 * .6) for r in np.linspace(.001, .62, 8)]
            k.lathe(prof, STEEL, 28, centre=(0, 5, 0))
            k.lathe([(r, y - .02) for r, y in prof], METAL, 28, centre=(0, 5, 0))
            for f in range(len(k.f) - 7 * 28, len(k.f)):
                k.f[f] = k.f[f][::-1]
            k.cyl((0, .2, 0), (0, .5, 0), .035, METAL, 10)
            for i in range(3):
                a = i / 3 * math.tau
                k.tube([(math.cos(a) * .55, .17, math.sin(a) * .55), (0, .48, 0)], .011, METAL, 4)
        k.box(0, -.14, 0, .14, .4, .16, METAL, .02)
    k.module = STATIC
    k.cyl((2.35, top, -3.75), (2.35, top + .3, -3.75), .2, METAL, 14, .12)


def mast(k):
    m = PLAN['mast']
    x, y0, z = m['at']
    top = m['top']
    R = lambda y: .3 - .17 * (y - y0) / (top - y0)
    leg = lambda i, y: (x + math.cos(i / 3 * math.tau + .5) * R(y), y, z + math.sin(i / 3 * math.tau + .5) * R(y))
    k.box(x, y0 + .06, z, .9, .12, .9, CONC, .03)
    n = 12
    for i in range(3):
        k.tube([leg(i, y0), leg(i, top)], .021, METAL, 5)
        for j in range(n):
            a, b = y0 + (top - y0) * j / n, y0 + (top - y0) * (j + 1) / n
            k.tube([leg(i, a), leg(i + 1, b)], .009, METAL, 3)
            k.tube([leg(i, b), leg(i + 1, b)], .009, METAL, 3)
    for y in (m['ring'], m['ring'] - .32):
        for i in range(8):
            a = i / 8 * math.tau
            k.tube([(x, y - .12, z), (x + math.sin(a) * m['radius'], y - .02, z + math.cos(a) * m['radius'])], .012, METAL, 4)
        if y != m['ring']:
            break
    k.cyl((x, top, z), (x, top + 1.0, z), .018, METAL, 6, .006)
    k.box(x, top + .05, z, .08, .07, .08, BEACON, .01)
    for a, L in ((1.0, .5), (3.6, .36), (5.0, .44)):  # whips and panels
        k.tube([(x, top - .3, z), (x + math.cos(a) * L, top - .3, z + math.sin(a) * L), (x + math.cos(a) * L, top + .35, z + math.sin(a) * L)], .009, METAL, 4)
    for a in (.6, 2.7, 4.8):
        with k.at(ry(a, (x, 0, z))):
            k.box(0, top - .75, .24, .12, .5, .05, STEEL, .01)
    # guy wires
    for p in ((-6.4, 3.0, -5.2), (.6, 3.9, -4.6), (-3.4, 1.12, .55), (-5.6, 1.15, .6)):
        a, b = np.array((x, top - .9, z)), np.array(p)
        k.tube([a + (b - a) * t - (0, .35 * math.sin(math.pi * t), 0) for t in np.linspace(0, 1, 9)], .007, METAL, 3)


# ---------------------------------------------------------------- everything around it

def lamp_posts(k):
    for i, l in enumerate(PLAN['lamps']):
        p, q = np.array(l['at'], float), np.array(l['to'], float)
        d = unit(q - p)
        x = unit(np.cross((0, 1, 0), d) if abs(d[1]) < .98 else (1, 0, 0))
        with k.at(frame(p, x, np.cross(d, x), d)):  # the head: hood, glass
            k.box(0, 0, -.09, .3, .2, .1, METAL, .02)
            for s in (-1, 1):
                k.box(s * .145, 0, .0, .012, .2, .12, METAL)
            k.box(0, .1, .02, .3, .012, .16, METAL)
            k.add([(-.12, -.075, -.035), (.12, -.075, -.035), (.12, .075, -.035), (-.12, .075, -.035)], [(0, 1, 2, 3)], LAMP, centre=(0, 0, -5))
        if i == 0:
            continue
        ground_y = {1: 0, 2: 0, 3: 0, 4: 1.1, 5: 1.1, 6: 1.1, 7: 0}[i]
        back = -np.array((d[0], 0, d[2])) * .3 / max(.3, math.hypot(d[0], d[2]))
        f = p + back * 1.2
        if i == 7:
            f = np.array((5.2, 0, 7.05)) if far((5.2, 6.4), MAIN) > 0 else np.array((4.2, 0, 7.0))
            f = np.array((4.35, 0, 6.95))
        base = np.array((f[0], ground_y, f[2]))
        k.box(*(base + (0, .07, 0)), .26, .14, .26, CONC, .02)
        k.tube([base, (base[0], p[1] - .1, base[2]), p + back * .5 + (0, .02, 0), p - d * .1], .022, METAL, 6)
        k.box(base[0], ground_y + .55, base[2] + .04, .1, .2, .06, METAL, .01)


def crane(k):
    """The frame over the slipway that carries the first lamp."""
    X, y = (-2.78, -.22), 2.9
    for x in X:
        for z in (7.6, 10.6):
            k.box(x, .05, z, .3, .1, .3, METAL, .02)
            k.bar((x, .1, z), (x * .96 - .06, y, z), .09, .09, STEEL, (0, 0, 1), .012)
        k.bar((x * .96 - .06, y, 7.1), (x * .96 - .06, y, 11.4), .09, .16, STEEL, ch=.015)
        k.bar((x, .5, 7.6), (x * .97 - .04, 2.2, 10.6), .04, .04, METAL)
    for z in (7.6, 9.1, 10.6):
        k.bar((X[0] * .96 - .06, y + .12, z), (X[1] * .96 - .06, y + .12, z), .1, .1, STEEL, ch=.012)
    k.box(-2.15, y + .02, 9.6, .5, .22, .34, METAL, .03)  # trolley
    k.cyl((-2.15, y - .05, 9.3), (-2.15, y - .05, 9.5), .1, STEEL, 12)
    for s in (-.06, .06):
        k.tube([(-2.15 + s, y - .1, 9.4), (-2.15 + s * .5, 1.25, 9.4)], .006, METAL, 3)
    k.box(-2.15, 1.2, 9.4, .11, .14, .06, METAL, .02)
    k.tube([(-2.15, 1.13, 9.4), (-2.15, 1.05, 9.4), (-2.11, 1.02, 9.4), (-2.09, 1.06, 9.4)], .013, METAL, 5)
    k.bar((-2.15, y, 9.7), (-2.15, y - .12, 9.88), .05, .05, METAL)


def craft(k):
    """A low black boat, half out of the water. Cross-sections from bow to stern."""
    k.module = CRAFT
    s = PLAN['slip']
    slope = math.atan2(s['to'][1], s['to'][0] - s['from'][0])
    zc = 10.9
    yc = s['from'][1] + (zc - s['from'][0]) * math.tan(slope) + .1
    with k.at(frame((-1.5, yc, zc), (1, 0, 0), (0, math.cos(slope), -math.sin(slope)), (0, math.sin(slope), math.cos(slope)))):
        # z, half width at keel / chine / rail / deck, heights of chine, rail, deck
        S = [(-1.95, .01, .02, .05, .02, .34, .42, .43), (-1.6, .02, .16, .27, .16, .2, .4, .46), (-1.1, .03, .32, .43, .26, .12, .37, .48),
             (-.4, .04, .42, .52, .32, .09, .34, .47), (.5, .05, .46, .55, .34, .08, .32, .42), (1.4, .05, .46, .54, .36, .08, .31, .36), (1.8, .05, .43, .5, .36, .1, .3, .34)]
        rings = []
        for z, a, b, c, d, yb, y2, y3 in S:
            half = [(a, 0), (b, yb), (c, y2), (c - .03, y2 + .035), (d, y3)]
            rings.append([(x, y, z) for x, y in half] + [(-x, y, z) for x, y in half[::-1]])
        n = 10
        for r0, r1 in zip(rings, rings[1:]):
            k.add(r0 + r1, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], HULL, centre=tuple(np.mean(r0 + r1, 0) - (0, .02, 0)))
        k.add(rings[-1], [tuple(range(n))], HULL, centre=(0, .2, 0))
        k.add(rings[0], [tuple(range(n))], HULL, centre=(0, .2, 0))
        # a low cabin of flat planes
        lo = [(-.26, -.75), (.26, -.75), (.32, .35), (.27, .85), (-.27, .85), (-.32, .35)]
        hi = [(-.14, -.2), (.14, -.2), (.2, .3), (.19, .68), (-.19, .68), (-.2, .3)]
        k.prism(lo, .42, .74, HULL, hi, ch=.012, grid=.6)
        for sx in (-1, 1):
            a, b, c, d = lo[1], lo[2], hi[2], hi[1]
            q = [np.array((sx * p[0], y, p[1])) for p, y in ((a, .42), (b, .42), (c, .73), (d, .73))]
            W, w, h = k.wall(*q)
            if W[0, 2] * sx < 0:
                W, w, h = k.wall(q[1], q[0], q[3], q[2])
            with k.at(W):
                k.plate(w * .22, h * .46, w * .55, h * .32, .008, METAL)
            k.tube([(sx * .5, .4, 1.5), (sx * .54, .42, .4), (sx * .5, .47, -.6), (sx * .3, .5, -1.4)], .014, METAL, 5)
            k.box(sx * .22, .42, 1.55, .2, .24, .3, METAL, .03)
            k.box(sx * .22, .2, 1.86, .1, .44, .16, METAL, .03)
        k.cyl((0, .74, .45), (0, 1.02, .45), .012, METAL, 5)
        k.box(0, .8, .3, .2, .05, .05, METAL, .01)
        for z in (-1.45, -1.2):
            k.box(0, .48, z, .16, .03, .1, METAL, .008)
        for z in (.98, 1.18):
            k.box(0, .4, z, .5, .1, .14, TARP, .03)
    k.module = STATIC
    for x, z in ((-2.63, 9.7), (-.37, 9.7), (-2.63, 11.9), (-.37, 11.9)):  # lines
        a, b = np.array((x, .15, z)), np.array((-1.5 + math.copysign(.46, x + 1.5), yc + .3 - (z - zc) * .21, zc + (-.9 if z < 10.5 else .9)))
        k.tube([a + (b - a) * t - (0, .12 * math.sin(math.pi * t), 0) for t in np.linspace(0, 1, 7)], .009, CLOTH, 4)


def tent(k):
    t = PLAN['tent']
    with k.at(ry(rad(t['face']), t['at'])):
        W, L, H = .72, 1.0, .98
        poles = (-1, -.33, .33, 1)

        def skin(u, v):  # u across from left hem to right hem, v along
            a = math.pi * u
            z = -L + 2 * L * v
            sag = .05 * math.sin(math.pi * (v * 3 % 1)) ** 2
            x = -math.cos(a) * W * (1 + .05 * math.sin(a))
            y = math.sin(a) ** .72 * H
            fold = .012 * math.sin(z * 23 + x * 5) * (1 - math.sin(a)) + .008 * math.sin(x * 19 + z * 7)
            n = np.array((x, y, 0)) / (math.hypot(x, y) or 1)
            return (x - n[0] * (sag - fold), max(0, y - n[1] * (sag - fold)), z)
        k.surface(skin, 26, 30, CANVAS, (0, .3, 0), both=.02)
        for s, z in ((1, L), (-1, -L)):  # end walls; the front one stands open a hand wide
            for side in (-1, 1):
                def flap(u, v, s=s, z=z, side=side):
                    a = math.pi / 2 * u
                    gap = (.13 * (1 - v) ** .7 if s > 0 else 0)
                    x0, y0 = math.cos(a) * W, math.sin(a) ** .72 * H
                    x = max(gap * (1 - y0 / H) * 1.6, x0 * (1 - v))
                    return (side * x, y0, z - s * .015 + s * .02 * math.sin(v * 9 + u * 4))
                k.surface(flap, 12, 8, CANVAS, (0, .4, 0), both=.015)
        for z in poles:
            pts = [(-math.cos(a) * W * 1.02, math.sin(a) ** .72 * H * 1.02, z * L * .985) for a in np.linspace(0, math.pi, 13)]
            k.tube(pts, .014, METAL, 5)
        for sx in (-1, 1):  # ridge lines, pegs, sand bags
            for z in poles:
                k.tube([(sx * W * .62, H * .8, z * L), (sx * (W + .42), .01, z * L * 1.15)], .005, CLOTH, 3)
                k.box(sx * (W + .42), .03, z * L * 1.15, .16, .07, .1, TARP, .025)
        k.box(-.2, .16, -.3, .5, .32, .3, METAL, .02)
        k.box(-.2, .36, -.3, .3, .1, .02, GLASS)


def crates(k, x, z, y, face, seed, tarp=False):
    r = random.Random(seed)
    with k.at(ry(rad(face), (x, y, z))):
        for i in range(2):
            for j in range(2):
                n = 1 if tarp else r.choice((1, 2, 2, 3) if i else (1, 1, 2))
                yy = 0
                for q in range(n):
                    w, h, d = r.choice(((.42, .24, .3), (.42, .2, .3), (.38, .3, .28)))
                    cx, cz, a = -.24 + i * .47 + r.uniform(-.02, .02), -.18 + j * .36, r.uniform(-.06, .06)
                    with k.at(ry(a, (cx, yy, cz))):
                        k.box(0, h / 2 + .012, 0, w, h - .012, d, STEEL, .014)
                        k.box(0, h * .72, 0, w + .012, .012, d + .012, METAL)
                        for s in (-1, 1):
                            for e in (-1, 1):
                                k.box(s * w * .3, h * .5, e * (d / 2 + .006), .03, h * .8, .014, METAL)
                            k.box(s * (w / 2 + .008), h * .55, 0, .014, .03, d * .4, METAL)
                    yy += h
        if tarp:
            def cover(u, v):
                a, b = u * 2 - 1, v * 2 - 1
                e = max(abs(a), abs(b))
                top = 1 - smooth(.62, .8, e)
                fold = .035 * math.sin(math.atan2(b, a) * 9 + 1) * smooth(.6, 1, e)
                return (a * (.6 + fold), max(.012, .36 * top + .03 * math.sin(a * 5) * math.sin(b * 6) * top + (.01 if e > .9 else 0)), b * (.52 + fold))
            k.surface(cover, 22, 20, TARP, (0, -.4, 0))
            for q in (-.25, .25):
                k.tube([(q, .012, -.55), (q, .36, -.33), (q, .385, 0), (q, .36, .33), (q, .012, .55)], .008, CLOTH, 4)


def soft(pts, n=6):
    """A rope through these points."""
    p = np.array([pts[0], *pts, pts[-1]], float)
    return [.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3)
            for i in range(1, len(p) - 2) for t in np.linspace(0, 1, n, endpoint=False)] + [p[-1]]


def props(k):
    k.r.seed(3)
    for a in ((3.0, 7.3, 0, 12, 1), (3.65, 6.75, 0, -30, 2), (-3.6, 6.9, 0, 20, 4), (-7.3, 5.2, 0, 35, 6), (.95, 1.3, 0, 5, 7), (6.6, 5.0, 0, 48, 8),
              (8.7, 2.0, .55, 20, 9), (3.4, -1.7, 1.1, 0, 10), (-8.1, .6, .55, 10, 11), (-3.2, 2.4, 0, 60, 12)):
        crates(k, *a)
    for a in ((-4.55, 7.35, 0, 8, 21), (1.85, 2.3, 0, -20, 22), (4.6, 5.65, 0, 40, 23), (-7.0, 4.3, 0, 60, 24)):
        crates(k, *a, tarp=True)
    # power units with a fan and pipes
    for x, y, z, f in ((-2.6, 0, 1.4, 20), (4.0, 0, 1.5, -10), (-8.0, 1.7, -4.2, 10), (3.1, 1.1, -.5, 0)):
        with k.at(ry(rad(f), (x, y, z))):
            k.box(0, .24, 0, .8, .4, .44, STEEL, .025)
            k.box(0, .03, 0, .86, .06, .5, METAL, .01)
            with k.at(frame((-.36, .08, .221), (1, 0, 0), (0, 1, 0), (0, 0, 1))):
                k.greeble(.72, .34, .9, .6, .24)
            for q in (-.2, .1):
                k.cyl((q, .44, 0), (q, .5, 0), .12, METAL, 14)
            k.tube([(.32, .4, -.1), (.32, .74, -.1), (.36, .8, -.1)], .025, METAL, 7)
    # cable trays from the command post to every module, with a line of light
    c = PLAN['core']['at']
    for i, key in enumerate(KEYS):
        x, y, z = PLAN['modules'][key]['at']
        path = {'chatbots': [(.85, 1.1, -.9), (.95, 1.1, -.6), (1.42, 0.02, .6), (1.75, 0, 2.6), (x - .5, 0, z - 1.0)],
                'software': [(1.05, 1.1, -.9), (1.12, 1.1, -.6), (1.55, .02, .6), (2.3, 0, 2.2), (x - .9, 0, z - .8)],
                'growth': [(1.6, 1.1, -1.3), (4.1, 1.1, .1), (6.2, 1.1, .1), (6.75, .56, .35), (x - .7, y, z - .1)],
                'admin': [(1.5, 1.1, -1.5), (3.2, 1.1, -1.2), (x - 1.05, 1.1, z - .1)],
                'ads': [(1.4, 1.1, -1.75), (3.6, 1.1, -2.6), (5.8, 1.1, -2.7), (6.1, 1.71, -2.75), (x - .75, y, z)],
                'faceless': [(-1.4, 1.1, -1.75), (-3.4, 1.1, -2.1), (-4.8, 1.1, -2.6), (-5.05, 1.71, -2.65), (x + .75, y, z)],
                'data': [(-1.5, 1.1, -1.5), (-2.6, 1.1, -1.0), (x + .95, 1.1, z)],
                'books': [(-1.6, 1.1, -1.3), (-2.9, 1.1, .4), (-5.0, 1.1, .5), (-5.6, .56, .9), (x + .8, y, z - .2)],
                'trading': [(-.95, 1.1, -.9), (-1.0, 1.1, -.6), (-1.5, .02, .6), (-2.6, 0, 2.6), (x + .6, 0, z - .9)]}[key]
        path = [np.array(p) + (0, .035, 0) for p in path]
        for a, b in zip(path, path[1:]):
            n = max(1, round(np.linalg.norm(b - a) / .6))
            for q in range(n):
                p0, p1 = a + (b - a) * q / n, a + (b - a) * (q + 1) / n
                k.bar(p0, p1, .15, .05, METAL)
                k.module = i
                k.bar(p0 + (0, .027, 0), p1 + (0, .027, 0), .028, .008, LINE)
                k.module = STATIC
                k.bar(p1 - (p1 - p0) * .04, p1, .17, .062, STEEL)
    # gantries: deck to pad, and high ones from the command post to the side terraces
    for a, b, w in (((5.35, .0, 6.35), (6.35, .2, 6.7), .55), ((3.9, 2.6, -3.7), (6.6, 2.75, -4.1), .4), ((-3.9, 2.6, -3.7), (-5.9, 2.75, -4.1), .4)):
        a, b = np.array(a), np.array(b)
        d = unit(b - a)
        s = unit(np.cross((0, 1, 0), d)) * w / 2
        k.bar(a, b, w, .025, GRATE)
        for q in (-1, 1):
            k.bar(a + s * q - (0, .05, 0), b + s * q - (0, .05, 0), .03, .1, METAL)
            k.rail([a + s * q, b + s * q], .26)
        if a[1] > 1:
            n = 6
            for i in range(n):
                p, r = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                for q in (-1, 1):
                    k.bar(p + s * q - (0, .3 if i % 2 else .05, 0), r + s * q - (0, .05 if i % 2 else .3, 0), .016, .016, METAL)
            for q in (-1, 1):
                k.bar(a + s * q - (0, .3, 0), b + s * q - (0, .3, 0), .02, .02, METAL)
    # the landing pad on legs in the water
    p = PLAN['pad']
    with k.at(ry(rad(22.5), p['at'])):
        o = ngon(8, p['radius'] / math.cos(math.pi / 8), math.pi / 8)
        k.prism(o, -.12, 0, STEEL, ch=.02, lid=DECK, lid_grid=.22, bottom=True)
        for r, w in ((1.12, .035), (.42, .03)):
            n = 40
            a = ngon(n, r)
            b = ngon(n, r - w)
            k.add([(x, .004, z) for x, z in a + b], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n) if r > .5 or i % 10 < 7], MARK, centre=(0, -50, 0))
        for i, (x, z) in enumerate(inset(o, .1)):
            x2, z2 = inset(o, .1)[(i + 1) % 8]
            for t in (0, .5):
                q = (x + (x2 - x) * t, z + (z2 - z) * t)
                k.box(q[0], .02, q[1], .09, .04, .09, METAL, .01)
                k.box(q[0], .045, q[1], .045, .012, .045, PAD)
        for x, z in inset(o, .35)[::2]:
            k.cyl((x, -1.4, z), (x, -.1, z), .06, METAL, 10)
            k.bar((x, -.8, z), (x * .2, -.14, z * .2), .03, .03, METAL)
        for i in range(8):
            a, b = o[i], o[(i + 1) % 8]
            k.bar((a[0], -.12, a[1]), (b[0], -.12, b[1]), .05, .1, METAL)
    # small things near the water: drums, coils of rope, cases, a hose, buoys
    for x, y, z in ((2.6, 0, 7.75), (2.82, 0, 7.6), (2.45, 0, 7.5), (-5.9, 0, 6.6), (-6.1, 0, 6.35), (1.75, 1.1, -1.05), (7.0, 0, 4.4)):
        with k.at(ry(0, (x, y, z))):
            k.lathe([(.001, .3), (.085, .3), (.095, .29), (.095, .2), (.102, .195), (.102, .185), (.095, .18), (.095, .1), (.102, .095), (.102, .085), (.095, .08), (.095, 0)], STEEL, 14)
    for x, z in ((-3.0, 7.5), (.35, 7.9), (.25, 9.0)):
        for i in range(4):
            y = (.02 if z < 8.3 else .08) + i * .022
            k.tube([(x + math.cos(a) * (.13 - .008 * i), y, z + math.sin(a) * (.13 - .008 * i)) for a in np.linspace(0, math.tau, 15)], .014, CLOTH, 4)
    k.tube(soft([(x, .02, z) for x, z in ((-2.9, 1.7), (-3.1, 2.4), (-2.7, 3.4), (-2.9, 4.6), (-2.6, 5.6), (-3.0, 6.9))]), .018, HULL, 5)
    k.tube(soft([(x, .018, z) for x, z in ((3.7, 1.8), (3.3, 2.5), (2.2, 2.9), (1.6, 3.9), (1.7, 5.0), (1.2, 5.9))]), .016, HULL, 5)
    for x, z in ((-3.1, 13.4), (.2, 13.8)):  # two dark buoys, half under water
        with k.at(ry(0, (x, WATER - .06, z))):
            k.lathe([(.001, .3), (.05, .28), (.07, .2), (.16, .14), (.18, .04), (.12, -.08), (.001, -.1)], STEEL, 16)
            k.box(0, .32, 0, .03, .05, .03, PAD)
    # one small lookout high in the rock: a door-sized light that gives away how tall the wall is
    k.box(10.4, 5.9, -5.6, 1.3, .1, 1.3, STEEL, .02)
    k.box(10.4, 6.35, -6.0, .9, .8, .9, STEEL, .04)
    k.box(10.25, 6.42, -5.53, .34, .1, .04, SLIT)
    k.rail([(9.8, 5.95, -5.0), (11.0, 5.95, -5.0)], .24)
    k.tube([(9.95, 5.9, -5.05), (9.95, 4.2, -5.2), (9.95, 1.8, -4.8)], .014, METAL, 4)
    # cables between the high points
    for a, b, sag in (((-2.35, 6.4, -3.7), (-4.6, 4.4, -.5), .5), ((-2.35, 5.2, -3.7), (-6.6, 4.3, -2.9), .4), ((2.4, 4.0, -4.6), (7.5, 4.0, -3.3), .5),
                      ((7.9, 3.4, .9), (6.3, 3.9, -1.0), .2), ((-1.3, 3.0, 7.6), (-4.3, 2.4, 4.3), .3), ((10.0, 6.2, -5.6), (7.5, 4.0, -3.3), .4)):
        a, b = np.array(a), np.array(b)
        k.tube([a + (b - a) * t - (0, sag * math.sin(math.pi * t), 0) for t in np.linspace(0, 1, 11)], .008, HULL, 3)


# ---------------------------------------------------------------- people: our own plain night gear

def person(pose, height=.42, tris=900):
    """A hooded figure from simple volumes, melted together and thinned out. Faces +z. Gives points and triangles."""
    bm = bmesh.new()

    def ball(p, r, s=(1, 1, 1)):
        g = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
        for v in g['verts']:
            v.co = (v.co.x * r * s[0] + p[0], v.co.y * r * s[1] + p[1], v.co.z * r * s[2] + p[2])

    def limb(p, q, a, b, n=9):
        p, q = np.array(p), np.array(q)
        for i in range(n):
            t = i / (n - 1)
            ball(p + (q - p) * t, a + (b - a) * t)
    lean = pose.get('lean', 0)
    if pose.get('kneel'):
        limb((-.1, .5, 0), (-.12, .48, .3), .1, .085)
        limb((-.12, .48, .3), (-.12, .07, .26), .08, .06)
        limb((.1, .48, 0), (.13, .1, .1), .1, .08)
        limb((.13, .1, .1), (.13, .08, -.3), .075, .055)
        ball((-.12, .05, .32), .07, (.8, .7, 1.7))
        hip, d = .5, -.42
    else:
        w = pose.get('stance', .11)
        limb((-.09, .9, 0), (-w, .5, .04), .1, .08)
        limb((-w, .5, .04), (-w - .01, .1, 0), .075, .06)
        limb((.09, .9, 0), (w, .5, .0), .1, .08)
        limb((w, .5, .0), (w + .02, .1, -.05), .075, .06)
        for s, z in ((-1, .05), (1, 0)):
            ball((s * (w + .01), .055, z), .075, (.8, .72, 1.75))
        hip, d = .92, 0
    top = lambda y, z=0: (0, y + d, z + lean * (y - .9))
    for i in range(10):  # a long jacket that flares under the belt
        t = i / 9
        y = .72 + t * .74
        r = (.21 - .055 * smooth(0, .35, t) + .05 * smooth(.45, .9, t))
        ball(top(y), r, (1.02, .8, .72))
    ball(top(1.46, -.01), .15, (1.35, .7, .8))
    for s, key in ((-1, 'left'), (1, 'right')):
        e, h = pose.get(key, ((.3, 1.14, .02), (.29, .86, .12)))
        sh = (s * .2, 1.42 + d, lean * .52)
        el, ha = (s * e[0], e[1] + d, e[2] + lean * .25), (s * h[0], h[1] + d, h[2] + lean * .1)
        limb(sh, el, .082, .07)
        limb(el, ha, .068, .052)
        ball(ha, .055)
    hz = lean * .8 + pose.get('nod', 0)
    ball((0, 1.62 + d, hz), .125, (1, 1.1, 1.05))
    ball((0, 1.68 + d, hz - .03), .14, (1, 1.05, 1.12))  # the hood, with a peak and a fold at the back
    ball((0, 1.7 + d, hz + .07), .115, (1.02, .85, .8))
    ball((0, 1.52 + d, hz - .1), .13, (1.25, .75, .8))
    limb((-.13, 1.5 + d, hz + .05), (.13, 1.5 + d, hz + .05), .075, .075, 5)
    me = bpy.data.meshes.new('person')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('person', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', .022
    m = o.modifiers.new('s', 'SMOOTH')
    m.iterations, m.factor = 4, .6
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = 1
    dg = bpy.context.evaluated_depsgraph_get()
    n = sum(len(p.vertices) - 2 for p in o.evaluated_get(dg).data.polygons)
    m.ratio = min(1, tris / n)
    dg.update()
    e = o.evaluated_get(dg).to_mesh()
    P = np.array([v.co for v in e.vertices])
    F = [tuple(p.vertices) for p in e.polygons]
    bpy.data.objects.remove(o)
    s = height / 1.83
    return P * s, F, s, d, hz


def people(k):
    stand = {}
    watch = {'left': ((.3, 1.14, .02), (.12, 1.05, .22)), 'right': ((.3, 1.14, .04), (.05, 1.1, .24)), 'nod': .05}
    walk = {'stance': .08, 'lean': .09, 'left': ((.27, 1.15, .1), (.2, .95, .26)), 'right': ((.29, 1.16, -.1), (.27, .9, -.02))}
    kneel = {'kneel': 1, 'lean': .28, 'left': ((.27, 1.1, .22), (.12, .88, .42)), 'right': ((.28, 1.1, .2), (.1, .9, .4))}
    for pose, x, y, z, face, pack in ((stand, LOOKOUT[0], -.2, LOOKOUT[1], 172, 1), (watch, .75, 0, 8.02, -40, 1), (kneel, -2.95, .0, 7.95, 100, 0), (walk, 2.55, 0, 6.35, 200, 1),
                                      (stand, 7.0, .2, 7.55, 215, 0), (watch, -.9, 3.72, -3.1, 14, 1), (stand, .72, 1.1, -1.15, 6, 1), (walk, -5.0, 1.12, .55, 60, 0), (watch, 10.65, 5.95, -5.25, -20, 0)):
        P, F, s, d, hz = person(pose, tris=1200 if z > 12 else 560)
        with k.at(ry(rad(face), (x, y, z))):
            k.add(P, F, CLOTH, True)
            with k.at(np.diag((s, s, s, 1.0))):
                # one lens at the brow, on a short arm
                k.box(.055, 1.7 + d, hz + .155, .06, .055, .09, METAL, .012)
                k.box(.055, 1.7 + d, hz + .205, .036, .034, .012, OPTIC)
                k.box(.115, 1.68 + d, hz + .06, .02, .03, .16, METAL)
                if pack:
                    lean = pose.get('lean', 0) * .4
                    k.box(0, 1.22 + d, -.235 + lean, .34, .5, .19, TARP, .05)
                    k.box(0, 1.14 + d, -.35 + lean, .24, .26, .07, TARP, .03)
                    k.cyl((-.2, 1.53 + d, -.22 + lean), (.2, 1.53 + d, -.22 + lean), .065, CLOTH, 10)
                    k.box(.13, 1.36 + d, -.338 + lean, .03, .03, .014, OPTIC)


# ---------------------------------------------------------------- bake and export

EMIT = {LAMP: 'lamps', STRIP: 'strips', CORE: 'core'}


def build():
    k = Kit()
    t = time.time()
    for part in (rock, ground, command, mast, modules, lamp_posts, crane, craft, tent, props, people):
        n = sum(len(f) - 2 for f in k.f)
        part(k)
        print(f'PART {part.__name__} {sum(len(f) - 2 for f in k.f) - n} triangles')
    print(f'BUILT {sum(len(f) - 2 for f in k.f)} triangles {len(k.v)} points {time.time() - t:.1f}s')
    return k


def mesh(k, name='base'):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(k.v).tolist(), [], k.f)
    me.polygons.foreach_set('use_smooth', k.smooth)
    me.update()
    if len(me.polygons) != len(k.f):
        raise SystemExit('lost faces')
    me.set_sharp_from_angle(angle=rad(38))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def matte(name, color=(.5, .5, .5), emit=0.0, through=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    if emit:
        s = n.new('ShaderNodeEmission')
        s.inputs['Strength'].default_value = emit
    elif through:
        s = n.new('ShaderNodeMixShader')
        a, b = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeBsdfTranslucent')
        l.new(a.outputs[0], s.inputs[1])
        l.new(b.outputs[0], s.inputs[2])
    else:
        s = n.new('ShaderNodeBsdfDiffuse')
        s.inputs['Color'].default_value = (*color, 1)
    l.new(s.outputs[0], out.inputs[0])
    return m


def bake(o, k, samples):
    """Four pictures of the light, each alone, at every corner of the mesh."""
    me = o.data
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e:  # noqa: BLE001
        print('CPU bake', e)
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.diffuse_bounces = 3
    sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 2.6
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0

    parts = np.array([t[2] for t in k.tag])
    kinds = ['matte', 'cloth', 'lamps', 'strips', 'core', 'tentlamp']
    me.materials.clear()
    for n in kinds:
        me.materials.append(matte(n, through=n == 'cloth'))
    index = np.zeros(len(parts), int)
    index[(parts == CANVAS) | (parts == TARP)] = 1
    for p, n in EMIT.items():
        index[parts == p] = kinds.index(n)
    me.polygons.foreach_set('material_index', index)
    glow = {n: matte(n + '-on', emit=e) for n, e in (('lamps', 4), ('strips', 14), ('core', 9))}

    spots = []
    for l in PLAN['lamps']:
        d = bpy.data.lights.new('spot', 'SPOT')
        d.energy, d.spot_size, d.spot_blend, d.shadow_soft_size = 330 * l['power'], rad(l['angle'] * 2 + 16), .75, .06
        s = bpy.data.objects.new('spot', d)
        a, b = to_blender([l['at'], l['to']])
        from mathutils import Vector
        s.location = Vector(a) + (Vector(b) - Vector(a)).normalized() * .16
        s.rotation_euler = (Vector(b) - Vector(a)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(s)
        spots.append(s)
    d = bpy.data.lights.new('tent', 'POINT')
    d.energy, d.shadow_soft_size = 42, .08
    s = bpy.data.objects.new('tent', d)
    t = PLAN['tent']['at']
    s.location = to_blender([(t[0], t[1] + .62, t[2])])[0]
    sc.collection.objects.link(s)
    spots.append(s)

    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    closed = np.array(to_blender(k.v))
    owner = np.zeros(len(k.v))
    for f, (m, dk, _) in zip(k.f, k.tag):
        if m < 9:
            owner[f] = dk
    lifted = closed.copy()
    lifted[:, 2] += owner * OPEN
    inside = np.repeat(np.array(k.inside), [len(f) for f in k.f])
    out = {}
    for name in ('ao', 'lamps', 'strips', 'core'):
        t0 = time.time()
        for s in spots:
            s.hide_render = name != 'lamps'
        for i, n in enumerate(kinds):
            if n in glow:
                me.materials[i] = glow[n] if n == name else bpy.data.materials[n]
        got = []
        for pos in ((closed, lifted) if name in ('ao', 'lamps') else (closed,)):
            me.vertices.foreach_set('co', pos.ravel())
            me.update()
            a = me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')
            me.color_attributes.active_color = a
            sc.cycles.samples = samples if name != 'ao' else max(64, samples // 2)
            if name == 'ao':
                bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            else:
                bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
            v = np.zeros(len(me.loops) * 4, np.float32)
            me.color_attributes[name].data.foreach_get('color', v)
            got.append(v.reshape(-1, 4)[:, 0].copy())
            me.color_attributes.remove(me.color_attributes[name])
        out[name] = got[0] if len(got) == 1 else np.where(inside, got[1], got[0])
        print(f'BAKED {name} max {out[name].max():.3f} mean {out[name].mean():.4f} p95 {np.percentile(out[name], 95):.3f} {time.time() - t0:.1f}s')
    me.vertices.foreach_set('co', closed.ravel())
    me.update()
    for s in spots:
        bpy.data.objects.remove(s)
    return out


def settle(k, me, values):
    """Corners at one place that look the same way share one value: that takes the grain out."""
    loops = np.concatenate([np.array(f) for f in k.f])
    P = np.array(k.v)[loops]
    N = np.zeros(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', N)
    N = N.reshape(-1, 3)
    key = np.concatenate([np.round(P * 500), np.round(N * 2.5)], 1).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    count = np.bincount(inv)
    return {n: (np.bincount(inv, v) / count)[inv] for n, v in values.items()}


def main():
    p = argparse.ArgumentParser(prog='base.py')
    p.add_argument('--samples', type=int, default=768)
    p.add_argument('--draft', action='store_true')
    p.add_argument('--out', type=Path, default=ROOT / 'web/public/base')
    a = p.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    k = build()
    o = mesh(k)
    me = o.data
    light = settle(k, me, bake(o, k, 48 if a.draft else a.samples))
    # one normalised colour: ao as it is, light as a share of its own ceiling (materials.ts, BAKED)
    top = {'ao': 1.0, 'lamps': 3.0, 'strips': 1.5, 'core': 3.0}
    rgba = np.stack([np.sqrt(np.clip(light[n] / top[n], 0, 1)) for n in ('ao', 'lamps', 'strips', 'core')], 1)
    # few steps per channel: the eye does not see them between two corners, and the file gets a third smaller
    steps = np.array((44, 44, 28, 28))
    rgba = np.round(rgba * steps) / steps
    me.materials.clear()
    c = me.color_attributes.new('COLOR_0', 'FLOAT_COLOR', 'CORNER')
    c.data.foreach_set('color', rgba.astype(np.float32).ravel())
    me.color_attributes.active_color = c
    me.color_attributes.render_color_index = 0
    uv = me.uv_layers.new(name='id')
    sizes = [len(f) for f in k.f]
    tag = np.repeat(np.array(k.tag, float), sizes, axis=0)
    uv.data.foreach_set('uv', np.stack([(tag[:, 0] * 4 + tag[:, 1] + .5) / 64, 1 - (tag[:, 2] + .5) / 32], 1).ravel())
    a.out.mkdir(parents=True, exist_ok=True)
    path = a.out / 'base.glb'
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=8, export_draco_position_quantization=14,
                              export_draco_normal_quantization=6, export_draco_texcoord_quantization=11, export_draco_color_quantization=6, export_animations=False, export_extras=False)
    me.calc_loop_triangles()
    print(f'GLB {path} {len(me.loop_triangles)} triangles {path.stat().st_size} bytes')


main()
