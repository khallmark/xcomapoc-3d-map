// Run after assemble.py. No game data or pre-rendered fixtures live in Git.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {prepare, scene} from './model.js';

const root = new URL('../build/ground-explorer/', import.meta.url);
const {sets, palette} = JSON.parse(readFileSync(new URL('catalog.json', root)));
assert.equal(sets.length, 48);
assert.equal(palette.length, 768);

// Two separated posts in one mask: the short one's reverse side must not
// project from the tip of the long one when looking into the room.
const posts = Buffer.alloc(24*24*20/8);
posts[0] = 0b00000111;
posts[3*7] = 0b11110000;
const sample = {shapes: [posts.toString('base64')], parts: {}, sectors: {}, art: Buffer.alloc(49*65, 1).toString('base64')};
const {vertices: faces} = prepare(sample, palette);
const backs = [];
for (let i = 0; i < faces.length; i += 48) {
    if (faces[i+3] === -1) backs.push([faces[i+1], faces[i+6], faces[i+7]]);
}
assert.deepEqual(backs, [[0, 27, 41.5], [7, 25, 47.5]]);

// A rail and a plain wall can share the same mask. Only matching artwork
// gets the continuous handrail, and changing the model must preserve Sprites.
const wall = {
    shapes: [posts.toString('base64')], sectors: {},
    parts: {264:[0,0,false,'02L8'], 265:[1,0,false,'02L8'], 266:[2,0,false,'01L1']},
    art: Buffer.alloc(3*49*65, 1).toString('base64'),
};
const {vertices: rails} = prepare(wall,palette);
assert.deepEqual(Object.values(wall.parts).map(([sprite,shape]) => [sprite,shape]), [[0,1],[1,1],[2,0]]);
const rail = wall.meshes[1];
let continuous = false;
for (let i = rail.start*8; i < rails.length; i+=48) {
    const ys = Array.from({length:6}, (_,j) => rails[i+8*j+1]);
    if (rails[i+5]===1 && rails[i+2]===10 && Math.min(...ys)===0 && Math.max(...ys)===24) continuous = true;
}
assert(continuous, 'missing full-length handrail');

let sectors = 0, layouts = 0, total = 0, decals = 0, detailed = 0, parts = 0;
for (const {id, count} of sets) {
    const pack = JSON.parse(gunzipSync(readFileSync(new URL(`${id}.gz`, root))));
    const {vertices, atlas} = prepare(pack, palette);
    assert(vertices.length > 0 && vertices.length % 24 === 0, id);
    const models = pack.meshes.slice(pack.shapes.length);
    assert(models.length > 0, `${id} has no matching scenery`);
    const vehicleParts = { '02POLICE':67, '12SHOPS':32, '23ROBOTS':43, '25FLYER':38 };
    if (id in vehicleParts) assert.equal(models.filter(m=>m.texture).length,vehicleParts[id]);
    parts += Object.values(pack.parts).filter(([,index]) => index>=pack.shapes.length).length;
    for (const {start,count,texture} of models) {
        const {width,height,sprite}=texture ?? {width:49,height:65};
        assert.equal(count % (texture ? 3 : 6),0);
        if (texture) {
            assert((sprite%32)*64+width+15<=atlas.width);
            assert(8+(sprite>>5)*80+height+15<=atlas.height);
        }
        for (let i=start*8; i<(start+count)*8; i+=8) {
            const [x,y,z,nx,ny,nz,u,v] = vertices.subarray(i,i+8);
            assert(x>=0 && x<=24 && y>=0 && y<=24 && z>=0 && z<=20, `${id} outside tile: ${x},${y},${z}`);
            if (u<0) {
                assert(!texture && Number.isInteger(u) && u>=-255 && v===0, `${id} invalid swatch`);
                const pixel=(-8*u+4)*4;
                assert.deepEqual([...atlas.pixels.slice(pixel,pixel+4)],[...palette.slice(-3*u,-3*u+3),255]);
            } else assert(u<=width-1 && v>=0 && v<=height-1, `${id} outside sprite`);
            assert(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-5, `${id} bad normal`);
        }
    }
    assert.equal(atlas.pixels.length, atlas.width * atlas.height * 4);
    const keys = Object.keys(pack.sectors).filter(k => !k.startsWith('cap'));
    assert.equal(keys.length, count, id);
    if (id === '05RESCUE') assert(!keys.includes('04') && keys.includes('05'));
    if (id === '37BASE') assert.equal(pack.layouts.length, 16);
    for (const key of keys) {
        const map = scene(pack, key);
        assert(map.batches.some(b => b.count > 0), `${id} ${key} has no geometry`);
        assert.equal(map.instances.length, pack.sectors[key].records.length * 4);
        if (id==='02POLICE' && key==='07') {
            // Two interceptors: 34 body and four roof parts each. The
            // roof must not be painted onto the lower floor in cutaways.
            const cars=map.batches.filter(b=>b.texture);
            assert.equal(new Set(cars.map(b=>b.texture.sprite)).size,2);
            for (const [z,expected] of [[1,68],[2,8]]) {
                const layer=cars.filter(b=>b.z===z);
                assert.equal(layer.reduce((sum,b)=>sum+b.copies,0),expected);
                const exterior=layer[0].texture.sprite*8+3;
                assert.equal(map.instances.filter((n,i)=>i%4===3 && n===exterior).length,expected);
                assert(!map.classic.some((n,i)=>i%4===3 && n===exterior));
            }
        }
        total += map.instances.length / 4;
        for (const b of map.batches) {
            if (!b.count) decals += b.copies;
            else if (b.start>=models[0].start) detailed += b.copies;
        }
        sectors++;
    }
    for (const [i, plan] of pack.layouts.entries()) {
        const map = scene(pack, `plan${i}`);
        const [w,h,d] = map.size, covered = new Uint8Array(w*h*d);
        let expected = 0;
        for (const [key, dx, dy, dz] of plan) {
            const sector = pack.sectors[key];
            expected += sector.records.length;
            const [a,b,c] = sector.size;
            const x0 = dx * pack.chunk[0], y0 = dy * pack.chunk[1], z0 = dz * pack.chunk[2];
            assert(x0+a <= w && y0+b <= h && z0+c <= d, `${id} ${key} out of bounds`);
            for (let z = z0; z < z0+c; z++) for (let y = y0; y < y0+b; y++) {
                for (let x = x0; x < x0+a; x++) covered[(z*h+y)*w+x]++;
            }
        }
        assert(covered.every(n => n === 1), `${id} plan ${i} contains gaps or overlaps`);
        assert.equal(map.classic.length, expected * 4);
        assert.equal(map.batches.reduce((n,b) => n+b.copies, 0), expected);
        layouts++;
    }
}
assert.equal(sectors, 446);
assert.equal(layouts, 63);
console.log({tilesets: sets.length, sectors, layouts, total, decals, parts, detailed});
