// Adapted from the city explorer's surface.js. A sector can contain four
// overlapping parts per cell, each with its own 24 x 24 x 20 volume.
import {detail, vertex} from './scenery.js';
import {vehicles} from './vehicles.js';

function bytes(encoded) {
    const text = atob(encoded), data = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
    return data;
}

const dim = [24, 24, 20], stride = [1, 24, 576];
const corners = [0, 1, 2, 2, 1, 3];

// Merge exposed rectangles once per distinct mask, then instance the mesh.
function mesh(bits, vertices) {
    const start = vertices.length / 8;
    const solid = i => (bits[i >> 3] >> (i & 7)) & 1;
    for (let axis = 0; axis < 3; axis++) {
        const u = (axis + 1) % 3, v = (axis + 2) % 3;
        const w = dim[u], h = dim[v], cells = new Uint8Array(w * h);
        // Keep the visible depth along each ray, so a recessed panel doesn't
        // borrow paint from a projecting beam elsewhere in the same tile.
        const fronts = new Uint8Array(w * h);
        for (const sign of [1, -1]) {
            const normal = [0,0,0];
            normal[axis] = sign;
            for (let plane = 0; plane < dim[axis]; plane++) {
                const outer = plane + sign < 0 || plane + sign === dim[axis];
                for (let i = 0; i < cells.length; i++) {
                    const p = plane * stride[axis] + (i % w) * stride[u] + Math.floor(i / w) * stride[v];
                    cells[i] = solid(p) && (outer || !solid(p + sign * stride[axis]));
                    if (sign > 0 && cells[i]) fronts[i] = plane + 1;
                }
                for (let i = 0; i < cells.length; i++) {
                    if (!cells[i]) continue;
                    const x = i % w, y = Math.floor(i / w);
                    let width = 1, height = 1;
                    while (x + width < w && cells[i + width]) width++;
                    rows: while (height + y < h) {
                        for (let j = 0; j < width; j++) if (!cells[i + height*w + j]) break rows;
                        height++;
                    }
                    for (let j = 0; j < height; j++) cells.fill(0, i + j*w, i + j*w + width);
                    const front = fronts[i + (width >> 1) + (height >> 1) * w];
                    const p = [], paint = [];
                    p[axis] = plane + Number(sign > 0);
                    paint[axis] = front;
                    for (const corner of corners) {
                        paint[u] = p[u] = x + (corner & 1) * width;
                        paint[v] = p[v] = y + (corner >> 1) * height;
                        vertex(vertices, p, normal, paint);
                    }
                }
            }
        }
    }
    return {start, count: vertices.length / 8 - start};
}

// Preserve alpha for classic compositing. Fold the nearest painted region
// into transparent margins so filtering and reverse angles retain detail.
function paint(art, palette, cars) {
    const n = 49 * 65, width = 32 * 64;
    const height = 8 + Math.ceil(art.length / n / 32) * 80 + Math.max(0,...cars.map(c=>c.height+15));
    const pixels = new Uint32Array(width * height), colors = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        colors[i] = palette[3*i] | (palette[3*i+1] << 8) | (palette[3*i+2] << 16);
        // One mip-safe swatch per palette entry above the source artwork.
        for (let p=i*8; p<8*width; p+=width) pixels.fill(colors[i] | 0xff000000,p,p+8);
    }
    const size = Math.max(n,...cars.map(c=>c.image.length));
    const nearest = new Int32Array(size), queue = new Int32Array(size);
    function stamp(id, image, w, h) {
        const base = (id % 32) * 64 + ((id >> 5) * 80 + 8) * width;
        let end = 0;
        nearest.fill(-1,0,image.length);
        for (let i = 0; i < image.length; i++) if (image[i]) queue[end++] = nearest[i] = i;
        function spread(i, j) {
            if (nearest[j] !== -1) return;
            nearest[j] = nearest[i];
            queue[end++] = j;
        }
        for (let k = 0; k < end; k++) {
            const i = queue[k];
            if (i % w) spread(i, i-1);
            if (i % w < w-1) spread(i, i+1);
            if (i >= w) spread(i, i-w);
            if (i+w < image.length) spread(i, i+w);
        }
        for (let y = 0; y < h+15; y++) for (let x = 0; x < w+15; x++) {
            const u = Math.max(0, Math.min(w-1, x-8)), v = Math.max(0, Math.min(h-1, y-8));
            const i = u + w*v, j = nearest[i];
            let index = image[i];
            if (!index && j >= 0) {
                const col = j % w, row = Math.floor(j / w);
                // Stop just inside a car's outline. A deep reflection can
                // pull dark windshield pixels onto a bright fender.
                const depth = w===49 ? 1 : Math.min(1,2/Math.hypot(col-u,row-v));
                for (let k = depth; k >= depth*.25 && !index; k *= .5) {
                    const a = Math.round(col + (col-u)*k), b = Math.round(row + (row-v)*k);
                    if (a >= 0 && a < w && b >= 0 && b < h) index = image[a + w*b];
                }
                index ||= image[j];
            }
            pixels[base + y*width + x] = colors[index] | (image[i] ? 0xff000000 : 0);
        }
    }
    for (let id = 0; id < art.length / n; id++) stamp(id,art.subarray(id*n,(id+1)*n),49,65);
    for (const car of cars) stamp(car.sprite,car.image,car.width,car.height);
    return {pixels: new Uint8Array(pixels.buffer), width, height};
}

export function prepare(pack, palette) {
    const vertices = [];
    pack.meshes = pack.shapes.map(shape => mesh(bytes(shape), vertices));
    const art=bytes(pack.art), cars=vehicles(pack.parts,art);
    const models = new Map();
    for (const part of Object.values(pack.parts)) {
        const tag = part[3];
        if (!models.has(tag)) {
            const start = vertices.length / 8;
            const car=cars.models.get(tag);
            if (car) vertices.push(...car.vertices);
            else detail(vertices, tag);
            const count = vertices.length / 8 - start;
            const mesh={start,count};
            if (car) mesh.texture={sprite:car.sprite,width:car.width,height:car.height};
            if (count) models.set(tag, pack.meshes.push(mesh) - 1);
        }
        part[1] = models.get(tag) ?? part[1];
    }
    for (const sector of Object.values(pack.sectors)) {
        sector.records = new Uint32Array(bytes(sector.records).buffer);
    }
    return {vertices: new Float32Array(vertices), atlas: paint(art, palette, cars.images)};
}

export function choices(pack) {
    const views=pack.layouts.map((plan,i)=>({
        key:`plan${i}`,
        title:pack.facilities ? `Base plan ${i+1}` : plan.length===1 ? 'Full map' : 'Assembled map',
        label:pack.facilities ? 'Starting base' : plan.length===1 ? 'Full map · 1 sector' : `Assembled map · ${plan.length} sectors`,
        floor:pack.facilities ? 4 : null
    }));
    const keys=Object.keys(pack.sectors).filter(k=>!k.startsWith('cap')).sort();
    if (keys.length>1) for (const key of keys) {
        const room=pack.facilities && (Number(key)<16 ? (key==='00' ? 'Earth' : 'Corridor') : pack.facilities[key-14]);
        views.push({key,title:`Sector ${key}${room ? ' · '+room : ''}`,label:'Sector preview'});
    }
    return views;
}

export function scene(pack, choice) {
    const layout = choice.startsWith('plan') ? pack.layouts[Number(choice.slice(4))] : null;
    const size = layout ? pack.chunk.map((n, i) => n * pack.size[i]) : pack.sectors[choice].size;
    const [width, height, levels] = size;
    const records = [];
    for (const [key, dx, dy, dz] of layout || [[choice, 0, 0, 0]]) {
        const {records: cells, size: [w, h]} = pack.sectors[key];
        for (const cell of cells) {
            const i = cell >>> 10;
            const x = i % w + dx * pack.chunk[0];
            const y = Math.floor(i / w) % h + dy * pack.chunk[1];
            const z = Math.floor(i / (w*h)) + dz * pack.chunk[2];
            records.push(((z * height + y) * width + x) * 1024 + (cell & 1023));
        }
    }
    // Match BattleTileView's z, y, x painter order even across sector seams.
    const classic = [], instances = [], batches = [];
    const floors = Array.from({length: levels}, () => new Map());
    for (const record of Uint32Array.from(records).sort()) {
        const i = record >>> 10, kind = (record >> 8) & 3;
        const [sprite, shape, transparent] = pack.parts[record & 1023];
        const z = Math.floor(i / (width*height));
        const cell = [i % width, Math.floor(i / width) % height, z, sprite * 8 + transparent * 4 + kind];
        classic.push(...cell);
        const texture=pack.meshes[shape].texture;
        if (texture) cell[3]=texture.sprite*8+kind;
        const floor = floors[z];
        if (!floor.has(shape)) floor.set(shape, []);
        floor.get(shape).push(...cell);
    }
    floors.forEach((floor, z) => {
        for (const [shape, cells] of floor) {
            batches.push({z, ...pack.meshes[shape], offset: instances.length * 2, copies: cells.length / 4});
            for (const value of cells) instances.push(value);
        }
    });
    return {size, batches, classic: new Uint16Array(classic), instances: new Uint16Array(instances)};
}
