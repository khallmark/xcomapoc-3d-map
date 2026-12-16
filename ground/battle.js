// A deterministic firefight for the ground viewer. stage() bakes every shot,
// hit, blast, collapse and debris path from a map and a seed. sample() then
// evaluates that timeline at any time, so replays, scrubbing and reference
// frames all match exactly. Positions are world units: 24 per tile across,
// 20 per floor. Physical heights multiply z by RISE before measuring distance.
export const RISE = 1.633;

// Original items from Equip Unit (UFODATA/PEQUIP.PCK sprite index) and
// UFOpaedia (XCOM3/UFOPAEDI/Wnn.PCX). Damage and radius are readable
// approximations for rendering, not the original weapon tables.
export const weapons = {
    lawpistol:  {name:'Megapol Lawpistol',         icon:5,  plate:'W06', kind:'bullet',   color:[1,.82,.45], burst:2, gap:.22, speed:1400, power:14},
    m4000:      {name:'Marsec M4000 Machine Gun',  icon:7,  plate:'W08', kind:'bullet',   color:[1,.7,.32],  burst:6, gap:.08, speed:1600, power:20},
    sniper:     {name:'Megapol Laser Sniper Gun',  icon:9,  plate:'W10', kind:'laser',    color:[1,.18,.12], burst:1, gap:.5,  speed:0,    power:38},
    autocannon: {name:'Megapol Auto Cannon (HE)',  icon:11, plate:'W12', kind:'shell',    color:[1,.62,.25], burst:3, gap:.28, speed:900,  power:62, radius:30},
    plasma:     {name:'Megapol Plasma Gun',        icon:15, plate:'W16', kind:'plasma',   color:[.45,1,.35], burst:3, gap:.18, speed:700,  power:40, radius:14},
    launcher:   {name:'Marsec Heavy Launcher (HE)',icon:17, plate:'W19', kind:'missile',  color:[1,.55,.2],  burst:1, gap:1,   speed:420,  power:130, radius:62},
    toxigun:    {name:'Toxigun',                   icon:32, plate:'W33', kind:'toxin',    color:[.55,1,.2],  burst:5, gap:.1,  speed:500,  power:6},
    disruptor:  {name:'Disruptor Gun',             icon:40, plate:'W41', kind:'disruptor',color:[.55,.45,1], burst:2, gap:.35, speed:800,  power:70, radius:22},
    devastator: {name:'Devastator Cannon',         icon:41, plate:'W42', kind:'devastator',color:[1,.45,.12],burst:2, gap:.45, speed:650,  power:95, radius:34},
    grenade:    {name:'Marsec High Explosive',     icon:4,  plate:'W05', kind:'grenade',  color:[1,.6,.25],  burst:1, gap:1,   speed:0,    power:120, radius:52},
    dimension:  {name:'Dimension Missile Launcher',icon:46, plate:'W47', kind:'dimension',color:[.75,.35,1], burst:1, gap:1,   speed:300,  power:190, radius:84}
};

// Armour colours follow the Equip Unit paper doll: unarmoured, Megapol,
// Marsec and Disruptor suits (UFODATA/ARMOUR.PCK, TACDATA/EQUIP.PAL).
const suits = [[.42,.45,.5],[.55,.57,.6],[.72,.16,.12],[.16,.28,.78]];

function random(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const hash = (a, b) => random(Math.imul(a, 2654435761) ^ Math.imul(b + 1, 40503))();
const length = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], (a[2]-b[2])*RISE);
const mix = (a, b, t) => a.map((v, i) => v + (b[i]-v)*t);

// Index tile parts by cell, then answer the solid queries shots need.
function world(map) {
    const [W, H, D] = map.size, cells = new Map(), parts = [];
    const n = map.instances.length / 4;
    for (let i = 0; i < n; i++) {
        const x = map.instances[i*4], y = map.instances[i*4+1], z = map.instances[i*4+2], w = map.instances[i*4+3];
        const kind = w & 3, key = (z*H + y)*W + x;
        const center = kind===0 ? [(x+.5)*24,(y+.5)*24,z*20+1] : kind===1 ? [x*24,(y+.5)*24,z*20+10]
            : kind===2 ? [(x+.5)*24,y*24,z*20+10] : [(x+.5)*24,(y+.5)*24,z*20+9];
        parts.push({i, x, y, z, kind, sprite: w >> 3, key, center});
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(i);
    }
    const removed = new Set();
    const cell = (x, y, z) => x<0||y<0||z<0||x>=W||y>=H||z>=D ? null : cells.get((z*H+y)*W+x);
    const alive = (x, y, z, kind) => (cell(x, y, z) || []).find(i => !removed.has(i) && parts[i].kind === kind);
    return {W, H, D, parts, cells, cell, alive, removed};
}

// March a segment through the tile grid. Walls are planes at a cell's low
// x (kind 1) or y (kind 2) edge, floors sit at its base, features fill it.
function trace(w, from, to) {
    const steps = Math.ceil(length(from, to) / 2);
    let prev = from;
    for (let s = 1; s <= steps; s++) {
        const p = mix(from, to, s/steps);
        const a = prev.map((v, i) => Math.floor(v / (i===2 ? 20 : 24)));
        const b = p.map((v, i) => Math.floor(v / (i===2 ? 20 : 24)));
        const checks = [];
        if (a[0] !== b[0]) { const e = Math.max(a[0], b[0]); checks.push([(e*24-prev[0])/(p[0]-prev[0]), 1, e, null]); }
        if (a[1] !== b[1]) { const e = Math.max(a[1], b[1]); checks.push([(e*24-prev[1])/(p[1]-prev[1]), 2, null, e]); }
        if (a[2] !== b[2]) { const e = Math.max(a[2], b[2]); checks.push([(e*20-prev[2])/(p[2]-prev[2]), 0, null, null, e]); }
        checks.sort((m, n) => m[0]-n[0]);
        for (const [t, kind, ex, ey, ez] of checks) {
            const q = mix(prev, p, t);
            const c = q.map((v, i) => Math.floor(v / (i===2 ? 20 : 24)));
            if (ex !== null) c[0] = ex;
            if (ey !== null) c[1] = ey;
            if (ez !== undefined) c[2] = ez;
            const hit = w.alive(c[0], c[1], c[2], kind);
            if (hit !== undefined) return {point: q, part: hit, normal: kind===0 ? [0,0,Math.sign(prev[2]-p[2])] : kind===1 ? [Math.sign(prev[0]-p[0]),0,0] : [0,Math.sign(prev[1]-p[1]),0]};
        }
        const f = w.alive(b[0], b[1], b[2], 3);
        if (f !== undefined && p[2] - b[2]*20 < 15) return {point: p, part: f, normal: mix(prev, p, 0).map((v, i) => (prev[i]-p[i]) / (length(prev, p) || 1))};
        prev = p;
    }
    return {point: to, part: null, normal: [0,0,1]};
}

// 0-1 BFS: lateral steps and hanging cost one, rising through a wall or
// feature is free. A cell falls only when its span grows past what the
// intact building already needed, so crude support rules never drop
// geometry before anything is hit.
function spans(w) {
    const {W, H, D} = w, n = W*H*D, dist = new Float32Array(n).fill(Infinity);
    const occupied = new Uint8Array(n), structure = new Uint8Array(n);
    for (const [key, list] of w.cells) for (const i of list) {
        if (w.removed.has(i)) continue;
        occupied[key] = 1;
        if (w.parts[i].kind) structure[key] = 1;
    }
    const deque = [];
    for (let key = 0; key < W*H; key++) if (occupied[key]) { dist[key] = 0; deque.push(key); }
    for (let head = 0; head < deque.length; head++) {
        const key = deque[head], x = key % W, y = Math.floor(key / W) % H, z = Math.floor(key / (W*H));
        const next = [[x-1,y,z,1],[x+1,y,z,1],[x,y-1,z,1],[x,y+1,z,1],[x,y,z+1,structure[key]?0:1],[x,y,z-1,1]];
        for (const [a, b, c, cost] of next) {
            if (a<0||b<0||c<0||a>=W||b>=H||c>=D) continue;
            const k = (c*H+b)*W+a;
            if (!occupied[k] || dist[k] <= dist[key]+cost) continue;
            dist[k] = dist[key]+cost;
            deque.push(k);
        }
    }
    return dist;
}

// Choose standing cells and lines of fire through walls on one floor.
function deploy(w, level, rng) {
    const z = Math.min(Math.max(0, level-1), w.D-1);
    const stand = [];
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
        if (w.alive(x, y, z, 0) === undefined || w.alive(x, y, z, 3) !== undefined) continue;
        if (z+1 < w.D && w.alive(x, y, z+1, 3) !== undefined) continue;
        stand.push([x, y]);
    }
    if (stand.length < 8) return null;
    const middle = [w.W/2, w.H/2];
    // Anchor the squad toward one end so shots cross the building.
    let best = null;
    for (let i = 0; i < 60; i++) {
        const c = stand[Math.floor(rng()*stand.length)];
        const score = Math.hypot(c[0]-middle[0], c[1]-middle[1]) - 3*rng();
        if (!best || score > best.score) best = {c, score};
    }
    const anchor = best.c;
    const squad = stand.filter(c => Math.hypot(c[0]-anchor[0], c[1]-anchor[1]) < 4.5)
        .sort((a, b) => hash(a[0]*97+a[1], 1) - hash(b[0]*97+b[1], 1)).slice(0, 4);
    const eye = c => [(c[0]+.5)*24, (c[1]+.5)*24, z*20+11];
    const targets = [];
    for (let i = 0; i < 400 && targets.length < 40; i++) {
        const c = stand[Math.floor(rng()*stand.length)];
        const d = Math.hypot(c[0]-anchor[0], c[1]-anchor[1]);
        if (d < 6 || d > 20) continue;
        const from = eye(squad[0]), to = eye(c);
        const hit = trace(w, from, to);
        const blocked = hit.part !== null && w.parts[hit.part].kind !== 0;
        targets.push({c, at: to, score: d*.15 + (blocked ? 4 : 0) + rng(), blocked});
    }
    targets.sort((a, b) => b.score - a.score);
    return {z, squad: squad.map(eye), targets};
}

// One readable sequence: small arms, energy weapons, then heavy ordnance.
const program = [
    ['m4000', 0], ['lawpistol', 1], ['sniper', 2], ['plasma', 3],
    ['toxigun', 1], ['disruptor', 2], ['autocannon', 0], ['devastator', 3],
    ['grenade', 1], ['launcher', 0], ['dimension', 2]
];

export function stage(map, {seed = 7, level = 2, atlas = null} = {}) {
    const rng = random(seed), w = world(map);
    const plan = deploy(w, level, rng);
    const timeline = {seed, level, duration: 0, units: [], shots: [], blasts: [], debris: [], removals: [], particles: [], beams: [], lights: [], scorch: [], hits: []};
    if (!plan) return timeline;
    const baseline = spans(w);
    const colorOf = part => {
        if (!atlas) return [.5,.48,.44];
        const scale = atlas.width / 2048, id = w.parts[part].sprite;
        const bx = ((id % 32)*64 + 8 + 10 + Math.floor(rng()*28))*scale;
        const by = (Math.floor(id/32)*80 + 16 + 12 + Math.floor(rng()*40))*scale;
        for (let k = 0; k < 6; k++) {
            const o = (Math.floor(by + k*3*scale)*atlas.width + Math.floor(bx))*4;
            if (atlas.pixels[o+3] > 128) return [0,1,2].map(j => atlas.pixels[o+j]/255);
        }
        return [.45,.42,.38];
    };
    plan.squad.forEach((p, i) => timeline.units.push({at: p, suit: suits[(i+1) % 4], weapon: null, aims: []}));
    let t = .6, targetIndex = 0;
    const fallen = new Set();
    for (const [id, who] of program) {
        const weapon = weapons[id], unit = timeline.units[who % timeline.units.length];
        // Heavy ordnance prefers blocked lines so walls break open.
        // Skip lines a nearby pillar would stop point-blank.
        const clear = plan.targets.filter(x => {
            const hit = trace(w, unit.at, x.at);
            return length(unit.at, hit.point) > 60;
        });
        const pool = clear.filter(x => weapon.radius > 40 ? x.blocked : true);
        const list = pool.length ? pool : clear.length ? clear : plan.targets;
        const target = list[targetIndex++ % Math.max(1, list.length)];
        if (!target) break;
        unit.aims.push({t: t-.35, until: t + weapon.burst*weapon.gap + .6, to: target.at, weapon: id});
        for (let b = 0; b < weapon.burst; b++) {
            const fire = t + b*weapon.gap;
            const spread = weapon.kind==='laser' ? 0 : weapon.kind==='bullet' || weapon.kind==='toxin' ? 7 : 3;
            const aim = [target.at[0]+(rng()-.5)*spread*2, target.at[1]+(rng()-.5)*spread*2, target.at[2]+(rng()-.5)*spread];
            const dir = aim.map((v, i) => v - unit.at[i]), dl = Math.hypot(...dir) || 1;
            const muzzle = unit.at.map((v, i) => v + dir[i]/dl*(i===2 ? 0 : 9));
            const lob = weapon.kind === 'grenade';
            // Grenades arc over cover; everything else flies straight.
            let end = lob ? [aim[0], aim[1], plan.z*20+3] : aim.map((v, i) => muzzle[i] + (v-muzzle[i])*2.2);
            // Stop overshooting rounds at the map edge rather than in the void.
            let reach = 1;
            for (const [i, top] of [[0, w.W*24-1], [1, w.H*24-1]]) {
                const d = end[i]-muzzle[i];
                if (end[i] < 0) reach = Math.min(reach, -muzzle[i]/d);
                if (end[i] > top) reach = Math.min(reach, (top-muzzle[i])/d);
            }
            end = mix(muzzle, end, Math.max(0, reach));
            const hit = lob ? {point: end, part: w.alive(target.c[0], target.c[1], plan.z, 0) ?? null, normal: [0,0,1]} : trace(w, muzzle, end);
            const distance = length(muzzle, hit.point);
            const flight = lob ? 1.1 : weapon.speed ? distance / weapon.speed : .02;
            const impact = fire + flight;
            timeline.shots.push({weapon: id, unit: timeline.units.indexOf(unit), fire, impact, from: muzzle, to: hit.point, lob});
            timeline.lights.push({t: fire, life: .09, at: muzzle, color: weapon.color, power: weapon.kind==='bullet' ? 1.4 : 2});
            impactAt(timeline, w, weapon, id, impact, hit, rng, colorOf, baseline, fallen, plan);
        }
        t += weapon.burst*weapon.gap + (weapon.radius > 40 ? 2.2 : 1.1);
    }
    for (const u of timeline.units) u.weapon = u.aims[0]?.weapon ?? 'm4000';
    timeline.duration = t + 4;
    timeline.removals.sort((a, b) => a.t - b.t);
    timeline.particles.sort((a, b) => a.t - b.t);
    return timeline;
}

function impactAt(tl, w, weapon, id, t, hit, rng, colorOf, baseline, fallen, plan) {
    const p = hit.point, n = hit.normal, c = weapon.color;
    tl.hits.push({t, at: p, weapon: id});
    const burst = (count, make) => { for (let i = 0; i < count; i++) tl.particles.push(make(i)); };
    const away = s => [n[0]*s + (rng()-.5)*s*1.6, n[1]*s + (rng()-.5)*s*1.6, Math.abs(n[2])*s + rng()*s*.8];
    if (!weapon.radius) {
        // Small arms: sparks, a dust puff, a scorch dot, light damage.
        tl.lights.push({t, life: .12, at: p, color: c, power: 1.2});
        burst(weapon.kind==='toxin' ? 10 : 7, () => ({t, life: .35+rng()*.3, at: p, v: away(160), g: 380, size: [1.6, .6], color: weapon.kind==='toxin' ? [.5,1,.2] : [1,.85,.5], alpha: 1, shape: 'spark', add: true}));
        burst(2, () => ({t, life: .9+rng()*.6, at: p, v: away(16), g: -6, size: [4, 11], color: weapon.kind==='toxin' ? [.35,.6,.15] : [.5,.47,.42], alpha: .55, shape: 'smoke'}));
        if (weapon.kind === 'laser') burst(4, () => ({t, life: .6, at: p, v: away(10), g: -8, size: [5, 12], color: [.9,.2,.1], alpha: .5, shape: 'smoke'}));
        tl.scorch.push({t, at: p, radius: 7, power: weapon.kind==='laser' ? .8 : .45});
        if (hit.part !== null) damage(tl, w, t, [hit.part], weapon.power * (1 + rng()), rng, colorOf, baseline, fallen, plan);
        return;
    }
    const r = weapon.radius, big = r > 40;
    tl.blasts.push({t, at: p, radius: r, weapon: id});
    tl.lights.push({t, life: big ? 1.4 : .7, at: [p[0], p[1], p[2]+6], color: c, power: big ? 6 : 3.2});
    const core = weapon.kind==='dimension' ? [.85,.6,1] : weapon.kind==='disruptor' ? [.7,.75,1] : weapon.kind==='plasma' ? [.7,1,.6] : [1,.95,.8];
    tl.particles.push({t, life: big ? .45 : .25, at: p, v: [0,0,0], g: 0, size: [r*.4, r*1.7], color: core, alpha: 1, shape: 'glow', add: true});
    tl.particles.push({t, life: big ? .5 : .32, at: [p[0], p[1], Math.floor(p[2]/20)*20+1.5], v: [0,0,0], g: 0, size: [r*.2, r*2.1], color: c, alpha: .9, shape: 'ring', add: true});
    burst(big ? 26 : 12, () => ({t: t + rng()*.06, life: .55+rng()*.6, at: p.map((v, i) => v + (rng()-.5)*r*.35),
        v: [(rng()-.5)*r*4, (rng()-.5)*r*4, rng()*r*2.2], g: -40, drag: 3.2, size: [r*.25, r*.75], color: weapon.kind==='dimension' ? [.7,.3,1] : weapon.kind==='disruptor' ? [.4,.45,1] : weapon.kind==='plasma' ? [.4,1,.3] : [1,.55,.18], alpha: 1, shape: 'fire', add: true}));
    burst(big ? 22 : 9, () => ({t: t + .12 + rng()*.25, life: 2.4+rng()*2.6, at: p.map((v, i) => v + (rng()-.5)*r*.5),
        v: [(rng()-.5)*r*1.2, (rng()-.5)*r*1.2, 8+rng()*r*.5], g: -10, drag: 1.4, size: [r*.25, r*.9], color: weapon.kind==='dimension' ? [.3,.2,.4] : [.24,.22,.21], alpha: .75, shape: 'smoke'}));
    burst(big ? 46 : 20, () => ({t, life: .5+rng()*.8, at: p, v: [(rng()-.5)*520, (rng()-.5)*520, rng()*360], g: 420, size: [2, .8], color: [1,.8,.45], alpha: 1, shape: 'spark', add: true}));
    if (weapon.kind === 'dimension') burst(30, i => {
        const a = i/30*Math.PI*2, d = r*1.4;
        return {t: t - .5, life: .5, at: [p[0]+Math.cos(a)*d, p[1]+Math.sin(a)*d, p[2]+(rng()-.5)*20], v: [-Math.cos(a)*d*2, -Math.sin(a)*d*2, 0], g: 0, size: [3, 6], color: [.8,.5,1], alpha: 1, shape: 'glow', add: true};
    });
    tl.scorch.push({t, at: p, radius: r*1.3, power: 1});
    // Damage falls off with physical distance. Floor at ground level holds.
    const hitParts = [];
    for (const part of w.parts) {
        if (w.removed.has(part.i)) continue;
        const d = length(part.center, p);
        if (d < r) hitParts.push([part.i, weapon.power * (1 - Math.pow(d/r, 1.5))]);
    }
    for (const [i, dmg] of hitParts) damage(tl, w, t, [i], dmg, rng, colorOf, baseline, fallen, plan);
    collapse(tl, w, t, rng, colorOf, baseline, fallen);
}

function toughness(part) {
    const base = part.kind===0 ? 58 : part.kind===3 ? 30 : 46;
    return base * (.7 + .6*hash(part.i, 3));
}

function damage(tl, w, t, list, dmg, rng, colorOf, baseline, fallen, plan) {
    for (const i of list) {
        const part = w.parts[i];
        if (w.removed.has(i) || (part.z === 0 && part.kind === 0) || dmg < toughness(part)) continue;
        w.removed.add(i);
        tl.removals.push({t, part: i, cause: 'blast'});
        shatter(tl, w, part, t, rng, colorOf, 4 + Math.floor(rng()*4), 1);
    }
}

function collapse(tl, w, t, rng, colorOf, baseline, fallen) {
    const now = spans(w);
    const falling = [];
    for (const [key, list] of w.cells) {
        if (fallen.has(key) || !(now[key] > Math.max(5, baseline[key]))) continue;
        for (const i of list) if (!w.removed.has(i)) falling.push(i);
        fallen.add(key);
    }
    for (const i of falling) {
        const part = w.parts[i];
        w.removed.add(i);
        const delay = .25 + .05*part.z + rng()*.25;
        tl.removals.push({t: t+delay, part: i, cause: 'collapse'});
        shatter(tl, w, part, t+delay, rng, colorOf, 3 + Math.floor(rng()*3), 1.6);
        tl.particles.push({t: t+delay+.4, life: 3+rng()*2, at: [part.center[0], part.center[1], part.z*20], v: [(rng()-.5)*20,(rng()-.5)*20,10], g: -5, drag: 1, size: [10, 30], color: [.42,.39,.35], alpha: .5, shape: 'smoke'});
    }
}

// Chunks keep the paint of the part that broke. Each falls to the highest
// floor still standing below it and rests there as rubble.
function shatter(tl, w, part, t, rng, colorOf, count, size) {
    for (let k = 0; k < count; k++) {
        const at = part.center.map((v, i) => v + (rng()-.5)*(i===2 ? 14 : part.kind===1 ? (i===0 ? 3 : 20) : part.kind===2 ? (i===1 ? 3 : 20) : 20));
        const v = [(rng()-.5)*140, (rng()-.5)*140, 20+rng()*120];
        let rest = 0;
        for (let z = Math.min(w.D-1, Math.floor(at[2]/20)); z >= 0; z--) {
            const x = Math.floor(at[0]/24), y = Math.floor(at[1]/24);
            const floor = w.alive(x, y, z, 0);
            if (floor !== undefined && z*20+2 <= at[2]) { rest = z*20 + 2; break; }
        }
        const g = 420, vz = v[2], dz = at[2] - rest;
        const land = (vz + Math.sqrt(vz*vz + 2*g*Math.max(0, dz))) / g;
        tl.debris.push({t, land, at, v, rest, g, size: [size*(1.2+rng()*2.6), size*(1+rng()*2.2), size*(.8+rng()*1.8)],
            spin: [(rng()-.5)*14, (rng()-.5)*14, (rng()-.5)*14], color: colorOf(part.i).map(c => c*(.75+.35*rng()))});
    }
}

// Evaluate the timeline at time t. Everything is a pure function of t.
export function sample(tl, t, cut) {
    const removed = new Set();
    for (const r of tl.removals) { if (r.t > t) break; removed.add(r.part); }
    const out = {removed, sprites: [], beams: [], boxes: [], lights: [], shake: 0, scorch: [], units: []};
    const visible = z => !cut || (z <= cut[1] && z >= cut[0]);
    for (const p of tl.particles) {
        const age = t - p.t;
        if (age < 0) break;
        if (age > p.life) continue;
        const k = age / p.life, d = p.drag || 0;
        const travel = d ? (1 - Math.exp(-d*age)) / d : age;
        const at = p.at.map((v, i) => v + p.v[i]*travel - (i===2 ? .5*p.g*age*age : 0));
        if (!visible(at[2])) continue;
        const fade = p.shape==='smoke' ? Math.min(1, age*4) * (1-k)*(1-k) : (1-k);
        const color = p.shape==='fire' ? mix([1,.95,.7], p.color, Math.min(1, k*2.5)).map(v => v*(1-k*.6)) : p.color;
        if (p.shape === 'spark') {
            const vel = p.v.map((v, i) => v*(d ? Math.exp(-d*age) : 1) - (i===2 ? p.g*age : 0));
            out.beams.push({from: at, to: at.map((v, i) => v - vel[i]*.02), width: p.size[0], color, alpha: fade, style: 0});
        } else out.sprites.push({at, size: p.size[0] + (p.size[1]-p.size[0])*Math.sqrt(k), color, alpha: p.alpha*fade, shape: p.shape, add: !!p.add, seed: p.t*13.7 + p.at[0]});
    }
    for (const s of tl.shots) {
        const w = weapons[s.weapon], age = t - s.fire;
        if (age < -0.001 || t > s.impact + .25) continue;
        const muzzleAge = age;
        if (muzzleAge < .07 && visible(s.from[2])) out.sprites.push({at: s.from, size: w.kind==='bullet' ? 10 : 16, color: w.color, alpha: 1-muzzleAge/.07, shape: 'star', add: true, seed: s.fire*31});
        if (t > s.impact) {
            if (w.kind==='laser' && t < s.impact + .18) out.beams.push({from: s.from, to: s.to, width: 2.5*(1-(t-s.impact)/.18), color: w.color, alpha: 1, style: 1});
            continue;
        }
        const k = (t - s.fire) / Math.max(.001, s.impact - s.fire);
        let head = mix(s.from, s.to, k);
        if (s.lob) head[2] += Math.sin(k*Math.PI) * 46;
        if (!visible(head[2])) continue;
        const dir = s.to.map((v, i) => v - s.from[i]), dl = Math.hypot(...dir) || 1;
        const tail = len => head.map((v, i) => v - dir[i]/dl*len);
        if (w.kind === 'bullet') out.beams.push({from: head, to: tail(26), width: 1.3, color: w.color, alpha: 1, style: 0});
        else if (w.kind === 'laser') out.beams.push({from: s.from, to: s.to, width: 2.5, color: w.color, alpha: 1, style: 1});
        else if (w.kind === 'toxin') for (let j = 0; j < 3; j++) out.sprites.push({at: tail(j*7), size: 5+j*2, color: w.color, alpha: .8-.2*j, shape: 'glow', add: true, seed: j});
        else if (w.kind === 'disruptor') {
            out.sprites.push({at: head, size: 14, color: w.color, alpha: 1, shape: 'orb', add: true, seed: s.fire});
            out.beams.push({from: s.from, to: head, width: 1.2, color: w.color, alpha: .7, style: 2, seed: Math.floor(t*30)});
        } else if (w.kind === 'missile' || w.kind === 'dimension') {
            out.boxes.push({at: head, half: [5, 1.4, 1.4], dir, color: w.kind==='dimension' ? [.4,.25,.55] : [.45,.48,.42], glow: 0});
            out.sprites.push({at: tail(6), size: 10, color: w.color, alpha: 1, shape: 'glow', add: true, seed: 1});
        } else if (s.lob) out.boxes.push({at: head, half: [2.2, 2.2, 2.2], dir: [Math.cos(t*14), Math.sin(t*14), .3], color: [.55,.5,.3], glow: 0});
        else out.sprites.push({at: head, size: w.kind==='devastator' ? 20 : 13, color: w.color, alpha: 1, shape: 'orb', add: true, seed: s.fire});
        if (w.kind === 'missile' || w.kind === 'dimension') out.lights.push({at: head, color: w.color, power: 1.2});
    }
    // Missile smoke trails are evaluated from the shot, not stored.
    for (const s of tl.shots) {
        const w = weapons[s.weapon];
        if (w.kind !== 'missile' && w.kind !== 'dimension') continue;
        for (let j = 0; j < 24; j++) {
            const born = s.fire + (s.impact - s.fire) * j/24, age = t - born;
            if (age < 0 || age > 2.2) continue;
            const at = mix(s.from, s.to, j/24);
            at[2] += age*7;
            if (visible(at[2])) out.sprites.push({at, size: 5 + age*9, color: [.55,.53,.5], alpha: .45*(1-age/2.2), shape: 'smoke', add: false, seed: j + s.fire});
        }
    }
    for (const b of tl.debris) {
        const age = t - b.t;
        if (age < 0) continue;
        const a = Math.min(age, b.land);
        const at = [b.at[0]+b.v[0]*a, b.at[1]+b.v[1]*a, Math.max(b.rest, b.at[2]+b.v[2]*a-.5*b.g*a*a)];
        if (age > b.land) at[2] = b.rest + b.size[2]*.5;
        if (!visible(at[2])) continue;
        const spin = b.spin.map(s => s*a);
        out.boxes.push({at, half: b.size, euler: spin, color: b.color, glow: Math.max(0, 1-age*1.2)*.5});
    }
    for (const l of tl.lights) {
        const age = t - l.t;
        if (age < 0 || age > l.life || !visible(l.at[2])) continue;
        const k = age / l.life;
        out.lights.push({at: l.at, color: l.color, power: l.power * (k < .1 ? k*10 : (1-k)*(1-k)*1.1)});
    }
    for (const bl of tl.blasts) {
        const age = t - bl.t;
        if (age >= 0 && age < .6) out.shake = Math.max(out.shake, bl.radius/80 * (1-age/.6));
    }
    for (const s of tl.scorch) {
        const age = t - s.t;
        if (age >= 0) out.scorch.push({at: s.at, radius: s.radius, power: s.power, heat: Math.max(0, 1-age/3.5)});
    }
    out.lights.sort((a, b) => b.power - a.power).splice(8);
    tl.units.forEach((u, i) => {
        const aim = u.aims.find(a => t >= a.t && t <= a.until) || u.aims.filter(a => a.t <= t).pop() || u.aims[0];
        const weapon = aim?.weapon ?? u.weapon;
        let recoil = 0;
        for (const s of tl.shots) if (s.unit === i && t >= s.fire && t < s.fire + .12) recoil = 1 - (t - s.fire)/.12;
        out.units.push({at: u.at, suit: u.suit, weapon, aim: aim ? aim.to : [u.at[0]+24, u.at[1], u.at[2]], recoil, visible: visible(u.at[2])});
    });
    return out;
}
