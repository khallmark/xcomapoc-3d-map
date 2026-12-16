# Mega-Primus in 3D

[Explore the city](https://khallmark.github.io/xcomapoc-3d-map/) in a browser with WebGL 2 and `DecompressionStream`. Pick Novice, Easy, Medium, Hard or Superhuman. Each map shows a different starting layout, not a saved game. Only the selected city downloads.

Drag to pan, right-drag to orbit, scroll to zoom and double-click to focus. On a touchscreen use **Orbit** and pinch to zoom. **Home** fits the city, **R** resets the angle and **F** compares upscaling with point sampling. Try **Jump to → Senate** or **Transfer tower**, then switch to **Mesh** to see the underlying shapes. A link like `?map=4#transfer` opens a landmark directly.

Choose [Sprites](https://khallmark.github.io/xcomapoc-3d-map/?mode=sprites) for the original city artwork, or [Compare](https://khallmark.github.io/xcomapoc-3d-map/?mode=compare#9) to slide between sprites on the left and upscaled 3D on the right. Drag the divider or focus it and press the arrow keys. Both views use the classic angle and share pan, zoom and dusk. Choose **Upscaled** to orbit again.

Choose [Twin stacks](https://khallmark.github.io/xcomapoc-3d-map/#57) to see the reconstructed roof. The red and steel panels use the building's sprite colors. Where the stacks hide the roof, the opposite wing or a matching patch fills in the surface.

Select [Fly](https://khallmark.github.io/xcomapoc-3d-map/#fly) to ride a Hoverbike or Valkyrie. Drag to steer, use W/S to move, A/D to turn and Q/E to change altitude. **F** toggles Follow, **P** pauses the encounter and **Esc** returns to the city. **Hangar** lets you rotate and inspect all four craft.

Choose **Jump to → Senate**, then **Ground** to explore a Senate mission. Ground uses the nearest mapped landmark within three city tiles and defaults to Police Station elsewhere. These are representative Skirmish layouts, not exact interiors fitted to the city footprint. Click **Mega-Primus** or press **Esc** to return to your city camera.

Browse [48 ground tilesets](ground/README.md), including [Robot Factory](https://khallmark.github.io/xcomapoc-3d-map/ground/#23/01/3), [Procreation Park](https://khallmark.github.io/xcomapoc-3d-map/ground/#11/11/3) and [X-COM Base](https://khallmark.github.io/xcomapoc-3d-map/ground/#37/plan0/4). Drag to rotate, Shift-drag to pan and use the floor buttons to cut away roofs. **Mesh** shows the models without their paint. **Compare** lets you slide between the original sprites and the 3D reconstruction. The URL tracks the tileset, layout and floor.

Select **Characters** on either map to inspect 51 tactical appearances without losing your camera or floor. Press Esc or select the map name to return. Reopen the roster to resume where you left off. The ↗ link opens the selected character in a new tab for sharing. Try [Anthropod in Studio](https://khallmark.github.io/xcomapoc-3d-map/characters/?view=studio#antrp) to orbit, zoom in and play a walk cycle. See [the roster guide](characters/README.md) for controls and reconstruction details.

## Run the public version locally

With Node.js 24 and Python 3, run these commands from the repository root. Use a new output directory on each build.

```sh
node pages.mjs scenes _site
python3 -m http.server --directory _site --bind 127.0.0.1 8000
```

Open the address printed by the server. This build uses the reduced scenes from Git. For the full demo, extract `ground-full.tar` from `ground-v2` into `build/full`, `city-sprites.tar` from `city-v1` into `build/sprites` and `characters.tar` from [characters-v2](https://github.com/khallmark/xcomapoc-3d-map/releases/tag/characters-v2) into `build/characters`. Run `node pages.mjs scenes build/site build/full build/sprites build/characters` and serve `build/site`. Omit the last directory to leave the roster and its links out. You can also [build the ground scenes](ground/README.md) and bake the city images locally.

In GitHub **Settings → Pages**, select **GitHub Actions** as the source. Pushes to `main` and manual runs of **Build and publish city explorer** validate five cities and 48 ground scenes and publish only `_site`. The workflow checks each archive's SHA-256 before unpacking it. Browsers fetch a city's flattened sprite image only on first use of Sprites or Compare. To withdraw those images, remove the `city-v1` release and rebuild. The log should show `City sprite comparisons: disabled`.

To withdraw the full ground artwork, delete the `ground-v2` release and run **Build and publish city explorer** on `main` again. Check the log for `Ground (reduced)` and verify that `ground/full-23.bin` no longer loads. This leaves the city and reduced ground scenes online. Copies people already downloaded and cached responses may remain.

## What's public

The WebGL viewer comes from [OpenApoc](https://github.com/khallmark/OpenApoc). The city scenes contain exterior shapes, placements, reduced day and dusk colors sampled per face, a minimap boundary and camera presets. Ground scenes contain triangles, draw batches and placements. Git stores half-resolution RGB555 materials. The separate full release includes full-resolution RGBA textures with the original sprite artwork and drawing order. Anything rendered by a browser can be copied. Neither build includes the CD image, original map files, collision tables, executables or building records. Some hidden faces are inferred from symmetry. The flight demo runs independently of OpenApoc and uses the skyline for clearance.

## Rebuild geometry privately

Viewer and shader changes need only the public build above. To change reconstruction rules, use your own game CD image, [uv](https://docs.astral.sh/uv/) and Node locally. Only run the validator and baker on a page you built yourself: they execute the model code in it.

```sh
uv run assemble.py /path/to/cd.iso
node validate.mjs
node bake.mjs build/city-explorer/index.html build/review
cp scenes/ground-*.bin build/review/
node pages.mjs build/review build/preview '' build/review
```

Never serve or upload `build/city-explorer/index.html`. It contains original data for the offline projection and voxel diagnostics. Serve only `build/preview` to review the new scenes. After review, replace only the five `scenes/city-*.bin` files. GitHub Actions never needs access to the source material.

The code is licensed under GPL-3.0 (see LICENSE). This is an unofficial fan project. Original game art and trademarks belong to their respective owners.
