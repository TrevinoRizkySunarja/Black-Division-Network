"""Shared tools of the Black Division film studio: geometry, materials, light, camera, export.

One geometry, two uses. With LOD = 'film' the models are dense and get procedural Cycles materials. With
LOD = 'web' the same functions build light meshes, and every material is reduced to its slot: body, accent,
light or glass. Models face -Y in Blender, which becomes +Z in the GLB."""
import math
import random
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

LOD = 'film'
WORLDS = {  # key: (accent, second light)
    'chatbots': ('#A6CF6A', '#E9F5D2'), 'software': ('#5B9DFF', '#C9DEFF'), 'growth': ('#FF8A4C', '#FFD9BF'),
    'admin': ('#E3D6B4', '#FFFFFF'), 'ads': ('#FF4D6D', '#FFC2CC'), 'faceless': ('#9B7BFF', '#DDD2FF'),
    'data': ('#63D8E6', '#E2FBFF'), 'books': ('#F2B04A', '#FFE7BD'), 'trading': ('#3DDC97', '#FF6B5E')}
FPS, FRAMES = 24, 120  # five seconds


def film():
    return LOD == 'film'


def pick(f, w):
    """The film value or the web value."""
    return f if film() else w


# ---------------------------------------------------------------- maths

def rgb(h, k=1.0):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) * k for x in c)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def X(loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Matrix from a place, a rotation in degrees and a scale (number or triple)."""
    s = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return Matrix.LocRotScale(Vector(loc), Euler([math.radians(a) for a in rot]), Vector(s))


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def rrect(w, h, r, n=8):
    """Rounded rectangle, counter-clockwise."""
    r = min(r, w / 2 - 1e-5, h / 2 - 1e-5)
    pts = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n)
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts


def fillet(profile, r, n=None):
    """Round every inner corner of an open polyline. A point may carry its own radius as third value."""
    n = n or pick(5, 3)
    out = [profile[0][:2]]
    for a, b, c in zip(profile, profile[1:], profile[2:]):
        rr = b[2] if len(b) > 2 else r
        A, B, C = Vector(a[:2]), Vector(b[:2]), Vector(c[:2])
        d = min(rr, (A - B).length * .48, (C - B).length * .48)
        if d < 1e-5:
            out.append(tuple(B))
            continue
        p, q = B + (A - B).normalized() * d, B + (C - B).normalized() * d
        for i in range(n + 1):
            t = i / n
            out.append(tuple(p * (1 - t) ** 2 + B * 2 * t * (1 - t) + q * t * t))
    return out + [profile[-1][:2]]


def spline(points, n):
    """Catmull-Rom through points of any dimension, n samples."""
    P = np.array(points, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(n):
        s = i / (n - 1) * (len(P) - 3)
        k = min(int(s), len(P) - 4)
        t = s - k
        a, b, c, d = P[k:k + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


# ---------------------------------------------------------------- geometry

def obj(name, verts, faces, mat, M=None, bevel=0, seg=None, angle=32, fix=False, flat=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if fix:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    return finish(name, me, mat, M, bevel, seg, angle, flat)


def finish(name, me, mat, M=None, bevel=0, seg=None, angle=32, flat=False):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    if not flat:
        me.shade_smooth()
    if bevel and (film() or bevel > .008):
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg or pick(3, 2), 'ANGLE', math.radians(angle)
        b.harden_normals = False
        w = o.modifiers.new('normals', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
    elif not flat:
        me.set_sharp_from_angle(angle=math.radians(angle))
    if M is not None:
        o.matrix_world = M
    return o


def copy(o, M):
    """A linked copy: same mesh, other place."""
    c = o.copy()
    bpy.context.scene.collection.objects.link(c)
    c.matrix_world = M
    return c


def box(size, mat, M=None, bevel=.01, **k):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return obj('box', v, f, mat, M, bevel, **k)


def prism(outline, depth, mat, M=None, bevel=.01, **k):
    """An outline in the XZ plane, extruded along Y and centred."""
    n = len(outline)
    v = [(x, -depth / 2, z) for x, z in outline] + [(x, depth / 2, z) for x, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    return obj('prism', v, f, mat, M, bevel, fix=True, **k)


def frame(outer, inner, depth, mat, M=None, bevel=.006, **k):
    """A rim between two outlines with the same number of points."""
    n = len(outer)
    v = [(x, y, z) for y in (-depth / 2, depth / 2) for ring in (outer, inner) for x, z in ring]
    f = []
    for i in range(n):
        j = (i + 1) % n
        f += [(i, j, n + j, n + i), (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j), (i, 2 * n + i, 2 * n + j, j), (n + i, n + j, 3 * n + j, 3 * n + i)]
    return obj('frame', v, f, mat, M, bevel, fix=True, **k)


def lathe(profile, mat, M=None, segs=None, r=.006, closed=False, wave=None, **k):
    """Turn a profile of (radius, y) round the Y axis. wave(angle, radius, y) may change the radius (knurling)."""
    segs = segs or pick(128, 56)
    p = fillet(profile, r) if r else [q[:2] for q in profile]
    n = len(p)
    v = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        for rad, y in p:
            q = wave(a, rad, y) if wave else rad
            v.append((q * math.cos(a), y, q * math.sin(a)))
    f = []
    for i in range(segs):
        j = (i + 1) % segs
        for s in range(n if closed else n - 1):
            t = (s + 1) % n
            f.append((i * n + s, j * n + s, j * n + t, i * n + t))
    o = obj('lathe', v, f, mat, M, fix=False, **k)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    o.data.set_sharp_from_angle(angle=math.radians(k.get('angle', 32)))
    return o


def cyl(r, d, mat, M=None, segs=None, bevel=.004):
    return lathe([(0, -d / 2), (r, -d / 2), (r, d / 2), (0, d / 2)], mat, M, segs or pick(48, 20), bevel)


def ring(R, r, mat, M=None, segs=None, sides=None):
    """A torus round the Y axis."""
    s = sides or pick(16, 9)
    return lathe([(R + r * math.cos(2 * math.pi * i / s), r * math.sin(2 * math.pi * i / s)) for i in range(s)], mat, M, segs or pick(160, 72), 0, closed=True, angle=80)


def sphere(r, mat, M=None, sub=None):
    me = bpy.data.meshes.new('sphere')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub or pick(5, 4), radius=r)
    bm.to_mesh(me)
    bm.free()
    return finish('sphere', me, mat, M, angle=180)


def tube(points, r, mat, M=None, sides=None, closed=False, taper=None):
    """A round bar along points; taper(t) scales the radius."""
    sides = sides or pick(12, 7)
    P = [Vector(p) for p in points]
    n = len(P)
    up = Vector((0, 0, 1))
    v, f = [], []
    prev = None
    for i, p in enumerate(P):
        a, b = (P[i - 1], P[(i + 1) % n]) if closed else (P[max(0, i - 1)], P[min(n - 1, i + 1)])
        t = (b - a).normalized()
        side = prev - t * prev.dot(t) if prev is not None else t.cross(up if abs(t.z) < .9 else Vector((1, 0, 0)))
        side.normalize()
        prev = side
        w = t.cross(side)
        q = r * (taper(i / max(1, n - 1)) if taper else 1)
        v += [p + (side * math.cos(2 * math.pi * s / sides) + w * math.sin(2 * math.pi * s / sides)) * q for s in range(sides)]
    for i in range(n if closed else n - 1):
        for s in range(sides):
            f.append((i * sides + s, i * sides + (s + 1) % sides, ((i + 1) % n) * sides + (s + 1) % sides, ((i + 1) % n) * sides + s))
    if not closed:
        f += [tuple(range(sides)), tuple(range((n - 1) * sides, n * sides))]
    return obj('tube', v, f, mat, M, fix=True, angle=70)


def screw(r, mat, M=None):
    """A hex socket screw head, facing -Y."""
    h = r * .5
    head = lathe([(r, h), (r, -h), (r * .55, -h), (r * .5, -h * .2), (0, -h * .2)], mat, M, pick(36, 10), r * .12)
    return head


def grid(fn, nu, nv, mat, M=None, thick=0, **k):
    """A sheet from fn(u, v) with u and v in 0..1."""
    v = [fn(i / (nu - 1), j / (nv - 1)) for j in range(nv) for i in range(nu)]
    f = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    o = obj('grid', v, f, mat, M, angle=60, **k)
    if film():
        uv = o.data.uv_layers.new(name='uv')
        for lo in o.data.loops:
            uv.data[lo.index].uv = ((lo.vertex_index % nu) / (nu - 1), (lo.vertex_index // nu) / (nv - 1))
    if thick:
        s = o.modifiers.new('thick', 'SOLIDIFY')
        s.thickness, s.offset = thick, 0
    return o


def sheet(w, h, mat, M=None, curl=0.0, axis=20, wave=0.0, seed=0, lift=0.0, thick=.0035):
    """A loose sheet of paper in the XY plane: rolled round a slanted axis (curl = radians over its width), with
    a soft wave and one lifted corner."""
    a = math.radians(axis)
    rnd = random.Random(seed)
    ph = rnd.uniform(0, 6)

    def fn(u, v):
        x, y = (u - .5) * w, (v - .5) * h
        s, t = x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
        z = 0
        if abs(curl) > 1e-3:
            R = w / curl
            s, z = R * math.sin(s / R), R * (1 - math.cos(s / R))
        z += wave * math.sin(t / h * 4.4 + ph) * (.4 + u) + lift * max(0, u + v - 1.35) ** 2 * 6
        return (s * math.cos(a) - t * math.sin(a), s * math.sin(a) + t * math.cos(a), z)
    n = pick(28, 14)
    return grid(fn, n, n, mat, M, thick if film() else 0)


# ---------------------------------------------------------------- materials

_mats = {}


def _new(name, slot):
    m = bpy.data.materials.new('film ' + name)
    m.use_nodes = True
    m['slot'] = slot
    m.node_tree.nodes.clear()
    return m, m.node_tree.nodes, m.node_tree.links


def cached(fn):
    def wrap(*a, **k):
        key = (fn.__name__, a, tuple(sorted(k.items())))
        if key not in _mats:
            _mats[key] = fn(*a, **k)
        return _mats[key]
    return wrap


def _noise(n, l, scale, detail=3, stretch=(1, 1, 1), coord='Object'):
    c, m, t = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise')
    m.inputs['Scale'].default_value = stretch
    t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = scale, detail
    l.new(c.outputs[coord], m.inputs[0])
    l.new(m.outputs[0], t.inputs['Vector'])
    return t.outputs[0]


def _range(n, l, src, a, b, lo=.35, hi=.65):
    r = n.new('ShaderNodeMapRange')
    for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (lo, hi, a, b)):
        r.inputs[k].default_value = v
    l.new(src, r.inputs[0])
    return r.outputs[0]


@cached
def metal(color=(.055, .054, .052), rough=.3, slot='body', wear=.5, brushed=0.0, coat=0.0):
    """Machined metal: uneven roughness, fine grain, and lighter worn edges."""
    m, n, l = _new('metal', slot)
    out, p = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfPrincipled')
    l.new(p.outputs[0], out.inputs[0])
    p.inputs['Metallic'].default_value = 1
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .08
    broad = _noise(n, l, 2.2, 6)
    l.new(_range(n, l, broad, rough * .72, rough * 1.35), p.inputs['Roughness'])
    fine = _noise(n, l, 60, 2, (1, 1, 30) if brushed else (1, 1, 1))
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = .06 + brushed * .3, .002
    l.new(fine, b.inputs['Height'])
    l.new(b.outputs[0], p.inputs['Normal'])
    if brushed:
        p.inputs['Anisotropic'].default_value = brushed
    bright = tuple(min(1, c * 2.6 + .13) for c in color)
    if wear:
        bev, geo, dot = n.new('ShaderNodeBevel'), n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeVectorMath')
        bev.samples, bev.inputs['Radius'].default_value = 4, .012
        dot.operation = 'DOT_PRODUCT'
        l.new(bev.outputs[0], dot.inputs[0])
        l.new(geo.outputs['Normal'], dot.inputs[1])
        e = _range(n, l, dot.outputs['Value'], wear, 0, .8, .985)
        mul = n.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        l.new(e, mul.inputs[0])
        l.new(_range(n, l, _noise(n, l, 9, 5), .15, 1), mul.inputs[1])
        mx = n.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        mx.inputs[6].default_value, mx.inputs[7].default_value = (*color, 1), (*bright, 1)
        l.new(mul.outputs[0], mx.inputs[0])
        l.new(mx.outputs[2], p.inputs['Base Color'])
    else:
        p.inputs['Base Color'].default_value = (*color, 1)
    return m


@cached
def satin(color=(.03, .03, .031), rough=.42, slot='body', sss=0.0, coat=.35, grain=0.0):
    """Painted, ceramic or rubber surfaces."""
    m, n, l = _new('satin', slot)
    out, p = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfPrincipled')
    l.new(p.outputs[0], out.inputs[0])
    p.inputs['Base Color'].default_value = (*color, 1)
    l.new(_range(n, l, _noise(n, l, 3, 6), rough * .8, rough * 1.25), p.inputs['Roughness'])
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = coat, .16
    p.inputs['Subsurface Weight'].default_value, p.inputs['Subsurface Scale'].default_value = sss, .05
    if grain:
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = grain, .004
        l.new(_noise(n, l, 160, 2), b.inputs['Height'])
        l.new(b.outputs[0], p.inputs['Normal'])
    return m


@cached
def cloth(color, slot='accent'):
    """Woven book cloth."""
    m, n, l = _new('cloth', slot)
    out, p = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfPrincipled')
    l.new(p.outputs[0], out.inputs[0])
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value, p.inputs['Sheen Weight'].default_value = .7, .08
    c = n.new('ShaderNodeTexCoord')
    add = n.new('ShaderNodeMath')
    for ax in 'XY':
        w = n.new('ShaderNodeTexWave')
        w.bands_direction = ax
        w.inputs['Scale'].default_value, w.inputs['Distortion'].default_value = 46, .6
        l.new(c.outputs['Object'], w.inputs['Vector'])
        l.new(w.outputs[1], add.inputs['XY'.index(ax)])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = .35, .003
    l.new(add.outputs[0], b.inputs['Height'])
    l.new(b.outputs[0], p.inputs['Normal'])
    return m


@cached
def glass(tint=(1, 1, 1), rough=.02, ior=1.46, dispersion=.35, slot='glass', film_nm=0):
    m, n, l = _new('glass', slot)
    out, p = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfPrincipled')
    l.new(p.outputs[0], out.inputs[0])
    for k, v in (('Base Color', (*tint, 1)), ('Roughness', rough), ('IOR', ior), ('Transmission Weight', 1), ('Transmission Dispersion Scale', dispersion), ('Thin Film Thickness', film_nm)):
        p.inputs[k].default_value = v
    lp, t, mx = n.new('ShaderNodeLightPath'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    t.inputs[0].default_value = (*(c * .9 for c in tint), 1)
    l.new(lp.outputs['Is Shadow Ray'], mx.inputs[0])
    l.new(p.outputs[0], mx.inputs[1])
    l.new(t.outputs[0], mx.inputs[2])
    l.new(mx.outputs[0], out.inputs[0])
    return m


@cached
def paper(color=(.78, .74, .67), through=.35, slot='light', form=False):
    """Paper that lets some light through, with a fibre in the surface."""
    m, n, l = _new('paper', slot)
    out, mx, d, t = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTranslucent')
    d.inputs['Base Color'].default_value, d.inputs['Roughness'].default_value = (*color, 1), .7
    d.inputs['Specular IOR Level'].default_value = .25
    t.inputs[0].default_value = (*color, 1)
    mx.inputs[0].default_value = through
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = .05, .001
    l.new(_noise(n, l, 40, 2), b.inputs['Height'])
    l.new(b.outputs[0], d.inputs['Normal'])
    if form:  # rows of plain bars, as on a form: the idea of writing, without any letter
        uv, sep = n.new('ShaderNodeUVMap'), n.new('ShaderNodeSeparateXYZ')
        l.new(uv.outputs[0], sep.inputs[0])

        def do(op, a, b):
            q = n.new('ShaderNodeMath')
            q.operation = op
            for i, v in enumerate((a, b)):
                if isinstance(v, (int, float)):
                    q.inputs[i].default_value = v
                else:
                    l.new(v, q.inputs[i])
            return q.outputs[0]
        rows = do('MULTIPLY', sep.outputs[1], 21)
        rand = n.new('ShaderNodeTexWhiteNoise')
        rand.noise_dimensions = '1D'
        l.new(do('FLOOR', rows, 0), rand.inputs['W'])
        end = do('ADD', do('MULTIPLY', rand.outputs[0], .55), .3)
        mask = do('MULTIPLY', do('LESS_THAN', do('FRACT', rows, 0), .3), do('MULTIPLY', do('GREATER_THAN', sep.outputs[0], .12), do('LESS_THAN', sep.outputs[0], end)))
        mask = do('MULTIPLY', mask, do('MULTIPLY', do('GREATER_THAN', sep.outputs[1], .1), do('LESS_THAN', sep.outputs[1], .72)))
        head = do('MULTIPLY', do('MULTIPLY', do('GREATER_THAN', sep.outputs[1], .81), do('LESS_THAN', sep.outputs[1], .9)), do('MULTIPLY', do('GREATER_THAN', sep.outputs[0], .12), do('LESS_THAN', sep.outputs[0], .34)))
        cm = n.new('ShaderNodeMix')
        cm.data_type = 'RGBA'
        cm.inputs[6].default_value, cm.inputs[7].default_value = (*color, 1), (*(c * .3 for c in color), 1)
        l.new(do('MAXIMUM', do('MULTIPLY', mask, .75), head), cm.inputs[0])
        l.new(cm.outputs[2], d.inputs['Base Color'])
    l.new(d.outputs[0], mx.inputs[1])
    l.new(t.outputs[0], mx.inputs[2])
    l.new(mx.outputs[0], out.inputs[0])
    return m


@cached
def glow(color, seen=1.0, cast=6.0, edge=.45, slot='light', white=.18):
    """A light you can look at: the camera and mirrors see `seen`, the scene receives `cast`. The rim is deeper in
    colour than the middle, so it keeps its shape instead of turning into a white blot."""
    m, n, l = _new('glow', slot)
    out, e, lp, lw = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'), n.new('ShaderNodeLightPath'), n.new('ShaderNodeLayerWeight')
    lw.inputs[0].default_value = .35
    mx = n.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value = (*mix(color, (1, 1, 1), white), 1)
    mx.inputs[7].default_value = (*(c * edge for c in color), 1)
    l.new(lw.outputs['Facing'], mx.inputs[0])
    l.new(mx.outputs[2], e.inputs[0])
    r = n.new('ShaderNodeMapRange')
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = cast, seen
    direct = n.new('ShaderNodeMath')  # seen straight on, or through glass
    direct.operation = 'MAXIMUM'
    l.new(lp.outputs['Is Camera Ray'], direct.inputs[0])
    l.new(lp.outputs['Is Transmission Ray'], direct.inputs[1])
    l.new(direct.outputs[0], r.inputs[0])
    l.new(r.outputs[0], e.inputs[1])
    l.new(e.outputs[0], out.inputs[0])
    return m


@cached
def beam(color, strength=.5, slot='light'):
    """A ray of light: brightest in its middle, clear at its rim, and it hides nothing."""
    m, n, l = _new('beam', slot)
    out, add, e, t, lw = (n.new('ShaderNode' + k) for k in ('OutputMaterial', 'AddShader', 'Emission', 'BsdfTransparent', 'LayerWeight'))
    lw.inputs[0].default_value = .5
    e.inputs[0].default_value = (*color, 1)
    pw = n.new('ShaderNodeMath')
    pw.operation = 'POWER'
    inv = n.new('ShaderNodeMapRange')
    inv.inputs['To Min'].default_value, inv.inputs['To Max'].default_value = 1, 0
    l.new(lw.outputs['Facing'], inv.inputs[0])
    l.new(inv.outputs[0], pw.inputs[0])
    pw.inputs[1].default_value = 2.5
    mul = n.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = strength
    l.new(pw.outputs[0], mul.inputs[0])
    l.new(mul.outputs[0], e.inputs[1])
    l.new(e.outputs[0], add.inputs[0])
    l.new(t.outputs[0], add.inputs[1])
    l.new(add.outputs[0], out.inputs[0])
    return m


def shaft(M, r0, r1, length, color, strength=.12, fall=1.5):
    """A soft beam along -Y: a cone of glowing air, brightest in its middle and near the source. It costs far less
    than real haze and has no noise. Film only."""
    m, n, l = _new('shaft', 'light')
    out, e, c, s = (n.new('ShaderNode' + k) for k in ('OutputMaterial', 'Emission', 'TexCoord', 'SeparateXYZ'))
    e.inputs[0].default_value = (*color, 1)
    l.new(c.outputs['Object'], s.inputs[0])

    def do(op, a, b):
        q = n.new('ShaderNodeMath')
        q.operation, q.use_clamp = op, op == 'SUBTRACT'
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                q.inputs[i].default_value = v
            else:
                l.new(v, q.inputs[i])
        return q.outputs[0]
    x, y, z = s.outputs
    t = do('DIVIDE', do('MULTIPLY', y, -1.0), length)
    r = do('SQRT', do('ADD', do('MULTIPLY', x, x), do('MULTIPLY', z, z)), 0)
    f = do('POWER', do('SUBTRACT', 1, do('DIVIDE', r, do('ADD', r0, do('MULTIPLY', t, r1 - r0)))), 1.5)
    g = do('POWER', do('SUBTRACT', 1, t), fall)
    l.new(do('MULTIPLY', do('MULTIPLY', f, g), strength), e.inputs[1])
    l.new(e.outputs[0], out.inputs['Volume'])
    o = lathe([(0, 0), (r0, 0), (r1, -length), (0, -length)], m, M, 64, 0)
    o.visible_shadow = o.visible_diffuse = False
    return o


def toward(loc, target):
    """A matrix whose -Y axis points from loc to target."""
    return Matrix.Translation(Vector(loc)) @ (Vector(target) - Vector(loc)).to_track_quat('-Y', 'Z').to_matrix().to_4x4()


# ---------------------------------------------------------------- a model as named parts

class Parts(dict):
    """hero, open_1..open_4, float_1..float_3: lists of objects."""

    def add(self, name, *objs):
        self.setdefault(name, []).extend(objs)
        return objs[0] if len(objs) == 1 else objs

    def move(self, M, *names):
        for k in names or list(self):
            for o in self.get(k, []):
                o.matrix_world = M @ o.matrix_world
        return self

    def hide(self, *names):
        for k in names:
            for o in self.pop(k, []):
                bpy.data.objects.remove(o)
        return self


# ---------------------------------------------------------------- studio

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    random.seed(7)


def _aim(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()


def area(loc, target, size, power, color, spread=180, seen=False):
    d = bpy.data.lights.new('area', 'AREA')
    d.shape = 'RECTANGLE'
    d.size, d.size_y = size if isinstance(size, tuple) else (size, size)
    d.energy, d.color, d.spread = power, color, math.radians(spread)
    o = bpy.data.objects.new('area', d)
    o.location = loc
    _aim(o, target)
    o.visible_camera = seen
    bpy.context.scene.collection.objects.link(o)
    return o


def spot(loc, target, angle, power, color, radius=.05, blend=.4):
    d = bpy.data.lights.new('spot', 'SPOT')
    d.energy, d.color, d.spot_size, d.spot_blend, d.shadow_soft_size = power, color, math.radians(angle), blend, radius
    o = bpy.data.objects.new('spot', d)
    o.location = loc
    _aim(o, target)
    bpy.context.scene.collection.objects.link(o)
    return o


def softbox(loc, target, size, strength, color, soft=1.6):
    """A panel that fades to its rims, so glass and metal mirror a gradient and never a hard rectangle."""
    m, n, l = _new('softbox', 'light')
    out, e, c, g, mp, pw = (n.new('ShaderNode' + k) for k in ('OutputMaterial', 'Emission', 'TexCoord', 'TexGradient', 'Mapping', 'Math'))
    g.gradient_type = 'SPHERICAL'
    mp.inputs['Location'].default_value, mp.inputs['Scale'].default_value = (-1, -1, 0), (2, 2, 0)
    pw.operation, pw.inputs[1].default_value = 'POWER', soft
    e.inputs[0].default_value = (*color, 1)
    l.new(c.outputs['Generated'], mp.inputs[0])
    l.new(mp.outputs[0], g.inputs[0])
    l.new(g.outputs[1], pw.inputs[0])
    mul = n.new('ShaderNodeMath')
    mul.operation, mul.inputs[1].default_value = 'MULTIPLY', strength
    l.new(pw.outputs[0], mul.inputs[0])
    l.new(mul.outputs[0], e.inputs[1])
    l.new(e.outputs[0], out.inputs[0])
    w, h = size[0] / 2, size[1] / 2
    o = obj('softbox', [(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)], [(0, 1, 2, 3)], m)
    o.location = loc
    _aim(o, target)
    o.visible_camera = o.visible_shadow = False
    return o


def point(loc, power, color, radius=.05):
    d = bpy.data.lights.new('point', 'POINT')
    d.energy, d.color, d.shadow_soft_size = power, color, radius
    o = bpy.data.objects.new('point', d)
    o.location = loc
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)
    return o


def stage(key, tint=None, second=None, haze=0.0, floor=-1.25, wall=1.0, key_power=1.0, rim=1.0, fill=1.0, top=1.0, dust=90, wall_at=(1.5, 2.2), gloss=.1):
    """The dark room every world is filmed in: glossy worn floor, curved back wall with a pool of accent light,
    haze, a softbox, two rims from behind, a strip above, and dust in the light."""
    A, B = rgb(WORLDS[key][0]), rgb(WORLDS[key][1])
    A, B = tint or A, second or B
    sc = bpy.context.scene
    w = bpy.data.worlds.new('room')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*mix((.5, .5, .5), A, .4), 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .004
    # floor and wall in one sweep
    m, n, l = _new('floor', 'body')
    out, p = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfPrincipled')
    l.new(p.outputs[0], out.inputs[0])
    p.inputs['Base Color'].default_value = (.016, .016, .0165, 1)
    l.new(_range(n, l, _noise(n, l, .9, 8), gloss, .42 + gloss * .4, .36, .66), p.inputs['Roughness'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = .12, .01
    l.new(_noise(n, l, 5, 4), b.inputs['Height'])
    l.new(b.outputs[0], p.inputs['Normal'])
    prof = [(-14, 0), (6, 0)] + [(6 + 4 * math.sin(t / 12 * math.pi / 2), 4 - 4 * math.cos(t / 12 * math.pi / 2)) for t in range(1, 13)] + [(10, 14)]
    f = grid(lambda u, v: ((u - .5) * 60, prof[round(v * (len(prof) - 1))][0], floor + prof[round(v * (len(prof) - 1))][1]), 2, len(prof), m)
    f.name = 'floor'
    if haze:
        hm, n, l = _new('haze', 'body')
        out, vs = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeVolumeScatter')
        vs.inputs['Density'].default_value, vs.inputs['Anisotropy'].default_value = haze, .45
        l.new(vs.outputs[0], out.inputs['Volume'])
        h = box((40, 23.5, 12), hm, X((0, -2, floor + 5.9)), 0)
        h.name = 'haze'
        h.visible_shadow = False
    L = {
        'key': area((-4.2, -3.6, 3.6), (0, 0, 0), (2.2, 3.2), 70 * key_power, mix(B, (1, 1, 1), .5)),
        'rim_a': area((3.6, 3.2, 2.2), (0, 0, .1), (.5, 3.4), 300 * rim, A, 120),
        'rim_b': area((-3.8, 3.0, .8), (0, 0, 0), (.35, 3.0), 150 * rim, mix(A, B, .5), 120),
        'fill': area((4.4, -3.4, .2), (0, 0, 0), (1.0, 3.4), 14 * fill, B),
        'top': area((0, .4, 4.4), (0, 0, 0), (3.2, .5), 36 * top, B, 120),
        'wall': spot((wall_at[0], 3.2, floor + 3.2), (wall_at[0] * 1.2, 10, floor + wall_at[1]), 110, 5200 * wall, A, .8, 1)}
    # the strong strips light the object only; a softer copy gives the floor its reflection
    off = bpy.data.collections.new('floor off')
    off.objects.link(f)
    off.collection_objects[0].light_linking.link_state = 'EXCLUDE'
    for k in ('key', 'rim_a', 'rim_b', 'top'):
        L[k].light_linking.receiver_collection = off
    only = bpy.data.collections.new('floor only')
    only.objects.link(f)
    for loc, size, power, c in (((3.4, 4.6, 1.6), (.7, 4.6), 40, A), ((-3.6, 5.4, 1.2), (.7, 4.0), 7, mix(A, B, .4))):
        o = area(loc, (0, 0, floor), size, power * rim, c, 140)
        o.data.shape = 'ELLIPSE'
        o.light_linking.receiver_collection = only
    L['wall'].light_linking.receiver_collection = only
    if dust:
        rnd = random.Random(3)
        dm = glow(mix(A, B, .5), .5, 0)
        d0 = sphere(1, dm, X((0, 0, -50)), 2)
        for _ in range(dust):
            q = (rnd.uniform(-4, 4), rnd.uniform(-3.4, 3.5), rnd.uniform(floor + .1, 2.6))
            copy(d0, X(q, scale=.0022 + .0055 * rnd.random() ** 3))
    return L


def camera(loc, target, lens=70, f=1.2, focus=None, shift=(0, 0)):
    d = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    _aim(o, target)
    d.lens, d.shift_x, d.shift_y = lens, *shift
    d.dof.use_dof = f is not None
    if f:
        d.dof.aperture_fstop, d.dof.aperture_blades = f / 2.6, 9  # shallow enough to feel small and close, sharp enough on a big screen
        d.dof.focus_distance = (Vector(focus or target) - o.location).length
    bpy.context.scene.camera = o
    return o


def sway(cam, target, yaw=9, pitch=3, push=.05):
    """The loop: the camera floats once round a small ellipse, so the last frame meets the first."""
    base = cam.location - Vector(target)
    focus = cam.data.dof.focus_distance
    for i in range(FRAMES + 1):
        t = 2 * math.pi * i / FRAMES
        v = base.copy() * (1 - push * (1 - math.cos(t)) / 2)
        v.rotate(Euler((0, 0, math.radians(yaw) * math.sin(t))))
        side = v.cross(Vector((0, 0, 1))).normalized()
        v.rotate(Matrix.Rotation(math.radians(pitch) * (1 - math.cos(t)) / 2, 3, side))
        cam.location = Vector(target) + v
        _aim(cam, target)
        cam.keyframe_insert('location', frame=i + 1)
        cam.keyframe_insert('rotation_euler', frame=i + 1)
        cam.data.dof.focus_distance = focus * (1 - push * (1 - math.cos(t)) / 2)
        cam.data.dof.keyframe_insert('focus_distance', frame=i + 1)


def vignette(size, amount=.34):
    """A picture to multiply with: the corners go a little darker. The stills and the film share it, so they match."""
    w, h = size
    y, x = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    v = (1 - amount * np.clip((x * x + y * y) / 2 - .12, 0, 1)) ** 2.2
    img = bpy.data.images.new('vignette', w, h, float_buffer=True, is_data=True)
    img.pixels.foreach_set(np.dstack([v, v, v, np.ones_like(v)]).astype(np.float32).ravel())
    img.pack()
    return img


def settings(size, samples, exposure=0.0, bloom=.35):
    sc = bpy.context.scene
    r, c = sc.render, sc.cycles
    r.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == 'OPTIX'
    c.device = 'GPU'
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, .03
    c.use_denoising, c.denoiser, c.denoising_use_gpu = True, 'OPENIMAGEDENOISE', True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.volume_bounces, c.transparent_max_bounces = 12, 3, 5, 12, 0, 24
    c.sample_clamp_indirect, c.sample_clamp_direct = 3, 0
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = .5
    r.use_persistent_data = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = *size, 100
    r.fps, sc.frame_start, sc.frame_end = FPS, 1, FRAMES
    r.dither_intensity = 1
    sc.view_settings.view_transform, sc.view_settings.look = 'AgX', 'AgX - High Contrast'
    sc.view_settings.exposure = exposure
    g = bpy.data.node_groups.new('post', 'CompositorNodeTree')
    g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    a, b, o = g.nodes.new('CompositorNodeRLayers'), g.nodes.new('CompositorNodeGlare'), g.nodes.new('NodeGroupOutput')
    for k, v in (('Type', 'Bloom'), ('Quality', 'High'), ('Threshold', .75), ('Smoothness', .5), ('Strength', bloom), ('Size', .55), ('Maximum', 6)):
        b.inputs[k].default_value = v
    g.links.new(a.outputs[0], b.inputs[0])
    pic, mul = g.nodes.new('CompositorNodeImage'), g.nodes.new('ShaderNodeMix')
    pic.image, mul.data_type, mul.blend_type = vignette(size), 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1
    g.links.new(b.outputs[0], mul.inputs[6])
    g.links.new(pic.outputs[0], mul.inputs[7])
    g.links.new(mul.outputs[2], o.inputs[0])
    sc.compositing_node_group = g
    r.use_compositing = True


def still(path, limit=420_000, preview=None, grain=.004):
    """Render, add a little grain (against banding), and save as WebP under the size limit."""
    sc = bpy.context.scene
    tmp = Path(bpy.app.tempdir) / 'still.png'
    s = sc.render.image_settings
    s.file_format, s.color_mode, s.color_depth = 'PNG', 'RGB', '8'
    sc.render.filepath = str(tmp)
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(str(tmp), check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    noise = np.random.default_rng(1).normal(0, grain, (h, w, 1))
    px[..., :3] = np.clip(px[..., :3] + noise * (.35 + px[..., :3].mean(2, keepdims=True)), 0, 1)
    img.pixels.foreach_set(px.ravel())
    if preview:
        Path(preview).parent.mkdir(parents=True, exist_ok=True)
        img.file_format = 'JPEG'
        img.save(filepath=str(preview), quality=88)
    if path:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        img.file_format = 'WEBP'
        for q in (90, 86, 82, 78, 74, 70, 65, 60, 54, 48, 42, 36):
            img.save(filepath=str(path), quality=q)
            if Path(path).stat().st_size <= limit:
                break
        print(f'STILL {path} q{q} {Path(path).stat().st_size}')
    bpy.data.images.remove(img)


def faststart(path):
    """Put the index of an MP4 at the front, so a browser starts playing before the whole file is in."""
    d, p, box_ = Path(path).read_bytes(), 0, {}
    while p < len(d):
        n = int.from_bytes(d[p:p + 4], 'big')
        box_[d[p + 4:p + 8]] = (p, n)
        p += n
    (m, n), start = box_[b'moov'], box_[b'mdat'][0]
    if m < start:
        return
    moov, i = bytearray(d[m:m + n]), 0
    while (i := moov.find(b'stco', i)) > 0:  # the offsets move up by the length of the index
        for k in range(int.from_bytes(moov[i + 8:i + 12], 'big')):
            q = i + 12 + 4 * k
            moov[q:q + 4] = (int.from_bytes(moov[q:q + 4], 'big') + n).to_bytes(4, 'big')
        i += 4
    Path(path).write_bytes(d[:start] + moov + d[start:m] + d[m + n:])


def encode(frames, path, size):
    """Frames to two films without the ending of `path`: .webm (AV1, 10 bits, so dark colours run without bands) and
    .mp4 (H.264, for browsers that cannot play the first)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    files = sorted(Path(frames).glob('*.png'))
    if len(files) != FRAMES:
        raise RuntimeError(f'{frames}: {len(files)} frames instead of {FRAMES}')
    ed = sc.sequence_editor_create()
    st = ed.strips.new_image('loop', str(files[0]), 1, 1)
    for f in files[1:]:
        st.elements.append(f.name)
    st.frame_final_duration = len(files)
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps = *size, 100, FPS
    sc.frame_start, sc.frame_end = 1, len(files)
    sc.view_settings.view_transform = 'Standard'
    r.use_sequencer = True
    if 'media_type' in r.image_settings.bl_rna.properties:
        r.image_settings.media_type = 'VIDEO'
    r.image_settings.file_format = 'FFMPEG'
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    ff = r.ffmpeg
    for end, container, codec, depth, rate in (('.webm', 'WEBM', 'AV1', '10', 3400), ('.mp4', 'MPEG4', 'H264', '8', 4600)):
        out = Path(path).with_suffix(end)
        ff.format, ff.codec, ff.audio_codec, ff.constant_rate_factor, ff.ffmpeg_preset, ff.gopsize = container, codec, 'NONE', 'NONE', 'GOOD', 60
        r.image_settings.color_depth = depth
        ff.video_bitrate, ff.maxrate, ff.minrate, ff.buffersize = rate, int(rate * 1.6), 0, 6000
        r.filepath = str(out)
        t = time.time()
        bpy.ops.render.render(animation=True)
        if end == '.mp4':
            faststart(out)
        print(f'LOOP {out} {out.stat().st_size} in {time.time() - t:.0f}s')


# ---------------------------------------------------------------- GLB

def export(parts, key, path):
    """Join each part, reduce the materials to the four slots, centre the origins, fit a sphere of radius 1."""
    A, B = WORLDS[key]
    slots = {}
    for s, c, me, ro in (('body', (.06, .06, .06), .9, .34), ('accent', rgb(A), .6, .35), ('light', rgb(B), 0, .4), ('glass', (1, 1, 1), 0, .05)):
        m = bpy.data.materials.new(s)
        m.use_nodes = True
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Base Color'].default_value, p.inputs['Metallic'].default_value, p.inputs['Roughness'].default_value = (*c, 1), me, ro
        if s == 'light':
            p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = (*c, 1), .5
        if s == 'glass':
            p.inputs['Transmission Weight'].default_value, p.inputs['Alpha'].default_value = 1, .35
        m.use_backface_culling = False
        slots[s] = m
    for o in list(bpy.data.objects):
        if not any(o in v for v in parts.values()):
            bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    joined = {}
    for name in ['hero'] + [f'open_{i}' for i in range(1, 5)] + [f'float_{i}' for i in range(1, 4)]:
        objs = parts[name]
        for o in objs:
            if o.data.users > 1:
                o.data = o.data.copy()
            for s in o.material_slots:
                mat = s.material
                s.link = 'DATA'
                s.material = slots[mat.get('slot', 'body')]
        with bpy.context.temp_override(selected_objects=objs, selected_editable_objects=objs, active_object=objs[0], object=objs[0]):
            bpy.ops.object.convert(target='MESH')
            if len(objs) > 1:
                bpy.ops.object.join()
        o = objs[0]
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
        o.name = o.data.name = name
        joined[name] = o
    pts = np.array([v.co for o in joined.values() for v in o.data.vertices])
    mid = (pts.min(0) + pts.max(0)) / 2
    k = 1 / np.linalg.norm(pts - mid, axis=1).max()
    tris = 0
    for name, o in joined.items():
        o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation(Vector(-mid)))
        if name != 'hero':
            q = np.array([v.co for v in o.data.vertices])
            c = Vector((q.min(0) + q.max(0)) / 2)
            o.data.transform(Matrix.Translation(-c))
            o.location = c
        # the four materials once each, in a fixed order
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
        o.select_set(True)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=13,
                              export_draco_normal_quantization=9, export_animations=False, export_extras=False)
    print(f'GLB {path} {tris} triangles {Path(path).stat().st_size} bytes')


def check(path):
    """Import a GLB again and report what is really in it."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    names, tris, far = [], 0, 0
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        o.data.calc_loop_triangles()
        n = len(o.data.loop_triangles)
        tris += n
        far = max(far, max((o.matrix_world @ v.co).length for v in o.data.vertices))
        names.append(f'{o.name}:{n}@{tuple(round(x, 2) for x in o.location)}')
    want = {'hero', *(f'open_{i}' for i in range(1, 5)), *(f'float_{i}' for i in range(1, 4))}
    have = {n.split(':')[0] for n in names}
    mats = sorted({m.name for m in bpy.data.materials if m.users})
    ok = want == have and tris <= 60000 and .97 < far < 1.03 and Path(path).stat().st_size <= 700_000
    print(f'CHECK {"ok" if ok else "FAIL"} {Path(path).parent.name} tris={tris} radius={far:.3f} bytes={Path(path).stat().st_size} materials={mats} {" ".join(sorted(names))}')
    return ok
