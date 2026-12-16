"""Compare native-scale CD composites and measure geometry offline. See README.md."""

import argparse
import base64
import gzip
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.optimize import least_squares
from spandrel import ModelLoader


ROOT = Path(__file__).resolve().parent.parent / 'build'
PACKS = ROOT / 'ground-explorer'
MODELS = {
    'General x4v3': ('realesr-general-x4v3.pth', '8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292'),
    'AnimeVideo v3': ('realesr-animevideov3.pth', 'b8a8376811077954d82ca3fcf476f1ac3da3e8a68a4f4d71363008000a18b75d'),
    'Anime 6B': ('RealESRGAN_x4plus_anime_6B.pth', 'f872d837d3c90ed2e05227bed711af5671a6fd1c9f7d7e91c911a61f155e99da'),
}


def composite(name, key, cx, cy, level, hide_field=False):
    with gzip.open(PACKS / f'{name}.gz') as source:
        pack = json.load(source)
    palette = pack.get('palette') or json.loads((PACKS / 'catalog.json').read_text())['palette']
    sector = pack['sectors'][key]
    w, h, _ = sector['size']
    art = base64.b64decode(pack['art'])
    frame = Image.new('RGB', (192, 144), '#162431')
    alpha = [0 if i == 0 or (hide_field and i == 251) else 255 for i in range(256)]
    # Draw from the original ordered slots, before mesh projection or filtering.
    for record, in sorted(struct.iter_unpack('<I', base64.b64decode(sector['records']))):
        i = record >> 10
        x, y, z = i % w - cx, i // w % h - cy, i // (w*h)
        u = int(96 + 24*(x-y) - 24)
        v = int(72 + 12*(x+y) - 40*(z-level+1) - 40)
        if z >= level or not (-49 < u < frame.width and -65 < v < frame.height):
            continue
        start = pack['parts'][str(record & 1023)][0] * 49 * 65
        sprite = Image.frombytes('P', (49, 65), art[start:start+49*65])
        sprite.putpalette(palette)
        frame.paste(sprite.convert('RGB'), (u, v), sprite.point(alpha, mode='L'))
    return frame


def lamp_radius(frame):
    # Red/orange connected components. Reject the hub, merged lamps and
    # partial highlights occluded by the foreground wall, using area at 4x.
    r, _, b = np.asarray(frame, float).transpose(2, 0, 1)
    groups, count = ndimage.label(ndimage.binary_closing((r-b > 80) & (r > 175), iterations=3))
    centers = []
    for i in range(1, count+1):
        y, x = np.where(groups == i)
        if 240 <= len(x) <= 500:
            centers.append(((x.mean()+.5)/4 - 96, (y.mean()+.5)/4 - 72))
    if len(centers) < 3:
        raise ValueError('Too few isolated lamps to fit the pad')
    u, v = np.array(centers).T
    # u=x-y, v=(x+y)/2-2z. Fit a common height as well as the radius.
    def residual(params):
        radius, z = params
        return np.hypot(u, 2*(v+2*z)) / np.sqrt(2) - radius
    return least_squares(residual, [15, 2]).x[0]


def waterline(frame):
    # At the two-tile support's front edges the dry floor projects to
    # v=24-|u|/2. Measure the first blue boundary below the dark sidewall.
    r, g, b = np.asarray(frame, float).transpose(2, 0, 1)
    y, x = np.where(np.diff(((b-g > 25) & (b-r > 34)).astype(int), axis=0) > 0)
    u, v = (x+.5)/4 - 96, (y+1)/4 - 72
    z = (24 - abs(u)/2 - v)/2
    return np.median(z[(abs(u) < 44) & (z > 10) & (z < 19)])


@torch.inference_mode()
def compare(weights):
    frames = {
        'Senate': composite('01SENATE', '11', 12, 12, 1),
        'Pad': composite('01SENATE', '11', 12, 12, 1, hide_field=True),
        'Water': composite('20WATER', '10', 10, 9, 1),
        'Turbines': composite('25FLYER', '07', 2.5, 17, 4),
        'Assembly': composite('25FLYER', '10', 19, 6, 4),
    }
    out = ROOT / 'reconstruction'
    out.mkdir(exist_ok=True)
    for name, frame in frames.items():
        frame.save(out / f'{name}.png')
    sheet = Image.new('RGB', (486*(2+len(MODELS)), 56+356*len(frames)), '#101e2c')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=24)
    for i, title in enumerate(['Original pixels', 'Lanczos', *MODELS]):
        if title in MODELS:
            filename, digest = MODELS[title]
            path = weights / filename
            if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                raise ValueError(f'Unexpected weights: {filename}')
            state = torch.load(path, map_location='cpu', weights_only=True)
            net = ModelLoader().load_from_state_dict(state).eval()
        draw.text((486*i+243, 28), title, font=font, anchor='mm', fill='#abf2ff')
        results = {}
        for j, (name, frame) in enumerate(frames.items()):
            if title in MODELS:
                tensor = torch.from_numpy(np.array(frame)).permute(2, 0, 1).unsqueeze(0).float()/255
                rgb = net(tensor)[0].permute(1, 2, 0).mul(255).round().clamp(0, 255).byte().numpy()
                result = Image.fromarray(rgb)
            else:
                result = frame.resize((768, 576), Image.Resampling.LANCZOS if i else Image.Resampling.NEAREST)
            results[name] = result
            sheet.paste(result.crop((144, 92, 624, 442)), (486*i+3, 56+j*356))
        print(f"{title}: lamp radius {lamp_radius(results['Pad']):.2f}, water height {waterline(results['Water']):.2f}")
    sheet.save(out / 'comparison.png')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('weights', type=Path)
    compare(args.parse_args().weights)
