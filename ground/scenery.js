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
function turn(out, profile, cx=12, cy=12, sides=20, ink) {
    const start=out.length;
    const point = ([z,r],a) => [cx+r*Math.cos(a),cy+r*Math.sin(a),z];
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

// Four orientations of the Astrodome's two-seat tiers. In the top row the
// backrest continues as a separate feature one floor above the platform.
function seating(out,n) {
    // 219 is the out-of-sequence platform under backrest 226.
    const dir=n<217?0:n<223 && n!==219?1:n<227?2:3;
    const step=[0,5,10,15,-5, 0,5,15,10,15,-5, 0,5,10,-5, 0,5,10,15,-5][n-212];
    const orient=([x,y,z])=>[[y,x,z],[x,24-y,z],[24-y,x,z],[x,y,z]][dir];
    const bar=(...args)=>block(out,orient,...args);
    if (step>0) {
        bar(0,0,0,24,24,step,106);
        bar(0,0,step-.7,24,24,step+.1,72);
    }
    for (const x of [6,18]) {
        if (step>=0) {
            for (const dx of [-4.5,4.5]) for (const dy of [6,15]) {
                bar(x+dx-.48,dy,step,x+dx+.48,dy+1,step+4.5,221);
            }
            bar(x-5,5,step+4,x+5,16,step+4.7,95);
            bar(x-5,15,step+4,x+5,16,step+5,120);
            for (const u of [-4.6,3.9]) bar(x+u,5,step+4.7,x+u+.7,15,step+5,170);
        }
        if (step===15) continue;
        const lean=([u,v,z])=>orient([u,v-(z-step-5)*.23,z]);
        block(out,lean,x-5,4,step+5,x+5,5.3,step+9.5,169);
        block(out,lean,x-4.4,5.3,step+5.5,x+4.4,5.8,step+9.1,95);
        block(out,lean,x-5,4,step+9.5,x+5,5.3,step+10,16);
    }
}

// Pairs of canvas sun chairs running around the edges of the park.
function lounger(out,n) {
    const orient=([x,y,z])=>n===34?[x,y,z]:n===46?[x,24-y,z]:n===36?[y,x,z]:[24-y,x,z];
    for (const x of [1,12,23]) {
        block(out,orient,x-.7,3,0,x+.7,4.5,11,114);
        block(out,orient,x-.7,18,0,x+.7,19.5,4,115);
        block(out,orient,x-.7,3,3,x+.7,20,4.4,169);
    }
    for (const x of [1.6,12.6]) {
        block(out,orient,x,8,3.2,x+9.8,20,4.3,21);
        const recline=([u,y,z])=>orient([u,y+.8*(10-z),z]);
        block(out,recline,x,3,4,x+9.8,4.3,10,22);
        for (const u of [x+.6,x+8.6]) {
            block(out,orient,u,8,4.3,u+.6,20,4.45,95);
            block(out,recline,u,4.3,4,u+.6,4.45,9,95);
        }
        block(out,recline,x,2.8,9,x+9.8,4.6,10.4,95);
    }
}

function chair(out, angle) {
    const a = angle*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
    const rotate = ([x,y,z]) => [12+c*x-s*y,12+s*x+c*y,z];
    const bar = (...bounds) => block(out,rotate,...bounds);
    bar(-7,-6,6.5, 7,6,8);
    bar(-7,5,10, 7,7,14);
    for (const x of [-7.5,6.5]) {
        bar(x,-7,2, x+1,7,2.7);
        bar(x,-7,2.7, x+1,-6,10);
        bar(x,-6,9.3, x+1,6,10);
        bar(x,5,7, x+1,6,13);
    }
    bar(-6.5,6,2, 6.5,7,2.7);
}

// The two platform chairs are mirrored, with an open back and overhead lamp.
function platformChair(out, mirrored) {
    const orient = ([x,y,z]) => mirrored ? [y,x,z] : [x,y,z];
    const frame = (...bounds) => block(out,orient,...bounds);
    frame(6,6,7, 19,18,8.5);
    frame(5,6,13, 7,18,14.5);
    for (const y of [5,18]) {
        frame(5,y,1, 6.5,y+1.3,14);
        frame(18,y,1, 19.5,y+1.3,11);
        frame(5,y,10.5, 19.5,y+1.3,11.5);
        frame(5,y,1, 19.5,y+1.3,2.5);
    }
    for (const x of [5,18]) frame(x,6,1, x+1.5,18,2.5);
    frame(5.5,11.5,14, 6.5,12.5,20);
    frame(6.5,11.5,19.3, 12.5,12.5,20);
    turn(out,[[17,0],[17,3.8],[18,3.8],[19.5,1.5],[19.5,0]],12,12,12);
}

function bench(out, n) {
    const orient = ([x,y,z]) => n>=15 ? [y,x,z] : [x,y,z];
    const back = n===13 || n===16 ? 11 : 22;
    const plank = (...bounds) => block(out,orient,...bounds);
    plank(1,11,4.5, 23,23,6);
    for (const z of [7,9.2,11.4]) plank(1,back-1,z, 23,back+1,z+2);
    for (const x of [0,22]) {
        plank(x,10,.5, x+2,24,5);
        plank(x,back-1.2,5, x+2,back+1.2,14);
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

// Three columns (return, straight, drive) and three rows (exposed gears,
// middle, back). The construction site omits the back row.
function conveyor(out, index) {
    const col=Math.floor(index/3), gears=index%3===0;
    const orient = ([x,y,z]) => [col===2 ? 24-x : x,y,z];
    const end = gears ? 22 : 24;
    // Products start at z=0 on the next level. Raise the belt to meet
    // them without shifting its UVs away from the painted rollers.
    const start=out.length;
    block(out,orient,col===1 ? 0 : 11,0,2, 24,end,15);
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
    if (col!==1) roll(11,10,0,end,20);
    if (gears) for (const x of (col===1 ? [6,18] : [11,20])) {
        roll(x,4,21,23,12,226);
        roll(x,3.2,23,23.4,12,104);
        roll(x,2,23.4,23.7,8,225);
        roll(x,.95,23.7,24,6,221);
    }
    for (let i=start;i<out.length;i+=8) out[i+2]+=4.75;
    for (let x=col===1 ? 0 : 12;x<24;x+=4) {
        block(out,orient,x,0,19.75,x+3.65,end,20,229);
    }
    block(out,orient,col===1 ? 0 : 11,1,2,24,end-1,7,242);
}

function consolePanel(out, swap) {
    const orient = ([x,y,z]) => swap ? [y,x,z] : [x,y,z];
    block(out,orient,0,0,1, 24,8,10);
    block(out,orient,0,8,1, 24,9,2.5);
    const slope = ([x,y,z]) => orient([x,y,9+(z-9)*(1-y/15)]);
    block(out,slope,0,0,9, 24,12,14.5);
}

// The factory's static service robots carry the same upper assembly on
// either a pedestal or articulated legs. Mirrored poses face the other lane.
function robot(out, pose, standing) {
    const start=out.length, slim=pose>=2, swap=pose%2===1;
    const orient=([x,y,z])=>swap ? [y,x,z] : [x,y,z];
    const plate=(...args)=>block(out,orient,...args);
    function strut([x,y,z],[X,Y,Z],r) {
        const along = ([a,b,t])=>orient([x+(X-x)*t+a,y+(Y-y)*t+b,z+(Z-z)*t]);
        block(out,along,-r,-r,0, r,r,1);
    }
    function joint(x,y,z,r) {
        const [a,b]=orient([x,y,z]);
        turn(out,[[z-r*.65,0],[z-r*.48,r*.78],[z,r],[z+r*.48,r*.78],[z+r*.65,0]],a,b,8);
    }
    const cx=standing || slim ? 11 : 7, cy=standing || slim ? 12 : 16;
    if (standing) {
        for (const side of [-1,1]) {
            const foot=cx+side*7;
            plate(foot-2,8,0, foot+2,17,1.8);
            strut([foot,12,1],[cx+side*4,12,10],slim ? .65 : 1.6);
            for (const h of [3,6,9]) joint(foot-side*h/3,12,h,slim ? 1.1 : 2.7);
        }
    } else if (slim) {
        turn(out,[[1,0],[1,7],[2,7],[3,5],[3,2.5],[10,2.5],[10,0]],12,12,12);
    } else {
        plate(2,10,0, 12,22,2);
        plate(3,11,2, 11,21,9);
        plate(3,9,8, 12,21,10);
    }
    joint(cx,cy,10,3.6);
    strut([cx,cy,10],[cx,cy,18],2);
    joint(cx,cy,14,4.2);
    joint(cx,cy,18.2,2.7);
    for (const side of [-1,1]) {
        const shoulder=[cx+side*3.5,cy,15.5];
        const elbow=[cx+side*5,cy+2,12];
        joint(...shoulder,2);
        strut(shoulder,elbow,1);
        const tip=side<0 ? [1.5,22,10] : [cx+6,cy+6,9.5];
        strut(elbow,tip,.7);
        joint(...tip,1.3);
    }
    // The art reaches above the mask. Keep the feet planted and map the
    // head to the top of the sprite without leaking into the next floor.
    for (let i=start; i<out.length; i+=8) out[i+7]=Math.max(0,out[i+7]-.46*out[i+2]);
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
    let prev;
    for (const [z,x,y,w,d=w] of sections) {
        const ring=Array.from({length:12},(_,i)=>orient([x+w*Math.cos(i*Math.PI/6),y+d*Math.sin(i*Math.PI/6),z]));
        if (prev) for (let j=0;j<12;j++) {
            const k=(j+1)%12;
            face(out,[prev[j],prev[k],ring[k],ring[j]],orient([x,y,z]));
        }
        prev=ring;
    }
    tint(out,start,ink);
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

// Products on the belt, distinct from the standing workers beside it.
// The two shell colours each come in standing and console-mounted poses.
function assemblyBot(out,n) {
    const console=n===44 || n===45 || n===48 || n===49;
    const swapped=n===45 || n===49;
    const shell=n===50?99:n<46?225:185;
    const orient=([x,y,z])=>swapped ? [12+y,12-x,z] : [12+x,12+y,z];
    const piece=(ink,...rows)=>sculpt(out,orient,ink,rows);
    const plate=(ink,...bounds)=>block(out,orient,...bounds,ink);
    const y=console?-4:0;
    piece(30,[0,0,y,0],[0,0,y,6],[1.3,0,y,6],[2,0,y,4],[3,0,y,3],[4,0,y,0]);
    piece(shell,[1,0,y,4],[4,0,y,2.2],[7,0,y,2.5],[9,0,y,4],[10,0,y,3.8]);
    piece(106,[8,0,y,4],[9,0,y,4.2],[10,0,y,3]);
    piece(223,[9,0,y,3],[12,0,y,4.3,3],[13.5,0,y,4,3],[14,0,y,1.4],[15,0,y,1.4]);
    plate(shell,-3,y-4,9,3,y-2,15);
    for (let z=10;z<=13;z++) plate(205,-2,y-4.2,z,2,y-4,z+.4);
    plate(106,-2.6,y+2.9,11,2.6,y+3.3,13);
    for (let x=-2;x<=1;x++) plate(x===1?6:224,x,y+3.3,11.6,x+.65,y+3.5,12.4);
    piece(shell,[14,0,y,0],[14.4,0,y,2],[16,0,y,3],[17.3,0,y,2.4],[18,0,y,0]);
    plate(205,-2.3,y+1.8,15.4,2.3,y+3,16.6);
    plate(6,-1.6,y+3,15.9,1.6,y+3.2,16.2);
    for (const s of [-1,1]) {
        piece(shell,[10,s*5,y,0],[11.8,s*5,y,2],[13,s*4.6,y,1.9],[13.7,s*4,y,0]);
        piece(222,[8,s*6,y+2,1],[12,s*5,y,1.2]);
        piece(30,[7.3,s*6,y+2,0],[8,s*6,y+2,1.4],[9,s*6,y+2,0]);
        piece(16,[8,s*6,y+2,1],[console?10:6,s*4,y+8,.7]);
        plate(106,s*4-1,y+7,console?9:5,s*4+1,y+9,console?10:6.5);
    }
    if (!console) return;
    plate(106,-3,5,0,3,9,7);
    plate(shell,-9,2,5.5,9,11,7.8);
    const tilt=([a,b,c])=>orient([a,b,c+.35*(b-2)]);
    block(out,tilt,-8,2,7.5,8,11,8.2,227);
    block(out,tilt,-5,5,8.2,5,10,8.5,205);
    for (let x=-4;x<=4;x+=2) block(out,tilt,x,3,8.2,x+1,4,8.5,99);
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

const chairs = {'01F170':0,'01F171':30,'01F172':-150,'01F173':135,
                '01F174':30,'01F175':-150,'01F176':135,'01F177':0,
                '02F47':180,'02F48':135,'02F49':90,'02F54':30,'02F55':-150,'02F66':135,'02F67':0};

// Tags identify the first appearance of identical artwork across the CD.
// Leave unrelated parts alone even when they share the same collision mask.
export function detail(out, tag) {
    const set=Number(tag.slice(0,2)), n=Number(tag.slice(3));
    if (rails[tag]) railing(out,tag[2]==='L',rails[tag]);
    else if (tag[2]!=='F') return;
    else if (set===2 && (n>=18 && n<=35 || n===218 || n===219)) grandStairs(out,n);
    else if (set===10 && n>=212 && n<=231) seating(out,n);
    else if (set===11 && [32,34,36,46].includes(n)) lounger(out,n);
    else if (trees[tag]) tree(out,...trees[tag]);
    else if (set===11 && n>=176 && n<=189) statue(out,n);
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
    else if (n>=belts[set] && n<belts[set]+(set===27 ? 6 : 9)) {
        const i=n-belts[set];
        conveyor(out,set===27 ? i+Math.floor(i/2) : i);
    }
    else if (n>=pedestals[set] && n<pedestals[set]+4) robot(out,n-pedestals[set],false);
    else if (set===21 && n>=116 && n<=119) robot(out,n-116,true);
    else if (set===23 && n>=142 && n<=144) robot(out,n-141,true);
    else if (tag==='33F153') robot(out,1,true);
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
    else if (tag==='02F102' || tag==='02F103') platformChair(out,n===103);
    else if (set===2 && n>=13 && n<=16) bench(out,n);
    else if (set===35 && n>=142 && n<=145) bench(out,n-129);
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
