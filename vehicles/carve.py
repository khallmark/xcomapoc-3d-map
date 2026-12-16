# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.24", "pillow>=10", "scipy>=1.11", "scikit-image>=0.22"]
# ///
"""Carve each vehicle hull from its city sprite facings and paint it from them.

Every flat-bank sprite constrains the hull from one heading: a point survives
only where it lands inside the silhouette in all eight views. Equip Craft
blueprints add an orthographic plan view for the 13 X-COM craft. Colours come
from the facings that see each vertex; vertices no facing sees (mostly the
underside) are flagged as inferred so the viewer can show them.

Local axes match craft.js: +X starboard, +Y nose, +Z up, one unit = one
sprite pixel along the city's isometric axes.
"""

import argparse
import json
import struct
import zlib
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from skimage import measure

STEP = .5          # voxel edge in sprite pixels
ZS = 1.0           # city z pixels per horizontal voxel unit (verified per vehicle below)


def facing(k):
    """World nose and starboard vectors for flat-bank sprite k (N, NE, E, ... NW)."""
    a = k * np.pi / 4
    return np.array([np.sin(a), -np.cos(a)]), np.array([np.cos(a), np.sin(a)])


def project(points, k, zs):
    nose, side = facing(k)
    x = points[..., 0] * side[0] + points[..., 1] * nose[0]
    y = points[..., 0] * side[1] + points[..., 1] * nose[1]
    return x - y, (x + y) / 2 - points[..., 2] * zs, x + y + points[..., 2] / zs


def masks(entry, root):
    views = []
    for file in entry["sprites"][: 1 if entry["kind"] == "ufo" else 8]:
        rgba = np.asarray(Image.open(root / file).convert("RGBA"))
        views.append(rgba)
    if entry["kind"] == "ufo":
        # One spinning facing. Treat the saucer as rotationally symmetric.
        views = views * 8
    return views


def plan_mask(entry, root):
    """Filled silhouette of the Equip Craft blueprint (cyan wireframe) in doll pixels."""
    rgb = np.asarray(Image.open(root / entry["equip"]).convert("RGB")).astype(int)
    # The crop starts 16 px left of and above the 256 px paper doll.
    rgb = rgb[16:272, 16:272]
    lines = (rgb[..., 1] > 150) & (rgb[..., 2] > 150) & (rgb[..., 0] < 120)
    lines = ndimage.binary_closing(lines, np.ones((5, 5)))
    filled = ndimage.binary_fill_holes(lines)
    label, n = ndimage.label(filled)
    if not n:
        return None
    sizes = ndimage.sum(filled, label, range(1, n + 1))
    return label == 1 + int(np.argmax(sizes))


def carve(views, zs, anchors, plan=None, radius=60, height=40):
    g = np.arange(-radius, radius, STEP)
    h = np.arange(-height, height, STEP)
    X, Y, Z = np.meshgrid(g, g, h, indexing="ij")
    pts = np.stack([X, Y, Z], -1).astype(np.float32)
    solid = np.ones(X.shape, bool)
    for k, rgba in enumerate(views):
        u, v, _ = project(pts, k, zs)
        cu = np.rint(u + anchors[k][0]).astype(int)
        cv = np.rint(v + anchors[k][1]).astype(int)
        H, W = rgba.shape[:2]
        inside = (cu >= 0) & (cu < W) & (cv >= 0) & (cv < H)
        hit = np.zeros(X.shape, bool)
        hit[inside] = rgba[cv[inside], cu[inside], 3] > 0
        solid &= hit
    if plan is not None:
        mask, scale, centre = plan
        pu = np.rint(centre[0] + X / scale).astype(int)
        pv = np.rint(centre[1] - Y / scale).astype(int)
        inside = (pu >= 0) & (pu < mask.shape[1]) & (pv >= 0) & (pv < mask.shape[0])
        keep = np.zeros(X.shape, bool)
        keep[inside] = mask[pv[inside], pu[inside]]
        solid &= keep
    return solid, (g, h)


def silhouette_fit(solid, grid, views, zs, anchors):
    """Mean IoU between each sprite silhouette and the carved hull's projection, plus centroid error."""
    g, h = grid
    idx = np.argwhere(solid)
    if not len(idx):
        return 0, [(0, 0)] * len(views)
    pts = np.stack([g[idx[:, 0]], g[idx[:, 1]], h[idx[:, 2]]], -1)
    score, shifts = [], []
    for k, rgba in enumerate(views):
        u, v, _ = project(pts, k, zs)
        cu = np.rint(u + anchors[k][0]).astype(int)
        cv = np.rint(v + anchors[k][1]).astype(int)
        H, W = rgba.shape[:2]
        ok = (cu >= 0) & (cu < W) & (cv >= 0) & (cv < H)
        shadow = np.zeros((H, W), bool)
        shadow[cv[ok], cu[ok]] = True
        shadow = ndimage.binary_closing(shadow, np.ones((2, 2)))
        mask = rgba[..., 3] > 0
        score.append((shadow & mask).sum() / max(1, (shadow | mask).sum()))
        my, mx = np.argwhere(mask).mean(0)
        sy, sx = np.argwhere(shadow).mean(0) if shadow.any() else (my, mx)
        shifts.append((mx - sx, my - sy))
    return float(np.mean(score)), shifts


def fit(entry, root):
    views = masks(entry, root)
    best = None
    for zs in (1.0, 1.25, 1.5):
        anchors = []
        for rgba in views:
            my, mx = np.argwhere(rgba[..., 3] > 0).mean(0)
            anchors.append([mx, my])
        radius = max(max(v.shape[:2]) for v in views) * .75
        for _ in range(3):
            solid, grid = carve(views, zs, anchors, radius=radius, height=radius * .7)
            score, shifts = silhouette_fit(solid, grid, views, zs, anchors)
            anchors = [[a[0] + .6 * s[0], a[1] + .6 * s[1]] for a, s in zip(anchors, shifts)]
        if best is None or score > best[0]:
            best = (score, zs, anchors, radius)
    return views, best


def paint(verts, normals, views, zs, anchors, solid, grid):
    """Colour each vertex from the facings that see it; flag the rest."""
    g, h = grid
    surface = solid & ~ndimage.binary_erosion(solid)
    idx = np.argwhere(surface)
    spts = np.stack([g[idx[:, 0]], g[idx[:, 1]], h[idx[:, 2]]], -1)
    colour = np.zeros((len(verts), 3))
    weight = np.zeros(len(verts))
    for k, rgba in enumerate(views):
        nose, side = facing(k)
        # Direction from the hull toward the city camera, in local axes.
        world = np.array([1, 1, 1 / zs])
        local = np.array([world[0] * side[0] + world[1] * side[1],
                          world[0] * nose[0] + world[1] * nose[1], world[2]])
        local /= np.linalg.norm(local)
        H, W = rgba.shape[:2]
        su, sv, sd = project(spts, k, zs)
        zbuf = np.full((H, W), -1e9)
        cu = np.rint(su + anchors[k][0]).astype(int)
        cv = np.rint(sv + anchors[k][1]).astype(int)
        ok = (cu >= 0) & (cu < W) & (cv >= 0) & (cv < H)
        np.maximum.at(zbuf, (cv[ok], cu[ok]), sd[ok])
        u, v, d = project(verts, k, zs)
        pu = u + anchors[k][0]
        pv = v + anchors[k][1]
        iu, iv = np.rint(pu).astype(int), np.rint(pv).astype(int)
        ok = (iu >= 0) & (iu < W) & (iv >= 0) & (iv < H)
        seen = np.zeros(len(verts), bool)
        seen[ok] = (d[ok] >= zbuf[iv[ok], iu[ok]] - 1.6) & (rgba[iv[ok], iu[ok], 3] > 0)
        facing_w = np.clip(normals @ local, 0, None) ** 2
        w = np.where(seen, facing_w + 1e-3, 0)
        colour[seen] += w[seen, None] * rgba[iv[seen], iu[seen], :3]
        weight += w
    observed = weight > 0
    colour[observed] /= weight[observed, None]
    # Unseen surfaces borrow the nearest observed colour, darkened as an underside.
    if observed.any() and (~observed).any():
        tree_src = verts[observed]
        from scipy.spatial import cKDTree
        _, near = cKDTree(tree_src).query(verts[~observed])
        colour[~observed] = colour[observed][near] * .55
    return colour.clip(0, 255).astype(np.uint8), observed


def build(entry, root):
    global STEP
    # Keep the grid near 200 voxels across so the large UFOs fit in memory.
    STEP = .5
    STEP = max(.5, max(max(v.shape[:2]) for v in masks(entry, root)) * 1.5 / 200)
    views, (score, zs, anchors, radius) = fit(entry, root)
    plan = None
    if entry.get("equip"):
        mask = plan_mask(entry, root)
        if mask is not None:
            # Some blueprints run off the paper doll, so search the scale and
            # fore-aft offset that best overlays the plan on the carved top view.
            solid, grid = carve(views, zs, anchors, radius=radius, height=radius * .7)
            top = solid.any(2)
            g = grid[0]
            cols = np.argwhere(mask.any(0))[:, 0]
            rows = np.argwhere(mask.any(1))[:, 0]
            xs = np.argwhere(top.any(1))[:, 0]
            ys = np.argwhere(top.any(0))[:, 0]
            guess = min((np.ptp(xs) + 1) * STEP / (np.ptp(cols) + 1), (np.ptp(ys) + 1) * STEP / (np.ptp(rows) + 1))
            cx = (cols.min() + cols.max()) / 2
            X, Y = np.meshgrid(g, g, indexing="ij")
            best_plan = None
            for scale in guess * np.linspace(.8, 1.25, 19):
                for cy in np.arange(rows.min() - 40, rows.max() + 40, 2.0):
                    pu = np.rint(cx + X / scale).astype(int)
                    pv = np.rint(cy - Y / scale).astype(int)
                    ok = (pu >= 0) & (pu < 256) & (pv >= 0) & (pv < 256)
                    m = np.zeros_like(top)
                    m[ok] = mask[pv[ok], pu[ok]]
                    iou = (m & top & ok).sum() / max(1, ((m | top) & ok).sum())
                    if best_plan is None or iou > best_plan[0]:
                        best_plan = (iou, scale, cy)
            plan = (mask, best_plan[1], (cx, best_plan[2]))
    solid, grid = carve(views, zs, anchors, plan, radius=radius, height=radius * .7)
    score, _ = silhouette_fit(solid, grid, views, zs, anchors)
    labels, n = ndimage.label(solid)
    if n > 1:
        sizes = ndimage.sum(solid, labels, range(1, n + 1))
        solid = labels == 1 + int(np.argmax(sizes))
    field = ndimage.gaussian_filter(solid.astype(np.float32), 1.0)
    verts, faces, normals, _ = measure.marching_cubes(np.pad(field, 1), .5, step_size=2)
    g, h = grid
    verts = (verts - 1) * STEP + np.array([g[0], g[0], h[0]])
    normals = -normals
    colour, observed = paint(verts, normals, views, zs, anchors, solid, grid)
    bounds = [verts.min(0).round(2).tolist(), verts.max(0).round(2).tolist()]
    meta = {"fit": round(score, 3), "zScale": float(zs), "plan": plan is not None,
            "plan_scale": float(plan[1]) if plan else None,
            "plan_centre": [float(c) for c in plan[2]] if plan else None,
            "bounds": bounds, "observed": round(float(observed.mean()), 3),
            "vertices": len(verts), "triangles": len(faces)}
    return verts, normals, faces, colour, observed, meta


def pack(verts, normals, faces, colour, observed):
    # int16 positions in 1/64 px, int8 normals, RGB + observed flag, uint16/uint32 indices.
    head = struct.pack("<II", len(verts), len(faces))
    parts = [np.rint(verts * 64).astype("<i2"), np.rint(normals * 127).astype("i1"),
             np.concatenate([colour, observed[:, None].astype(np.uint8) * 255], 1),
             faces.astype("<u4")]
    return zlib.compress(head + b"".join(p.tobytes() for p in parts), 9)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path, help="Directory written by vehicles/assemble.py")
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    catalog = json.loads((args.catalog / "catalog.json").read_text())
    for entry in catalog["vehicles"]:
        if args.only and entry["key"] not in args.only:
            continue
        verts, normals, faces, colour, observed, meta = build(entry, args.catalog)
        (args.catalog / f"hull-{entry['key']}.bin").write_bytes(pack(verts, normals, faces, colour, observed))
        entry["hull"] = {"file": f"hull-{entry['key']}.bin", **meta}
        print(entry["key"], meta)
    (args.catalog / "catalog.json").write_text(json.dumps(catalog, separators=(",", ":")))
