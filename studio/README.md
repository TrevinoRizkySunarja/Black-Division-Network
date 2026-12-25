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
| `--loop` | only `loop.mp4` |
| `--draft` | half size, few samples, to a temp folder; never touches `web/public` |
| `--check` | checks an existing `hero.glb` |
| `--samples N`, `--preview DIR` | render samples; an extra JPG of each picture |

Output goes to `web/public/worlds/<world>/`: `hero.glb` (at most 700 KB and 60,000 triangles), `cover.webp`, `cover-phone.webp`, `step-1..3.webp` (at most 220 KB each) and `loop.mp4` (at most 1.2 MB, 5 seconds, first frame follows the last).

- `lib.py`: materials, geometry, light, camera, export and encoding.
- `props.py`: small objects that several step pictures share.
- `<world>.py`: `model()` builds the light version for the browser, `scene(shot)` the film version. Each step picture shows what `steps` says for that world in `web/src/worlds/content.ts`.

In `hero.glb` the nodes are `hero`, `open_1` to `open_4` and `float_1` to `float_3`; the materials are `body`, `accent`, `light` and `glass`. The website moves and colours them by those names.
