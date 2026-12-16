// City explorer's light projection, fitted to the current tactical map.
// Tactical z steps project to twice the height of a horizontal texel.
const lighting = `
uniform vec4 angle;
uniform vec3 center;
uniform bool casting, glazing;
const vec3 sun=vec3(-.72,.46,1.);
vec3 lightSpace(vec3 world) {
    vec3 p=world-center;
    vec2 extent=center.xy+center.z*abs(sun.xy)+4.;
    return .5+.5*vec3((p.xy-p.z*sun.xy)/extent,-p.z/(center.z+1.));
}`;

const projection = `
${lighting}
layout(location=2) in vec4 cell;
uniform vec2 scale, pan;
out vec2 fieldUV;
out vec3 world;
vec4 project(vec3 p) {
    world=p;
    if (casting) return vec4(2.*lightSpace(p)-1.,1.);
    vec3 v = (p-center) * vec3(1.41421356,1.41421356,2.30940108);
    float depth = dot(v.xy,angle.xy);
    vec2 screen = vec2(dot(v.xy,vec2(angle.y,-angle.x)), v.z*angle.w-depth*angle.z);
    fieldUV=screen*vec2(1.,-1.);
    return vec4(screen*scale+pan, -(depth*angle.w+v.z*angle.z)/6000.,1.);
}`;

const vertex = `#version 300 es
${projection}
layout(location=0) in vec3 position;
layout(location=1) in vec3 surface;
layout(location=3) in vec2 spriteUV;
uniform vec2 floors;
uniform bool walls, classic, decal;
uniform int metal;
uniform float spin;
out vec2 uv;
out vec2 padXY;
out vec2 spindle;
flat out vec3 normal;
flat out int cutout;
flat out int finish;
void main() {
    int kind = int(cell.w) & 3;
    bool curtain=glazing && spriteUV.x==-251.;
    if (cell.z<floors.x || cell.z>floors.y || (!walls && (kind==1 || kind==2 || curtain))) {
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
    vec3 point=position;
    normal=surface;
    if (spin!=0.) {
        float c=cos(spin), s=sin(spin);
        mat2 turn=mat2(c,s,-s,c);
        point.xy=24.+turn*(point.xy-24.);
        normal.xy=turn*normal.xy;
    }
    if (glazing && !curtain && dot(normal,vec3(angle.xy*angle.w,angle.z))<0.) normal=-normal;
    if (dot(normal,casting ? sun*vec3(1.,1.,1.633) : vec3(angle.xy*angle.w,angle.z))<=0.) {
        gl_Position=vec4(2.,2.,2.,1.);
        return;
    }
    gl_Position=project(origin+point);
    // Break exact ties between coplanar features, walls and floors.
    gl_Position.z-=float(kind)*.000001;
    finish=int(max(0.,-spriteUV.x));
    uv=finish>0 ? vec2(-8.*spriteUV.x+4.,4.) : base+spriteUV;
    // The stone plinth has square corners outside the turned metalwork.
    if (metal==2 || (metal==1 && length(position.xy-12.)<12.)) {
        spindle=position.xy-12.;
        finish=255+metal;
    }
    if (finish>0 && spriteUV.y<0.) {
        int quarter=int(-spriteUV.y)-1;
        padXY=point.xy-24.*vec2(quarter&1,quarter>>1);
        // All vertices on a lens belong to the same spoke. Interpolate
        // the offset across the dome, including across the quadrant join.
        if (finish==216) {
            if (length(padXY)<4.) padXY/=3.85;
            else {
                vec2 p=abs(padXY);
                vec2 axis=min(p.x,p.y)<2. ? vec2(1.,0.) : vec2(.8660254,.5);
                vec2 centre=17.3*sign(padXY)*(p.x>p.y ? axis : axis.yx);
                padXY=(padXY-centre)/1.97;
            }
        }
        finish=-finish;
    }
}`;

// The travel clock and radius follow the whole shaft. A cutaway moves
// the clipping planes and the two rims, never the rings or particles.
const fluxVertex = `#version 300 es
${projection}
uniform float phase;
uniform vec3 beam;
uniform vec2 floors;
uniform bool walls;
out vec2 q;
flat out int kind;
flat out float strength;
float radius(float z) {
    return mix(19.5,24.,clamp((z-3.6)/16.4,0.,1.));
}
void main() {
    int i=gl_VertexID/6;
    int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
    q=vec2(corner&1,corner>>1)*2.-1.;
    vec3 p=cell.xyz*vec3(24.,24.,20.)+vec3(24.,24.,0.);
    float height=20.*beam.x;
    float lo=max(3.6,(floors.x-cell.z)*20.);
    float hi=min(height,(floors.y+1.-cell.z)*20.);
    // Looking down the shaft stacks many additive lights on the fan.
    float exposure=1./(1.+.55*smoothstep(.74,1.,angle.z)*(hi-lo)/20.);
    vec2 right=vec2(angle.y,-angle.x);
    gl_Position=vec4(2.,2.,2.,1.);
    if (i>=12 && i<18 && !walls) return;
    if (i<12) {
        kind=1;
        float a=float(i)*.52359878;
        strength=.72+.28*cos(2.*a-6.283185*phase);
        float z=mix(lo,hi,q.y*.5+.5);
        q.y=(z-3.6)/16.4;
        p+=vec3(17.3*vec2(cos(a),sin(a))+right*q.x*3.5,z);
    } else if (i<14) {
        kind=4;
        float z=i==12 ? lo : hi;
        strength=i==12 ? .63 : .95;
        p+=vec3(q*radius(z)/.86,z);
    } else if (i<18) {
        // Tangents to each side of the flare, then the vertical tube.
        kind=3;
        float z0=i<16 ? lo : max(lo,20.);
        float z1=i<16 ? min(hi,20.) : hi;
        if (z0>=z1) return;
        vec2 foot=vec2(radius(z0),z0), mouth=vec2(radius(z1),z1);
        vec2 slope=mouth-foot;
        float front=min(1.,slope.x*angle.z/(1.633*slope.y*max(.001,angle.w)));
        float side=sqrt(1.-front*front);
        vec2 axis=angle.xy*front+right*((i&1)==0 ? side : -side);
        vec4 start=project(p+vec3(foot.x*axis,foot.y));
        vec4 end=project(p+vec3(mouth.x*axis,mouth.y));
        vec2 line=(end.xy-start.xy)/scale;
        float len=length(line);
        strength=.94*smoothstep(0.,.5,side);
        float t=q.y*.5+.5;
        gl_Position=mix(start,end,t);
        q.y=mix(z0,z1,t)/20.;
        gl_Position.xy+=scale*vec2(-line.y,line.x)/max(.01,len)*q.x*2.4;
        return;
    } else if (i==18) {
        // Join the cone and cylinder tangents around the shoulder. Their
        // contact points separate as the camera tilts toward overhead.
        if (!walls || lo>=20. || hi<=20.) return;
        kind=4;
        strength=.64*angle.z;
        p+=vec3(q*24./.86,20.);
    } else if (i<19+int(beam.y)) {
        kind=0;
        float t=fract(beam.z+float(i-19)/beam.y);
        float z=mix(3.6,height,t);
        if (z<lo || z>=hi) return;
        strength=exposure*smoothstep(0.,8.,min(z-3.6,height-z));
        p+=vec3(q*radius(z)/.86,z);
    } else {
        kind=2;
        float id=float(i-19)-beam.y;
        float seed=fract(id*.618034);
        float t=fract(beam.z*(1.+mod(id,2.))+seed);
        float z=mix(4.,height-.8,t*(.72+.28*t));
        if (z<lo || z>=hi) return;
        strength=exposure*smoothstep(0.,7.,min(z-lo,hi-z))*(.5+.5*seed);
        float a=id*.52359878+z*(.024+.036*seed)+2.*seed;
        float r=radius(z)*(.2+.68*fract(id*.7548777));
        vec3 up=vec3(-angle.xy*angle.z,angle.w/1.633);
        p+=vec3(r*vec2(cos(a),sin(a)),z);
        p+=(vec3(right,0.)*q.x+up*q.y*1.45)*(.72+.68*seed);
    }
    gl_Position=project(p);
}`;

const fluxFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in int kind;
flat in float strength;
uniform vec2 liftColor;
uniform float phase;
out vec4 color;
void main() {
    vec3 glow=mix(vec3(.04,.98,.97),vec3(0.,liftColor),.45);
    float light;
    float opacity=0.;
    if (kind==0 || kind==4) {
        float r=length(q), d=abs(r-.86);
        float width=max(.007,fwidth(r));
        float arc=1.-smoothstep(0.,width,d);
        light=.92*arc*(.007/width)+.36*exp(-38.*d);
        if (kind==4) opacity=.52*exp(-1500.*d*d)*strength;
        else light+=.16*max(0.,1.-r);
        glow+=vec3(.33,.13,.12)*arc;
    } else if (kind==1) {
        float d=abs(q.x);
        float wave=.5+.5*cos(6.283185*(q.y*.82-2.*phase));
        light=(.22*exp(-5.*d*d)+.45*exp(-90.*d*d))*(.16+.12*wave+.78*exp(-3.*q.y));
        glow=mix(vec3(1.,.46,.04),glow,smoothstep(.0,.18,q.y));
    } else if (kind==3) {
        float d=abs(q.x);
        float pulse=pow(.5+.5*cos(6.283185*(q.y-2.*phase)),6.);
        float width=max(.07,fwidth(q.x));
        float core=(1.-smoothstep(0.,width,d))*(.07/width);
        light=(.78*core+.34*exp(-7.*d)+.12*exp(-5.*d*d))*(.78+.52*pulse);
        glow+=vec3(.18,.18,.16)*core;
        // Tint the bright pad behind the silhouette.
        opacity=.57*exp(-20.*d*d)*strength;
    } else {
        float d=dot(q,q);
        float tail=exp(-55.*q.x*q.x-3.*(q.y+.36)*(q.y+.36));
        light=.34*exp(-4.*d)+1.35*exp(-45.*d)+.2*tail;
        glow+=vec3(.55,.12,.1)*exp(-20.*d);
    }
    color=vec4(glow*min(1.,light*strength),opacity);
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
in vec2 fieldUV;
in vec2 padXY;
in vec2 spindle;
in vec3 world;
flat in vec3 normal;
flat in int cutout;
flat in int finish;
uniform sampler2D atlas;
uniform highp sampler2DShadow sunDepth;
uniform bool classic, decal, mesh;
uniform vec2 liftColor;
uniform float phase;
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
// Let the sprite supply the patina, not a second fixed reflection. The
// bright ceiling strips slide along the ridges as the viewer turns.
vec3 columnFinish(vec3 paint) {
    float r=length(spindle);
    vec3 eye=vec3(angle.xy*angle.w,angle.z);
    vec3 n=normal;
    bool gilt=finish==257;
    float crest=gilt ? 1. : smoothstep(7.,10.4,r);
    if (gilt) {
        // A turned section has a smooth circumference but sharp grooves.
        n.xy=spindle*(length(n.xy)/max(.001,r));
    } else if (abs(n.z)<.01 && r<10.5) {
        // The slope changes sign at the crown of each of eight ribs.
        // Smooth it across one flank, retaining the sharp inside crease.
        vec2 axis=spindle/r;
        float slope=sin(8.*atan(axis.y,axis.x));
        vec2 curved=normalize(axis+vec2(axis.y,-axis.x)*slope*(1.+.6*crest));
        n.xy=normalize(mix(n.xy,curved,.76));
    }
    vec3 ray=reflect(-eye,n);
    float band=dot(ray.xy,vec2(.87,.49))+.06*sin(world.z*.24+ray.x);
    float window=exp(-17.*pow(abs(band+.32),2.))+.7*exp(-42.*pow(abs(band-.58),2.));
    float glint=exp(-210.*pow(abs(band+.19),2.));
    float grain=sin(11.*r+1.7*sin(world.z*.27+spindle.y*4.))*(1.-smoothstep(.1,.28,fwidth(r)));
    vec3 metalColor=gilt ? vec3(.84,.64,.29) : vec3(.73,.44,.235);
    metalColor*=.71+.57*paint.r+.032*grain;
    if (n.z>.99) {
        // Circular machining scatters the ceiling light across the cut face.
        float radial=dot(spindle,angle.xy)/max(.15,r);
        float sheen=exp(-18.*radial*radial)*smoothstep(0.,1.,r);
        return lightSurface(mix(metalColor,paint,.2))*(.83+.025*grain)+vec3(.39,.31,.23)*sheen;
    }
    vec3 alloy=mix(metalColor,paint,.32)*(.55+.45*crest);
    float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    vec3 shine=vec3(1.,.75,.47)*(.46*window+.38*glint)+vec3(.4,.58,.79)*.29*fresnel;
    return lightSurface(alloy)*(.86+.19*n.z)+shine*(.2+.8*crest)*(.82+.18*sin(world.z*.33));
}
// The CD artwork has a white-hot centre, amber lenses and a silver
// collar. Keep the machining fixed to the pad as the reflections move.
vec3 liftFinish(vec3 base) {
    float r=length(padXY);
    vec3 eye=vec3(angle.xy*angle.w,angle.z);
    if (finish==-216) {
        vec3 lens=vec3(padXY,sqrt(max(0.,1.-r*r)));
        float glint=pow(max(0.,dot(lens,normalize(eye+normalize(sun)))),48.);
        float hot=smoothstep(.61,1.,dot(lens,eye));
        vec3 amber=mix(base*.72,vec3(1.,.41,.035),1.-smoothstep(.18,.97,r));
        return mix(amber,vec3(1.,1.,.76),hot)+vec3(.4,.68,.95)*glint;
    }
    vec2 radial=padXY/r;
    float detail=1.-smoothstep(.09,.24,fwidth(r));
    float brush=detail*(.035*sin(23.*r)+.023*sin(16.*r+radial.x));
    vec3 paint=lightSurface(base);
    if (finish==-244) return paint*(.63+.24*cos(r*3.)+brush);
    float side=dot(radial,vec2(-eye.y,eye.x));
    float sheen=dot(radial,normalize(sun.xy+eye.xy*.55));
    float bright=smoothstep(-.6,.88,sheen);
    float strip=pow(max(0.,1.-abs(side+.38)),7.);
    float polish=r>19. ? .94 : .43;
    vec3 silver=paint*(1.+polish*(.59*bright-.51)+brush);
    vec3 reflected=reflect(-eye,normal);
    float sky=smoothstep(.22,.86,reflected.z);
    float edge=finish==-1 || finish==-16 ? .44 : .04;
    vec3 rgb=mix(silver,vec3(.94,.97,1.),edge)+vec3(.69,.84,1.)*polish*(.36*strip+.1*sky);
    // Roll off bright reflections so the brushed surface stays visible.
    return rgb-.65*max(rgb-.87,vec3(0.));
}
void main() {
    vec2 size=vec2(textureSize(atlas,0));
    vec2 coord=uv*(size.x/2048.);
    vec4 pixel=texelFetch(atlas,ivec2(coord),0);
    if ((classic || decal || (cutout!=0 && !glazing)) && pixel.a<.5) discard;
    if (classic) { color=pixel; return; }
    vec2 dx=dFdx(uv), dy=dFdy(uv);
    float span=sqrt(max(dot(dx,dx),dot(dy,dy)));
    if (glazing && cutout!=0) {
        // Project one odd/odd dot per 2x2 square across the whole shaft.
        // The original isometric UVs would shear the top and opposite side
        // in different directions on a quarter turn. At close range let
        // light through the lattice so the animated interior is visible.
        float spacing=fwidth(fieldUV.x);
        if (pixel.g-pixel.r>.45) {
            vec2 dist=abs(mod(fieldUV-.5,2.)-1.);
            vec2 dotMask=clamp(.5+(.5-dist)/spacing,0.,1.);
            float coverage=mix(dotMask.x*dotMask.y,.25,smoothstep(1.,1.5,spacing));
            float close=mesh ? 0. : 1.-smoothstep(.2,.95,spacing);
            float wave=.5+.5*cos(6.283185*(world.z/10.-phase*2.));
            float soft=exp(-5.*dot(dist,dist));
            coverage=mix(coverage,.036+soft*(.14+.27*wave),close);
            if (coverage==0.) discard;
            color=vec4(mesh ? vec3(.65,.72,.78) : vec3(0.,liftColor),coverage);
            return;
        }
        if (pixel.a<.5) discard;
    }
    if (mesh) { color=vec4(lightSurface(vec3(.65,.72,.78)),1.); return; }
    if (finish<0) { color=vec4(liftFinish(pixel.rgb),1.); return; }
    if (finish>0 && finish<=255) {
        float detail=1.-smoothstep(.2,1.,length(fwidth(world)));
        color=vec4(lightSurface(material(pixel.rgb,detail)),1.);
        return;
    }
    float footprint=span*(size.x/2048.);
    vec3 rgb=textureLod(atlas,coord/size,log2(max(.001,footprint))).rgb;
    if (footprint<1.) rgb=mix(reconstruct(coord),rgb,smoothstep(.4,1.,footprint));
    color=vec4(finish>255 ? columnFinish(rgb) : lightSurface(rgb),1.);
    if (glazing && cutout==0) {
        float facing=clamp(dot(normal,vec3(angle.xy*angle.w,angle.z)),0.,1.);
        float rim=pow(1.-facing,3.);
        vec3 sky=vec3(.62,.83,1.);
        color.rgb=mix(color.rgb,sky,.14+.54*rim+.09*abs(normal.z));
        color.a=.39+.34*rim;
        // The checkerboard leaves the lift dots exposed. Keep it near 1:1,
        // then return to smooth glazing on close-ups and oblique views.
        if (size.x==2048.) {
            float skew=max(length(dx-vec2(1.,0.)),length(dy+vec2(0.,1.)));
            color=mix(textureLod(atlas,coord/size,0.),color,smoothstep(0.,.45,skew));
        }
    }
}`;

// A draw can contain fans with different ceilings. Keep adjacent fans
// instanced only when their entire paths match, including in Solo mode.
export function liftSpans({size,instances,batches}) {
    const spans=[], columns=new Map();
    for (const {z,copies,offset,effect} of batches) {
        if (effect!=='lift' && effect!=='shaft') continue;
        for (let n=0;n<copies;n++) {
            const i=offset/2+4*n;
            const key=instances[i]+instances[i+1]*size[0];
            if (effect==='lift') {
                const span={z,top:z+1,offset:2*i,copies:1};
                spans.push(span);
                columns.set(key,span);
            } else if (columns.get(key)?.top===z) columns.get(key).top++;
        }
    }
    const groups=[];
    for (const span of spans) {
        const last=groups.at(-1);
        if (last && last.z===span.z && last.top===span.top && last.offset+last.copies*8===span.offset)
            last.copies++;
        else groups.push(span);
    }
    return groups;
}

export function renderer(canvas) {
    // Idle frames keep the static depth buffer. Moving blades, glazing
    // and emitted light test against it without leaving depth trails.
    const gl = canvas.getContext('webgl2', {alpha:true, antialias:true, preserveDrawingBuffer:true});
    if (!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.');
    function link(fs, vs=vertex) {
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
        const uniforms = {program};
        for (const name of ['angle','pan','scale','center','floors','walls','classic','decal','casting','sunDepth','mesh','glazing','liftColor','phase','metal','beam','spin']) {
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return uniforms;
    }
    const caster = link(shadowFragment), uniforms = link(fragment);
    const flux = link(fluxFragment,fluxVertex);
    const backdrop = link(`#version 300 es
        precision highp float;
        uniform sampler2D image;
        out vec4 color;
        void main(){ color=texelFetch(image,ivec2(gl_FragCoord.xy),0); }`,
        `#version 300 es
        void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }`);
    gl.useProgram(backdrop.program);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.uniform1i(gl.getUniformLocation(backdrop.program,'image'),2);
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
    let rotor;
    function setAtlas({vertices: data, atlas, rotor: fan}) {
        rotor=fan;
        upload(vertices, data);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 32, 24);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.width, atlas.height, 0,
                      gl.RGBA, gl.UNSIGNED_BYTE, atlas.pixels);
        gl.generateMipmap(gl.TEXTURE_2D);
    }
    let map, shadowKey, solid, glass, lifts, fans, savedView;
    function setMap(scene) {
        map = scene;
        solid = scene.batches.filter(b=>!b.glass);
        glass = scene.batches.filter(b=>b.glass && b.effect!=='joined');
        lifts = liftSpans(scene);
        fans = rotor ? lifts.map(span=>({...span,...rotor})) : [];
        savedView = null;
        shadowKey = null;
        if (map.classic) upload(sprites, map.classic);
        upload(instances, map.instances);
    }
    function setView(pass, level, solo, walls) {
        gl.uniform3f(pass.center, map.size[0]*12, map.size[1]*12, map.size[2]*10);
        gl.uniform2f(pass.floors, solo ? level-1 : 0, level-1);
        gl.uniform1i(pass.walls, walls);
    }
    function drawParts(pass, level, solo, batches=solid) {
        for (const {z, count, start, offset, copies, effect} of batches) {
            if (z >= level || (solo && z !== level-1)) continue;
            gl.uniform1i(pass.decal, !count);
            gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, 0, offset);
            const metal=effect==='bronze' ? 1 : effect==='gilt' ? 2 : 0;
            if (metal) gl.uniform1i(pass.metal,metal);
            if (count) gl.drawArraysInstanced(gl.TRIANGLES, start, count, copies);
            else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, copies);
            if (metal) gl.uniform1i(pass.metal,0);
        }
    }
    // A cutaway removes shadow casters too. Orbiting and sliding Compare
    // only move the observer, so both can reuse the same light-space depth.
    function castShadows(level, solo, walls) {
        const key = `${level}:${solo}:${walls}`;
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
    function draw(camera, time) {
        if (!map) return;
        const {yaw, pitch, zoom, x, y, level, solo, walls, mode, split} = camera;
        const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 2);
        if (canvas.width !== Math.round(w*ratio) || canvas.height !== Math.round(h*ratio)) {
            canvas.width = Math.round(w*ratio);
            canvas.height = Math.round(h*ratio);
        }
        const cut = mode === 'compare' ? Math.round(canvas.width*split) : mode === 'classic' ? canvas.width : 0;
        const close=mode!=='mesh' && cut<canvas.width && zoom*ratio>2/3;
        // Stop scheduling frames when zoomed into a room away from the
        // lifts. A 2×2 landing fits within 54 projected units of its center.
        const cos=Math.cos(yaw), sin=Math.sin(yaw), tilt=Math.sin(pitch), rise=Math.cos(pitch);
        function visible({z,offset,copies,top,effect}) {
            const bottom=solo ? level-1 : z, end=Math.min(level,top ?? z+1);
            if (z>=level || bottom>=end) return false;
            const center=top || effect==='shaft' ? 1 : .5;
            for (let i=offset/2;i<offset/2+4*copies;i+=4) {
                const u=(map.instances[i]+center-map.size[0]/2)*24*Math.SQRT2;
                const v=(map.instances[i+1]+center-map.size[1]/2)*24*Math.SQRT2;
                const px=w/2+x+zoom*(u*sin-v*cos);
                const py=y+zoom*((u*cos+v*sin)*tilt-(bottom+.5-map.size[2]/2)*20*2.30940108*rise);
                const height=zoom*(end-bottom-1)*20*2.30940108*rise;
                if (px+54*zoom>=cut/ratio && px-54*zoom<w && py>=-h/2-54*zoom && py-height<h/2+54*zoom) return true;
            }
            return false;
        }
        const emit=close && lifts.some(visible);
        const animate=time!=null && close && (emit || glass.some(b=>(map.instances[b.offset/2+3]&4) && visible(b)));
        const view=animate ? [w,h,ratio,yaw,pitch,zoom,x,y,level,solo,walls,cut].join(':') : null;
        const reuse=view && view===savedView;
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (!reuse) {
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        }
        savedView=view;
        gl.enable(gl.SCISSOR_TEST);
        function cameraView(pass) {
            gl.uniform4f(pass.angle, cos, sin, tilt, rise);
            gl.uniform2f(pass.scale, 2*zoom/w, 2*zoom/h);
            gl.uniform2f(pass.pan, 2*x/w, -2*y/h);
            setView(pass, level, solo, walls);
        }
        cameraView(uniforms);
        gl.uniform1i(uniforms.mesh, mode==='mesh');
        if (cut && !reuse) {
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
            if (reuse) {
                gl.disable(gl.DEPTH_TEST);
                gl.useProgram(backdrop.program);
                gl.drawArrays(gl.TRIANGLES,0,3);
                gl.useProgram(uniforms.program);
                gl.enable(gl.DEPTH_TEST);
            } else {
                castShadows(level, solo, walls);
                drawParts(uniforms, level, solo);
                if (animate) {
                    gl.activeTexture(gl.TEXTURE2);
                    gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGBA,0,0,canvas.width,canvas.height,0);
                    gl.activeTexture(gl.TEXTURE0);
                }
            }
            // Test against the interior without occluding other panes.
            if (glass.length || lifts.length) {
                gl.depthMask(mode==='mesh');
                if (fans.length) {
                    const spin=animate ? (time%30000)*2*Math.PI/30000 : 0;
                    gl.uniform1f(uniforms.spin,spin);
                    drawParts(uniforms,level,solo,fans);
                    gl.uniform1f(uniforms.spin,0);
                }
                // Keep the two-second palette cycle in sync with the rising light.
                const phase=animate ? time%2000/2000 : .28;
                const pulse=.5-.5*Math.cos(phase*2*Math.PI);
                function field(pass) {
                    gl.uniform1f(pass.phase,phase);
                    gl.uniform2f(pass.liftColor,(101+122*pulse)/255,(182-81*pulse)/255);
                }
                field(uniforms);
                gl.uniform1i(uniforms.glazing, true);
                gl.enable(gl.BLEND);
                gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
                drawParts(uniforms, level, solo, glass);
                gl.uniform1i(uniforms.glazing, false);
                if (emit) {
                    gl.useProgram(flux.program);
                    cameraView(flux);
                    field(flux);
                    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
                    for (const span of lifts) {
                        if (!visible(span)) continue;
                        const {top,z,offset,copies}=span, height=top-z;
                        const rings=height+1, sparks=48+24*height;
                        const period=1000*Math.max(2,height);
                        gl.uniform3f(flux.beam,height,rings,animate ? time%period/period : .28);
                        gl.vertexAttribPointer(2,4,gl.UNSIGNED_SHORT,false,0,offset);
                        gl.drawArraysInstanced(gl.TRIANGLES,0,6*(19+rings+sparks),copies);
                    }
                    gl.useProgram(uniforms.program);
                }
                gl.depthMask(true);
                gl.disable(gl.BLEND);
                return animate;
            }
        }
        return false;
    }
    return {setAtlas, setMap, draw};
}
