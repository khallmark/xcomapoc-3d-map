// GPU side of the firefight. The scene shader gets two small hooks (lights
// and scorch marks, see sceneFx); everything else draws after the scene into
// the same depth buffer: debris and soldiers as lit boxes, then tracers,
// beams, fire, smoke and flashes as premultiplied additive or "over" quads.
import {RISE} from './battle.js';
import {arms, figure} from './arms.js';

export const LIGHTS = 8, SCORCH = 48;

// Appended to the scene fragment shader. Bright surfaces stay readable:
// soot darkens paint, flashes add colour scaled by how the surface faces them.
export const sceneFx = `
uniform vec4 fxLight[${LIGHTS}];
uniform vec3 fxTint[${LIGHTS}];
uniform int fxLights;
uniform vec4 fxScorch[${SCORCH}];
uniform vec2 fxBurn[${SCORCH}];
uniform int fxScorches;
vec3 fxSurface(vec3 lit, vec3 paint) {
    vec3 rgb=lit;
    for (int i=0;i<${SCORCH};i++) {
        if (i>=fxScorches) break;
        vec3 d=(world-fxScorch[i].xyz)*vec3(1.,1.,1.633);
        float r=fxScorch[i].w, k=1.-smoothstep(r*.25,r,length(d));
        float n=.75+.25*sin(world.x*.9+world.y*1.3+world.z*.7)*sin(world.y*.7-world.x*.4);
        rgb*=1.-.72*fxBurn[i].x*k*n;
        rgb+=vec3(1.,.38,.08)*fxBurn[i].y*k*k*n*.9;
    }
    for (int i=0;i<${LIGHTS};i++) {
        if (i>=fxLights) break;
        vec3 d=(fxLight[i].xyz-world)*vec3(1.,1.,1.633);
        float face=.35+.65*max(0.,dot(normal*vec3(1.,1.,1.633),normalize(d)));
        rgb+=(paint+.25)*fxTint[i]*fxLight[i].w*face/(1.+dot(d,d)/2600.);
    }
    return rgb;
}`;

const project = `
uniform vec4 angle;
uniform vec2 scale, pan, viewport;
uniform vec3 center;
vec4 project(vec3 p) {
    vec3 v=(p-center)*vec3(1.41421356,1.41421356,2.30940108);
    float depth=dot(v.xy,angle.xy);
    vec2 screen=vec2(dot(v.xy,vec2(angle.y,-angle.x)), v.z*angle.w-depth*angle.z);
    return vec4(screen*scale+pan, -(depth*angle.w+v.z*angle.z)/6000., 1.);
}`;

const boxVertex = `#version 300 es
${project}
layout(location=0) in vec3 corner;
layout(location=1) in vec3 side;
layout(location=2) in vec3 middle;
layout(location=3) in vec3 ax;
layout(location=4) in vec3 ay;
layout(location=5) in vec3 az;
layout(location=6) in vec4 paint;
out vec3 color;
out float glow;
out vec3 n;
void main() {
    vec3 p=middle+ax*corner.x+ay*corner.y+az*corner.z;
    n=normalize(ax*side.x/max(1e-4,dot(ax,ax))+ay*side.y/max(1e-4,dot(ay,ay))+az*side.z/max(1e-4,dot(az,az)));
    color=paint.rgb;
    glow=paint.a;
    gl_Position=project(p);
}`;

const boxFragment = `#version 300 es
precision highp float;
in vec3 color;
in float glow;
in vec3 n;
out vec4 result;
void main() {
    vec3 key=normalize(vec3(-.72,.46,1.633));
    vec3 rgb=color*(.5+.55*max(0.,dot(n,key))+.08*n.z);
    result=vec4(mix(rgb,vec3(1.,.6,.25)+color*.5,glow),1.);
}`;

const spriteVertex = `#version 300 es
${project}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;
layout(location=2) in vec4 tint;
layout(location=3) in vec3 info;
out vec2 q;
out vec4 col;
flat out vec3 kind;
void main() {
    q=corner;
    col=tint;
    kind=info;
    if (info.x==5.) {
        gl_Position=project(place.xyz+vec3(corner*place.w,0.));
        return;
    }
    gl_Position=project(place.xyz);
    gl_Position.xy+=corner*place.w*1.41421356*scale;
    gl_Position.z-=place.w*.8/6000.;
}`;

const spriteFragment = `#version 300 es
precision highp float;
in vec2 q;
in vec4 col;
flat in vec3 kind;
out vec4 result;
float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main() {
    float r=length(q), s=kind.y, a=0.;
    vec3 rgb=col.rgb;
    float n=noise(q*2.6+s)*.6+noise(q*5.3-s)*.4;
    if (kind.x==0.) a=exp(-r*r*4.);
    else if (kind.x==1.) { a=smoothstep(1.,.25,r+.45*(n-.5)); rgb*=1.+1.4*(1.-r)*(1.-r); }
    else if (kind.x==2.) a=smoothstep(1.,.15,r+.55*(n-.45))*.9;
    else if (kind.x==3.) a=exp(-r*r*14.)+.9*(max(0.,1.-abs(q.y)*12.)+max(0.,1.-abs(q.x)*12.))*(1.-r);
    else if (kind.x==4.) { a=exp(-r*r*9.)+.45*exp(-r*r*2.); rgb=mix(rgb,vec3(1.),exp(-r*r*30.)); }
    else a=exp(-pow((r-.82)*8.,2.))*(.7+.3*n);
    a=clamp(a,0.,1.)*col.a;
    result=vec4(rgb*a,kind.z>.5 ? 0. : a);
}`;

const beamVertex = `#version 300 es
${project}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 from;
layout(location=2) in vec4 to;
layout(location=3) in vec4 tint;
out vec2 q;
out vec4 col;
flat out float style;
void main() {
    vec4 a=project(from.xyz), b=project(to.xyz);
    vec2 d=(b.xy-a.xy)*viewport, perp=normalize(vec2(-d.y,d.x)+1e-6);
    float zoom=scale.x*viewport.x*.5;
    vec4 p=mix(a,b,corner.x);
    p.xy+=perp*corner.y*max(1.2,from.w*zoom*1.41421356*2.)/viewport;
    p.z-=1./6000.;
    q=corner;
    col=tint;
    style=to.w;
    gl_Position=p;
}`;

const beamFragment = `#version 300 es
precision highp float;
in vec2 q;
in vec4 col;
flat in float style;
out vec4 result;
void main() {
    float a=exp(-q.y*q.y*3.)*col.a;
    if (style==0.) a*=1.-q.x;
    vec3 rgb=mix(col.rgb,vec3(1.),exp(-q.y*q.y*18.));
    result=vec4(rgb*a,0.);
}`;

const cube = [];
for (const [axis, sign] of [[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]) {
    const u = (axis+1)%3, v = (axis+2)%3;
    for (const [s, t] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
        const p = [0,0,0], n = [0,0,0];
        p[axis] = sign; p[u] = s*sign; p[v] = t; n[axis] = sign;
        cube.push(...p, ...n);
    }
}

const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
// Physical axes to world axes: one world z unit stands RISE times taller.
const toWorld = v => [v[0], v[1], v[2]/RISE];

function euler([a, b, c]) {
    const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
    return [[cb*cc, cb*sc, -sb], [sa*sb*cc-ca*sc, sa*sb*sc+ca*cc, sa*cb], [ca*sb*cc+sa*sc, ca*sb*sc-sa*cc, ca*cb]];
}

// Stand-in soldiers with the weapon they are firing, turned toward the aim.
function soldiers(frame, out) {
    for (const u of frame.units) {
        if (!u.visible) continue;
        const yaw = Math.atan2(u.aim[1]-u.at[1], u.aim[0]-u.at[0]);
        const fx = [Math.cos(yaw), Math.sin(yaw), 0], fy = [-Math.sin(yaw), Math.cos(yaw), 0];
        const feet = [u.at[0], u.at[1], Math.floor(u.at[2]/20)*20+2];
        const place = (parts, origin, pitch = 0) => {
            const cp = Math.cos(pitch), sp = Math.sin(pitch);
            const ax = [fx[0]*cp, fx[1]*cp, sp], az = [-fx[0]*sp, -fx[1]*sp, cp];
            for (const [x, y, z, hx, hy, hz, color, glow = 0] of parts) {
                const c = [0,1,2].map(i => origin[i] + ax[i]*x + fy[i]*y + az[i]*z);
                out.push(...toWorld(c), ...toWorld(ax.map(v => v*hx)), ...toWorld(fy.map(v => v*hy)), ...toWorld(az.map(v => v*hz)), ...color, glow);
            }
        };
        const base = [feet[0], feet[1], feet[2]*RISE];
        place(figure(u.suit), base);
        const rise = (u.aim[2]-u.at[2])*RISE, run = Math.hypot(u.aim[0]-u.at[0], u.aim[1]-u.at[1]);
        const grip = [base[0]+fx[0]*(3.5-1.6*u.recoil)+fy[0]*1.2, base[1]+fx[1]*(3.5-1.6*u.recoil)+fy[1]*1.2, base[2]+14.5];
        place(arms[u.weapon] || arms.m4000, grip, Math.atan2(rise, run));
    }
}

export function effects(gl) {
    function link(vs, fs, names) {
        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        const u = {program};
        for (const name of ['angle','scale','pan','center','viewport']) u[name] = gl.getUniformLocation(program, name);
        return u;
    }
    function layout(shape, size, spec) {
        const vao = gl.createVertexArray(), base = gl.createBuffer(), data = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, base);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW);
        const stride = spec.base.reduce((a, b) => a + b, 0) * 4;
        let offset = 0;
        spec.base.forEach((n, i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset);
            offset += n*4;
        });
        gl.bindBuffer(gl.ARRAY_BUFFER, data);
        offset = 0;
        spec.instance.forEach((n, j) => {
            const i = spec.base.length + j;
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, n, gl.FLOAT, false, size*4, offset);
            gl.vertexAttribDivisor(i, 1);
            offset += n*4;
        });
        gl.bindVertexArray(null);
        return {vao, data, size, count: shape.length / stride * 4};
    }
    const quad = [-1,-1, 1,-1, -1,1, 1,1], strip = [0,-1, 1,-1, 0,1, 1,1];
    const passes = {
        box: {...link(boxVertex, boxFragment), ...layout(cube, 16, {base: [3,3], instance: [3,3,3,3,4]})},
        sprite: {...link(spriteVertex, spriteFragment), ...layout(quad, 11, {base: [2], instance: [4,4,3]})},
        beam: {...link(beamVertex, beamFragment), ...layout(strip, 12, {base: [2], instance: [4,4,4]})}
    };
    const shapes = {glow: 0, fire: 1, smoke: 2, star: 3, orb: 4, ring: 5};

    function run(pass, values, view, primitive, vertices) {
        if (!values.length) return;
        gl.useProgram(pass.program);
        gl.uniform4fv(pass.angle, view.angle);
        gl.uniform2fv(pass.scale, view.scale);
        gl.uniform2fv(pass.pan, view.pan);
        gl.uniform3fv(pass.center, view.center);
        gl.uniform2fv(pass.viewport, view.viewport);
        gl.bindVertexArray(pass.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, pass.data);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STREAM_DRAW);
        gl.drawArraysInstanced(primitive, 0, vertices, values.length / pass.size);
        gl.bindVertexArray(null);
    }

    function draw(frame, view) {
        const boxes = [];
        for (const b of frame.boxes) {
            let axes;
            if (b.euler) axes = euler(b.euler);
            else {
                const x = unit([b.dir[0], b.dir[1], b.dir[2]*RISE]);
                const y = unit(Math.abs(x[2]) > .95 ? [0,1,0] : cross([0,0,1], x));
                axes = [x, y, cross(x, y)];
            }
            boxes.push(...b.at, ...axes.flatMap((a, i) => toWorld(a.map(v => v*b.half[i]))), ...b.color, b.glow);
        }
        soldiers(frame, boxes);
        const sprites = [];
        for (const s of [...frame.sprites].sort((a, b) => a.add - b.add))
            sprites.push(...s.at, s.size, ...s.color, s.alpha, shapes[s.shape], s.seed % 97, s.add ? 1 : 0);
        const beams = [];
        for (const b of frame.beams) beams.push(...b.from, b.width, ...b.to, b.style, ...b.color, b.alpha);
        gl.enable(gl.DEPTH_TEST);
        run(passes.box, boxes, view, gl.TRIANGLES, 36);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        run(passes.sprite, sprites, view, gl.TRIANGLE_STRIP, 4);
        run(passes.beam, beams, view, gl.TRIANGLE_STRIP, 4);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
    }

    // Upload lights and scorch marks to the scene program before it draws.
    function scene(u, frame) {
        const lights = frame?.lights ?? [], marks = (frame?.scorch ?? []).slice(-SCORCH);
        const L = new Float32Array(LIGHTS*4), T = new Float32Array(LIGHTS*3);
        lights.slice(0, LIGHTS).forEach((l, i) => { L.set([...l.at, l.power], i*4); T.set(l.color, i*3); });
        const S = new Float32Array(SCORCH*4), B = new Float32Array(SCORCH*2);
        marks.forEach((s, i) => { S.set([...s.at, s.radius], i*4); B.set([s.power, s.heat], i*2); });
        gl.uniform4fv(u.fxLight, L);
        gl.uniform3fv(u.fxTint, T);
        gl.uniform1i(u.fxLights, Math.min(LIGHTS, lights.length));
        gl.uniform4fv(u.fxScorch, S);
        gl.uniform2fv(u.fxBurn, B);
        gl.uniform1i(u.fxScorches, marks.length);
    }
    return {draw, scene};
}
