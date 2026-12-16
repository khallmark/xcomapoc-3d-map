// Like the city viewer's building modules, these are local models painted
// from the original isometric view. Coordinates are in tactical mask units.
export function vertex(out, [x,y,z], normal, [a,b,c]) {
    out.push(x,y,z, ...normal, 24+a-b, 40+(a+b)/2-2*c);
}

const sub = (a,b) => a.map((x,i) => x-b[i]);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// A surface between two four-corner sections. Use the opposite section for
// paint on hidden faces, never the opposite side of an entire furniture tile.
export function face(out, points, inside, reverse = points) {
    const [a,b,c,d] = points;
    const [x,y,z] = sub(c,a), [u,v,w] = sub(d,b);
    const n = [y*w-z*v, z*u-x*w, x*v-y*u];
    const length = Math.hypot(n[0], n[1], n[2]/1.633);
    if (!length) return;
    const sign = dot(n,sub(a,inside)) < 0 ? -1 : 1;
    const normal = n.map((k,i) => k*sign / length / (i===2 ? 1.633 : 1));
    const paint = dot(normal,[1,1,.8165]) < 0 ? reverse : points;
    for (const i of [0,1,2,0,2,3]) vertex(out, points[i], normal, paint[i]);
}

// A negative U selects a palette swatch instead of projecting a neighbor's
// sprite onto a small detail (e.g. a chair leg or baluster).
function tint(out, start, ink) {
    for (let i=start; i<out.length; i+=8) {
        out[i+6]=-ink;
        out[i+7]=0;
    }
}

function block(out, transform, x,y,z, X,Y,Z, ink) {
    const start=out.length;
    const pts = [];
    for (const h of [z,Z]) for (const j of [y,Y]) for (const i of [x,X]) pts.push(transform([i,j,h]));
    const center = transform([(x+X)/2,(y+Y)/2,(z+Z)/2]);
    for (const [axis, side] of [[1,[0,2,6,4]], [2,[0,1,5,4]], [4,[0,1,3,2]]]) {
        const a = side.map(i => pts[i]), b = side.map(i => pts[i ^ axis]);
        face(out,a,center,b);
        face(out,b,center,a);
    }
    if (ink) tint(out,start,ink);
}

// Sweep a [height,radius] profile. Reflect distant points across the sprite
// plane through the spindle so a whole ring shares one continuous texture.
// A shape maps each angle to a unit ring point for non-circular sections.
function turn(out, profile, cx=12, cy=12, sides=20, ink, shape=a=>[Math.cos(a),Math.sin(a)]) {
    const start=out.length;
    const point = ([z,r],a) => {
        const [c,s]=shape(a);
        return [cx+r*c,cy+r*s,z];
    };
    for (let i=1; i<profile.length; i++) {
        const [lo,hi] = [profile[i-1],profile[i]];
        for (let j=0; j<sides; j++) {
            const a = j*2*Math.PI/sides, b = (j+1)*2*Math.PI/sides;
            const strip = [point(lo,a),point(lo,b),point(hi,b),point(hi,a)];
            const opposite = strip.map(([x,y,z]) => [cx+cy-y,cx+cy-x,z]);
            const z = lo[0]===hi[0] ? hi[0]+Math.sign(hi[1]-lo[1]) : (lo[0]+hi[0])/2;
            const inside = lo[0]>hi[0] ? point([z,lo[1]+1],(a+b)/2) : [cx,cy,z];
            face(out,strip,inside,opposite);
        }
    }
    if (ink) tint(out,start,ink);
}

// The Office sprite has two narrow teeth on either side of the top
// edge. Continue the same eight flutes above the 16-unit stone base.
function officeColumn(out,base) {
    const bottom=base?16:0;
    if (base) {
        block(out,p=>p,0,0,0,24,24,14.3);
        block(out,p=>p,.4,.4,14.3,23.6,23.6,14.7,238);
        block(out,p=>p,0,0,14.7,24,24,16);
        turn(out,[[16,10.6],[16.25,11.1],[16.55,11.1],[16.8,10.6],
                  [17.05,10.6],[17.2,10.8],[17.45,10.6],[17.6,6]],12,12,64);
    }
    // Round the crest and ease the concave channel between the ribs.
    const radii=[6.65,6.7,6.85,7.15,7.7,9.6,10.15,10.36,10.42];
    const point=(i,z)=>{
        const a=i*Math.PI/64, r=radii[8-Math.abs(i%16-8)];
        return [12+r*Math.cos(a),12+r*Math.sin(a),z];
    };
    const top=[12,12,20], inside=[12,12,bottom];
    for (let i=0;i<128;i++) {
        const a=point(i,20), b=point(i+1,20);
        const strip=[a,b,point(i+1,bottom),point(i,bottom)];
        face(out,strip,inside,strip.map(([x,y,z])=>[24-y,24-x,z]));
        face(out,[top,a,b,top],inside);
    }
}

// Hydro-Farm corridors bulge over two floors. Use the same profile for
// straight panes, quarter domes and the concave joins at intersections.
function greenhouse(out,n) {
    const corner=n>=155, inner=n>=155 && n<=162;
    const upper=corner ? (n%2===1)===inner : [143,148,149,154].includes(n);
    const pair=Math.floor((n-155)/2);
    const point=(i,j)=>{
        const a=i*Math.PI/16;
        const r=i===8 ? 0 : 22*Math.cos(a), h=20*Math.sin(a), z=upper?h:20-h;
        if (!corner) {
            if (n<=144) return [24*j,r,z];
            if (n<=148) return [24*j,24-r,z];
            if (n<=150) return [r,24*j,z];
            return [24-r,24*j,z];
        }
        const radius=inner?24-r:r;
        const x=j===8 ? 0 : radius*Math.cos(j*Math.PI/16);
        const y=radius*Math.sin(j*Math.PI/16);
        return [[0,2,5,7].includes(pair)?x:24-x,[0,1,4,5].includes(pair)?y:24-y,z];
    };
    for (let j=0;j<(corner?8:1);j++) {
        for (let i=0;i<8;i++) {
            face(out,[point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j)],[12,12,10]);
        }
        if (inner) {
            const p=[pair%2?0:24,pair<2?24:0,upper?20:0];
            face(out,[p,point(8,j),point(8,j+1),p],[12,12,10]);
        }
    }
}

// The Office's other pillars: a marble shaft on a gilt cushion (06F24, 06F25
// above) and a turned gilt column whose halves alternate up a stack (06F39,
// 06F40). Profiles follow the sprite outlines. The artwork sits up to three
// rows high in its tile, so each part takes paint from its own rows, while
// stacked tiles meet on equal rings: one octagonal shaft, radius 7 from 39
// to 40 and 9.5 from 40 to the next 39.
function officePillar(out,n) {
    const paint=(dv,...args)=>{
        const start=out.length;
        turn(out,...args);
        for (let i=start+7;i<out.length;i+=8) out[i]+=dv;
    };
    // Corners, not faces, point along the sprite plane so every face gets paint.
    if (n===24 || n===25) {
        const bottom=n===24 ? 7 : 0;
        if (n===24) {
            const cushion=a=>[Math.cos(a),Math.sin(a)].map(t=>Math.sign(t)*Math.abs(t)**.25);
            paint(-3,[[0,0],[0,8.6],[.4,9.6],[1,10],[2.2,10],[2.6,9.4],[3,9.8],[3.4,10],[4,9.8],[4.5,8.8],[4.5,0]],
                11.5,12.5,32,0,cushion);
            turn(out,[[4.5,0],[4.5,7.2],[6.2,7.2],[7,6.3],[7,0]],11.5,12.5,24);
        }
        paint(bottom ? 0 : -3,[[bottom,0],[bottom,5.66],[20,5.66],[20,0]],11.5,12.5,8);
    } else if (n===39) {
        paint(-1,[[0,0],[0,9.5],[.5,11.4],[1.2,12],[2.4,12],[2.9,10.3],[3.4,10],[5.8,10],[6.5,9.3],[7.2,10],
            [9.6,10],[10.8,8.2],[11.8,7.2],[13.2,7],[13.8,5.2],[18.4,5],[18.9,7],[20,7],[20,0]],12,12,32);
    } else {
        paint(-1,[[0,0],[0,7],[1.3,7],[1.9,5.2],[6.6,5.1],[7.6,6.6],[9.2,8],[10.4,9.2],[11.2,9.9],[13.9,9.9],
            [14.3,9.3],[14.7,9.9],[17.6,9.9],[18.2,11.4],[18.6,12],[19.5,12],[20,9.5],[20,0]],12,12,32);
    }
}

// Seven tiles per quadrant around the People Tubes atrium. The gold
// cladding and smoked panes alternate even within a single ring.
function atrium(out,index,glass) {
    const edges=[[24,24,0,21.5],[24,21.5,0,14],[24,14,0,0],[24,24,0,0],
                 [24,24,10,0],[10,24,2.5,0],[2.5,24,0,0]];
    const [x,y,X,Y]=edges[index%7];
    const orient=([t,d,z])=>{
        // Taper toward the inside corner so even the diagonal panels
        // keep both faces within the tile and their center between them.
        let a=24+(x+(X-x)*t-24)*(1-d), b=(y+(Y-y)*t)*(1-d);
        for (let i=0;i<Math.floor(index/7);i++) [a,b]=[24-b,a];
        return [a,b,z];
    };
    if (glass) face(out,[[0,0,0],[1,0,0],[1,0,20],[0,0,20]].map(orient),[12,12,10]);
    else block(out,orient,0,0,0,1,.08,20);
}

// The square shaft spans four cells. The lamps in the undithered Senate
// composite fit a circle of radius 17.3, with one lamp every 30 degrees.
function liftPad(out,n) {
    const orient=([x,y,z])=>[n&1?24-x:x,n&2?24-y:y,z];
    block(out,orient,0,0,0,24,24,1.5,242);
    const start=out.length;
    // Revolve a cross-section, clipping the lamps on the axes to half
    // circles. Each step is [radius, height, ink of the preceding strip].
    function sweep(profile,point,lo,hi) {
        for (let i=1;i<profile.length;i++) {
            const [r,z]=profile[i-1], [R,Z,ink]=profile[i];
            const first=out.length;
            for (let j=lo;j<hi;j++) {
                const inside=r===R ? orient([0,0,1]) : point(r,z-1,j);
                face(out,[point(r,z,j),point(R,Z,j),point(R,Z,j+1),point(r,z,j+1)],inside);
            }
            tint(out,first,ink);
        }
    }
    // The white lip follows the field's 48 edges. The skirt flares
    // out to the square tile corners rather than ending in a cylinder.
    const rim=(r,z,i)=>{
        const a=i*Math.PI/24, x=i===12?0:Math.cos(a), y=Math.sin(a);
        if (r<0) return orient([i<=6?-r:-r*(x/y),i>=6?-r:-r*(y/x),z]);
        return orient([r*x,r*y,z]);
    };
    sweep([[0,5.5],[1.9,5.05,216],[3.2,4.15,216],[3.85,2.7,216],
           [4.35,2.55,16],[4.55,1.65,239],[19.2,1.65,244],
           [19.5,3.6,232],[19.95,3.92,1],[20.85,3.92,16],[21.2,3.6,232],
           [21.42,3.34,239],[21.7,3.38,231],[-23.55,2.3,233],[-24,2.05,237],[-24,1.5,241]],rim,0,12);
    for (let j=0;j<4;j++) {
        const a=j*Math.PI/6;
        const c=j===3?0:Math.cos(a), s=Math.sin(a);
        const spoke=(r,w,z)=>orient([r*c-w*s,r*s+w*c,z]);
        // A raised spine and chamfered edges catch the light separately.
        for (const sign of [-1,1]) {
            if ((j===0 && sign<0) || (j===3 && sign>0)) continue;
            const section=[[0,2.72],[.76,2.6,16],[1.09,2.32,234],[1.12,1.63,239]];
            for (let i=1;i<section.length;i++) {
                const [w,z]=section[i-1], [W,Z,ink]=section[i];
                const first=out.length;
                face(out,[spoke(3.5,sign*w,z),spoke(16,sign*w,z),spoke(16,sign*W,Z),spoke(3.5,sign*W,Z)],spoke(9,0,1.6));
                tint(out,first,ink);
            }
        }
        const lamp=(r,z,i)=>spoke(17.3+r*Math.cos(i*Math.PI/6),Math.abs(i)===6?0:r*Math.sin(i*Math.PI/6),z);
        sweep([[0,3.84],[1.06,3.61,216],[1.72,3.1,216],[1.97,2.27,216],
               [2.14,2.2,16],[2.2,1.65,239]],lamp,j===0?0:-6,j===3?0:6);
    }
    // In a swatch the unused V holds the quadrant, so the shader can
    // measure from one centre even when the pad straddles a sector seam.
    for (let i=start+7;i<out.length;i+=8) out[i]=-1-(n&3);
}

// The Senate shaft panels alternate every floor. The square sockets
// on the second strip start half a pitch higher than on the first.
function shaftPanel(out,tag) {
    const left=tag[2]==='L';
    const orient=([u,v,z])=>left?[v,u,z]:[u,v,z];
    block(out,orient,0,0,0,24,3,20);
    block(out,orient,7,.7,.01,19,3.3,19.99,left?70:229);
    const heights=tag.endsWith('1')?[2.8,8.5,14.2,19.9]:[0,5.7,11.4,17.1];
    for (const z of heights) {
        const ring=(depth,width)=>[-1,1,1,-1].map((s,i)=>orient([
            13+s*width,depth,Math.max(0,Math.min(20,z+(i<2?-1:1)*width/1.633))
        ]));
        const outside=ring(3.3,3.7), lip=ring(4,3.05), inset=ring(4,1.7), hole=ring(3.36,1.25);
        const inside=orient([13,1,z]);
        for (const [a,b,ink] of [[outside,lip,left?52:237],[lip,inset,left?241:232],[inset,hole,242]]) {
            const start=out.length;
            for (let i=0;i<4;i++) {
                const j=(i+1)%4;
                face(out,[a[i],a[j],b[j],b[i]],inside);
            }
            tint(out,start,ink);
        }
        const first=out.length;
        face(out,hole,inside);
        tint(out,first,244);
    }
}

// The sparse green diamond is the top of the lift, not a vertical
// billboard. Some frames also include a quarter of the lower collar.
export function liftField(out,tag,round=false) {
    // A landing's near wall sprites include paint from the horizontal
    // rim. Keep the rim on the pad and give the field a matching far side.
    function curtain(left,near,first) {
        const start=out.length;
        // The near walls are stored on the next cell's edge. A fan has
        // a circular mouth; the same artwork spans square open shafts.
        const orient=(x,y,z)=>left?[x,y,z]:[y,x,z];
        const center=orient(near?-24:24,first?24:0,10);
        const point=(j,top)=>{
            const a=j*Math.PI/24;
            const r=top ? 24 : 19.5;
            const square=top && !round;
            const x=square ? 0 : 24-r*Math.cos(a);
            const y=square ? (j===6 ? 24 : 24*Math.tan(a)) : r*Math.sin(a);
            return orient(near?-x:x,first?24-y:y,top?20:3.6);
        };
        for (let i=0;i<6;i++) {
            face(out,[point(i,false),point(i+1,false),point(i+1,true),point(i,true)],center);
        }
        tint(out,start,251);
    }
    const first=['01L52','01R37','02L98','04L65','05L72','12L97'].includes(tag);
    if (first || ['01L54','01R36','02L100','12L99'].includes(tag)) {
        curtain(tag[2]==='L',true,first);
        return true;
    }
    if (round) {
        // Use the fan's quadrant, since some sets repeat one cap sprite.
        const q=['01G128','01G129','01G130','01G131'].indexOf(tag);
        if (q<0) return false;
        const orient=(x,y)=>[q&1?24-x:x,q&2?24-y:y,20];
        const point=i=>{
            const a=i*Math.PI/24;
            return orient(24*Math.cos(a),24*Math.sin(a));
        };
        for (let i=0;i<12;i+=2)
            face(out,[orient(0,0),point(i),point(i+1),point(i+2)],[12,12,0]);
        if (q&1) curtain(true,false,q===3);
        if (q&2) curtain(false,false,q===3);
        return true;
    }
    // Several sets give the same dotted side curtain a solid mask.
    if (['01L53','01L55','01R38','01R39','02L99','12L98',
         '15L16','20L54','22L53','23L61','26L69','33L46','37R92'].includes(tag)) {
        const orient=([y,z])=>tag[2]==='L'?[0,y,z]:[y,0,z];
        face(out,[[0,0],[24,0],[24,20],[0,20]].map(orient),[12,12,10]);
        return true;
    }
    const index=['01F126','01F127','01F128','01F129'].indexOf(tag);
    if (index<0) return false;
    face(out,[[0,0,20],[24,0,20],[24,24,20],[0,24,20]],[12,12,0]);
    if (index) {
        if (index!==3) curtain(true,false,index===1);
        if (index!==2) curtain(false,false,index===1);
    }
    return true;
}

// One 2×2 section per floor, anchored at the north-west cell. Use the
// same 48 edges as the cone and leave the ends open between levels.
export function liftTube(out) {
    const start=out.length;
    const point=(i,z)=>{
        const a=(i%48)*Math.PI/24;
        return [24+24*Math.cos(a),24+24*Math.sin(a),z];
    };
    for (let i=0;i<48;i++)
        face(out,[point(i,0),point(i+1,0),point(i+1,20),point(i,20)],[24,24,10]);
    tint(out,start,251);
}

// The same sprites also surround an open shaft without a floor pad.
export function liftCollar(out,tag) {
    const point=(i,r,z)=>{
        const a=i*Math.PI/24, x=Math.cos(a), y=Math.sin(a);
        const u=r?r*x:24*(x/Math.max(x,y)),v=r?r*y:24*(y/Math.max(x,y));
        return [tag==='01F129'?u:24-u,tag==='01F128'?v:24-v,z];
    };
    for (let i=0;i<12;i++) {
        for (const [r,z,R,Z] of [[19,0,19.5,4],[19.5,4,22,4],[22,4,0,2.05]]) {
            face(out,[point(i,r,z),point(i+1,r,z),point(i+1,R,Z),point(i,R,Z)],point(i,22,1));
        }
    }
}

export function glazing(out,tag) {
    const n=Number(tag.slice(3));
    if (['18G98','18G121','18G123'].includes(tag)) {
        face(out,[[0,0,0],[24,0,0],[24,24,0],[0,24,0]],[12,12,-1]);
    } else if (tag.startsWith('18F') && n>=143 && n<=170 && ![145,146,151,152].includes(n)) {
        greenhouse(out,n);
    } else if (tag==='35L21' || tag==='35R21') {
        const orient=([x,y,z])=>tag==='35L21'?[x,y,z]:[y,x,z];
        face(out,[[0,0,0],[0,24,0],[0,24,20],[0,0,20]].map(orient),[12,12,10]);
    } else if (tag.startsWith('35F') && n>=89 && n<=96) {
        const z=5*(n<=92?n-89:97-n), end=z+(n<=92?5:-5);
        face(out,[[0,0,z],[24,0,end],[24,24,end],[0,24,z]],[12,12,-1]);
    } else if (tag.startsWith('35F') && n>=108 && n<=135) atrium(out,n-108,true);
    else return false;
    return true;
}

// Four orientations of the Astrodome's two-seat tiers, fitted to all 20
// sprites at once. The tall backrest of the top row crosses the ceiling
// and continues as a separate feature one floor above the platform. Two
// orientations sit slightly off the cell centre in the art.
function seating(out,n) {
    // 219 is the out-of-sequence platform under backrest 226.
    const dir=n<217?0:n<223 && n!==219?1:n<227?2:3;
    const step=[0,5,10,15,-5, 0,5,15,10,15,-5, 0,5,10,-5, 0,5,10,15,-5][n-212];
    const orient=([x,y,z])=>[[y,x,z],[x,24-y,z],[24-y,x,z],[x,y,z]][dir];
    // The platform sides take the sprite's paint. A thin swatch slab
    // covers the top, which the chairs hide in the art.
    if (step>0) {
        block(out,orient,0,0,0,24,24,step-.7);
        block(out,orient,0,0,step-.7,24,24,step+.1,72);
    }
    const [ox,oy]=[[0,0],[-1,-2.5],[-1,-1.25],[0,0]][dir];
    const shift=p=>{
        const [x,y,z]=orient(p);
        return [x+ox,y+oy,z];
    };
    // Keep each part of a chair between the floor and ceiling of this cell.
    const bar=(x,y,z,X,Y,Z,ink)=>{
        if (Z>0 && z<20) block(out,shift,x,y,Math.max(0,z),X,Y,Math.min(20,Z),ink);
    };
    const seat=step+5.6;
    for (const x of [5.75,18.25]) {
        if (step>=0) {
            for (const dx of [-4,4]) for (const dy of [5.5,15.5]) {
                bar(x+dx-.48,dy,step,x+dx+.48,dy+1,seat-.7,221);
            }
            bar(x-4.4,4.5,seat-.7,x+4.4,16.5,seat);
        }
        bar(x-4.4,6,seat+1.35,x+4.4,7.1,seat+6.25);
    }
}

// Pairs of canvas sun chairs running around the edges of the park, fitted
// to each sprite: [offset x, y, first rail, chair width, rail gap, back and
// foot ends, seat height, back top, recline, seat start behind the back].
const loungers = {
    32:[1,0,1.5,8.8,1.33,2,17,3.93,12.53,0.3,6],
    34:[0,1,1.63,8.8,1.4,5,21.13,4.43,10.65,0.45,4],
    36:[2.5,0,1.5,9.18,1.33,5,19.5,5.18,12.4,0.45,4.5],
    46:[0,-1,1.5,9.8,1.1,3.75,19.13,3.3,10.78,0.25,4.5],
};

function lounger(out,n) {
    const [ox,oy,a,w,g,y0,y1,seat,top,recline,start]=loungers[n];
    const orient=([x,y,z])=>{
        const [u,v]=n===34?[x,y]:n===46?[x,24-y]:n===36?[y,x]:[24-y,x];
        return [u+ox,v+oy,z];
    };
    const rails=[a,a+w+g,a+2*w+2*g];
    for (const x of rails) {
        block(out,orient,x-g,y0,0,x,y0+1.5,top);
        block(out,orient,x-g,y1-1.5,0,x,y1,seat);
        block(out,orient,x-g,y0,seat-1,x,y1,seat+.4);
    }
    for (const x of rails.slice(0,2)) {
        block(out,orient,x,y0+start,seat-1,x+w,y1,seat);
        block(out,([u,y,z])=>orient([u,y+recline*(top-z),z]),x,y0,seat,x+w,y0+1.3,top);
    }
}

// Tubular cantilever chairs. Each entry is fitted to its sprite outline:
// [x, y, turn, half width, half depth, seat height, back height, back
// lean, front and rear base overhang, arm height (0 for none), floor ring].
// The local front is -y and the backrest stands at +y.
const chairs = {
    '01F170':[9,8,0,6,7,5.75,4.75,0.05,0.13,0.38,3.13,1],
    '01F171':[10.5,9,105,6,5.63,6.13,4,-0.03,-0.25,3,0,1],
    '01F172':[8.5,11,-155,4.75,6.5,5.63,5.5,0.45,-0.5,3,4,1],
    '01F173':[12,12,140,6.38,5.88,6.75,6,0.1,-0.5,0.75,3.63,0],
    '01F174':[10.25,9,100,6.63,5.38,6.63,4,0.22,-0.5,3,0,1],
    '01F175':[10.5,12,-150,6.25,6.75,6.75,5.25,0.28,-0.5,-1,3.88,0],
    '01F176':[12,12,140,6.38,5.88,7,6,0.02,-0.5,0.75,4.13,0],
    '01F177':[9,8.75,2.5,6.13,6.25,6.75,4.25,0.12,1.5,0.63,2.63,1],
    '02F47':[13,14,180,6.88,4.25,5.75,7,0.2,0.5,2.75,2,0],
    '02F48':[11,12,315,6.75,6,5.25,9.75,0.05,1,1.5,5.25,0],
    '02F49':[17,13.5,95,6.5,6,7,5,0,-0.12,-1,0,0],
    '02F54':[13,11,15,6.38,6,8.5,4.5,0.3,0.25,-1,3.13,1],
    '02F55':[8,11,-152.5,4.88,6.63,6.25,5,0.45,-0.5,2.75,0,1],
    '02F66':[12,10,140,6.5,5.88,7.5,6,0.02,-0.5,-0.87,3.88,0],
    '02F67':[8,8,0,6,6.5,6.63,4.75,0.15,1.5,0.25,0,1],
};

function chair(out, [cx,cy,angle,w,d,seat,back,lean,front,rear,arm,ring]) {
    const a=angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a), t=.9;
    const rotate=([x,y,z])=>[cx+c*x-s*y,cy+s*x+c*y,z];
    const bar=(...bounds)=>block(out,rotate,...bounds);
    bar(-w,-d,seat-1.3, w,d,seat);
    block(out,([x,y,z])=>rotate([x,y+(z-seat)*lean,z]),-w,d-1.4,seat+1, w,d,seat+back);
    if (ring) for (const y of [-d-front,d+rear-t]) bar(-w-t,y,0, w+t,y+t,t);
    for (const x of [-w-t,w]) {
        bar(x,-d-front,0, x+t,d+rear,t);
        bar(x,-d-front,0, x+t,-d-front+t,seat-1);
        bar(x,-d-front,seat-1.3-t, x+t,-d+1,seat-1.3);
        if (arm) {
            bar(x,-d+1,seat+arm-t, x+t,d,seat+arm);
            bar(x,-d+1,seat, x+t,-d+1+t,seat+arm);
        }
    }
}

// The two Police electric chairs are mirrored, fitted to each sprite: a
// machinery base, pipe frame and arms, the back at low x, and an overhead
// lamp on an arm. [x0,x1,y0,y1, pipe, base, seat, arms, back top, lamp y,
// lamp height, lamp x].
const electricChairs = {
    102:[5,18,7,18,1.9,2.63,8.13,11.63,14.5,12,19.63,9],
    103:[5,19,8,19,1.9,2.38,7.63,11.13,13.75,13,18.88,9],
};

function platformChair(out, n) {
    const [x0,x1,y0,y1,t,base,seat,arm,top,ly,lz,lx]=electricChairs[n];
    const orient=([x,y,z])=>n===103 ? [y,x,z] : [x,y,z];
    const frame=(...bounds)=>block(out,orient,...bounds);
    frame(x0-1,y0-1,0, x1+1,y1+1,base);
    for (const x of [x0,x1-t]) for (const y of [y0,y1-t]) frame(x,y,base, x+t,y+t,seat);
    frame(x0,y0,seat-1.2, x1,y1,seat);
    for (const y of [y0,y1-t]) {
        frame(x0,y,seat, x0+t,y+t,top);
        frame(x0,y,arm-t, x1,y+t,arm);
        frame(x1-t,y,seat, x1,y+t,arm);
    }
    frame(x0,y0,top-t, x0+t,y1,top);
    frame(x0,ly-t/2,top, x0+t,ly+t/2,lz);
    frame(x0,ly-t/2,lz-t, lx,ly+t/2,lz);
    const [cx,cy]=orient([lx,ly,0]);
    turn(out,[[lz-2.5,0],[lz-2.5,2.5],[lz-.5,1.5],[lz-.5,0]],cx,cy,12);
}

// One-cell pews with solid end panels, fitted to each sprite outline:
// [swap axes, mirror, ends from x0 to x1, end thickness, seat front and
// back, seat height, backrest thickness, top, armrest height]. Locally the
// bench runs along x with the backrest at high y.
const benches = {
    '02F13':[0,1,0,20.5,0.88,2.25,15.25,5.38,4,10.25,6.5],
    '02F14':[0,0,0,21.25,0.88,10,22.25,7.13,2.5,12,6],
    '02F15':[1,0,0,21.5,0.88,9.25,21.25,7,2,12,5.75],
    '02F16':[1,1,0,20,0.88,4.25,16.75,5.25,4,10.25,6.75],
    '35F142':[0,1,0,21,0.88,0.75,14.75,3,4,10.5,6.5],
    '35F143':[0,0,0,21,0.88,9.5,23,3.63,3.25,12,5],
    '35F144':[1,0,0,21,0.88,9,23,4.88,3.25,12,5.25],
    '35F145':[1,1,0,19.25,0.88,0.75,16.75,3,4,10.25,7.5],
};

function bench(out, [swap,flip,x0,x1,t,front,back,seat,thick,top,arm]) {
    const orient=([x,y,z])=>{
        if (flip) y=24-y;
        return swap ? [y,x,z] : [x,y,z];
    };
    const plank=(...bounds)=>block(out,orient,...bounds);
    plank(x0+t,front,seat-1.2, x1-t,back,seat);
    plank(x0+t,back-thick,seat, x1-t,back,top);
    for (const x of [x0,x1-t]) {
        plank(x,front-.5,0, x+t,back,arm);
        plank(x,back-thick-.5,arm, x+t,back,top+.5);
    }
}

// Extrude a convex [d,z] outline along the length of the bench.
function prism(out, transform, outline, a0, a1, ink) {
    const start=out.length;
    const m=outline.length, mid=(a0+a1)/2;
    const c=outline.reduce(([u,v],[d,z])=>[u+d/m,v+z/m],[0,0]);
    const at=([d,z],a)=>transform([d,a,z]);
    const inside=at(c,mid);
    for (let i=0;i<m;i++) {
        const p=outline[i], q=outline[(i+1)%m];
        face(out,[at(p,a0),at(q,a0),at(q,a1),at(p,a1)],inside);
        for (const a of [a0,a1]) face(out,[at(c,a),at(p,a),at(q,a),at(c,a)],inside);
    }
    tint(out,start,ink);
}

// The Office benches are two cells long: 11+12 face -x and show their
// backs, 13+14 face +x and 15+16 face +y. Seat and backrest run to the
// shared edge so each pair joins; only the outer end of a cell has a cast
// frame. Local d is depth from the backrest, a runs along the bench. The
// values are [orientation, frame end, outer face of the frame].
const officeBenches = {
    11:['A',-1,1.25], 12:['A',1,24], 13:['B',-1,0], 14:['B',1,22.75], 15:['C',-1,0], 16:['C',1,23],
};
const benchFrame = [
    [[4.25,0],[7.75,0],[8.75,4],[5.25,4]],
    [[4.75,4],[21,4],[21,6.25],[16.75,6.9],[11.75,7.6],[4.75,7.6]],
    [[5.75,7.6],[9.25,7.6],[9.25,12],[5.75,12]],
    [[4.05,12],[9.55,12],[9.55,13.8],[8.35,14.6],[5.25,14.6],[4.05,13.6]],
    [[16,4],[20.5,4],[21,1.5],[20,0],[17,0]],
];

function officeBench(out, n) {
    const [kind,end,outer]=officeBenches[n];
    // 11+12 are drawn 4.5 pixels high, so they stand 4.5 units back along
    // both axes and their outer frame and seat front reach the next cells.
    const transform=kind==='A' ? ([d,a,z])=>[19.5-d,a-4.5,z] : kind==='B' ? ([d,a,z])=>[d,a,z] : ([d,a,z])=>[a,d,z];
    const frame=end>0 ? [outer-1.5,outer] : [outer,outer+1.5];
    const span=end>0 ? [0,frame[0]+1] : [frame[1]-1,24];
    // The frame overlaps the dithered ground shadow in the source art.
    // Paint both ends with its light greys, which shade as marble rather
    // than taking the blue highlight of the default finish.
    for (const [i,outline] of benchFrame.entries()) prism(out,transform,outline,...frame,[234,233,233,232,234][i]);
    const piece=(d0,z0,d1,z1,ink)=>block(out,transform,d0,span[0],z0,d1,span[1],z1,ink);
    // From behind (11+12) the sprite shows the black board, not the seat
    // or the cushion. Each pair paints its hidden side with the other's inks.
    const back=kind==='A', seat=out.length;
    piece(6.5,4.5,20,5.5);
    piece(5.25,11.3,8.75,13.3);
    const tan=out.length;
    piece(20,4.5,20.75,5.5,171);
    piece(5.25,8.5,6,11.3,!back && 112);
    piece(6,8.5,8.75,11.3,back && 183);
    // Both halves draw a dark, slanted seat end near the seam, which the
    // other half's sprite covers. Sample slightly inside the edge instead.
    const axis=kind==='C' ? 0 : 1, seam=transform([0,end<0 ? 24 : 0,0])[axis];
    const [x0,y0]=transform([0,0,0]), [x1,y1]=transform([0,end*3.5,0]);
    for (let i=seat;i<out.length;i+=8) if (out[i+axis]===seam && out[i+6]>=0) {
        out[i+6]+=x1-x0-y1+y0;
        out[i+7]+=(x1-x0+y1-y0)/2;
    }
    // Swatches get procedural wood grain. Behind 11+12, sample one texel
    // of the visible top rail instead so the seat and rail stay flat tan.
    if (back) for (let i=seat;i<tan;i+=8) {
        out[i+6]=25.5;
        out[i+7]=35.5;
    }
}

function desk(out, tag) {
    const table = tag==='01F191' || tag==='02F81';
    const z = table ? 11 : 13;
    const swap = ['02F61','02F62','02F63','02F65'].includes(tag);
    const flip = ['02F61','02F64','01F235','01F236'].includes(tag);
    const orient = ([x,y,z]) => {
        if (flip) x=24-x;
        return swap ? [y,x,z] : [x,y,z];
    };
    const piece = (...bounds) => block(out,orient,...bounds);
    const inset = table ? 0 : 2;
    piece(0,inset,z-1.5, 24,24-inset,z);
    if (['01F235','01F236','02F59','02F60','02F63','02F65'].includes(tag)) {
        piece(3,5,1, 18,19,z-1.5);
        for (const h of [2,6]) piece(18,5,h, 19,19,h+3.7);
        return;
    }
    for (const x of (tag==='01F191' ? [2,20] : [20])) {
        for (const y of [2,20]) piece(x,y,0, x+2,y+2,z-1.5);
        if (!table) piece(x,4,2, x+1,20,3);
    }
}

// Heights of the handrail at the ends of each wall. Some sloped rails
// cross a floor boundary and have separate parts above and below the cut.
const rails = {
    '02L8':[10,10], '02L9':[10,0], '02L10':[0,10], '02L11':[20,30],
    '02L12':[10,20], '02L13':[20,10], '02L14':[30,20],
    '02R7':[10,10], '02R8':[0,10], '02R9':[10,0], '02R10':[30,20],
    '02R11':[20,10], '02R12':[20,30], '02R13':[10,20],
};

function railing(out, left, [a,b]) {
    const along = ([x,y,z]) => left ? [y,x,z] : [x,y,z];
    const height = x => a+(b-a)*x/24;
    for (let x=left ? 5 : 1; x<24; x+=6) {
        const h = height(x);
        block(out,along,x-.7,.3,Math.max(0,h-10), x+.7,1.7,Math.min(20,h));
    }
    for (const drop of [0,4.5]) {
        const start = Math.max(0, Math.min(24, (drop-a)*24/(b-a || 1)));
        const end = Math.max(0, Math.min(24, (20+drop-a)*24/(b-a || 1)));
        if (start===end) continue;
        const slope = ([x,y,z]) => along([x,y,Math.max(0,height(x)-drop+z)]);
        block(out,slope,Math.min(start,end),.1,-(drop ? .6 : 1), Math.max(start,end),1.9,0);
    }
}

// Foundation trusses repeat thousands of times under a building. The
// diagonal in the school mask alone produces 1,500 stair-stepped quads.
function truss(out, lattice) {
    const straight = p => p, across = ([x,y,z]) => [y,x,z];
    const posts = lattice ? [1,6.5,12,17.5,23] : [1,23];
    for (const x of posts) for (const y of posts) {
        block(out,straight,x-1,y-1,0, x+1,y+1,20);
    }
    for (const z of (lattice ? [0,5,10,15] : [0,6,12,18])) {
        for (const orient of [straight,across]) {
            for (const y of (lattice ? [1,12,23] : [1,23])) {
                block(out,orient,0,y-1,z, 24,y+1,z+2);
            }
        }
        if (lattice) continue;
        for (const sign of [-1,1]) {
            const diagonal = ([x,y,h]) => [x,12+sign*(x-12)+y,h];
            block(out,diagonal,1,-.8,z, 23,.8,z+1.3);
        }
    }
}

// A grand staircase runs up each side of the Police Station. The sprites
// seen from behind show the stone backing, never the treads above it.
function grandStairs(out,n) {
    const dir=n<30 ? Math.floor((n-18)/3) : n>=218 ? 3 : Math.floor((n-30)/2);
    const orient=([x,y,z])=>[[y,24-x,z],[24-x,y,z],[y,x,z],[x,y,z]][dir];
    const upper=[20,23,25,28,31,33,34,218].includes(n);
    const cap=[19,22,24,27].includes(n);
    const base=cap ? -10 : upper ? 10 : 0;
    if (!cap) for (let i=0;i<5;i++) {
        const h=base+2*i+2, x=i*4.8;
        block(out,orient,x,0,0,x+4.8,24,h-.4,133);
        block(out,orient,x+.6,0,h-.4,x+4.8,24,h,181);
        block(out,orient,x,0,h-.45,x+.6,24,h,91);
    }
    if (n>=30) return;
    // Keep the handrail continuous across both the horizontal seam and
    // the level cut. The two halves use the same incline in local space.
    const slope=([x,y,z])=>{
        const h=base+x*10/24+z;
        const clipped=Math.max(0,Math.min(20,h));
        return orient([x+(clipped-h)*2.4,y,clipped]);
    };
    block(out,slope,0,10.5,8,24,13.5,9,230);
    block(out,slope,0,11.2,4.3,24,12.8,5.1,222);
    for (const x of [3,15]) {
        const [a,b]=orient([x,12,0]);
        const z=base+x*10/24;
        const start=Math.max(0,base+2*Math.ceil(x/4.8)), end=Math.min(20,z+9);
        if (end>start) turn(out,[[start,0],[start,1.6],[start+.6,1.6],[start+1,1],[end,1],[end,0]],a,b,8,227);
        if (z+9>=0 && z+10.8<=20) turn(out,[[z+9,0],[z+9,1.4],[z+9.8,1.9],[z+10.6,1.2],[z+10.8,0]],a,b,10,1);
    }
}

// Each flight spans two adjacent parts. Direction is the uphill axis.
const flights = {
    'y-': ['02F116','05F164','19F178','22F84','25F177','50F151','37F40','01F102'],
    'y+': ['02F118','19F176','06F151','25F175','37F42','01F106'],
    'x-': ['02F122','05F166','06F149','19F180','37F46','01F105'],
    'x+': ['02F120','05F168','19F182','22F88','37F44','01F108'],
};
const lowerFlights = {
    'y-': ['02F117','05F165','10F154','18F138','19F179','22F85','25F178','37F39','01F100'],
    'y+': ['02F119','05F163','19F177','06F152','25F176','37F41','01F107'],
    'x-': ['02F123','05F167','06F150','19F181','37F45','01F103'],
    'x+': ['02F121','05F169','10F158','19F183','22F89','37F43','01F109'],
};

function stairs(out, direction, upper, solid) {
    const base = upper ? 10 : 0;
    const orient = ([x,y,z]) => {
        if (direction[1]==='-') x=24-x;
        return direction[0]==='x' ? [x,y,z] : [y,x,z];
    };
    const count = solid ? 5 : 6;
    for (let i=0; i<count; i++) {
        const h = base+(i+1)*10/count;
        block(out,orient,i*24/count,0,solid ? 0 : h-.85, (i+1)*24/count,24,h);
    }
    if (!solid) {
        const incline = ([x,y,z]) => orient([x,y,Math.min(20,Math.max(0,base+x*10/24+z))]);
        for (const y of [0,22.8]) block(out,incline,0,y,-1, 24,y+1.2,.9);
    }
}

// Alien vaults use quarter ellipses. Corner tiles have a hollow underside,
// whereas straight runs have solid end walls and a flat floor.
function vault(out, n, profile) {
    const corner = n<21;
    const orient = ([x,y,z]) => {
        if ([17,20,35].includes(n)) x=24-x;
        if ([19,20,34].includes(n)) y=24-y;
        return [x,y,z];
    };
    const point = (i,j,inner) => {
        const a=i*Math.PI/16, b=j*Math.PI/16;
        if (corner) {
            const [z,r] = profile ? profile[i] : [20*Math.sin(a),21*Math.cos(a)];
            if (inner) return orient([r*.76*Math.cos(b),r*.76*Math.sin(b),z*.8]);
            return orient([r*Math.cos(b),r*Math.sin(b),z]);
        }
        const z = 20*Math.sin(a);
        const run = inner ? 0 : 6+18*Math.cos(a);
        return orient(n<=34 ? [24*j,run,z] : [run,24*j,z]);
    };
    const width = corner ? 8 : 1;
    for (let i=0; i<8; i++) for (let j=0; j<width; j++) {
        const ring = inner => [point(i,j,inner),point(i,j+1,inner),point(i+1,j+1,inner),point(i+1,j,inner)];
        const a=ring(false), b=ring(true);
        face(out,a,b[0]);
        face(out,b,a[0],a);
        if (!j) face(out,[a[0],a[3],b[3],b[0]],a[1]);
        if (j===width-1) face(out,[a[1],a[2],b[2],b[1]],a[0]);
        if (!i) face(out,[a[0],a[1],b[1],b[0]],a[2]);
        if (i===7 && !corner) face(out,[a[3],a[2],b[2],b[3]],a[0]);
    }
}

// Three tiles span a freight bay. Join the arcs at x=±12 and give the
// end panels a solid cross-section, leaving a hollow shell in between.
function freightRoof(out,col,end,striped) {
    const point=(i,y,inner)=>{
        const radius=34-2*inner, edge=Math.asin(12/radius);
        const angles=[-Math.PI/2,-edge,edge,Math.PI/2];
        const t=angles[col+1]+(angles[col+2]-angles[col+1])*i/8;
        const x=12-24*col+radius*Math.sin(t);
        return [Math.min(24,Math.max(0,x)),end<0?24-y:y,(19-2*inner)*Math.cos(t)];
    };
    for (let i=0;i<8;i++) {
        const shell=inner=>[point(i,0,inner),point(i,24,inner),point(i+1,24,inner),point(i+1,0,inner)];
        const outer=shell(0), inner=shell(1);
        const start=out.length;
        face(out,outer,inner[0]);
        if (col<0) tint(out,start,striped ? (i%2?138:71) : 232);
        face(out,inner,outer[0],outer);
        if (end) {
            const [left,right]=[outer[1],outer[2]];
            const floor=p=>[p[0],p[1],0];
            const panel=out.length;
            face(out,[floor(left),left,right,floor(right)],outer[0]);
            face(out,[floor(inner[1]),inner[1],inner[2],floor(inner[2])],[left[0],left[1]+end,left[2]]);
            tint(out,panel,230);
        }
    }
}

// The two rows of recovery-site hull blocks descend in two-unit steps.
// Keep the footprint square so adjacent blocks meet under the rounded lip.
function hull(out, n) {
    const height = 20-2*((n-1)%10), bevel = Math.min(3,height*.6);
    const center = [12,12,height/2];
    const ring = (z,d) => [[d,d,z],[24-d,d,z],[24-d,24-d,z],[d,24-d,z]];
    const rings = [ring(0,0),ring(height-bevel,0),ring(height-bevel*.28,bevel*.28),ring(height,bevel)];
    face(out,rings[0],center,rings[3]);
    face(out,rings[3],center);
    for (let i=1; i<rings.length; i++) {
        const [a,b] = [rings[i-1],rings[i]];
        for (let j=0; j<4; j++) {
            const k=(j+1)%4;
            face(out,[a[j],a[k],b[k],b[j]],center,[a[k^2],a[j^2],b[j^2],b[k^2]]);
        }
    }
}

function pod(out, n) {
    // The largest pod and its branching stem occupy consecutive floors.
    const [height,r] = [[20,11],[20,10],[20,6.5],[20,6.5],[17,5.5],[17,5],[12,3.5],[10,3],[8,2.5]][n-204];
    const base = n===204 ? 0 : n===205 ? height : height*.43;
    const h = height-base;
    if (n!==205) turn(out,[[base,0],[base+.07*h,.63*r],[base+.25*h,.94*r],[base+.5*h,r],
                            [base+.76*h,.84*r],[base+.93*h,.5*r],[height,0]]);
    const fork = n===204 ? 6 : n===205 ? height : height*.65;
    if (n!==204) turn(out,[[0,0],[1,r*.47],[fork*.27,r*.6],[fork*.52,0]],12,12,10);
    for (const x of [-1,1]) for (const y of [-1,1]) {
        const stem = ([u,v,z]) => {
            const offset = r*(n===204 ? .64 : .2+.44*z/fork);
            return [12+x*offset+u,12+y*offset+v,z];
        };
        const w=r*.18;
        block(out,stem,-w,-w,0, w,w,fork);
    }
}

// Pipe ends meet at the center of the tile face. All bends start from a
// quarter circle in plan or a quarter ellipse between a riser and a run.
function pipe(out, n) {
    if (n===90 || n===91) {
        turn(out,[[0,0],[0,2],[7,2],[7,0]],12,12,8);
        n-=10;
    }
    if (n===87) {
        turn(out,[[0,0],[0,11],[8,11],[9,9],[12,7],[20,7],[20,6],[3,6],[3,0]]);
        return;
    }
    const ring = (t,r,a) => {
        const u=r*Math.cos(a), v=r*Math.sin(a);
        const c=Math.cos(t*Math.PI/2), s=Math.sin(t*Math.PI/2);
        if (n<80) {
            const x=(12+u)*c, y=(12+u)*s;
            return [n===76 || n===79 ? 24-x : x, n<78 ? 24-y : y, 10+v];
        }
        if (n===80) return [12+u,24*t,10+v];
        if (n===81) return [24*t,12+u,10+v];
        if (n===86) return [12+u,12+v,20*t];
        const y=(12+v)*c, z=(10+v)*s;
        return [12+u,n<84 ? 24-y : y,n===82 || n===85 ? 20-z : z];
    };
    const steps = n===80 || n===81 || n===86 ? 1 : 8;
    for (let i=0; i<steps; i++) for (let j=0; j<16; j++) {
        const a=j*Math.PI/8, b=(j+1)*Math.PI/8;
        const skin = r => [ring(i/steps,r,a),ring(i/steps,r,b),ring((i+1)/steps,r,b),ring((i+1)/steps,r,a)];
        const outer=skin(7), inner=skin(6);
        face(out,outer,inner[0],skin(-7));
        face(out,inner,outer[0],outer);
        if (!i) face(out,[outer[0],outer[1],inner[1],inner[0]],outer[2]);
        if (i===steps-1) face(out,[outer[2],outer[3],inner[3],inner[2]],outer[0]);
    }
}

// Each generator is four quarters around a horizontal shaft. Its middle
// section repeats, and some maps place just the upper half on the floor.
function generator(out,n) {
    const upper=n<=6, right=(n-1)%6<3, row=(n-1)%3;
    const local=([x,y,z])=>[right?x:24-x,y,upper?z:20-z];
    const height=upper ? .71 : .65;
    const point=(r,y,i)=>local([r*Math.cos(i*Math.PI/24),y,height*r*Math.sin(i*Math.PI/24)]);
    // Sweep from the far end toward the bright grille. Project the original
    // ribs onto the near side; the opposite quarters contain cutaway art.
    function shell(profile,ink) {
        for (let k=1;k<profile.length;k++) {
            const [y,r]=profile[k-1], [Y,R]=profile[k];
            const inside=local([0,(y+Y)/2+Math.sign(R-r)*.1,0]);
            for (let i=0;i<12;i++) {
                const start=out.length;
                face(out,[point(r,y,i),point(r,y,i+1),point(R,Y,i+1),point(R,Y,i)],inside);
                if (ink) tint(out,start,ink);
                else if (!right && (row!==0 || Y<=21) && i<9) {
                    const vent=row!==1 && r===23 && R===23;
                    tint(out,start,vent ? (i%2?229:241) : r===24?31:r<23?242:39);
                }
            }
        }
    }
    // Some runs repeat the exhaust tile in place of a middle tile. Keep
    // every mating rim at the same radius so the red cutaway stays inside.
    if (row===1) {
        shell([[0,22],[1,24],[3,24],[4,23]],right?null:221);
        shell([[4,23],[6,23],[7,22],[8,22]]);
        for (const y of [8,16]) {
            shell([[y,22],[y+1,23],[y+6,23],[y+7,22],[y+8,22]]);
        }
    } else {
        const y=row===0 ? 0 : 6;
        shell([[y,22],[y+1,24],[y+3,24],[y+4,23],[y+14,23],[y+15,24],[y+17,24],[y+18,22]]);
        if (row===0) {
            shell([[18,22],[19,23],[21,23],[23,22],[24,20],[24,16],[23.7,16],[23.7,0]]);
        } else {
            // The sprite only shows the intake. Give the hidden end a
            // recessed exhaust with a hub and radial braces.
            shell([[0,16],[0,22],[2,23]],31);
            shell([[2,23],[6,22]]);
            shell([[2,0],[2,16],[0,16]],243);
            shell([[.3,0],[.3,5],[2,6]],238);
            for (let i=1;i<12;i+=2) {
                const start=out.length;
                face(out,[point(5,.6,i),point(16,.6,i),point(16,.6,i+.35),point(5,.6,i+.7)],local([0,2,0]));
                tint(out,start,39);
            }
        }
    }
    if (!upper) {
        const y=row===2?5:0, end=row===0?19:24;
        block(out,local,20,y,0,22.5,end,3,242);
        block(out,local,22.5,y,.45,23,end,1,39);
        // The red service cover is exposed when cutting off the upper floor.
        block(out,local,0,y,0,20,end,1);
        if (row!==1) {
            const offset=row===0?2:9, inset=row===0?0:7;
            const foot=([x,y,z])=>local([x-inset+(z-10)*.28,y+offset,z]);
            block(out,foot,11,0,8,19,11,19,right && row===0 ? null : 70);
            block(out,local,13-inset,offset,18.5,22-inset,offset+11,20,72);
            block(out,local,14-inset,offset+1,18,21-inset,offset+10,18.5,238);
        }
    }
}

// Three columns (return, straight, drive) and three rows (exposed gears,
// middle, back). The construction site omits the back row.
function conveyor(out, index, depth) {
    const col=Math.floor(index/depth), row=index%depth;
    const orient = ([x,y,z]) => [col===2 ? 24-x : x,y,z];
    const rear=row===depth-1, from=rear ? 2 : 0, end=row===0 ? 22 : 24;
    // Products start at z=0 on the next level. Raise the belt to meet
    // them without shifting its UVs away from the painted rollers.
    const start=out.length;
    block(out,orient,col===1 ? 0 : 11,from,2, 24,end,15);
    const axle = (x,y,z) => orient([x,z,y]);
    function roll(cx,r,from,to,sides,ink) {
        const first=out.length;
        for (let i=0; i<sides; i++) {
            const point = (j,y) => axle(cx+r*Math.cos(j*2*Math.PI/sides),8.5+r*.65*Math.sin(j*2*Math.PI/sides),y);
            const a=point(i,from), b=point(i+1,from), c=point(i+1,to), d=point(i,to);
            const front=axle(cx,8.5,to), back=axle(cx,8.5,from);
            face(out,[a,b,c,d],front,[point(i+sides/2,from),point(i+1+sides/2,from),point(i+1+sides/2,to),point(i+sides/2,to)]);
            face(out,[front,d,c,front],back);
            face(out,[back,a,b,back],front,[front,d,c,front]);
        }
        if (ink) tint(out,first,ink);
    }
    if (col!==1) roll(11,10,from,end,20);
    // The last row's visible art is an interior cross section. Carry the
    // drive casing around the far side instead of exposing that cut face.
    if (rear) {
        block(out,orient,col===1 ? 0 : 11,1.6,2,24,2.1,15,242);
        if (col!==1) roll(11,10,1.6,2.1,20,229);
    }
    if (row===0 || rear) for (const x of (col===1 ? [6,18] : [11,20])) {
        const y=d=>rear ? d : 24-d;
        roll(x,4,y(3),y(1),12,226);
        roll(x,3.2,y(1),y(.6),12,104);
        roll(x,2,y(.6),y(.3),8,225);
        roll(x,.95,y(.3),y(0),6,221);
    }
    for (let i=start;i<out.length;i+=8) out[i+2]+=4.75;
    for (let x=col===1 ? 0 : 12;x<24;x+=4) {
        block(out,orient,x,from,19.75,x+3.65,end,20,229);
    }
    block(out,orient,col===1 ? 0 : 11,1,2,24,end-1,7,242);
}

// Blue equipment along the factory walls. Match the two sprite directions
// by exchanging axes, keeping the control face toward the room.
function workstation(out,kind,swap) {
    const orient=([x,y,z])=>swap ? [y,x,z] : [x,y,z];
    const plate=(...args)=>block(out,orient,...args);
    if (kind==='cabinet') {
        plate(5,.5,0,19,9,19.5);
        plate(5.5,.8,19.5,18.5,8.5,20);
        plate(6,9,1,18,9.6,18);
        plate(5.5,.2,1,18.5,.5,19,106);
        for (let x=7;x<18;x+=2) plate(x,0,3,x+.8,.2,16,227);
        return;
    }
    if (kind==='press') {
        plate(1,0,0,23,14,1.2);
        for (const x of [1,21]) {
            plate(x,1,1,x+2,13,15);
            plate(x,3,15,x+2,11,16);
            plate(x-.4,0,0,x+2.4,14,1.4,98);
        }
        plate(3,2,1,21,12,4);
        for (const x of [4,16]) plate(x,3,4,x+4,11,5.5);
        // The recessed blue channel sits between two raised jaws.
        plate(3,2,9,21,12,12);
        plate(3,2,12,21,4,14);
        plate(3,10,12,21,12,14);
        plate(3,4,12,21,10,12.3,105);
        for (const x of [6,10,14,18]) plate(x,4,12.3,x+1,10,12.6,226);
    } else {
        for (const x of [1,17]) {
            plate(x,1,0,x+6,9,11.7);
            plate(x+.5,9,1,x+5.5,9.5,11);
        }
        plate(7,1,0,17,6,6);
        plate(7,2,6,17,9,10);
        for (const z of [2,3,4]) plate(8,6,z,16,6.4,z+.4,104);
    }
    // The reverse view needs a service panel instead of reflected controls.
    plate(3,.6,1.5,21,2,9,106);
    for (let z=3;z<8;z++) plate(6,.2,z,18,.6,z+.4,102);
}

function cornerStation(out) {
    const plate=(...args)=>block(out,p=>p,...args);
    // Two branches of the T-shaped housing meet behind the display.
    plate(3,1,0,21,8,3);
    plate(4,1,3,20,8,18);
    plate(6,8,0,11,19,5);
    plate(7,8,5,10,18,14);
    plate(6,8,14,11,19,18);
    plate(3,1,18,21,8,20);
    plate(6,8,18,11,19,20);
    plate(11,8,5,18,8.6,14);
    for (const x of [6,17]) plate(x,8,15,x+2,9,16.5,18);
    plate(5,.5,4,19,1,16,227);
    for (let z=7;z<13;z++) plate(7,0,z,17,.5,z+.4,106);
}

function cart(out,swap) {
    const orient=([x,y,z])=>swap?[y,x,z]:[x,y,z];
    const plate=(...args)=>block(out,orient,...args);
    for (const x of [8,17]) {
        for (const y of [1,16]) plate(x,y,0,x+1,y+1,9,227);
        plate(x,1,8.5,x+1,17,9,227);
    }
    for (const z of [1.5,3,6]) plate(8,1,z,18,17,z+.6);
    plate(8.5,2,3.6,17.5,16,6);
    for (const y of [2,15]) plate(9,y,8.5,17,y+1,9,227);
    plate(9,2,9,17,16,10);
    for (const x of [9,12,15]) plate(x,2,10,x+2,16,11);
    plate(10,3,11,14,6,12);
}

function hopper(out) {
    const plate=(...args)=>block(out,p=>p,...args);
    for (const x of [1,13]) plate(x,1,0,x+5,16,6);
    for (const x of [7,11]) plate(x,13,0,x+1.5,18,6,107);
    plate(1,2,6,18,17,7);
    const slope=([x,y,z])=>[x+(9.5-x)*.065*(z-7),y-(z-7)*.7,z];
    block(out,slope,1,5,7,18,17,13);
    block(out,slope,3,17,8,16,17.6,11);
}

// Recess the dark grille and give each louvre a lip that catches light.
function vent(out,swap) {
    const orient=([x,y,z])=>swap?[y,x,z]:[x,y,z];
    const plate=(...args)=>block(out,orient,...args);
    const height=swap?18:20;
    plate(0,0,0,24,21,height);
    plate(0,21,0,24,24,1.5);
    plate(0,21,14,24,24,height);
    for (const x of [0,22]) plate(x,21,1.5,x+2,24,14);
    plate(2,21,1.5,22,21.3,14,242);
    for (let z=2;z<14;z+=2) {
        const slant=([x,y,h])=>orient([x,y,h+(24-y)*.36]);
        block(out,slant,2,21.3,z,22,23.8,z+.65);
    }
}

function terminal(out,n) {
    const angle=[0,90,-90,-25,155][n-111]*Math.PI/180;
    const c=Math.cos(angle), s=Math.sin(angle);
    const orient=([x,y,z])=>[12+c*x-s*y,12+s*x+c*y,z];
    const plate=(...args)=>block(out,orient,...args);
    const wide=n<=113;
    const stand=wide?-1.5:0;
    for (const x of [-6,6]) {
        plate(x-3.5,stand-5,0,x+3.5,stand+5,2,72);
        plate(x-2.8,stand-4,2,x+2.8,stand+4,10,70);
        for (const z of [3,5,7]) plate(x-3,stand-4.3,z,x+3,stand+4.3,z+.6,127);
    }
    const w=wide?11.5:9.5, front=wide?10.5:7.5;
    plate(-w,-7,9,w,front-3,17);
    plate(.5-w,-6,17,w-.5,front-3.5,18);
    const tilt=([x,y,z])=>orient([x,y-(z-10)*.42,z]);
    // Only two views have legible monitor artwork. The others show the
    // back of the cabinet or glass in deep shadow.
    const painted=n===111 || n===114;
    block(out,tilt,-w,front-3,10,w,front,17,painted?null:128);
    block(out,tilt,1-w,front,11,w-1,front+.3,16,painted?null:84);
    if (!painted) for (const z of [12,13,14]) block(out,tilt,-7,front+.3,z,15-z,front+.5,z+.25,224);
    plate(-w,front-3,9,w,front+.5,10,238);
    for (let z=11;z<16;z++) plate(-7,-7.4,z,7,-7,z+.5,71);
}

function testRack(out,swap) {
    const orient=([x,y,z])=>swap?[y,x,z]:[x,y,z];
    for (const x of [4,19]) for (const y of [4,19]) {
        turn(out,[[0,0],[0,1.5],[2,1.5],[2,.55],[19,.55],[19,0]],x,y,8,227);
        for (const z of [10,14,18]) turn(out,[[z,0],[z+.7,1.5],[z+1.5,1.3],[z+2,0]],x,y,8,100);
    }
    for (const z of [8,12,16]) {
        block(out,orient,4,4,z,19,19,z+1.1);
        block(out,orient,5,5,z+1.1,18,18,z+3);
        block(out,orient,6,18,z+1.1,17,18.6,z+2.4,221);
    }
    turn(out,[[19,0],[19,1.5],[19.5,1.5],[20,1],[20,0]],11,12,10,216);
}

function coil(out) {
    turn(out,[[0,0],[0,3.6],[1,3.6],[2,3],[4,2],[5,2.3],[12,2.3],[14,2],[15,0]]);
    for (const z of [4,8]) turn(out,[[z,2],[z,4.4],[z+.7,4.4],[z+.7,2]],12,12,16,177);
    for (const [x,y] of [[4,12],[12,4],[20,12],[12,20]]) {
        link(out,p=>p,227,.8,[x,y,5],[x,y,18]);
        link(out,p=>p,102,.4,[x,y,18],[12,12,18]);
        link(out,p=>p,177,.55,[x,y,5],[12,12,4]);
        for (const z of [9,14,18]) {
            turn(out,[[z-.8,0],[z-.5,1],[z+.5,1],[z+.8,0]],x,y,8,217);
            turn(out,[[z,1],[z+.3,1.1],[z+.3,1]],x,y,8,213);
        }
    }
    turn(out,[[14,0],[14,.45],[18,.45],[18,0]],12,12,8,221);
}

function consolePanel(out, swap) {
    const orient = ([x,y,z]) => swap ? [y,x,z] : [x,y,z];
    block(out,orient,0,0,1, 24,8,10);
    block(out,orient,0,8,1, 24,9,2.5);
    const slope = ([x,y,z]) => orient([x,y,9+(z-9)*(1-y/15)]);
    block(out,slope,0,0,9, 24,12,14.5);
}

// The two workers have different gaits: a segmented leg with a long boot,
// or a pair of narrow rods joined by a single exposed knee.
function worker(out, pose) {
    const slim=pose>=2, swap=pose%2===1;
    const orient=([x,y,z])=>swap ? [y,x,z] : [x,y,z];
    const piece=(...rows)=>sculpt(out,orient,null,rows);
    const rod=(...args)=>link(out,orient,...args);
    const cx=[10,11,8,12][pose];
    // Left and right feet in each sprite. The advancing boot changes
    // between lanes independently of the reaching arm.
    const feet=[[[5,14],[21,14]], [[14,20],[16,8]], [[8,17],[21,17]], [[16,21],[17,9]]];
    for (const s of [-1,1]) {
        const x=cx+s*(slim?3:4);
        const [foot,y]=feet[pose][s<0 ? 0 : 1];
        const knee=[(x+foot)/2,(13+y)/2,6], r=slim?1.45:2.8;
        const toe=swap ? y-1 : y+1;
        piece([0,foot,toe,0],[0,foot,toe,r,slim?3:5],[1.4,foot,y,r,slim?2:4],[2.5,foot,y,1]);
        rod(228,slim ? .55 : 1.25,[foot,y,1],knee);
        rod(221,slim ? .55 : 1.25,knee,[x,13,11]);
        for (const h of (slim?[6]:[3,6,9])) {
            const t=(h-1)/10, u=foot+(x-foot)*t, v=y+(13-y)*t;
            piece([h-r*.65,u,v,0],[h-r*.4,u,v,r*.83],[h,u,v,r],[h+r*.5,u,v,r*.7],[h+r*.65,u,v,0]);
        }
    }
    piece([9,cx,13,0],[10,cx,13,slim?4:6,3],[11,cx,13,4,3],[12,cx,12,2.4],
          [15,cx-1,11,slim?3.6:5,3.6],[16.5,cx-1,11,slim?4:6,3],[17,cx-1,11,1.6]);
    piece([16.5,cx-1,11,1.5],[18,cx-2,10,3],[19.4,cx-3,9,2.6],[20,cx-4,8,0]);
    for (const s of [-1,1]) {
        const x=cx-1+s*(slim?3.5:5.5), r=slim?1.5:2.7;
        piece([14,x,11,0],[15.5,x,11,r],[16.8,x,11,r*.78],[17.4,x,11,0]);
        block(out,orient,cx-2+s*3-.6,9,18,cx-2+s*3+.6,11,18.9,216);
    }
    const elbow=[3,17,[14.5,12,11.5,10][pose]], wrist=[1.6,slim&&swap?18:21.5,slim?10.5:13.5];
    rod(221,.72,[cx-5,11,15.6],elbow);
    rod(233,.52,elbow,wrist);
    for (const dz of [-1,1]) rod(221,.34,wrist,[1,wrist[1]+1.5,wrist[2]+dz]);
    rod(221,.8,[cx+3,11,15.5],[cx+5,15,12]);
    rod(233,.6,[cx+5,15,12],[cx+1,18,12]);
}

// The same turbine stands on the shop floor and lies on the conveyor.
// Keep the bell hollow in both poses, with blades behind the rolled lip.
function turbine(out,upright) {
    const orient=([t,u,v])=>upright ? [10+u,12+v,t] : [1+1.1*t,12+u,5.4+.66*v];
    const section=(t,r,a)=>orient([t,r*Math.cos(a),r*Math.sin(a)]);
    const profile=[[0,0],[0,4],[4,5.5],[5,6.5],[6,6.5],[6,5.7],[10,5.7],[10,7],
                   [11,7],[11,6.4],[15,6.4],[16,7.6],[19,7.6],[20,7],[20,6],[15,5],[15,0]];
    for (let j=0;j<20;j++) {
        const a=j*Math.PI/10,b=(j+1)*Math.PI/10;
        for (let i=1;i<profile.length;i++) {
            const [t,r]=profile[i-1], [T,R]=profile[i];
            const strip=(a,b)=>[section(t,r,a),section(t,r,b),section(T,R,b),section(T,R,a)];
            const center=t===T ? orient([t+Math.sign(R-r),0,0]) : section(t,T<t?9:0,(a+b)/2);
            const start=out.length;
            face(out,strip(a,b),center,strip(a+Math.PI,b+Math.PI));
            if (i>=15 || i===4 || i===8 || i===14) tint(out,start,i>=15?243:i===14?221:237);
        }
        if (j%2) continue;
        const start=out.length;
        face(out,[section(17,1,a),section(16,5,b),section(16.8,5,b+.3),section(17.4,1,b)],orient([14,0,0]));
        tint(out,start,227);
    }
}

// On the assembly floor the inside faces are visible. Project the local
// machinery sprite here, before its neighbours cover it with yellow paint.
export function flyerPart(out,n) {
    const col=(220-n)%4, row=Math.floor((220-n)/4);
    const orient=([x,y,z])=>[col<2?24-x:x,y,z];
    const plate=(...args)=>block(out,orient,...args);
    const rear=row===0;
    if (col===0 || col===3) {
        const w=row<3?11:8;
        plate(0,0,2,w,24,4,159);
        plate(0,0,4,w-2,24,14);
        for (const y of [2,10,18]) plate(0,y,4,w-1,y+1.2,14,71);
        plate(0,0,13,w,24,15);
        const round=([x,y,z])=>orient([x*(1-.095*(z-15)),y,z]);
        block(out,round,0,0,15,w,24,rear?19:17,col===0?159:null);
        plate(0,0,16,1.3,24,rear?20:17.5,245);
        return;
    }
    const y=rear?6:0;
    plate(0,y,2,24,24,4);
    if (rear || row===1 || row===5) {
        plate(0,y+2,4,24,22,14);
        for (const x of [4,12,20]) {
            plate(x-3,y+1,4,x+3,23,14);
            link(out,orient,177,.75,[x-2,23,5],[x+2,23,13]);
            for (const z of [6,11]) plate(x-3.4,y+.7,z,x+3.4,23.5,z+.6,228);
        }
        const top=rear?15:row===5?18:17;
        plate(0,y,14,24,24,top,row===5?245:null);
        plate(0,y,14,24,y+.6,top,159);
        if (rear) {
            plate(0,3,3,24,6,5,221);
            for (const z of [7,9,11]) plate(3,5,z,21,6,z+.65,228);
        }
    } else {
        for (const x of [2,20]) plate(x,0,4,x+1.5,24,5,237);
        plate(21,0,4,24,24,16);
        plate(20,0,16,24,24,17,245);
        if (row===4) {
            plate(0,15,4,21,24,15);
            plate(0,14,15,24,24,17,245);
            plate(4,14,10,18,15,14,79);
            for (const x of [6,9,12]) plate(x,13.6,12,x+2,14,13,224);
        } else {
            plate(6,6,4,16,18,7,241);
            plate(3,5,7,19,19,8,167);
            plate(4,5,8,18,18,9,173);
            const seat=([x,y,z])=>orient([x,y-(z-8)*.25,z]);
            block(out,seat,3,4,8,19,7,15,167);
            block(out,seat,5,4,15,17,7,16,168);
            block(out,seat,6,4,16,16,7,18.6,177);
            for (const z of [9,11,13]) block(out,seat,5,7,z,17,8,z+1.7,173);
            for (const x of [2,18]) plate(x,5,7,x+2,17,10,68);
        }
    }
}

function pedestal(out, pose) {
    const slim=pose>=2;
    const orient=([x,y,z])=>{
        const inset=z*.14;
        return pose%2 ? [y-inset,x-inset,z] : [x-inset,y-inset,z];
    };
    const x=slim?11:7.5, y=slim?12:16;
    if (slim) {
        turn(out,[[1,0],[1,6],[2.5,6],[3,4],[3,2.5],[10,2.5],[10,0]],11,11,12);
    } else {
        block(out,orient,2,10,0,12,22,2);
        block(out,orient,3,11,2,11,21,9);
        block(out,orient,3,9,8,12,21,10);
        link(out,orient,170,.8,[8,17,11],pose ? [21,10,14] : [19,12,19]);
    }
    sculpt(out,orient,null,[[9,x,y,2],[11,x,y,3],[12,x,y,2.2],[15,x,y,5,3],
          [16,x,y,4,2],[16.5,x,y,1.4],[17.5,x,y,1.4],[19,x,y,2.6],[20,x,y,0]]);
    for (const s of [-1,1]) {
        const elbow=[x+s*(slim?6:4.5),y+2,12];
        const end=slim ? (s<0?[3,20,11]:[20,11,7]) : [x+s*4,y+3,10];
        link(out,orient,102,.85,[x+s*4,y,15],elbow);
        link(out,orient,221,.56,elbow,end);
    }
}

const belts = {21:120,22:35,25:100,27:111,33:156};
const pedestals = {2:124,23:64,25:19};
const ducts = {'21F136':80,'21F139':83,'21F140':84,'21F142':86,'21F143':87,
               '27F124':83,'27F125':84,'23F160':79};

// Lower crowns, conifer tips, shrubs, and narrow climbing plants share
// artwork across parks, schools, offices and shopping malls.
const trees = {
    '04F105':[20,11], '04F106':[17,10,1], '04F108':[11,10,1], '04F114':[17,10,1],
    '07F198':[20,6], '07F199':[8,6,1], '07F208':[13,11],
    '11F124':[13,10], '11F125':[20,11], '11F129':[20,5], '11F131':[12,11],
    '11F132':[11,9], '11F133':[20,10], '11F134':[20,11], '11F135':[20,10],
    '11F136':[20,11], '11F137':[20,5], '11F138':[20,5], '11F139':[14,12],
    '11F140':[9,10], '11F141':[7,8], '11F166':[11,12],
    '12F241':[20,9], '12F242':[11,10,1], '12F243':[13,12], '12F244':[8,10], '12F245':[18,10],
    '35F155':[20,11], '35F156':[10,9,1], '35F157':[20,11], '35F158':[10,11,1],
    '35F159':[20,5], '35F160':[10,5,1], '35F161':[11,9], '35F162':[11,9],
    '35F163':[19,9], '35F164':[20,9], '35F165':[20,5], '35F166':[20,5], '35F168':[12,5,1],
    '35F169':[15,11], '35F170':[9,9], '35F171':[9,7],
};

function tree(out,height,radius,tip) {
    const trunk=height===20 ? height : height*.7;
    turn(out,[[0,0],[0,1.7],[trunk,1],[trunk,0]],12,12,8,117);
    // A scalloped skirt under each whorl keeps the outline broken up from
    // above as well as from the side. Sample leaves inside the sprite, away
    // from its painted ground shadow and transparent outer edge.
    const tiers=Math.ceil(height/4), start=out.length;
    for (let i=0;i<tiers;i++) {
        const t=i/tiers, z=height*t, h=height/tiers;
        const r=radius*(tip ? 1-t*.82 : height===20 ? 1 : Math.sqrt(1-t*t));
        const point=(j,scale,dz)=>{
            const a=j*Math.PI/9+i*2.4;
            const d=r*scale*(j%2 ? .73 : .94+.06*Math.cos(5*a));
            return [12+Math.cos(a)*d,12+Math.sin(a)*d,Math.min(height,z+dz*h)];
        };
        for (let j=0;j<18;j++) {
            const skirt=k=>point(k,1,k%2?.42:.09);
            const peak=k=>point(k,i===tiers-1?0:.25,1.55);
            const base=[12,12,z+.55*h];
            face(out,[base,skirt(j),skirt(j+1),base],[12,12,z+h]);
            face(out,[skirt(j),skirt(j+1),peak(j+1),peak(j)],base);
        }
    }
    for (let i=start; i<out.length; i+=8) {
        const x=out[i]-12,y=out[i+1]-12,z=out[i+2];
        out[i+6]=24+.84*(x-y);
        out[i+7]=48-1.65*z+.32*(x+y);
    }
}

// Sweep elliptical cross sections through a pose. Offsets in each section
// are relative to the tile center, before turning the figure to face its lane.
function sculpt(out,orient,ink,sections) {
    const start=out.length;
    let prev,center;
    for (const [z,x,y,w,d=w] of sections) {
        const ring=Array.from({length:12},(_,i)=>orient([x+w*Math.cos(i*Math.PI/6),y+d*Math.sin(i*Math.PI/6),z]));
        // At a pointed tip the new center lies on every face. Use the
        // preceding ring to orient its normals even after mirroring.
        if (w) center=orient([x,y,z]);
        if (prev) for (let j=0;j<12;j++) {
            const k=(j+1)%12;
            face(out,[prev[j],prev[k],ring[k],ring[j]],center);
        }
        prev=ring;
    }
    if (ink) tint(out,start,ink);
}

function statue(out,n) {
    const pose=Math.floor((n-176)/2), broad=pose===1 || pose===6, dancer=pose===3 || pose===4;
    const orient=([x,y,z])=>pose>=2 && pose<=4 ? [12+y,12-x,z] : [12+x,12+y,z];
    const stone=(...rows)=>{
        const start=out.length;
        sculpt(out,orient,230,rows);
        // The marble sprites have a deep grey shadow on the right cheek
        // and under the arms. Wrap that tonal range around the new pose.
        for (let i=start;i<out.length;i+=8) {
            const light=-.7*out[i+3]+.4*out[i+4]+.55*out[i+5];
            out[i+6]=-230-Math.round(3*(1-light));
        }
    };
    if (n%2===0) {
        block(out,orient,-12,-12,0,12,12,1.4,233);
        block(out,orient,-11,-11,1.4,11,11,2,17);
        block(out,orient,-5,7,2,5,10,2.3,169);
        for (const s of [-1,1]) {
            const x=s*(pose===0 || pose===4 ? 8 : broad ? 4 : 5), y=s*2;
            const r=broad?3.7:dancer?1.65:2.65;
            stone([2,x,y+2,r,4],[3,x,y+1,r,3.6],[4,x,y,r*.66],[8,x*.86,y,r],
                  [11,x*.75,y+1,r*.72],[16,s*r,y/2,r*1.16],[19,s*r*.85,0,r],[20,s*r*.8,0,r]);
        }
        stone([15,0,0,0],[18,0,0,broad?7:5,3.6],[20,0,0,broad?7:5,3.4]);
        return;
    }
    const h=dancer?11:broad?18:pose===5?17:20;
    const shoulder=h*.6,w=broad?7:dancer?3:5;
    stone([0,0,0,broad?7:5,3.4],[h*.18,0,0,w*.78,w*.55],[h*.48,0,.4,w*1.05,w*.72],
          [shoulder,0,0,w*1.12,w*.6],[h*.68,0,0,2],[h*.75,0,0,1.8],[h*.76,0,0,0]);
    for (const s of [-1,1]) {
        const x=s*w, elbow=s*(w+2.6);
        if (pose===2 && s===1) {
            stone([shoulder-1,x,0,1.8],[shoulder+2,elbow,0,1.6],[h-2,x,1,1.2],[h,0,1,0]);
        } else if (dancer) {
            stone([1,s*10,0,0],[2,s*10,0,1],[5,elbow,0,1.1],[shoulder,x,0,1.5],[shoulder+1,x,0,0]);
        } else {
            const r=broad?2.8:1.9;
            stone([1,x*.72,2.7,0],[2,x*.82,2.7,1.6],[h*.29,elbow,1,r*.82],
                  [h*.46,x*1.22,0,r],[shoulder,x,0,r],[shoulder+1.2,x,0,0]);
        }
    }
    const r=dancer?2:3;
    stone([h*.69,0,1,0],[h*.73,0,1,r*.7,r*.9],[h*.81,0,0,r,r*1.1],
          [h*.92,0,0,r],[h*.98,0,0,r*.57],[h,0,0,0]);
    stone([h*.78,0,r,0],[h*.8,0,r,.75,1.3],[h*.89,0,r-.3,0]);
    for (const s of [-1,1]) block(out,orient,s*1.1-.48,r-.35,h*.83,s*1.1+.48,r+.14,h*.85,235);
}

// A slender linkage can be nearly horizontal. Keep the section across
// its longest axis so a level wrist or cable doesn't collapse to a plane.
function link(out,orient,ink,r,a,b) {
    const delta=sub(b,a), lengths=delta.map(Math.abs);
    const axis=lengths.indexOf(Math.max(...lengths));
    const along=([u,v,t])=>{
        const p=a.map((x,i)=>x+t*delta[i]);
        p[(axis+1)%3]+=u;
        p[(axis+2)%3]+=v;
        return orient(p);
    };
    block(out,along,-r,-r,0,r,r,1,ink);
}

// Robot Factory 68–75 share their sprites with Appliances Factory 43–50.
// The console is a single keel with a triangular instrument hood, not a
// second pedestal. Mirroring the entire skid also swaps the operator's arms.
function assemblyBot(out,n) {
    const console=[44,45,48,49].includes(n), mirror=[45,47,49].includes(n);
    const pink=n>=46, shell=pink?186:225, trim=pink?113:101;
    const orient=([x,y,z])=>mirror ? [12+y,12+x,z] : [12+x,12+y,z];
    const piece=(ink,...rows)=>sculpt(out,orient,ink,rows);
    const plate=(ink,...bounds)=>block(out,orient,...bounds,ink);
    const rod=(...args)=>link(out,orient,...args);
    if (n===50) {
        // The blue unit has a flared foot, a domed head and two probes.
        piece(null,[0,2,0,0],[0,2,0,5],[1,2,0,5],[3,2,0,2.5],[7,2,0,1.8],
              [11,2,0,4.1],[14,2,0,4.5],[15,2,0,3],[17.5,2,0,4],[19.5,2,0,2.6],[20,2,0,0]);
        for (const s of [-1,1]) {
            rod(222,.36,[2+s*3,0,17],[2+s*7,0,17.5]);
            piece(98,[16.6,2+s*7,0,0],[17.5,2+s*7,0,1.3],[18.4,2+s*7,0,0]);
        }
        rod(101,1,[-1,0,14],[-5,4,13]);
        rod(223,.55,[-5,4,13],[-6,6,12.5]);
        rod(226,.4,[5,0,13],[9,1,9]);
        rod(104,.4,[9,1,9],[7,2,5]);
        return;
    }
    const x=console ? (pink?1:0) : (pink?1:3), y=console?-6:-3;
    if (console) {
        plate(trim,-3.4,-9,0,3.4,8.5,1.4);
        plate(null,-3,-8,1.4,3,6,5.3);
        plate(null,-8.5,-7,5,8.5,8,7.5);
        plate(trim,-8.5,-7,7,8.5,8,7.8);
        // Taper both sides to a narrow ridge under the control lever.
        const hood=([u,v,z])=>orient([u*(1-.185*(z-7.8)),v,z]);
        block(out,hood,-9,3,7.8,9,8,12.8);
        block(out,hood,-9,8,7.8,9,8.4,12.8,16);
        plate(227,-1,4,12.5,1,6,15);
        plate(205,-5,4,14.5,5,5,15.2);
        for (const s of [-1,1]) {
            plate(30,s*6-1,-6,7.7,s*6+1,2,9);
            rod(227,.65,[x+s*4,y,14],[s*6,0,14.5]);
            rod(222,.48,[s*6,0,14.5],[s*4,4,15]);
            plate(42,s*4-1,3.5,14.3,s*4+1,5.5,15.7);
        }
    } else {
        plate(222,x-4,y-4,0,x+4,y+4,1.4);
        plate(16,x-3,y-3,1.4,x+3,y+3,2.7);
        piece(shell,[2.7,x,y,2.4],[4,x,y,1.55],[12,x,y,1.55]);
        plate(null,x-3,y-6.5,9,x+3,y-2,17);
        plate(223,x-2.5,y-6,17,x+2.5,y-3,18);
        for (const h of [11,12,13]) plate(228,x-2,y-6.7,h,x+2,y-6.5,h+.4);
        rod(228,.45,[x,y-5,10],[x,y-5,3]);
        rod(228,.45,[x,y-5,3],[x,y,2]);
        rod(221,.48,[x-3,y,14],[x-4,y+2,11]);
        rod(233,.42,[x-4,y+2,11],[x-6,y+8,10]);
        for (const s of [-1,1]) rod(16,.34,[x-6,y+8,10],[x-6+s*1.7,y+9,9.5]);
        rod(228,.6,[x+3,y,14],[x+5,y+1,11]);
        rod(221,.44,[x+5,y+1,11],[x+2,y+5,8]);
    }
    const h=console?0:1;
    piece(null,[console?7.5:10,x,y,2],[11,x,y,3],[12,x,y,2.6],[14+h,x,y,4,3],
          [15.5+h,x,y,3.5,2.5],[16+h,x,y,1.3],[17+h,x,y,1.3]);
    piece(null,[16+h,x,y,1.5],[17.4+h,x,y,2.5],[18.6+h,x,y,2],[19+h,x,y,0]);
    plate(205,x-1.8,y+1.6,17+h,x+1.8,y+2.3,17.8+h);
    for (const s of [-1,1]) {
        plate(pink?214:6,x+s-.3,y+2.3,17.2+h,x+s+.3,y+2.4,17.6+h);
        piece(shell,[13+h,x+s*3.5,y,0],[14.5+h,x+s*3.5,y,1.4],[15.5+h,x+s*3.5,y,0]);
    }
}

// The shipping crates are either one short box or two stacked in one cell.
// Raised braces and corner posts continue around the unpainted back sides.
function crate(out, single) {
    for (const z of single ? [0] : [0,10]) {
        block(out,p=>p,1,1,z+.35,23,23,z+9.65,117);
        for (let side=0;side<4;side++) {
            const rotate=([x,y,h])=>[[x,y,h],[24-y,x,h],[24-x,24-y,h],[y,24-x,h]][side];
            const bar=(...args)=>block(out,rotate,...args);
            bar(.15,.15,z,2,2,z+10,170);
            for (const h of [z+.15,z+8.8]) bar(2,.25,h,22,1.5,h+1.05,169);
            const slope=([x,y,h])=>rotate([x,y,h+z+1.1+(x-2)*.32]);
            block(out,slope,2,.4,0,22,1.1,1.35,170);
            if (side%2===0) {
                const diagonal=([x,y,h])=>rotate([x,y+x-1,h]);
                if (!side) block(out,diagonal,2,.2,z+9.65,22,1.8,z+10,169);
                bar(2,1,z+9.65,22,2.5,z+10,170);
            }
        }
    }
}

function cabinet(out, n) {
    const orient=([x,y,z])=>n===147?[24-x,y,z]:n===148?[x,24-y,z]:[y,x,z];
    const bar=(...args)=>block(out,orient,...args);
    bar(5,5,0,19,19,19.5,103);
    bar(4.8,4.8,19.5,19.2,19.2,20,225);
    for (const z of [.5,7,13.5]) {
        bar(5.4,19,z,18.6,19.6,z+5.9,222);
        bar(10,19.6,z+3,14,20,z+4,228);
        bar(10,20,z+3.7,14,20.3,z+4.1,16);
    }
}

// Tags identify the first appearance of identical artwork across the CD.
// Leave unrelated parts alone even when they share the same collision mask.
export function detail(out, tag) {
    const set=Number(tag.slice(0,2)), n=Number(tag.slice(3));
    if (rails[tag]) railing(out,tag[2]==='L',rails[tag]);
    else if (set===1 && tag[2]==='G' && n>=128 && n<=131) liftPad(out,n);
    else if (['01L1','01L3','01R1','01R2'].includes(tag)) shaftPanel(out,tag);
    // Collision stops at the pool floor. The ripple diamond starts at
    // sprite row 9 (19 in the Astrodome), two pixels per vertical unit.
    else if (['04F138','04F139','04F144','04F146','10F1','15F228','18F71','18F72',
              '18F73','18F75','20F209','20F215','20F217'].includes(tag)) {
        block(out,p=>p,0,0,2,24,24,tag==='10F1'?10.5:15.5);
    }
    else if (['18L17','18R17','18R18'].includes(tag)) {
        const orient=([x,y,z])=>tag[2]==='L'?[x,y,z]:[y,x,z];
        for (const y of [0,22]) block(out,orient,0,y,0,2,y+2,20);
        for (const y of [1,23]) link(out,orient,235,.38,[1,y,1],[1,24-y,19]);
    }
    else if (tag[2]!=='F') return;
    else if (tag==='06F31' || tag==='06F32') officeColumn(out,n===31);
    else if (set===35 && n>=52 && n<=79) atrium(out,n-52,false);
    else if (tag==='25F2' || tag==='25F3') turbine(out,n===3);
    else if (tag==='25F5') truss(out,true);
    else if (tag==='25F129') pipe(out,86);
    else if (set===25 && n>=91 && n<=95) terminal(out,n+20);
    else if (tag==='25F114' || tag==='25F115') {
        const orient=([x,y,z])=>n===114?[y,x,z]:[x,y,z];
        block(out,orient,0,0,0,24,22,20);
        block(out,orient,0,22,13,24,24,20);
        for (const x of [0,22]) block(out,orient,x,22,0,x+2,24,13,225);
        for (let z=0;z<13;z+=2) block(out,orient,2,22,z,22,23.7,z+1.2);
    }
    else if (set===1 && n>=1 && n<=12) generator(out,n);
    else if (tag==='01F13') hopper(out);
    else if (tag==='23F62') cornerStation(out);
    else if (tag==='03F140' || tag==='03F133') cart(out,n===140);
    else if (tag==='23F154' || tag==='22F22') vent(out,n===154);
    else if (set===21 && n>=111 && n<=115) terminal(out,n);
    else if (tag==='23F51' || tag==='03F142') workstation(out,'lathe',tag==='23F51');
    else if (tag==='23F54' || tag==='03F143') workstation(out,'press',tag==='23F54');
    else if (tag==='02F130' || tag==='02F131') workstation(out,'cabinet',n===131);
    else if (tag==='03F131' || tag==='03F132') testRack(out,n===132);
    else if (tag==='03F134') coil(out);
    else if (set===2 && (n>=18 && n<=35 || n===218 || n===219)) grandStairs(out,n);
    else if (set===10 && n>=212 && n<=231) seating(out,n);
    else if (set===11 && [32,34,36,46].includes(n)) lounger(out,n);
    else if (trees[tag]) tree(out,...trees[tag]);
    else if (set===11 && n>=176 && n<=189) statue(out,n);
    else if (['06F24','06F25','06F39','06F40'].includes(tag)) officePillar(out,n);
    else if (tag==='11F174') turn(out,[[2,0],[2,8],[20,.4],[20,0]],12,12,8,223);
    else if (set===21 && n>=43 && n<=50) assemblyBot(out,n);
    else if (['22F158','22F159','21F13','21F14','22F162','22F165'].includes(tag)) crate(out,tag==='22F165');
    else if (set===1 && n>=147 && n<=149) cabinet(out,n);
    else if (tag==='03F149') {
        turn(out,[[0,0],[0,4],[1,5],[10.8,5],[12.5,3],[13,3],[13,0]]);
        for (const z of [1,4,7,10]) turn(out,[[z,4.9],[z+.25,5.3],[z+.55,5.3],[z+.8,4.9]],12,12,16,98);
        turn(out,[[13,0],[13,2],[14,2],[14,0]],12,12,12,223);
    }
    else if (set===5 && n>=110 && n<=118) freightRoof(out,1-Math.floor((n-110)/3),1-(n-110)%3,(n-110)%3===1);
    else if (set===23 && [173,178,183].includes(n)) freightRoof(out,(178-n)/5,0,false);
    else if (tag in ducts) pipe(out,ducts[tag]);
    else if ([19,20,28].includes(set) && n>=76 && n<=87) pipe(out,n);
    else if (set===19 && (n===90 || n===91)) pipe(out,n);
    else if (set===22 && n>=45 && n<=54) pipe(out,n+31);
    else if (n>=belts[set] && n<belts[set]+(set===27 ? 6 : 9)) conveyor(out,n-belts[set],set===27 ? 2 : 3);
    else if (n>=pedestals[set] && n<pedestals[set]+4) pedestal(out,n-pedestals[set]);
    else if (set===21 && n>=116 && n<=119) worker(out,n-116);
    else if (set===23 && n>=142 && n<=144) worker(out,n-141);
    else if (tag==='33F153') worker(out,1);
    else if ((set===19 || set===20) && n>=1 && n<=4) consolePanel(out,n===1 || n===4);
    else if (tag==='19F7' || tag==='20F7') turn(out,[[0,0],[0,7],[2,7],[2,8],[6,8],[7,6],[17,6],[17,8],[19,8],[20,7],[20,0]]);
    else if (tag==='19F8' || tag==='20F8') {
        block(out,p=>p,6,6,0, 18,18,8);
        turn(out,[[8,0],[8,5],[9,5],[9,4],[16,4],[17,3.5],[17,0]]);
    }
    else if (tag==='37F17' || tag==='37F18') {
        for (let i=0; i<3; i++) {
            const z=i*20/3;
            turn(out,[[z,7],[z,9],[z+5,9],[z+5.6,8],[z+20/3,8],[z+20/3,7],[z,7]]);
        }
    }
    else if (tag==='04F184' || tag==='10F2') truss(out,false);
    else if (tag==='02F223' || tag==='05F54') truss(out,true);
    else if (tag in chairs) chair(out,chairs[tag]);
    else if (tag==='02F102' || tag==='02F103') platformChair(out,n);
    else if (tag in benches) bench(out,benches[tag]);
    else if (set===6 && n>=11 && n<=16) officeBench(out,n);
    else if (tag==='01F14') turn(out,[[0,0],[0,4],[1,4],[2,2],[9,2],[9,8],[10,9.5],[11,9],[11,0]]);
    else if (tag==='15F44') turn(out,[[0,0],[0,7],[1,7],[2,3],[7,3],[7,10],[8,11],[9,10],[9,0]]);
    else if (['01F191','02F81','01F234','01F235','01F236','02F59','02F60','02F61','02F62','02F63','02F64','02F65'].includes(tag)) desk(out,tag);
    else if (tag==='02F17') turn(out,[[0,0],[0,4],[2,6],[6,7],[9,6],[12,3],[14,5.5],[15,5],[14,0]]);
    else if (tag==='02F86') turn(out,[[0,0],[0,8],[19,8],[20,7],[20,0]]);
    else if (tag==='02F94' || tag==='02F95') {
        const r=n===94 ? 5 : 8.5, h=n===94 ? 6 : 10;
        turn(out,[[0,0],[0,r*.65],[1,r*.6],[1,1.3],[h-2,1.3],[h-2,r*.7],[h-1,r],[h,r*.9],[h,0]]);
    } else if (set>=39 && set<=47 && ((n>=17 && n<=20) || (n>=33 && n<=36))) vault(out,n);
    else if (tag==='39F160') turn(out,[[0,0],[0,7],[2,10],[6,11],[11,9],[16,5],[19,8],[20,6],[19,0]]);
    else if (set===42 && n>=204 && n<=212) pod(out,n);
    else if (set===42 && n>=213 && n<=216) {
        vault(out,[18,19,17,20][n-213],[[0,15],[3,18],[7,19],[10,18],[13,16],[16,13],[18,10],[19.5,6],[20,0]]);
    } else if (set===48 && n>=143 && n<=146) {
        vault(out,[18,19,17,20][n-143],[[0,21],[3,20],[6,18],[10,16],[13,13],[15,10],[17,9],[19,5],[20,0]]);
    } else if (set>=51 && set<=58 && n<=20) hull(out,n);
    else {
        for (const dir of Object.keys(flights)) {
            const upper = flights[dir].includes(tag);
            if (upper || lowerFlights[dir].includes(tag)) {
                stairs(out,dir,upper,set===1 || set===37);
                break;
            }
        }
    }
}
