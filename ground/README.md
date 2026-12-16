# Ground missions

[Explore ground missions](https://khallmark.github.io/xcomapoc-3d-map/ground/) in the Mega-Primus viewer. It reconstructs terrain without running OpenApoc or simulating a battle. For the public version see the [main build](../README.md). To rebuild from your Apocalypse CD and compare against the original sprites, run from the repository root:

```sh
uv run ground/assemble.py /path/to/cd.iso /path/to/OpenApoc
node ground/validate.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory build/ground-explorer
```

Use the non-4 CD image and Node 22.12 or later. Open the local server in a
browser with WebGL 2 and gzip `DecompressionStream` support. Keep the output
private: the ignored build directory contains derived game artwork and layouts.
Serve only that directory. No runtime CDN, native build or extracted game state
is needed.

To preview the complete site after extraction, run:

```sh
node ground/bake.mjs build/full --full
node pages.mjs scenes build/preview build/full
```

The baker checks every layout's 3D placements, sprite order and full texture against the offline renderer. Keep `build/full` out of Git. The Pages build takes those 48 render files from a separate release. See the [deployment and withdrawal instructions](../README.md#run-the-public-version-locally).

To review the reduced fallback, run `node ground/bake.mjs build/review-ground`, copy `scenes/city-*.bin` into that directory and run `node pages.mjs build/review-ground build/reduced-preview`. Only replace `scenes/ground-*.bin` after review. The reduced baker averages groups of four surface samples, retains alpha only for cutouts and omits unused swatches.

## Fit geometry from sprite composites

After extraction, `ground/reconstruct.py` compares nearest pixels and Lanczos
with three 4× [Real-ESRGAN models](https://github.com/xinntao/Real-ESRGAN/blob/master/docs/model_zoo.md).
Download `realesr-general-x4v3.pth` and `realesr-animevideov3.pth` from
[v0.2.5.0](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) and
`RealESRGAN_x4plus_anime_6B.pth` from [v0.2.2.4](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.2.4)
into one private directory. The script verifies the weights and runs locally.
On Linux with a CPU:

```sh
uv venv --python 3.12 build/sr
uv pip install --python build/sr/bin/python --index https://download.pytorch.org/whl/cpu torch==2.8.0+cpu torchvision==0.23.0+cpu
uv pip install --python build/sr/bin/python spandrel==0.4.2 pillow scipy
build/sr/bin/python ground/reconstruct.py /path/to/weights
```

`build/reconstruction/comparison.png` shows Senate 11, the same pad with
the dotted field omitted, Water Purifier 10 and two Flyer Factory details.
These are native-scale CD sprite composites, not DOS screenshots. Anime 6B
erases the field and bends the spokes when both layers are present. Fitting
the lamps separately gives a radius of 17.0–17.4 mask units. The three models
place the waterline at 15.53–15.56 units, consistent with the source sprite's
first row at 9. The viewer uses 17.3 and 15.5 respectively. Only the fitted
shapes go into the scene. The neural models never run in the browser.

## Inspect a room

Pick a tileset and a layout. Drag to orbit, Shift-drag or right-drag to pan,
and scroll to zoom toward the pointer. On touchscreens, use two fingers to
pan and pinch. Q/E turn 45°, T looks down, and R restores the isometric view.
Select a floor or press ↑/↓ to cut off the levels above. **Solo** (I) hides
the lower floors too. **Walls** (W) toggles left and right wall parts, not
features such as rock or machinery. Empty levels are disabled.

In the full build, **Sprites** redraws the same terrain with the original artwork in
z/y/x order, rather than showing a screenshot from the DOS game. **Compare**
locks the two views to the same isometric camera. Drag the divider across a
detail, or drag the map to pan both views. Try Police Station floor 2,
X-COM Base sector 25 (vehicle repair bay), or the Megapod Chamber.

For closeups, try the four-way staircase in Police Station sector 15 on floor 3,
the benches in sector 04 on floor 2, the chairs in X-COM Base sector 20 on
floor 1, and the pods in Megapod Chamber sector 03 on floor 2. Zooming in
shifts the rotation center from the map's midpoint to the selected floor.

For architecture, vehicles and machinery, try these sector previews:

| Tileset | Sector | Floor | Detail |
| --- | --- | --- | --- |
| Senate | 11 | 1 | Look at the lift in the center. Rotate to see the recessed wall sockets and the highlights on the pad. |
| Police Station | 07, 11 | 3 | Two different police vehicles. Drop to floor 2 to see inside. |
| Police Station | 12 | 5 | View the grand staircase head-on with walls off. |
| Police Station | 13 | 1 | Inspect the lift from above with T. |
| Offices | 01, 04 | 3 | Fluted columns on stone plinths. Drop one floor in 04 to see the bases. |
| Offices | 03, 11 | 2 | Turned gilt pillars in 03 and benches facing three directions in 11. |
| Temple of Sirius | 02 | 3 | Octagonal marble pillars on gilt bases beside the benches. |
| Astrodome | 02 | 6 | Tiered seating with backrests split across levels. |
| Procreation Park | 11 | 2, 3, 5 | Loungers, marble figures, and the full tree canopy. |
| Shopping Mall | 05 | 1 | Red coupe with tail fins. |
| Robot Factory | 01, 12 | 3 | Assembly line and curved freight bays in 01. Compare open and glazed Autotrans cabs in 12. |
| Flyer Factory | 01 | 2 | Yellow flyers. Switch to floor 1 for the exposed cockpits. |
| Flyer Factory | 07, 10 | 4 | Use Solo to inspect turbines beside the belts in 07 and separated cockpits in 10. |
| Hydro-Farm | 10 | 2, 5 | Curved greenhouse walls and the roof over the growing aisles. |
| People Tubes | 00 | 5, 9 | Smoked glass around the atrium and sloped panes over the station. |
| Appliances Factory | 01 | 1, 3 | Conveyor rollers below, pipe runs and service robots above. |
| Sewage Works | 01 | 2 | Pipe elbows around the outer edge. |

## What the layouts represent

The menu groups the 48 nonempty `battleMapPaths` by the location classes in
`game/ui/skirmish/mapselector.cpp`. It lists each terrain set once, rather
than repeating every building that uses it. In particular, `50SENSO` is the
ninth building function and the Car Factory shares `25FLYER`.

| View | Source |
| --- | --- |
| 34 assembled maps | A deterministic packing of real sectors into the `BUILDING.DAT` chunk grid. Uses SDT dimensions and occurrence limits, preferring the largest required sector when the required volumes exceed the grid, as in `BattleMap`. This isn't the native random seed sequence. |
| 13 full single-sector maps | One SMP fills the grid, including all eight UFO recovery sites. |
| 16 starting bases | Original 8 × 8 corridor and lift plans, with repeatable placements of `data/common_patch/gamestate.xml` starting facilities. Floor 4 opens under the roof. These aren't player saves. |
| 446 source sectors | The four SMP channels decoded in `extractMapSectors` order. The selector uses the real suffixes, including gaps. A tileset with only one sector shows it as the full map. `47MAINT` sector 02 includes OpenApoc's missing-ground patch. |

`59ALIEN1` and `60ALIEN2` contain 31 more sector records but no `BUILDING.DAT`
or `MAPUNITS`. Neither has an OpenApoc tileset binding. The builder reports
them without guessing dimensions or substituting unrelated art.

## Reconstruction limits

`assemble.py` follows the battle map extractors, `PCKLoader` and `LOFTemps`.
The ISO non-4 `UFO2P.EXE` tables supply base layouts (0x14258C), vehicle names
(0x1495A2), facility names (0x14A66C) and building functions (0x14AB46).
The viewer takes a still frame of animated scenery except for the 3D lift glow.
The layouts precede runtime effects, exit substitution, unit placement and damage.

`model.js` and `renderer.js` adapt the [city explorer](https://github.com/khallmark/xcomapoc-3d-map/tree/e9d3fe9ebdf8cf459fccdaa93c0420da132e75ce)'s
merged faces, sprite padding and edge-aware filtering to 24 × 24 × 20 tactical
masks. Sprite pixels come from the tileset PCKs and `TACTICAL.PAL`, except
for People Tubes, which uses its own 8-bit `MAPUNITS/PALETTE.PAL`.

`scenery.js` replaces selected collision shapes with furniture, stair flights,
rails, trusses, trees, statues, conveyors, pipework, control stations, static
robots, cabinets, braced crates, freight bays, alien vaults, pods and beveled recovery-site hulls. The
builder groups identical sprite bytes within a layer. A tag like `02L8` names
the first occurrence (tileset 02, left wall, index 8). This shares a model
across buildings without changing unrelated parts that use the same mask.
These shapes and the paint on hidden sides are approximations. Sprites still
uses the untouched source artwork.

`vehicles.js` joins the original sprites in map order before projecting them
onto five vehicle designs. It keeps a separate texture for each floor
so the canopy doesn't cover the cockpit in a cutaway. Clipping the bodywork
back to the source tiles preserves incomplete vehicles on the assembly line.
When a flyer lacks a complete 4 × 8 footprint, its exposed components use
their own sprites and modeled seats and controls. Complete flyers still use
the joined artwork.

The Ufopaedia illustrations `03POLIC2`, `04POLICE`, `18PHEONX`, `07TAXI2`
and `10TRANS1` show vehicle profiles and front views. Directional city sprites
in `SAUCER.PCK` and `VEHICLE.PCK` show the rear lights. The rear panels, glass,
fins and trim are interpretations drawn with the tactical palette. These
references aren't required at runtime.

The 446 source sectors have 1,772,234 sprite placements. The 3D view draws
209,673 detailed model instances, counting a shared lift section once per
floor. Other scenery uses physical occupancy, then visibility masks, with
2,740 placements falling back to textured planes when neither mask exists.

The 3D shader follows the artwork's 2:1 diagonals at high zoom. A light-space
depth pass casts shadows through openings and under walkways. Changing the
layout, floor, Solo or Walls rebuilds that pass; rotating and zooming reuse it.
Hydro-Farm and People Tubes use a separate translucent pass for glazing.
Panes do not cast shadows. Overlapping panes blend in batch order, so their
tint can vary from a depth-sorted rendering. Sprites keeps the original dither.
The People Tubes slope color still needs a matched DOS reference. Near native
isometric scale the full atlas preserves the original glass checkerboard.
The reduced atlas retains smooth translucent panes.

The 273 lift pads share a beveled rim, twelve amber lenses and a domed hub.
The twelve fan blades turn once every 30 seconds inside the fixed lenses.
All four quarters use one center for the brushed metal grain. Reflections
move with the camera. Offices 04 also uses a lone pad quarter as flooring
under columns in eight cells. Those use the flat mask and original texture.
The bronze columns have eight continuous flutes above a turned foot. The
sprite supplies the patina. Gold and cool highlights approximate reflected
light strips, so they move around the ribs as the camera turns.

The 3D lift flares from 39 mask units across at the fan's inner lip to 48
at the first ceiling, then keeps that diameter up the shaft. Rings and
sparks travel the full distance even when Solo shows just one floor.
Try Hydro-Farm sector 01, floors 1 through 10. The beam follows the cap
tiles or a complete set of dotted walls. It can cross one empty level
when the field resumes directly above it (Water Purifier 08). A second
fan starts its own beam. Unconnected fields keep their original shape.

A shared projected 2×2 dot pattern keeps the field aligned on turns. Six DOS frames at
Cultivator Two (Hydro 01, floor 2) show the same points changing color in
unison. The viewer cycles between the observed colors at the two-second
period used by OpenApoc, not a measured DOS frame rate. In 3D, zoom in to
see rising rings, light from the twelve lenses and drifting sparks. These
are new effects. The viewer tests their depth against the room and reuses
the opaque scene while the camera is still. Sprites, Mesh, reduced motion
and distant views stay still.

The shader estimates glass and metal highlights from sprite colors. It adds grain, fabric weave, marble veins and metallic reflections to the hand-painted details. These
lighting effects are illustrative and never affect the Sprites reference.

`validate.mjs` checks all sectors for geometry and matching placement counts,
then checks every assembled grid for gaps, overlaps and out-of-bounds sectors.
It does not test graphics drivers or certify original-game parity.
