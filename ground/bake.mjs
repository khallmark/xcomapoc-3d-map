// GND1 is the reduced fallback. GND2 keeps the full render atlas and the
// sprite draw list, including the original pieces of multi-tile vehicles.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {prepare,scene,choices} from './model.js';
import {decode} from './decode.js';

// Filter 2x2 texels into one RGB555 sample. Keep coverage only for
// alpha-tested materials. Omit vehicle source fragments and unused inks.
function surfaces({width,height,pixels},vertices,maps) {
    const used=new Map(), cutout=new Set();
    for (const {instances,batches} of maps) for (const {offset,copies,count,texture} of batches) {
        for (let i=offset/2+3;i<offset/2+copies*4;i+=4) {
            const id=instances[i]>>3;
            used.set(id,texture);
            if (!count || instances[i]&4) cutout.add(id);
        }
    }
    const inks=new Set();
    for (let i=6;i<vertices.length;i+=8) if (vertices[i]<0) inks.add(-vertices[i]);
    const data=new Uint16Array(width*Math.floor(height/2)/2);
    function sample(x,y,alpha) {
        const p=4*(x+y*width), q=p+width*4;
        const sum=c=>pixels[p+c]+pixels[p+4+c]+pixels[q+c]+pixels[q+4+c];
        const rgb=(sum(0)>>5)<<10 | (sum(1)>>5)<<5 | (sum(2)>>5);
        data[y*width/4+x/2]=rgb | (!alpha || sum(3)>=510 ? 32768 : 0);
    }
    // Even a constant UV can interpolate just below a texel boundary.
    for (const ink of inks) for (let y=0;y<8;y+=2) {
        for (let x=0;x<8;x+=2) sample(ink*8+x,y,false);
    }
    for (const [id,texture] of used) {
        const x0=(id%32)*64, y0=8+(id>>5)*80;
        const w=texture ? texture.width+15 : 64, h=texture ? texture.height+14 : 80;
        for (let y=y0;y<y0+h;y+=2) for (let x=x0;x<x0+w;x+=2) sample(x,y,cutout.has(id));
    }
    return data;
}

const [, , out, option]=process.argv;
if (!out || (option && option!=='--full')) throw Error('Usage: node ground/bake.mjs new-directory [--full]');
const full=option==='--full';
mkdirSync(out);
const root=new URL('../build/ground-explorer/',import.meta.url);
const {sets,palette}=JSON.parse(readFileSync(new URL('catalog.json',root)));
for (const {id,title,group,count} of sets) {
    const pack=JSON.parse(gunzipSync(readFileSync(new URL(`${id}.gz`,root))));
    const {vertices,atlas,rotor}=prepare(pack,palette);
    const options=choices(pack), maps=options.map(o=>scene(pack,o.key));
    const colors=full ? atlas.pixels : surfaces(atlas,vertices,maps);
    const views=maps.map(({size,batches},i)=>({
        ...options[i],size,batches:batches.map(({start,count,copies,z,glass,effect})=>{
            const batch=[start,count,copies,z];
            if (glass || effect) batch.push(!!glass);
            if (effect) batch.push(effect);
            return batch;
        })
    }));
    const metadata=Buffer.from(JSON.stringify({set:{id,title,group,count},views,rotor}));
    const header=new Uint32Array([full ? 0x32444e47 : 0x31444e47,vertices.length,full ? colors.length/4 : colors.length,metadata.length]);
    const draws=maps.flatMap(m=>full ? [m.instances,m.classic] : [m.instances]);
    const buffers=[header,vertices,colors,...draws].map(a=>Buffer.from(a.buffer));
    const data=Buffer.concat([...buffers,metadata]);
    const check=decode(data.buffer.slice(data.byteOffset,data.byteOffset+data.length));
    assert.deepEqual(check.rotor,rotor);
    if (full) assert.deepEqual(check.atlas,atlas);
    maps.forEach((map,i)=>{
        assert.deepEqual(check.views[i].instances,map.instances);
        assert.deepEqual(check.views[i].batches.map(b=>b.glass),map.batches.map(b=>!!b.glass));
        assert.deepEqual(check.views[i].batches.map(b=>b.effect),map.batches.map(b=>b.effect));
        if (full) assert.deepEqual(check.views[i].classic,map.classic);
    });
    const file=gzipSync(data);
    writeFileSync(join(out,`ground-${id.slice(0,2)}.bin`),file);
    console.log(id,maps.length,'views',file.length,'bytes');
}
