// City explorer's light projection, fitted to the current tactical map.
// Tactical z steps project to twice the height of a horizontal texel.
import {effects, sceneFx} from './effects.js';

const lighting = `
uniform vec4 angle;
uniform vec3 center;
uniform bool casting;
const vec3 sun=vec3(-.72,.46,1.);
vec3 lightSpace(vec3 world) {
    vec3 p=world-center;
    vec2 extent=center.xy+center.z*abs(sun.xy)+4.;
    return .5+.5*vec3((p.xy-p.z*sun.xy)/extent,-p.z/(center.z+1.));
}`;

const vertex = `#version 300 es
${lighting}
layout(location=0) in vec3 position;
layout(location=1) in vec3 surface;
layout(location=2) in vec4 cell;
layout(location=3) in vec2 spriteUV;
uniform vec2 scale, pan, floors;
uniform bool walls, classic, decal;
out vec2 uv;
out vec3 world;
flat out vec3 normal;
flat out int cutout;
flat out int finish;
vec4 project(vec3 p) {
    world=p;
    if (casting) return vec4(2.*lightSpace(p)-1.,1.);
    vec3 v = (p-center) * vec3(1.41421356,1.41421356,2.30940108);
    float depth = dot(v.xy,angle.xy);
    vec2 screen = vec2(dot(v.xy,vec2(angle.y,-angle.x)), v.z*angle.w-depth*angle.z);
    return vec4(screen*scale+pan, -(depth*angle.w+v.z*angle.z)/6000.,1.);
}
void main() {
    int kind = int(cell.w) & 3;
    if (cell.z<floors.x || cell.z>floors.y || (!walls && (kind==1 || kind==2))) {
        gl_Position=vec4(2.,2.,2.,1.);
        return;
    }
    cutout = int(cell.w) & 4;
    float id = floor(cell.w/8.);
    vec2 base = vec2(mod(id,32.)*64.,floor(id/32.)*80.)+vec2(8.,16.);
    vec3 origin = cell.xyz*vec3(24.,24.,20.);
    normal=vec3(0.,0.,1.);
    finish=0;
    if (classic || decal) {
        vec2 q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1);
        if (classic) {
            // The shared translation of the sprite origin cancels when framing
            // the scene. Adjacent tile centers advance by (±24,12) or (0,-40).
            uv = base + q*vec2(49.,65.);
            gl_Position = project(origin);
            gl_Position.xy += (uv-base-vec2(24.,40.))*vec2(1.,-1.)*scale;
            return;
        }
        // Decorative sprites with neither mask get an alpha-tested plane.
        vec3 local = vec3(q*24.,2.1);
        if (kind==1) local=vec3(.1,q.x*24.,q.y*20.);
        if (kind==2) local=vec3(q.x*24.,.1,q.y*20.);
        if (kind==3) local=vec3(q.x*24.,24.-q.x*24.,q.y*20.);
        if (kind==1) normal=vec3(1.,0.,0.);
        if (kind==2) normal=vec3(0.,1.,0.);
        if (kind==3) normal=normalize(vec3(1.,1.,0.));
        if (dot(normal.xy,angle.xy)<0.) normal.xy=-normal.xy;
        uv=base+vec2(24.+local.x-local.y,40.+.5*(local.x+local.y)-2.*local.z);
        gl_Position=project(origin+local);
        return;
    }
    normal=surface;
    if (dot(normal,casting ? sun*vec3(1.,1.,1.633) : vec3(angle.xy*angle.w,angle.z))<=0.) {
        gl_Position=vec4(2.,2.,2.,1.);
        return;
    }
    gl_Position=project(origin+position);
    // Break exact ties between coplanar features, walls and floors.
    gl_Position.z-=float(kind)*.000001;
    finish=int(max(0.,-spriteUV.x));
    uv=finish>0 ? vec2(-8.*spriteUV.x+4.,4.) : base+spriteUV;
}`;

// Keep the expensive color filter out of the depth pass, including on
// drivers that evaluate both branches of a uniform conditional.
const shadowFragment = `#version 300 es
precision highp float;
in vec2 uv;
flat in int cutout;
uniform sampler2D atlas;
uniform bool decal;
void main() {
    vec2 p=uv*(float(textureSize(atlas,0).x)/2048.);
    if ((decal || cutout!=0) && texelFetch(atlas,ivec2(p),0).a<.5) discard;
}`;

const fragment = `#version 300 es
precision highp float;
${lighting}
in vec2 uv;
in vec3 world;
flat in vec3 normal;
flat in int cutout;
flat in int finish;
uniform sampler2D atlas;
uniform highp sampler2DShadow sunDepth;
uniform bool classic, decal, mesh;
out vec4 color;
// City explorer renderer.js: use the lower-contrast diagonal when enlarging
// pixel art. Reweight RGB triples together to preserve the palette's hues.
vec3 reconstruct(vec2 coord) {
    vec2 p=coord-.5, f=fract(p);
    ivec2 i=ivec2(floor(p));
    vec3 a=texelFetch(atlas,i,0).rgb, b=texelFetchOffset(atlas,i,0,ivec2(1,0)).rgb;
    vec3 c=texelFetchOffset(atlas,i,0,ivec2(0,1)).rgb, d=texelFetchOffset(atlas,i,0,ivec2(1,1)).rgb;
    float ad=length(a-d), bc=length(b-c);
    float edge=(bc-ad)/(ad+bc+.08);
    float w=mix(f.x*f.y,edge>0.?min(f.x,f.y):max(f.x+f.y-1.,0.),abs(edge));
    vec4 weights=vec4(1.-f.x-f.y+w,f.x-w,f.y-w,w);
    // Check both ends of a 2:1 isometric run before smoothing its steps.
    vec3 tl=texelFetchOffset(atlas,i,0,ivec2(-1,0)).rgb, tr=texelFetchOffset(atlas,i,0,ivec2(2,0)).rgb;
    vec3 bl=texelFetchOffset(atlas,i,0,ivec2(-1,1)).rgb, br=texelFetchOffset(atlas,i,0,ivec2(2,1)).rgb;
    float down=mix(length(tl-d),length(a-br),f.x), up=mix(length(bl-b),length(c-tr),f.x);
    float slope=(up-down)/(up+down+.025);
    float t=2.*f.y-(slope>0.?f.x:1.-f.x);
    vec4 run=max(vec4(0.),1.-abs(t-vec4(0.,-1.,2.,1.)));
    weights=mix(weights,slope>0.?run:run.yxwz,smoothstep(.4,.95,abs(slope)));
    mat4x3 taps=mat4x3(a,b,c,d);
    vec3 v=taps*weights;
    vec4 dist=vec4(dot(a-v,a-v),dot(b-v,b-v),dot(c-v,c-v),dot(d-v,d-v));
    weights/=.002+dist+.32*dot(weights,dist);
    return taps*weights/dot(weights,vec4(1.));
}
// Anchor detail to the model, not the camera. Fade fine patterns before
// they alias when an entire factory fits on screen.
vec3 material(vec3 base, float detail) {
    vec3 p=world*vec3(1.,1.,1.633);
    float u=p.x+p.y, v=abs(normal.z)>.7 ? p.y : p.z;
    float grain=sin(v*4.7+sin(u*.37)+.5*sin(v*2.+u*.2));
    if (finish>=230 && finish<=236) {
        float veins=sin(dot(p,vec3(.7,.4,.85))+1.7*sin(u*.27)+.5*grain);
        return base*(1.-detail*.16*smoothstep(.77,1.,veins));
    }
    if (finish==21 || finish==22 || finish==95) {
        float weave=cos(u*8.)*cos(v*7.);
        return base*(1.+detail*(.08*weave-.11*pow(abs(sin(v*.85)),10.)));
    }
    if (finish==169 || finish==170 || (finish>=114 && finish<=117))
        return base*(1.+detail*(.11*grain+.06*sin(v*2.+sin(u*.12))));
    float band=sin(v*.9+normal.x*2.-normal.y+u*.13);
    return base*(1.+detail*(.04*grain+.1*band)) + vec3(.07,.09,.12)*detail*smoothstep(.83,1.,band);
}
vec3 lightSurface(vec3 paint) {
    vec3 p=lightSpace(world);
    float visible=.25*(textureOffset(sunDepth,p,ivec2(-1,0))+textureOffset(sunDepth,p,ivec2(1,0))+
                       textureOffset(sunDepth,p,ivec2(0,-1))+textureOffset(sunDepth,p,ivec2(0,1)));
    vec3 key=normalize(sun*vec3(1.,1.,1.633));
    vec3 eye=vec3(angle.xy*angle.w,angle.z);
    float direct=max(0.,dot(normal,key))*visible;
    vec3 ambient=vec3(.71,.76,.84)+.055*normal.z;
    vec3 rgb=paint*(ambient+vec3(.36,.29,.19)*direct);

    // Use the city palette cues conservatively: rooms also have blue paint
    // and wooden furniture, and their sprites already contain highlights.
    float glass=smoothstep(.16,.44,paint.b-paint.r)*smoothstep(.25,.6,paint.b);
    float brass=smoothstep(.25,.58,paint.r-paint.b)*smoothstep(.07,.31,paint.g-paint.b);
    float chroma=max(abs(paint.b-paint.r),abs(paint.b-paint.g));
    float steel=(1.-smoothstep(.12,.25,chroma))*smoothstep(.28,.64,paint.b);
    float shine=pow(max(0.,dot(normal,normalize(key+eye))),24.)*visible;
    float rim=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
    vec3 reflection=glass*vec3(.65,.89,1.)*(.04+.18*rim+.24*shine);
    reflection+=(steel*vec3(.86,.92,1.)+brass*vec3(1.,.79,.39))*(.22*shine+.065*rim);
    rgb+=(1.-rgb)*reflection;
    float lamp=smoothstep(.83,.97,min(paint.r,paint.g))*(1.-smoothstep(.72,.87,paint.b));
    return mix(rgb,paint,lamp);
}
${sceneFx}
void main() {
    vec2 coord=uv*(float(textureSize(atlas,0).x)/2048.);
    vec4 pixel=texelFetch(atlas,ivec2(coord),0);
    if ((classic || decal || cutout!=0) && pixel.a<.5) discard;
    if (classic) { color=pixel; return; }
    if (mesh) { color=vec4(fxSurface(lightSurface(vec3(.65,.72,.78)),vec3(.65,.72,.78)),1.); return; }
    if (finish>0) {
        float detail=1.-smoothstep(.2,1.,length(fwidth(world)));
        vec3 paint=material(pixel.rgb,detail);
        color=vec4(fxSurface(lightSurface(paint),paint),1.);
        return;
    }
    vec2 dx=dFdx(coord), dy=dFdy(coord);
    float footprint=sqrt(max(dot(dx,dx),dot(dy,dy)));
    vec3 rgb=textureLod(atlas,coord/vec2(textureSize(atlas,0)),log2(max(.001,footprint))).rgb;
    if (footprint<1.) rgb=mix(reconstruct(coord),rgb,smoothstep(.4,1.,footprint));
    color=vec4(fxSurface(lightSurface(rgb),rgb),1.);
}`;

export function renderer(canvas) {
    const gl = canvas.getContext('webgl2', {alpha: true, antialias: true});
    if (!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.');
    function link(fs) {
        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fs]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        const uniforms = {program};
        for (const name of ['angle','pan','scale','center','floors','walls','classic','decal','casting','sunDepth','mesh',
                             'fxLight','fxTint','fxLights','fxScorch','fxBurn','fxScorches']) {
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return uniforms;
    }
    const caster = link(shadowFragment), uniforms = link(fragment);
    gl.useProgram(caster.program);
    gl.uniform1i(caster.casting, true);
    gl.useProgram(uniforms.program);
    const depth = gl.createTexture(), shadow = gl.createFramebuffer(), resolution = 1536;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, resolution, resolution);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Cannot create shadow map.');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.uniform1i(uniforms.sunDepth, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const vertices = gl.createBuffer(), sprites = gl.createBuffer(), instances = gl.createBuffer();
    gl.enableVertexAttribArray(2);
    gl.vertexAttribDivisor(2, 1);
    function upload(buffer, data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }
    function setAtlas({vertices: data, atlas}) {
        upload(vertices, data);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 32, 24);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.width, atlas.height, 0,
                      gl.RGBA, gl.UNSIGNED_BYTE, atlas.pixels);
        gl.generateMipmap(gl.TEXTURE_2D);
    }
    const fx = effects(gl);
    let map, shadowKey, hidden = 0;
    function setMap(scene) {
        map = scene;
        shadowKey = null;
        hidden = 0;
        if (map.classic) upload(sprites, map.classic);
        upload(instances, map.instances);
    }
    // Destroyed parts move past the cutaway, so every pass skips them. Removal
    // sets grow in time order, so their size identifies the whole set.
    function hide(removed) {
        if (!map || removed.size === hidden) return;
        const data = map.instances.slice();
        for (const i of removed) data[i*4+2] = 65535;
        upload(instances, data);
        hidden = removed.size;
        shadowKey = null;
    }
    function setView(pass, level, solo, walls) {
        gl.uniform3f(pass.center, map.size[0]*12, map.size[1]*12, map.size[2]*10);
        gl.uniform2f(pass.floors, solo ? level-1 : 0, level-1);
        gl.uniform1i(pass.walls, walls);
    }
    function drawParts(pass, level, solo) {
        for (const {z, count, start, offset, copies} of map.batches) {
            if (z >= level || (solo && z !== level-1)) continue;
            gl.uniform1i(pass.decal, !count);
            gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, 0, offset);
            if (count) gl.drawArraysInstanced(gl.TRIANGLES, start, count, copies);
            else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, copies);
        }
    }
    // A cutaway removes shadow casters too. Orbiting and sliding Compare
    // only move the observer, so both can reuse the same light-space depth.
    function castShadows(level, solo, walls) {
        const key = `${level}:${solo}:${walls}:${hidden}`;
        if (shadowKey === key) return;
        gl.useProgram(caster.program);
        setView(caster, level, solo, walls);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadow);
        gl.disable(gl.SCISSOR_TEST);
        gl.viewport(0, 0, resolution, resolution);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.5, 6);
        drawParts(caster, level, solo);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(uniforms.program);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.SCISSOR_TEST);
        shadowKey = key;
    }
    function draw(camera) {
        if (!map) return;
        const {yaw, pitch, zoom, x, y, level, solo, walls, mode, split} = camera;
        const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 2);
        if (canvas.width !== Math.round(w*ratio) || canvas.height !== Math.round(h*ratio)) {
            canvas.width = Math.round(w*ratio);
            canvas.height = Math.round(h*ratio);
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.disable(gl.SCISSOR_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const cut = mode === 'compare' ? Math.round(canvas.width*split) : mode === 'classic' ? canvas.width : 0;
        gl.enable(gl.SCISSOR_TEST);
        gl.uniform4f(uniforms.angle, Math.cos(yaw), Math.sin(yaw), Math.sin(pitch), Math.cos(pitch));
        gl.uniform2f(uniforms.scale, 2*zoom/w, 2*zoom/h);
        gl.uniform2f(uniforms.pan, 2*x/w, -2*y/h);
        gl.uniform1i(uniforms.mesh, mode==='mesh');
        setView(uniforms, level, solo, walls);
        if (cut) {
            gl.disable(gl.DEPTH_TEST);
            gl.scissor(0, 0, cut, canvas.height);
            gl.uniform1i(uniforms.classic, true);
            gl.disableVertexAttribArray(0);
            gl.disableVertexAttribArray(1);
            gl.disableVertexAttribArray(3);
            gl.bindBuffer(gl.ARRAY_BUFFER, sprites);
            gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, 0, 0);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, map.classic.length/4);
        }
        if (cut < canvas.width) {
            gl.enable(gl.DEPTH_TEST);
            gl.scissor(cut, 0, canvas.width-cut, canvas.height);
            gl.uniform1i(uniforms.classic, false);
            gl.enableVertexAttribArray(0);
            gl.enableVertexAttribArray(1);
            gl.enableVertexAttribArray(3);
            gl.bindBuffer(gl.ARRAY_BUFFER, instances);
            castShadows(level, solo, walls);
            fx.scene(uniforms, camera.fx);
            drawParts(uniforms, level, solo);
            if (camera.fx) {
                fx.draw(camera.fx, {angle: [Math.cos(yaw), Math.sin(yaw), Math.sin(pitch), Math.cos(pitch)],
                    scale: [2*zoom/w, 2*zoom/h], pan: [2*x/w, -2*y/h], viewport: [w, h],
                    center: [map.size[0]*12, map.size[1]*12, map.size[2]*10]});
                gl.useProgram(uniforms.program);
            }
        }
    }
    return {setAtlas, setMap, hide, draw};
}
