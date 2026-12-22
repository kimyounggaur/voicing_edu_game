# Voicing Combo studio props · v1.0

Original procedural Blender artwork for the Voicing Combo UI redesign. No copied proprietary models, textures, stock images, fonts, or external materials are included. Internal project-use assets; an independent redistribution license has not been designated by the user. The procedural source in `scripts/make-studio-assets.py` recreates the geometry, named parts, materials, camera, lighting, GLBs, transparent PNG renders, and key-specific sleeve art with Blender 4.3+.

## Contract

- `models/<id>.glb`: self-contained glTF 2.0, metre scale, Y-up / +Z front. The keyboard console deliberately has no playable key geometry; the game uses its existing HTML input layer.
- `posters/<id>.png`: transparent object renders, 2048² (sleeve 1024², stage 2560×1440).
- `thumbs/<id>.png`: transparent 256² preview (stage 256×144). Prefer these small images as the initial display; the optional 768px WebP turntable poster is a sharper, optimized desktop display. Request a GLB only after the relevant interaction or scene is stable.
- `covers/cover_<key>.png`: original 1024² print artwork; each has a 256² thumb. Actual key names/status are rendered by HTML, not baked into artwork.
- `stage/ensemble.json`: the seven stage props merged by material and quantised for the 3D ensemble stage. Built from `models/` by `node scripts/pack-stage-models.mjs` (no Blender needed). Run it again after any of those GLBs change; `--check` rebuilds and compares without writing.
- `manifest.json`: metadata for delivered items. Named empty nodes are attachment / movement pivots; GLB animation clips are optional and clients should play them only in appropriate presentation states.

The A-grade meshes target ≤20,000 triangles and ≤1.5 MB per GLB. All files are generated without third-party textures. For transparent poster render validation, use `python3 scripts/verify-studio-assets.py` from the repository root; `--all` additionally requires all seven B/C-grade models.

## Regeneration

```sh
blender -b -t 8 -P scripts/make-studio-assets.py
```

Or pass selected IDs, e.g. `-- turntable_walnut covers`. This creates or updates corresponding model/render metadata. Do not regenerate from multiple concurrent processes without isolating manifests.

Actual WebGL device rendering, GPU memory/heat, and audio/animation synchronization need runtime/device QA. The GLB motions are reusable demonstration clips, not a new source of game input coordinates or music timing.
