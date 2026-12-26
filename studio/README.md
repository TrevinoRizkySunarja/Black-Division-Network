# Studio

Blender scenes for the nine worlds on the site. Everything is built from code: no downloaded models, textures or brands, and no text in any picture.

Needs Blender 5.3 and a GPU with OptiX. Run from the repository root:

```bash
blender -b --factory-startup -P studio/build.py -- books
```

Without a world name it builds all nine. Without an action it makes the model, the pictures and the loop.

| Option | What it does |
|---|---|
| `--glb` | only `hero.glb`, followed by a check through re-import |
| `--stills` | only the pictures; `--shots cover,step-1` picks some |
| `--loop` | only the film: `loop.webm` and `loop.mp4` (then add the world to `web/src/worlds/films.ts`) |
| `--resume` | with `--loop`: go on with the frames of a film that was stopped halfway |
| `--draft` | half size, few samples, to a temp folder; never touches `web/public` |
| `--check` | checks an existing `hero.glb` |
| `--samples N`, `--preview DIR` | render samples; an extra JPG of each picture |

Output goes to `web/public/worlds/<world>/`: `hero.glb` (at most 700 KB and 60,000 triangles), `cover.webp` (2560x1440), `cover-phone.webp`, `step-1..3.webp` (at most 420 KB each) and the film of the page in full HD: `loop.webm` (AV1, 10 bits) and `loop.mp4` (H.264) for other browsers, 5 seconds, 2 to 4 MB each, first frame follows the last and is the cover.

- `lib.py`: materials, geometry, light, camera, export and encoding.
- `props.py`: small objects that several step pictures share.
- `<world>.py`: `model()` builds the light version for the browser, `scene(shot)` the film version. Each step picture shows what `steps` says for that world in `web/src/worlds/content.ts`.

In `hero.glb` the nodes are `hero`, `open_1` to `open_4` and `float_1` to `float_3`; the materials are `body`, `accent`, `light` and `glass`. The website moves and colours them by those names.

## The base

`base.py` (with the shapes in `base_kit.py`) builds the hidden night base of the homepage and the portal into `web/public/base/base.glb`:

```bash
blender -b --factory-startup -P studio/base.py -- --samples 640
```

`--draft` bakes with few samples, `--out DIR` writes somewhere else. The places of all buildings come from `web/src/three/hq/plan.json`, which the website reads too, so change them there. The file is one mesh without textures: every corner carries which module, deck and kind of surface it belongs to, plus four kinds of baked light (ambient occlusion, lamps, coloured strips, the gate). Materials, water, fog and shadows are made in the browser (`web/src/three/hq`).
