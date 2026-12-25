"""AI-chatbots: a glass speech form with a light core that thinks."""
import math
import random

import props
from lib import *

KEY = 'chatbots'
A, B = (rgb(h) for h in WORLDS[KEY])


def surface(d, a=1.0, b=.46, c=.76, e=3.0, inset=0.0, flip=1):
    """The point of the bubble in direction d: a soft box with a tail pulled out at the lower left."""
    x, y, z = d
    r = (abs(x / a) ** e + abs(y / b) ** e + abs(z / c) ** e) ** (-1 / e) - inset
    p = Vector((x * r, y * r, z * r))
    t = Vector((-.56 * flip, 0, -.83)).normalized()
    near = max(0, Vector(d).normalized().dot(t))
    pull = near ** 30
    return p + (Vector((-.2 * flip, 0, -.3))) * pull * (1 - inset * 4) - Vector((0, p.y, 0)) * pull * .72


def shell(side, mat, flip=1, wall=.05, gap=.006):
    """One half of the glass: outside, inside and the cut edge. side -1 is the front."""
    bm = bmesh.new()
    for inset, turn in ((0, False), (wall, True)):
        part = bmesh.new()
        bmesh.ops.create_icosphere(part, subdivisions=pick(6, 5), radius=1)
        for v in part.verts:
            v.co = surface(v.co.normalized(), inset=inset, flip=flip)
        bmesh.ops.bisect_plane(part, geom=part.verts[:] + part.edges[:] + part.faces[:], plane_co=(0, side * gap, 0), plane_no=(0, -side, 0), clear_outer=True)
        if turn:
            bmesh.ops.reverse_faces(part, faces=part.faces)
        me = bpy.data.meshes.new('t')
        part.to_mesh(me)
        part.free()
        bm.from_mesh(me)
    edges = [e for e in bm.edges if e.is_boundary]
    bmesh.ops.bridge_loops(bm, edges=edges)
    me = bpy.data.meshes.new('shell')
    bm.to_mesh(me)
    bm.free()
    return finish('shell', me, mat, angle=50)


def seam(mat, r=.017, flip=1, inset=-.004):
    n = pick(220, 110)
    return tube([surface((math.cos(q), 0, math.sin(q)), flip=flip, inset=inset) for q in (2 * math.pi * i / n for i in range(n))], r, mat, closed=True, sides=pick(12, 6))


def core(P, bright=1.0, scale=1.0):
    """Three glass bulbs in metal collars: the well-known typing dots, as lamps joined by filaments."""
    dark, acc = metal((.06, .062, .055), .26), metal(mix(A, (.9, .85, .6), .3), .22, 'accent', .3)
    lamp, wire, aura = glow(mix(B, A, .3), 2.4 * bright, 60 * bright, .5), glow(A, .5 * bright, 2 * bright), beam(A, 1.5 * bright)
    clear = glass(rough=0.0, dispersion=0)
    for i, (x, r) in enumerate(((-.52, .165), (0, .215), (.52, .165))):
        x, r = x * scale, r * scale
        P.add('hero', sphere(r * pick(.2, .46), lamp, X((x, 0, 0)), pick(4, 3)))
        if film():
            P.add('hero', sphere(r * .8, aura, X((x, 0, 0)), 5), sphere(r * .42, aura, X((x, 0, 0)), 5))
        P.add('hero', sphere(r, clear, X((x, 0, 0)), pick(5, 3)))
        P.add('hero', lathe([(r * 1.05, -.03), (r * 1.22, -.03), (r * 1.22, .03), (r * 1.05, .03)], dark, X((x, 0, 0)), pick(96, 40), .006, closed=True))
        P.add('hero', ring(r * 1.23, .007, acc, X((x, 0, 0)), pick(96, 40), pick(10, 5)))
        for k in range(4):
            q = math.radians(45 + 90 * k)
            P.add('hero', screw(.014, acc, X((x + r * 1.135 * math.cos(q), -.034, r * 1.135 * math.sin(q)))))
        for k in range(pick(7, 4)):
            q = 2 * math.pi * k / pick(7, 4)
            P.add('hero', tube([(x + r * .98 * math.cos(q) * s, .02 * math.sin(k * 3 + s * 6), r * .98 * math.sin(q) * s) for s in (.35, .55, .8, 1.02)], .0032, wire, sides=pick(8, 4)))
    for s in (-1, 1):
        for k in range(5):
            z = (k - 2) * .028
            P.add('hero', tube([(s * (.25 + .1 * t) * scale, math.sin(t * 3.1) * .03 * (k - 2) / 2, z * (1 + .9 * math.sin(t * math.pi))) for t in np.linspace(0, 1, pick(16, 7))], .0042, wire, sides=pick(8, 4)))
    return P


def orbit(P, name, R, tilt, seed=0, squash=.6):
    dark, acc = metal((.06, .062, .055), .26), metal(mix(A, (.9, .85, .6), .3), .22, 'accent', .3)
    M = X((0, 0, 0), tilt, (1, 1, squash))
    P.add(name, ring(R, .009, dark, M, pick(200, 72), pick(12, 6)))
    rnd = random.Random(seed)
    for i in range(5):
        q = 2 * math.pi * (i + rnd.random() * .6) / 5
        P.add(name, sphere(.024, acc if i % 2 else glow(A, 1, 4), X(M @ Vector((R * math.cos(q), 0, R * math.sin(q)))), pick(4, 3)))


def bubble(P, bright=1.0, tint=(.965, .985, .94), flip=1):
    g = glass(tint, .012, 1.46, .3)
    P.add('open_1', shell(-1, g, flip))
    P.add('open_2', shell(1, g, flip))
    P.add('hero', seam(metal(mix(A, (.9, .85, .6), .3), .2, 'accent', .3), flip=flip))
    core(P, bright)
    orbit(P, 'open_3', .72, (12, 0, 14), 1, .62)
    orbit(P, 'open_4', .78, (-14, 6, -10), 2, .5)
    return P


def tablet(P, M, seed, lit):
    """One answer in the knowledge base: a glass plate with a few bars in it."""
    rnd = random.Random(seed)
    P.add('x', prism(rrect(.86, .62, .05, 8), .035, glass((.94, .98, .9), .01, 1.45, .1), M, .006))
    a = glow(A, .7, 3) if lit else satin((.2, .24, .15), .4)
    b = glow(mix(A, (.2, .3, .1), .5), .45, 1) if lit else satin((.11, .13, .085), .4)
    P.add('x', prism(rrect(.3, .05, .024, 6), .012, a, M @ X((-.21, -.024, .2)), .002))
    for i in range(4):
        w = rnd.uniform(.35, .7)
        P.add('x', prism(rrect(w, .028, .013, 5), .01, b, M @ X((-.36 + w / 2, -.024, .09 - i * .08)), .002))


def small(M, filled=False, flip=-1, name='hero', tint=(.95, .98, .92), split=.25):
    """A small solid glass bubble, for the visitor's side of the talk."""
    P = Parts()
    me = bpy.data.meshes.new('small')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=pick(6, 4), radius=1)
    for v in bm.verts:
        v.co = surface(v.co.normalized(), flip=flip)
    bm.to_mesh(me)
    bm.free()
    P.add(name, finish('small', me, glass(tint, .015, 1.45, split), angle=180))
    P.add(name, seam(metal((.06, .062, .055), .26), .02, flip))
    if filled:
        for x in (-.4, 0, .4):
            P.add(name, sphere(.1, glow(mix(B, A, .4), 1, 5), X((x, 0, 0)), pick(4, 3)))
    return P.move(M)


POSE = X((0, 0, .08), (0, 0, 0))


def model():
    P = bubble(Parts()).move(POSE)
    for i, (loc, s, y) in enumerate((((.98, -.15, .66), .17, 20), ((-1.0, .1, .5), .12, -25), ((.86, -.2, -.72), .13, 10))):
        for k, v in small(X(loc, (0, 0, y), s)).items():
            P.add(f'float_{i + 1}', *v)
    return P


def scene(shot):
    L = stage(KEY, key_power=.5, rim=.7, top=.6, wall=.5)
    # glass lives from what it mirrors: two long strips and a soft panel behind it
    softbox((.9, 4.2, .5), (0, 0, 0), (5.5, 3.6), .5, mix(A, (.3, .34, .28), .5), 1.3)
    softbox((-3.4, .6, 1.6), (0, 0, 0), (1.0, 4.4), 5, mix(B, (1, 1, 1), .4))
    softbox((3.6, -1.4, .6), (0, 0, 0), (.7, 4.4), 4, A)
    softbox((-.6, -3.2, 4.2), (0, 0, 0), (4.4, 1.2), 5, B)
    if shot in ('cover', 'cover-phone', 'loop'):
        bubble(Parts()).move(X((0, 0, 0), (0, 0, 0)))
        small(X((1.45, .7, .62), (0, 0, -22), .3))
        small(X((1.05, -.75, -.72), (0, 0, 18), .2))
        if shot == 'cover-phone':
            camera((-2.3, -7.4, .9), (0, 0, -.05), 60, 1.5, (0, -.4, 0), (0, -.13))
        else:
            c = camera((-2.5, -6.6, .8), (.05, 0, -.05), 62, 1.5, (0, -.4, 0), (-.15 if shot == 'cover' else 0, 0))
            if shot == 'loop':
                sway(c, (.05, 0, -.05), 11)
    elif shot == 'step-1':  # the knowledge base is filled: one glass tablet per subject
        dark, edge, acc = metal((.06, .062, .055), .26), props.edge_metal(), metal(mix(A, (.9, .85, .6), .3), .22, 'accent', .3)
        P, M = Parts(), X((.1, 0, -1.0), (0, 0, 24))
        P.add('x', box((1.0, 2.5, .1), dark, M @ X((0, 0, -.14)), .02))
        for s in (-1, 1):
            P.add('x', box((.05, 2.5, .34), dark, M @ X((s * .5, 0, .02)), .012), box((.012, 2.4, .012), acc, M @ X((s * .53, 0, .12)), .003))
            P.add('x', box((1.05, .05, .34), dark, M @ X((0, s * 1.25, .02)), .012))
        for i in range(13):
            y = -1.08 + i * .18
            if i in (3, 7, 10):
                continue
            tablet(P, M @ X((0, y, .34), (-7, 0, 0)), i, i == 5)
        for i, (y, z, r) in enumerate(((-.54, 1.02, 10), (.18, 1.42, -14), (.72, 1.12, 16))):
            tablet(P, M @ X((-.04 * i, y, z), (-7 - r, r * .7, r * .5)), 20 + i, True)
        for x in (-.3, .3):
            P.add('x', screw(.03, edge, M @ X((x, -1.28, .02))))
        small(X((-1.45, .8, .62), (0, 0, 20), .34), False, 1)
        camera((-2.6, -6.2, 1.9), (-.05, 0, -.28), 56, 1.4, (0, -.6, -.1))
    elif shot == 'step-2':  # it answers, or it passes the question on: one path up to a bubble, one to an envelope
        dark, acc = metal((.06, .062, .055), .26), metal(mix(A, (.9, .85, .6), .3), .22, 'accent', .3)
        bubble(Parts(), 1.1).move(X((-.72, .1, .16), (0, 0, 4), .86))
        P, wire = Parts(), glow(A, .8, 5)
        P.add('x', tube(spline([(.18, 0, .2), (.45, -.1, .3), (.72, -.1, .56), (.98, -.1, .66)], 40), .011, wire), tube(spline([(.18, 0, .06), (.45, -.15, -.05), (.68, -.2, -.42), (.92, -.25, -.52)], 40), .011, dark))
        for t in range(5):
            P.add('x', sphere(.02, acc, X(spline([(.18, 0, .06), (.45, -.15, -.05), (.68, -.2, -.42), (.92, -.25, -.52)], 7)[t + 1]), 4))
        small(X((1.42, -.1, .68), (0, 0, -12), .42), True, -1)
        props.envelope(P, 'x', X((1.36, -.3, -.55), (6, 0, -14), 1.12), satin((.5, .52, .42), .45), acc)
        camera((-.7, -7.4, .7), (.32, 0, .04), 56, 1.8, (0, -.4, 0))
    else:  # you check it: the draft on your phone, your tick, and only then the envelope leaves
        dark, edge, acc = metal((.06, .062, .055), .26), props.edge_metal(), metal(mix(A, (.9, .85, .6), .3), .22, 'accent', .3)
        P, M = Parts(), X((-.35, 0, .0), (-10, 0, 14))
        n = 10
        P.add('x', frame(rrect(1.02, 2.0, .16, n), rrect(.95, 1.93, .13, n), .11, edge, M, .014), prism(rrect(.96, 1.94, .13, n), .07, satin((.012, .016, .01), .3), M, .004))
        tile, soft, on = satin((.05, .06, .042), .4), glow(mix(A, (.1, .14, .05), .6), .4, 1), glow(A, .75, 4)
        def card(x, z, w, h, mat, y=.045, r=.04):
            P.add('x', prism(rrect(w, h, min(r, h / 2.01), 8), .016, mat, M @ X((x, -y, z)), .003))
        card(-.1, .66, .62, .3, tile)
        for z, w in ((.72, .46), (.65, .5), (.58, .3)):
            card(-.13 - (.5 - w) / 2, z, w, .022, soft, .058)
        card(.06, .1, .72, .56, satin((.09, .12, .06), .4))
        for i, w in enumerate((.58, .5, .6, .54, .34)):
            card(.05 - (.6 - w) / 2, .29 - i * .085, w, .026, on if i == 2 else soft, .058)
        card(0, -.42, .84, .22, tile)
        card(-.14, -.42, .44, .022, soft, .058)
        card(.21, -.76, .42, .16, on, .06, .08)
        card(-.25, -.76, .36, .16, tile, .05, .08)
        props.check(P, 'x', M @ X((.62, -.42, -.5), (0, 0, -8), 1.0), glow(A, .85, 7), .052)
        props.envelope(P, 'x', X((1.35, .5, .62), (8, -12, -24), .95), satin((.5, .52, .42), .45), acc)
        P.add('x', tube(spline([(.62, .1, -.1), (.9, .3, .1), (1.1, .42, .34)], 30), .006, glow(A, .5, 2)))
        small(X((-1.45, .6, .55), (0, 0, 24), .36), True, 1)
        camera((-1.0, -7.2, .8), (.08, 0, .0), 54, 1.8, (0, -.4, 0))
    return {'exposure': .5}
