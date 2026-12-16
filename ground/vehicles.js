import {face} from './scenery.js';

// Vertical reflections for surfaces missing from the tactical projection.
// Keep these in TACTICAL.PAL and away from the source pixels in the atlas.
const finishes = {
    chrome: [106,30,223,16,99,106,30,222,1,227,24],
    white: [30,24,222,227,16,1],
    blue: [205,204,248,202,202,201,202],
    red: [87,88,165,163,216,216,217],
    gold: [76,160,247,138,245,245,212],
    green: [77,85,13,151,12,150,12],
    glass: [136,208,81,205,81,81,242,81],
    rubber: [136,208,242,208],
    ruby: [87,165,253,216,215,113,216],
    cobalt: [204,202,111,10,8,6,10],
    enamel: [77,85,85,85,85,155,12,150],
};

function panel(out, points, inside, coat, bottom, top, reverse) {
    const data=[];
    face(data,points,inside,reverse);
    if (!data.length) return;
    const quad=[0,8,16,40].map(i=>data.slice(i,i+8));
    for (const v of quad) {
        if (coat) {
            const h=Math.min(1,Math.max(0,(v[2]-bottom)/(top-bottom)));
            v[6]=16*Object.keys(finishes).indexOf(coat)+8;
            v[7]=out.strip+8.5+24*h;
        } else {
            v[6]+=out.shiftU;
            v[7]+=out.shiftV;
        }
    }
    out.quads.push(quad);
}

// Sections along the longitudinal axis: distance from tail, half width,
// keel height, deck height. Widths are in the same units as the LOF masks.
function body(out, swap, sections, offset=0, round=false, finish) {
    const point = (x,y,z) => swap ? [48+y,x,z] : [x,48+y,z];
    const ring = ([x,r,b,t]) => {
        const h=t-b;
        const half = round ? [[0,t],[.38,t-.06*h],[.71,t-.23*h],[.93,t-.55*h],[1,b]]
                           : [[0,t],[.8,t],[.96,t-.13*h],[1,t-.34*h],[.98,b+.24*h],[.8,b]];
        const profile=half.concat(half.slice(1).reverse().map(([y,z])=>[-y,z]));
        return profile.map(([y,z])=>point(x,offset+r*y,z));
    };
    const rings=sections.map(ring);
    const bottom=Math.min(...sections.map(s=>s[2])), top=Math.max(...sections.map(s=>s[3]));
    for (let i=0; i<rings.length; i++) {
        const [x,,b,t]=sections[i], center=point(x,offset,(b+t)/2), row=rings[i];
        for (let j=0; j<row.length; j++) {
            const k=(j+1)%row.length;
            const edge=Math.min(j,row.length-1-j);
            const coat=typeof finish==='function' ? finish(x,edge) : finish;
            if (i===0 || i===rings.length-1) {
                const inside=point(x+(i ? -1 : 1),offset,(b+t)/2);
                panel(out,[center,row[j],row[k],center],inside,coat,bottom,top);
            }
            if (!i) continue;
            const prev=rings[i-1], quad=[prev[j],prev[k],row[k],row[j]];
            const reverse=quad.map(([a,b,z])=>swap ? [96-a,b,z] : [a,96-b,z]);
            panel(out,quad,center,coat,bottom,top,reverse);
        }
    }
}

// The city sprites show paired red lights. Recess each lens inside a
// chromed bezel, with the tail at the low end of the longitudinal axis.
function lamp(out, swap, x,y,z,r) {
    const ring=(dx,radius)=>Array.from({length:12},(_,i)=>{
        const u=48+y+r*radius*Math.cos(i*Math.PI/6), v=z+.61*r*radius*Math.sin(i*Math.PI/6);
        return swap ? [u,x+dx,v] : [x+dx,u,v];
    });
    const center=ring(3,0)[0];
    let prev=ring(4,1);
    for (const [dx,size,coat] of [[1,1,'chrome'],[0,.86,'chrome'],[0,.7,'rubber'],[.3,.64,'ruby'],[-.4,0,'ruby']]) {
        const next=ring(dx,size);
        for (let j=0;j<12;j++) {
            const k=(j+1)%12;
            panel(out,[prev[j],prev[k],next[k],next[j]],center,coat,z-.61*r,z+.61*r);
        }
        prev=next;
    }
}

function beacons(out,x,z) {
    body(out,false,[[x-3,12,z-1,z+.6],[x+3,12,z-1,z+.6]],0,false,'chrome');
    for (const sign of [-1,1]) {
        body(out,false,[[x-2,1.6,z,z+1.7],[x,3,z,z+2.6],[x+2,1.6,z,z+1.7]],sign*9,true,sign>0?'ruby':'cobalt');
    }
}

function interceptor(out) {
    body(out,false,[[12,24,5,13],[31,27,3,15],[70,30,3,17],[118,30,3,17],[174,28,3,15],[192,24,3,13],[199,18,4,11],[207,8,5,10],[209,2,6,9]],0,false,
         (x,edge)=>x<=31 ? (edge===0?'white':'blue') : undefined);
    body(out,false,[[65,9,16,18],[72,20,16,20],[77,22,16,26],[86,23,16,28],[97,23,16,28],[111,21,16,26],[120,18,16,20],[129,8,16,19],[131,2,16,17]],0,true,'glass');
    beacons(out,86,28);
    body(out,false,[[8,16,4,7],[14,26,3,7],[27,27,4,6]],0,false,'chrome');
    body(out,false,[[10,18,7,12],[14,19,6,12]],0,false,'rubber');
    for (const z of [8,10,12]) body(out,false,[[9,17,z,z+.5],[12,18,z,z+.5]],0,false,'chrome');
    for (const sign of [-1,1]) {
        body(out,false,[[10,1,11,20],[31,2,10,19],[47,3,11,17],[61,2,12,14]],sign*25,false,'blue');
        body(out,false,[[6,3,4,5],[32,10,4,6],[56,10,5,8],[117,6,5,7],[149,2,4,5]],sign*31,false,'blue');
        body(out,false,[[9,5,6,13],[33,7,5,14],[42,9,4,15],[73,9,4,14],[100,5,5,12],[117,1,6,8]],sign*28,false,
             x=>x<=33?'blue':undefined);
        body(out,false,[[9,5.4,8,10],[33,7.3,8,11],[53,9.5,9,11],[80,9,9,10]],sign*28,false,'white');
        lamp(out,false,6,sign*28,9.5,5.3);
    }
    body(out,false,[[119,2,14,17],[178,4,12,17],[196,4,9,15],[201,2,9,13]]);
}

function patrol(out) {
    // The near fenders extend into a fourth row, unlike the narrow far side.
    body(out,false,[[5,25,4,15],[48,26,3,14],[60,28,2,15],[98,28,2,15],[144,26,2,14],[155,26,3,13],[160,15,4,12],[164,5,4,11]],2,false,
         (x,edge)=>x<=48 ? (edge===0?'white':'blue') : undefined);
    body(out,false,[[36,17,14,16],[48,22,14,20],[56,23,14,26],[59,23,14,27],[69,23,14,27],[71,23,14,27],[81,23,14,27],[84,23,14,26],[96,20,14,20],[101,13,14,15]],0,true,
         (x,edge)=>x===59 || x===71 || x===84 || (x>56 && x<=81 && edge<2) ? 'white':'glass');
    beacons(out,69,27);
    body(out,false,[[1,22,3,6],[6,26,2,6],[17,26,3,5]],2,false,'chrome');
    body(out,false,[[3,19,6,13],[6,20,6,14]],2,false,'white');
    body(out,false,[[2,6,6,10],[4,6,6,10]],2,false,'rubber');
    body(out,false,[[1.8,5,6.5,9.4],[3,5,6.5,9.4]],2,false,'chrome');
    for (const sign of [-1,1]) {
        body(out,false,[[4,2,5,19],[21,2,4,17],[50,2,5,13]],sign*24+2,false,'blue');
        for (const z of [8,12]) lamp(out,false,1,sign*22+2,z,3.3);
        body(out,false,[[113,2,4,9],[148,3,3,12],[157,3,4,12]],sign*23+2);
    }
}

function coupe(out) {
    body(out,false,[[5,31,4,10],[39,34,3,11],[78,35,3,12],[130,34,3,13],[169,32,4,11],[180,18,5,10],[187,5,6,9]],0,false,x=>x<=39?'red':undefined);
    body(out,false,[[48,9,10,12],[56,17,10,17],[73,21,10,20],[93,21,10,20],[107,18,10,17],[115,10,11,13]],0,true,'glass');
    body(out,false,[[2,24,3,6],[6,32,3,6],[16,34,3,5]],0,false,'chrome');
    for (let x=8;x<=18;x+=3) body(out,false,[[x,19,9,10.8],[x+2,19,9,10.8]],0,false,'rubber');
    for (const sign of [-1,1]) {
        body(out,false,[[3,1,8,20],[23,3,8,17],[66,4,8,13],[135,5,7,14],[166,4,7,13],[172,2,7,11]],sign*30,false,x=>x<=66?'red':undefined);
        body(out,false,[[1,11,3,4],[42,8,3,6],[117,3,3,6]],sign*36,false,'white');
        lamp(out,false,2,sign*28,8,4.5);
        body(out,false,[[1,1,14,15],[21,2,12,13],[45,2,10,11]],sign*30,false,'chrome');
    }
}

function flyer(out) {
    body(out,true,[[4,24,4,12],[14,32,2,15],[54,31,2,17],[110,31,2,18],[151,33,2,18],[173,31,2,16],[184,30,3,13],[189,24,4,9],[192,11,4,8]],0,false,x=>x<=54?'gold':undefined);
    body(out,true,[[48,6,16,19],[53,16,16,23],[66,21,16,27],[90,22,16,28],[109,21,16,27],[117,18,16,24],[120,14,16,20],[125,10,16,18]],0,true,'glass');
    body(out,true,[[66,3,25,28],[71,5,25,30],[89,5,26,30],[94,3,26,28]],0,false,'gold');
    body(out,true,[[1,20,3,6],[6,28,3,6],[17,32,3,5]],0,false,'chrome');
    body(out,true,[[3,21,6,9],[7,23,6,9]],0,false,'rubber');
    for (const sign of [-1,1]) {
        body(out,true,[[4,2,6,12],[11,4,6,20],[36,4,6,19],[78,2,6,15]],sign*28,false,'gold');
        body(out,true,[[4,5,4,10],[12,7,3,12],[40,7,3,11],[75,4,3,7]],sign*32,false,'gold');
        lamp(out,true,1,sign*32,7.5,5);
        lamp(out,true,2,sign*16,7.5,3);
    }
    body(out,true,[[151,2,12,18],[172,6,10,19],[182,7,7,17],[188,5,7,14]]);
    // The last two rows travel on a separate belt. Close off the back of
    // that nose just inside the cut, hidden on a finished flyer.
    body(out,true,[[144.5,32.5,2.2,17.8],[146,32.5,2.2,17.8]],0,false,'rubber');
    for (const s of [-1,1]) {
        body(out,true,[[144.3,11,4,16],[145,11,4,16]],s*14,false,'chrome');
        for (let z=5;z<=14;z+=2) body(out,true,[[144.1,10,z,z+1],[145,10,z,z+1]],s*14,false,'rubber');
    }
}

// The Autotrans reuses flat floor, roof and side panels. Keep the cargo
// section uniform so both wheelbases can repeat them in any order.
function autotrans(out) {
    body(out,true,[[6,32,3,16],[24,36,3,16],[120,36,3,16],[144,34,3,16],[174,32,3,15],[185,30,5,13],[190,10,5,11]],0,false,
         x=>x<=120?'green':undefined);
    // The cargo wall ends behind the seat. A separate thin visor overhangs
    // the open cockpit rather than closing the cab with a solid end cap.
    body(out,true,[[27,33,12,28],[32,34,12,32],[120,34,12,32],[128,32,12,31]],0,false,
         (x,edge)=>edge>1?'enamel':'green');
    body(out,true,[[124,31,29,32],[134,29,29,31.5],[144,21,27,28]],0,false,'green');
    body(out,true,[[127,24,15,27],[131,23,15,26]],0,false,'rubber');
    // The van over the service pit lacks 23F1/2. Its cab should be open
    // exactly where the windscreen clips into those two upper tiles.
    body(out,true,[[144,23,20,28],[149,22,20,26],[155,18,20,23],[159,12,20,20.1]],0,true,'glass');
    body(out,true,[[144,23,15,20],[154,21,15,20],[161,16,15,19],[166,6,15,16]],0,true);
    body(out,true,[[3,31,3,6],[11,36,2,6]],0,false,'chrome');
    body(out,true,[[26,25,16,27],[28,26,16,28]],0,false,'rubber');
    body(out,true,[[25,24,17,26],[27,24,17,26]],0,false,'green');
    body(out,true,[[24,1,16,27],[26,1,16,27]],0,false,'chrome');
    for (const s of [-1,1]) {
        body(out,true,[[2,1,18,19.5],[13,3,4,19],[24,4,3,19],[120,4,3,19],
             [132,4,4,18],[140,4,5,16],[146,3,7,13],[149,2,9,11]],s*37,false,x=>x<=13?'chrome':'enamel');
        body(out,true,[[2,1,19,20],[24,1,18.6,19.6],[120,1,18.6,19.6],
             [132,1,17.6,18.6],[140,1,15.6,16.6],[146,1,12.6,13.6],[149,1,10,11]],s*37,false,'chrome');
        body(out,true,[[123,5,13,31],[132,5,15,31],[139,4,15,28],[145,3,15,22],[150,2,14,16]],s*27,false,'green');
        lamp(out,true,4,s*33,9,4);
    }
}

// Feature indices in SMP order, including the separate upper canopy tiles.
const cars = [
    ['02F', interceptor, [
        [[175,171,167,163,159,155,151,147],[174,170,166,162,158,154,150,146,143],
         [173,169,165,161,157,153,149,145,142],[172,168,164,160,156,152,148,144]],
        [[],[,,,139,137],[,,,138,136]]]],
    ['02F', patrol, [
        [[,,198,194,190,186],[204,201,197,193,189,185,182],[203,200,196,192,188,184,181],[202,199,195,191,187,183,180]],
        [[],[,,179,177],[,,178,176]]]],
    ['12F', coupe, [[[215,211,207,203,199,195,191,187],[214,210,206,202,198,194,190,186],
                    [213,209,205,201,197,193,189,185],[212,208,204,200,196,192,188,184]]]],
    ['23F', autotrans, [
        [[43,42,42,41],[40,33,33,39],[38,33,33,37],[34,33,33,35],[34,33,33,32],[31,30,29,28],[27,26,25,24],[23,22,21,20]],
        [[],[19,18,17,16],[15,12,12,14],[13,12,12,11],[10,9,8,7],[6,5,4,3],[,2,1]]]],
    ['25F', flyer, [
        [[220,219,218,217],[216,215,214,213],[212,211,210,209],[208,207,206,205],
         [204,203,202,201],[200,199,198,197],[196,195,194,193],[192,191,190,189]],
        [[],[],[,188,187],[,186,185],[,184,183]]]],
];

// Clip the painted surface back into its source tiles. Partial cars on the
// production line stay partial and the floor controls still cut off the roof.
function clip(poly, axis, limit, sign) {
    const result=[];
    let a=poly.at(-1);
    for (const b of poly) {
        const u=(a[axis]-limit)*sign, v=(b[axis]-limit)*sign;
        if (u*v<0) result.push(a.map((x,i)=>i===axis ? limit : x+(b[i]-x)*u/(u-v)));
        if (v>=0) result.push(b);
        a=b;
    }
    return result;
}

function tile(quads, origin) {
    const out=[];
    for (const quad of quads) {
        let poly=quad;
        for (let axis=0; axis<3 && poly.length; axis++) {
            poly=clip(poly,axis,origin[axis],1);
            poly=clip(poly,axis,origin[axis]+(axis===2 ? 20 : 24),-1);
        }
        for (let j=2; j<poly.length; j++) {
            for (const [x,y,z,nx,ny,nz,u,v] of [poly[0],poly[j-1],poly[j]]) {
                out.push(x-origin[0],y-origin[1],z-origin[2],nx,ny,nz,u,v);
            }
        }
    }
    return out;
}

export function vehicles(parts, art) {
    const sprites=new Map(Object.values(parts).map(([id,,,tag])=>[tag,id]));
    const images=[], models=new Map();
    // Wide images occupy consecutive 64px slots on the first free atlas row.
    let sprite=Math.ceil(art.length/(49*65*32))*32;
    for (const [prefix,build,layers] of cars) {
        const tags=layers.flat(2).map(n=>prefix+n);
        if (!tags.every(tag=>sprites.has(tag))) continue;
        const rows=layers[0].length, cols=Math.max(...layers[0].map(row=>row.length));
        const width=24*(rows+cols)+1, strip=12*(rows+cols)+40*layers.length+1, height=strip+41;
        const image=new Uint8Array(width*height);
        for (const [i,ramp] of Object.values(finishes).entries()) {
            for (let y=0;y<41;y++) {
                const start=(strip+y)*width+i*16;
                const t=Math.max(0,Math.min(1,(y-8)/24));
                image.fill(ramp[Math.round(t*(ramp.length-1))],start,start+16);
            }
        }
        const quads=[];
        const shiftU=24*(rows-1), shiftV=40*(layers.length-1);
        build({quads,shiftU,shiftV,strip});
        // Composite in painter order. Save the lower floor before painting
        // the canopy so a cutaway shows the original cockpit underneath.
        for (const [z,layer] of layers.entries()) {
            layer.forEach((row,y)=>row.forEach((n,x)=>{
                const tag=prefix+n, start=sprites.get(tag)*49*65;
                const u=shiftU+24*(x-y), v=shiftV+12*(x+y)-40*z;
                for (let j=0; j<65; j++) for (let i=0; i<49; i++) {
                    const color=art[start+j*49+i];
                    if (color) image[(v+j)*width+u+i]=color;
                }
                if (models.has(tag)) return;
                const vertices=tile(quads,[24*x,24*y,20*z]);
                models.set(tag,{vertices,sprite,width,height});
            }));
            // Palette 112 forms a checkerboard shadow around the silhouette.
            // The 3D pass casts a real shadow. Leave the Sprites view intact.
            for (let i=0; i<image.length; i++) {
                if (image[i]===112 && (!image[i-1] || !image[i+1] || !image[i-width] || !image[i+width])) image[i]=0;
            }
            images.push({image:image.slice(),width,height,sprite});
            sprite+=Math.ceil((width+15)/64);
        }
    }
    // Alternate left-side panel used in the short Autotrans.
    if (models.has('23F34')) models.set('23F36',models.get('23F34'));
    return {images,models};
}
