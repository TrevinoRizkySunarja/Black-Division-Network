"""Build the studio output. Run from the repository root:

  blender -b --factory-startup -P studio/build.py -- [world ...] [--draft] [--glb] [--stills] [--loop] [--check]
                                                     [--shots cover,step-1] [--preview DIR]
No world means all nine. No --glb, --stills or --loop means all three. --draft renders small and rough, and only
into the preview folder."""
import argparse
import importlib
import shutil
import sys
import tempfile
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import lib  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / 'web' / 'public' / 'worlds'
SHOTS = {'cover': (1920, 1080), 'cover-phone': (1080, 1620), 'step-1': (1600, 1000), 'step-2': (1600, 1000), 'step-3': (1600, 1000)}


def args():
    p = argparse.ArgumentParser(prog='build.py')
    p.add_argument('worlds', nargs='*')
    for f in ('draft', 'glb', 'stills', 'loop', 'check'):
        p.add_argument('--' + f, action='store_true')
    p.add_argument('--shots', default=','.join(SHOTS))
    p.add_argument('--samples', type=int)
    p.add_argument('--preview', type=Path)
    a = p.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    a.worlds = a.worlds or list(lib.WORLDS)
    if not (a.glb or a.stills or a.loop or a.check):
        a.glb = a.stills = a.loop = True
    if a.draft and not a.preview:
        a.preview = Path(tempfile.gettempdir()) / 'studio-drafts'
    return a


def scene(world, shot):
    lib.reset()
    lib.LOD = 'film'
    return importlib.import_module(world).scene(shot) or {}


def main():
    a = args()
    failed = []
    for w in a.worlds:
        glb = OUT / w / 'hero.glb'
        if a.glb:
            lib.reset()
            lib.LOD = 'web'
            lib.export(importlib.import_module(w).model(), w, glb)
        if (a.glb or a.check) and not lib.check(glb):
            failed.append(w)
        if a.stills:
            for shot in a.shots.split(','):
                t = time.time()
                opt = scene(w, shot)
                size = SHOTS[shot]
                if a.draft:
                    size = tuple(s // 2 for s in size)
                lib.settings(size, a.samples or (32 if a.draft else 256), **opt)
                lib.still(None if a.draft else OUT / w / f'{shot}.webp', preview=a.preview and a.preview / f'{w}-{shot}.jpg')
                print(f'TIME {w} {shot} {time.time() - t:.1f}s')
        if a.loop:
            tmp = Path(tempfile.gettempdir()) / 'studio-loops' / (w + ('-draft' if a.draft else ''))
            shutil.rmtree(tmp, ignore_errors=True)
            t = time.time()
            opt = scene(w, 'loop')
            lib.settings((640, 360) if a.draft else (1280, 720), a.samples or (12 if a.draft else 56), **opt)
            sc = bpy.context.scene
            sc.frame_step = 20 if a.draft else 1
            sc.render.image_settings.file_format = 'PNG'
            sc.render.filepath = str(tmp / 'f')
            bpy.ops.render.render(animation=True)
            if not a.draft:
                lib.encode(tmp, OUT / w / 'loop.mp4')
            print(f'TIME {w} loop {time.time() - t:.1f}s')
    if failed:
        sys.exit('GLB check failed: ' + ', '.join(failed))


main()
