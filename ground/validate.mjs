// Run after assemble.py. No game data or pre-rendered fixtures live in Git.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {prepare, scene} from './model.js';
import {liftSpans} from './renderer.js';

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

// Rails, panels and plain walls can share a mask. Only matching artwork
// gets the continuous handrail, and changing the model must preserve Sprites.
const wall = {
    shapes: [posts.toString('base64')], sectors: {},
    parts: {264:[0,0,false,'02L8'], 265:[1,0,false,'02L8'], 266:[2,0,false,'01L1'], 267:[3,0,false,'01L6']},
    art: Buffer.alloc(4*49*65, 1).toString('base64'),
};
const {vertices: rails} = prepare(wall,palette);
assert.deepEqual(Object.values(wall.parts).map(([sprite,shape]) => [sprite,shape]), [[0,1],[1,1],[2,2],[3,0]]);
const rail = wall.meshes[1];
let continuous = false;
for (let i = rail.start*8; i < (rail.start+rail.count)*8; i+=48) {
    const ys = Array.from({length:6}, (_,j) => rails[i+8*j+1]);
    if (rails[i+5]===1 && rails[i+2]===10 && Math.min(...ys)===0 && Math.max(...ys)===24) continuous = true;
}
assert(continuous, 'missing full-length handrail');

let sectors = 0, layouts = 0, total = 0, decals = 0, detailed = 0, parts = 0, pads = 0;
for (const {id, count} of sets) {
    const pack = JSON.parse(gunzipSync(readFileSync(new URL(`${id}.gz`, root))));
    const {vertices, atlas, rotor} = prepare(pack, palette);
    assert(vertices.length > 0 && vertices.length % 24 === 0, id);
    const models = pack.meshes.slice(pack.shapes.length);
    assert(models.length > 0, `${id} has no matching scenery`);
    const vehicleParts = { '02POLICE':67, '12SHOPS':32, '23ROBOTS':43, '25FLYER':38 };
    if (id in vehicleParts) assert.equal(models.filter(m=>m.texture).length,vehicleParts[id]);
    if (id==='01SENATE') {
        // Rejoin the four independent meshes. Spokes on tile boundaries
        // must share one lamp, with no missing or double-width seam.
        const lamps=new Set(), corners=new Set(), lip=new Set();
        for (let q=0;q<4;q++) {
            const {start,count}=pack.meshes[pack.parts[128+q][1]];
            for (let i=start*8;i<(start+count)*8;i+=8) {
                const x=vertices[i]-(q&1?24:0), y=vertices[i+1]-(q&2?24:0), z=vertices[i+2];
                const r=Math.hypot(x,y), a=Math.atan2(y,x);
                if (z>1.5) assert.equal(vertices[i+7],-1-q,'discontinuous lift finish');
                if (Math.abs(x)===24 && Math.abs(y)===24 && z>2) corners.add(q);
                if (Math.abs(r-19.5)<1e-5 && Math.abs(z-3.6)<1e-5)
                    lip.add((Math.round(a*24/Math.PI)+48)%48);
                if (r>10 && z>3.65 && vertices[i+6]===-216) {
                    assert(Math.abs(r-17.3)<1e-5);
                    lamps.add((Math.round(a*6/Math.PI)+12)%12);
                }
            }
        }
        assert.equal(corners.size,4,'missing square apron');
        assert.equal(lip.size,48,'rim must meet the entire field');
        assert.equal(lamps.size,12,'missing emitter crown');
        // The blades sweep inside the fixed lens bezels at every angle.
        assert(rotor, 'missing lift fan');
        const blades=new Set();
        for (let i=rotor.start*8;i<(rotor.start+rotor.count)*8;i+=8) {
            const x=vertices[i]-24, y=vertices[i+1]-24;
            const r=Math.hypot(x,y);
            assert(r<17.3-2.2,'fan touches a lens');
            if (r>14 && vertices[i+2]>2.7)
                blades.add((Math.round(Math.atan2(y,x)*6/Math.PI)+12)%12);
        }
        assert.deepEqual(blades,lamps,'fan must align with the lamps at rest');
    }
    for (const [,shape,,tag] of Object.values(pack.parts)) {
        const {start,count,glass}=pack.meshes[shape];
        if (tag==='01F126') {
            // Both the maskless Senate and the solid Space Port variants
            // must sample the entire diamond from above the lift pad.
            assert(glass && count===6);
            const corners=new Set();
            for (let i=start*8;i<(start+count)*8;i+=8) {
                const [x,y,z,,,nz,u,v]=vertices.subarray(i,i+8);
                assert.deepEqual([z,nz,u,v],[20,1,24+x-y,(x+y)/2]);
                corners.add(`${x},${y}`);
            }
            assert.deepEqual(corners,new Set(['0,0','0,24','24,0','24,24']));
        }
        if (['15F228','20F217','10F1'].includes(tag)) {
            const top=[];
            for (let i=start*8;i<(start+count)*8;i+=8) if (vertices[i+5]===1) top.push(vertices[i+7]);
            assert.equal(Math.min(...top),tag==='10F1'?19:9,`${id} ripple diamond`);
        }
    }
    if (id==='06OFFICE') {
        // Marble and bronze shafts repeat. The gilt halves alternate.
        // Compare the outline at each join, ignoring the cap centers.
        function profile(n,h) {
            const {start,count,effect}=pack.meshes[pack.parts[768+n][1]];
            if (n===31 || n===32) assert.equal(effect,'bronze');
            if (n===39 || n===40) assert.equal(effect,'gilt');
            const ring=new Set();
            for (let i=start*8;i<(start+count)*8;i+=8) {
                if (vertices[i+2]===h && Math.abs(vertices[i+5])<1) ring.add(`${vertices[i]},${vertices[i+1]}`);
            }
            return ring;
        }
        for (const [below,above] of [[24,25],[25,25],[31,32],[32,32],[39,40],[40,39]]) {
            const seam=profile(below,20);
            assert(seam.size>=8);
            assert.deepEqual(profile(above,0),seam,`06F${below}/06F${above}: open pillar seam`);
        }
    }
    if (id==='35TUBES') {
        // A painted pixel in the long smoked wall uses the map's 8-bit
        // palette, not the pink entry at the same index in TACTICAL.PAL.
        const [sprite]=pack.parts[256+21];
        const tile=Buffer.from(pack.art,'base64').subarray(sprite*3185,(sprite+1)*3185);
        const i=tile.indexOf(184);
        assert(i>=0);
        const x=(sprite%32)*64+8+i%49, y=(sprite>>5)*80+16+Math.floor(i/49);
        const p=4*(x+y*atlas.width);
        assert.deepEqual([...atlas.pixels.slice(p,p+4)],[77,71,83,255]);
        for (let n=89;n<=96;n++) {
            const pane=pack.meshes[pack.parts[768+n][1]];
            assert(pane.glass && pane.count===6);
            for (let j=pane.start*8;j<(pane.start+6)*8;j+=8) {
                const step=n-89+vertices[j]/24;
                assert.equal(vertices[j+2],5*Math.min(step,8-step));
            }
        }
    }
    if (id==='18HYDRO') {
        // Match the left dome to the long side at both heights.
        for (const [corner,side] of [[163,144],[164,143]]) {
            const edge=(n,x)=>{
                const {start,count,glass}=pack.meshes[pack.parts[768+n][1]];
                assert(glass);
                const points=new Set();
                for (let i=start*8;i<(start+count)*8;i+=8) {
                    if (vertices[i]===x) points.add(`${vertices[i+1]},${vertices[i+2]}`);
                }
                return points;
            };
            const rim=edge(corner,24);
            assert(rim.size>2);
            assert.deepEqual(rim,edge(side,0));
        }
    }
    // A mirrored pose must not turn the crown inside out. The renderer
    // culls downward-facing surfaces when inspecting a floor from above.
    if (id==='23ROBOTS') for (const n of [64,65,66,67]) {
        const {start,count}=pack.meshes[pack.parts[768+n][1]];
        for (let i=start*8;i<(start+count)*8;i+=8) {
            if (vertices[i+2]===20) assert(vertices[i+5]>0, `23F${n}: inverted robot crown`);
        }
    }
    // Sector 11 repeats the rear generator sections. Sector 01 uses
    // middle sections instead. Both must meet the same front rim.
    if (id==='23ROBOTS') {
        function rim(n,y) {
            const {start,count}=pack.meshes[pack.parts[768+n][1]];
            const points=new Set();
            for (let i=start*8;i<(start+count)*8;i+=8) {
                if (vertices[i+1]===y) points.add(`${vertices[i]},${vertices[i+2]}`);
            }
            return points;
        }
        for (const front of [76,79]) {
            const join=rim(front,0);
            assert(join.size>2);
            for (const section of [front+1,front+2]) {
                assert.deepEqual(rim(section,24),join);
                const back=rim(section,0);
                for (const point of join) assert(back.has(point),`23F${section}: open generator seam`);
            }
        }
    }
    // Each two-cell Office bench must meet its other half with the same
    // seat and backrest section. 11+12 stand 4.5 units back to match art.
    if (id==='06OFFICE') for (const [a,b,axis,at] of [[11,12,1,19.5],[13,14,1,24],[15,16,0,24]]) {
        const edge=(n,at)=>{
            const {start,count}=pack.meshes[pack.parts[768+n][1]];
            const points=new Set();
            for (let i=start*8;i<(start+count)*8;i+=8) {
                if (vertices[i+axis]===at) points.add(`${vertices[i+1-axis]},${vertices[i+2]}`);
            }
            return points;
        };
        const join=edge(a,at);
        assert(join.size>2);
        assert.deepEqual(edge(b,at-24),join,`06F${a}: open bench seam`);
    }
    parts += Object.values(pack.parts).filter(([,index]) => index>=pack.shapes.length).length;
    // The Church reuses the Office bench art, so find it by tag.
    const backBench=new Set(Object.values(pack.parts).filter(p=>p[3]==='06F11' || p[3]==='06F12').map(p=>pack.meshes[p[1]].start));
    for (const {start,count,texture,field,effect} of models) {
        const {width,height,sprite}=texture ?? {width:49,height:65};
        assert.equal(count % (texture ? 3 : 6),0);
        if (texture) {
            assert((sprite%32)*64+width+15<=atlas.width);
            assert(8+(sprite>>5)*80+height+15<=atlas.height);
        }
        for (let i=start*8; i<(start+count)*8; i+=8) {
            const [x,y,z,nx,ny,nz,u,v] = vertices.subarray(i,i+8);
            // Wall slots on the positive edges of a landing slope into
            // the preceding cell, ending on the circular rim at z=3.6.
            if (effect==='shaft') {
                assert(z===0 || z===20);
                assert(Math.abs(Math.hypot(x-24,y-24)-24)<1e-5);
                assert((x-24)*nx+(y-24)*ny>0 && nz===0 && u===-251);
            } else if (field && u===-251 && (x<0 || y<0)) {
                assert(z===20 || Math.abs(z-3.6)<1e-5);
                assert(Math.min(x,y)>= (z===20 ? -7.03 : -10.22));
                if (z!==20) assert(Math.min(x,y)<=-4.5);
                assert(Math.max(x,y)>=0 && Math.max(x,y)<=24);
            } else {
                const low=backBench.has(start) ? -4.5 : 0;
                assert(x>=low && x<=24 && y>=low && y<=24 && z>=0 && z<=20, `${id} outside tile: ${x},${y},${z}`);
            }
            if (u<0) {
                assert(!texture && Number.isInteger(u) && u>=-255 && Number.isInteger(v) && v>=-4 && v<=0, `${id} invalid swatch`);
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
        const lifts=map.batches.filter(b=>b.effect==='lift');
        const spans=liftSpans(map);
        const sections=map.batches.filter(b=>b.effect==='shaft').reduce((n,b)=>n+b.copies,0);
        assert.equal(spans.reduce((n,s)=>n+(s.top-s.z-1)*s.copies,0),sections,`${id} ${key} disconnected beam`);
        if (id==='18HYDRO' && key==='01') assert.deepEqual(spans.map(s=>[s.z,s.top]),[[0,10]]);
        if (id==='02POLICE' && key==='13') assert.deepEqual(spans.map(s=>s.top),[2],'beam through roof');
        if (id==='01SENATE' && key==='13') assert(spans.some(s=>s.top===5),'missing wall-only floor');
        if (id==='20WATER' && key==='08') {
            assert.deepEqual(spans.map(s=>s.top),[9],'empty eighth floor interrupted the shaft');
            const [w,h]=map.size;
            const gap=7*w*h+9*w+9;
            const {records}=pack.sectors[key];
            const roof=records.find(r=>(r>>>10)===gap+2*w*h && (r&1023)<256);
            assert(roof);
            const blocked={...pack,sectors:{[key]:{size:map.size,records:[...records,roof-2*w*h*1024]}}};
            assert.deepEqual(liftSpans(scene(blocked,key)).map(s=>s.top),[7],'bridged a solid floor');
        }
        if (id==='27CONSTR' && key==='05') {
            // Two stacked fans share a column, unlike the adjacent full-height shafts.
            const at=[];
            for (const {z,top,offset,copies} of spans) for (let n=0;n<copies;n++) {
                const j=offset/2+n*4;
                if (map.instances[j]===23 && map.instances[j+1]===18) at.push([z,top]);
            }
            assert.deepEqual(at,[[0,2],[2,6]]);
        }
        for (const {copies,offset} of lifts) {
            const floor=new Set(Array.from(pack.sectors[key].records).filter(r=>(r&1023)<256)
                .map(r=>`${r>>>10}:${pack.parts[r&1023][3]}`));
            const [w,h]=map.size;
            for (let j=0;j<copies;j++) {
                const i=offset/2+j*4, [x,y,z]=map.instances.subarray(i,i+3);
                for (const [d,n] of [[0,131],[1,130],[w,129],[w+1,128]])
                    assert(floor.has(`${(z*h+y)*w+x+d}:01G${n}`),`${id} ${key} light without pad`);
                pads++;
            }
        }
        if (id==='06OFFICE' && key==='04') {
            // Four pillars reuse a single pad tile as flooring on two
            // levels. Only the two actual lifts have raised emitters.
            const quarter=pack.meshes[pack.parts[98][1]];
            const pads=map.batches.filter(b=>b.start===quarter.start && b.count===quarter.count);
            assert.deepEqual(pads.map(b=>[b.z,b.copies]),[[0,2]]);
            assert.equal(map.classic.filter((v,i)=>i%4===3 && v===pack.parts[98][0]*8).length,10);
        }
        if (id==='01SENATE' && key==='11') {
            const field=pack.parts[768+126][0]*8+3;
            const atPad=list=>list.filter((_,i)=>i%4===3 && list[i-3]===12 && list[i-2]===12 && !list[i-1]);
            assert(atPad(map.classic).includes(field));
            assert(atPad(map.instances).includes(field|4));
            // The sides must meet both the fan lip and the circular cap.
            const foot=new Set(), mouth=new Set(), cap=new Set();
            for (const {z,field,start,count,offset,copies} of map.batches) {
                if (z || !field) continue;
                for (let n=0;n<copies;n++) {
                    const cell=offset/2+4*n;
                    for (let j=start*8;j<(start+count)*8;j+=8) {
                        const [x,y,h,nx,ny,,ink]=vertices.subarray(j,j+7);
                        const a=(map.instances[cell]-12)*24+x, b=(map.instances[cell+1]-12)*24+y;
                        const r=Math.hypot(a,b);
                        if (ink!==-251) {
                            assert.equal(h,20,'duplicate lower collar over the pad');
                            if (!r) continue;
                        } else assert(a*nx+b*ny>0,'inward facing curtain');
                        assert(Math.abs(r-(h===20 ? 24 : 19.5))<1e-5,'lift cone radius');
                        const ring=ink!==-251 ? cap : h===20 ? mouth : foot;
                        ring.add((Math.round(Math.atan2(b,a)*24/Math.PI)+48)%48);
                    }
                }
            }
            assert.equal(foot.size,48,'open lift perimeter');
            assert.deepEqual(mouth,foot);
            assert.deepEqual(cap,mouth);
            for (const {start,count,effect} of map.batches) if (effect==='shaft') {
                const rings=[new Set(),new Set()];
                for (let i=start*8;i<(start+count)*8;i+=8) {
                    const a=Math.atan2(vertices[i+1]-24,vertices[i]-24);
                    rings[vertices[i+2]/20].add((Math.round(a*24/Math.PI)+48)%48);
                }
                assert.deepEqual(rings,[mouth,mouth]);
            }
        }
        if (id==='25FLYER') {
            // Both disassembled flyers in 10 keep their own local paint
            // except for the two intact nose sections. 03 repeats F200.
            const copies=z=>map.batches.filter(b=>b.texture && b.z===z).reduce((n,b)=>n+b.copies,0);
            if (key==='10') {
                assert.equal(copies(3),16);
                assert.equal(copies(0),5*32);
                const seat=pack.parts[768+211][0]*8+3;
                const seats=list=>list.filter((n,i)=>i%4===3 && n===seat && list[i-1]===3).length;
                assert.equal(seats(map.instances),2);
                assert.equal(seats(map.classic),2);
            }
            if (key==='03') assert.equal(copies(1),32);
        }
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
            if (b.effect==='joined') continue;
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
assert.equal(pads,273);
console.log({tilesets: sets.length, sectors, layouts, total, decals, parts, detailed});
