# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.24", "pycdlib>=1.14", "pillow>=10"]
# ///
"""Build the private vehicle catalog from the same CD image as OpenApoc.

Writes catalog.json plus reference PNGs: Equip Craft screens, UFOpaedia
plates, equipment icons and city sprites. The output contains original game
art. Keep it out of Git and serve it only locally.
"""

import argparse
import io
import json
import struct
from pathlib import Path

import numpy as np
import pycdlib
from PIL import Image

# UFO2P.EXE (ISO non-4 build) offsets, matching tools/extractors/common in OpenApoc.
VEHICLES = 0x189C8C
VEHICLE_NAMES = (0x1495A2, 0x14976E)
LAYOUTS = (1620416, 1629104)
ITEM_NAMES = (1353641, 1354564)
ITEMS = (1617224, 1618400)
VEHICLE_FORMAT = "<35HB8sBB45B"
SLOT_TYPES = ("engine", "weapon", "general")
ITEM_TYPES = {0: "engine", 1: "weapon", 2: "general", 4: "empty"}
USABLE = {0: "ground", 1: "air", 3: "both"}
# Equip Craft paper doll: 16 x 16 cells of 16 px at (192, 52).
DOLL = (192, 52, 16)
# Section headers aside, the UFOpaedia keeps one plate per vehicle.
PLATES = {
    "Alien Probe": "02UFO-F", "Alien Scout": "03UFO-F", "Alien Transporter": "05UFO-F",
    "Alien Fast Attack Ship": "06UFO-F", "Alien Destroyer": "07UFO-F", "Alien Assault Ship": "08UFO-F",
    "Alien Bomber": "09UFO-F", "Alien Escort": "10UFO-F", "Alien Battleship": "11UFO-F",
    "Alien Mothership": "12UFO-F", "Police Hovercar": "03POLIC2", "Airtaxi": "07TAXI2",
    "Rescue Transport": "05RESCUE", "Construction Vehicle": "02CONSTR", "Airtrans": "09TRANS2",
    "Space Liner": "06SPACE", "Phoenix Hovercar": "18PHEONX", "Hoverbike": "12BIKE2",
    "Valkyrie Interceptor": "22STARFR", "Hawk Air Warrior": "17HAWK", "Dimension Probe": "15PROBE",
    "Biotrans": "14ATRAN", "Explorer": "16EXPLOR", "Retaliator": "19RETALI", "Annihilator": "11ANNIHA",
    "Autotaxi": "08TAXI1", "Autotrans": "10TRANS1", "Police Car": "04POLICE", "Civilian Car": "01CIVIL",
    "Stormdog": "20ROADWR", "Wolfhound APC": "21STALAG", "Blazer Turbo Bike": "13BIKE",
    "Griffon AFV": "23TANK1",
}
# Griffon turret plates show the three swappable 4 x 4 turrets on the same hull.
ITEM_PLATES = {"Rumble Cannon": "23TANK2", "GLM Air defense": "23TANK3", "Plasma Turret Cannon": "23TANK4"}
# OpenApoc's UFO animation frame counts (extract_vehicles.cpp).
UFO_FRAMES = [6, 6, 12, 12, 12, 12, 12, 12, 3, 6]


class Disc:
    def __init__(self, path):
        self.cd = pycdlib.PyCdlib()
        self.cd.open(str(path))

    def read(self, path):
        buf = io.BytesIO()
        self.cd.get_file_from_iso_fp(buf, iso_path=path + ";1")
        return buf.getvalue()

    def exists(self, path):
        try:
            self.cd.get_record(iso_path=path + ";1")
            return True
        except pycdlib.pycdlibexception.PyCdlibInvalidInput:
            return False


def strings(exe, start, end):
    return [s.decode("latin1") for s in exe[start:end + 1].split(b"\0")[:-1]]


def palette(rgb):
    rgb = np.frombuffer(rgb, np.uint8).reshape(256, 3)
    return (rgb << 2) | (rgb >> 4)


def pck(disc, name):
    data = disc.read(f"/XCOM3/UFODATA/{name}.PCK")
    for start in np.frombuffer(disc.read(f"/XCOM3/UFODATA/{name}.TAB"), "<u4"):
        pos = int(start) * 4
        method, _, _, width, _, height = struct.unpack_from("<6H", data, pos)
        if method != 1:
            raise ValueError(f"Unsupported {name} sprite encoding {method}")
        img = np.zeros((height, width), np.uint8)
        pos += 12
        while True:
            skip, = struct.unpack_from("<I", data, pos)
            if skip == 0xFFFFFFFF:
                break
            col, count = struct.unpack_from("<BH", data, pos + 4)
            pos += 8
            y, x = divmod(skip, 640)
            if y < height and x < width:
                n = min(count, width - x)
                img[y, x:x + n] = np.frombuffer(data, np.uint8, n, pos)
            pos += count
        yield img


def png(indices, colours, path):
    rgba = np.zeros(indices.shape + (4,), np.uint8)
    rgba[..., :3] = colours[indices]
    rgba[..., 3] = (indices != 0) * 255
    Image.fromarray(rgba).save(path, optimize=True)


def assemble(disc, out):
    exe = disc.read("/XCOM3/UFOEXE/UFO2P.EXE")
    names = strings(exe, *VEHICLE_NAMES)
    item_names = strings(exe, *ITEM_NAMES)
    items = []
    for i in range((ITEMS[1] - ITEMS[0]) // 24):
        kind, _, usable, _, _, _, _, sprite, w, h = struct.unpack_from("<BBHHHHHHBB", exe, ITEMS[0] + 24 * i)
        items.append({"id": i, "name": item_names[i], "type": ITEM_TYPES[kind], "usable": USABLE.get(usable),
                      "size": [w, h], "icon": f"item-{sprite:02d}.png" if kind != 4 else None})
    layouts = []
    for i in range((LAYOUTS[1] - LAYOUTS[0]) // 362):
        off = LAYOUTS[0] + 362 * i
        count, = struct.unpack_from("<H", exe, off)
        layouts.append([struct.unpack_from("<8B", exe, off + 2 + 8 * k) for k in range(count)])

    out.mkdir(parents=True)
    pcx = lambda path: Image.open(io.BytesIO(disc.read(path)))
    equip_palette = np.array(pcx("/XCOM3/UFODATA/VHAWK.PCX").getpalette()[:768], np.uint8).reshape(256, 3)
    city_palette = palette(disc.read("/XCOM3/UFODATA/PAL_01.DAT"))
    for k, img in enumerate(pck(disc, "VEHEQUIP")):
        png(img, equip_palette, out / f"item-{k:02d}.png")
    saucer, vehicle = list(pck(disc, "SAUCER")), list(pck(disc, "VEHICLE"))

    def plate(name, file):
        pcx(f"/XCOM3/UFOPAEDI/{name}.PCX").convert("RGB").save(out / file, optimize=True)

    for name, source in ITEM_PLATES.items():
        plate(source, f"plate-{source.lower()}.png")
        next(i for i in items if i["name"] == name)["plate"] = f"plate-{source.lower()}.png"

    vehicles = []
    for i, name in enumerate(names[:33]):
        f = struct.unpack_from(VEHICLE_FORMAT, exe, VEHICLES + 126 * i)
        movement, animation, sx, sy, sz, ip1, ip2 = f[1], f[2], f[3], f[4], f[5], f[6], f[7]
        frame, layout, screen, loaded = f[10], f[35], f[36].rstrip(b"\0").decode(), f[39:84]
        kind = "ground" if movement == 0 else "ufo" if animation == 0 else "air"
        key = name.lower().replace(" ", "-")
        # Each layout slot keeps its default item. 255 marks cells covered by a larger item.
        slots = []
        for k, (x, y, w, h, t, whole, ax, ay) in enumerate(layouts[layout]):
            slots.append({"type": SLOT_TYPES[t], "rect": [x, y, w, h], "align": [ax, ay], "whole": bool(whole),
                          "item": loaded[k] if loaded[k] not in (0, 255) else None})
        # Flat-bank sprites in N, NE, E, SE, S, SW, W, NW order. UFOs have one spinning facing.
        sheet = vehicle if kind == "ground" else saucer
        count = UFO_FRAMES[i] if kind == "ufo" else 8
        frames = []
        for k in range(count):
            file = f"sprite-{key}-{k}.png"
            png(sheet[frame + k], city_palette, out / file)
            frames.append(file)
        entry = {"index": i, "key": key, "name": name, "kind": kind, "manufacturer": f[0],
                 "footprint": [sx, sy, sz], "spriteOffset": [ip1, ip2], "loftemps": [f[19], f[20]],
                 "passengers": f[32], "sprites": frames, "slots": slots,
                 # Only X-COM owned craft open the Equip Craft screen; the rest keep their loadout.
                 "equippable": bool(screen) and disc.exists(f"/XCOM3/UFODATA/{screen.upper()}.PCX")}
        if entry["equippable"]:
            pcx(f"/XCOM3/UFODATA/{screen.upper()}.PCX").convert("RGB").crop((176, 36, 464, 324)) \
                .save(out / f"equip-{key}.png", optimize=True)
            entry["equip"] = f"equip-{key}.png"
            entry["doll"] = [176, 36]
        plate(PLATES[name], f"plate-{key}.png")
        entry["plate"] = f"plate-{key}.png"
        vehicles.append(entry)
    if len(vehicles) != 33 or sum(v["equippable"] for v in vehicles) != 13:
        raise ValueError("Unexpected vehicle roster")
    catalog = {"doll": DOLL, "items": items, "vehicles": vehicles}
    (out / "catalog.json").write_text(json.dumps(catalog, separators=(",", ":")), encoding="utf-8")
    return catalog


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("iso", type=Path, help="Path to the original cd.iso")
    parser.add_argument("--output", type=Path, default=Path("build/vehicles"))
    args = parser.parse_args()
    catalog = assemble(Disc(args.iso), args.output)
    print(f"Wrote {len(catalog['vehicles'])} vehicles and {len(catalog['items'])} items to {args.output} "
          "(contains original game art; keep out of Git)")
