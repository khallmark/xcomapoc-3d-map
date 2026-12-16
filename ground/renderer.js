// City explorer's light projection, fitted to the current tactical map.
// Tactical z steps project to twice the height of a horizontal texel.
const lighting = `
uniform vec4 angle;
uniform vec3 center;
uniform bool casting, glazing, overhead;
const vec3 sun=vec3(-.72,.46,1.);
vec3 lightSpace(vec3 world) {
    vec3 p=world-center;
    vec2 extent=center.xy+center.z*abs(sun.xy)+4.;
    return .5+.5*vec3((p.xy-p.z*sun.xy)/extent,-p.z/(center.z+1.));
}
// Straight down from the sky. The nearest surface in each texel is the
// roof that shelters everything below it, whatever floor the camera cuts.
vec3 skySpace(vec3 world) {
    vec3 p=world-center;
    return .5+.5*vec3(p.xy/(center.xy+4.),-p.z/(center.z+1.));
}
float skyHeight(float depth) {
    return center.z+(1.-2.*depth)*(center.z+1.);
}`;

// Shared by the surface, composite and rain passes so that puddles,
// ripples and splashes agree on where water collects.
const weatherNoise = `
float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float puddles(vec2 xy) {
    return smoothstep(.5,.63,.65*noise(xy*.043)+.35*noise(xy*.17+3.1));
}
vec2 octEncode(vec3 n) {
    n/=abs(n.x)+abs(n.y)+abs(n.z);
    vec2 e=n.z>=0. ? n.xy : (1.-abs(n.yx))*vec2(n.x>=0. ? 1. : -1.,n.y>=0. ? 1. : -1.);
    return e*.5+.5;
}
vec3 octDecode(vec2 e) {
    e=e*2.-1.;
    vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));
    float t=max(-n.z,0.);
    n.xy+=vec2(n.x>=0. ? -t : t,n.y>=0. ? -t : t);
    return normalize(n);
}`;

const projection = `
${lighting}
layout(location=2) in vec4 cell;
uniform vec2 scale, pan;
out vec2 fieldUV;
out vec3 world;
vec4 project(vec3 p) {
    world=p;
    if (casting) return vec4(2.*(overhead ? skySpace(p) : lightSpace(p))-1.,1.);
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
    normal=surface;
    if (glazing && !curtain && dot(normal,vec3(angle.xy*angle.w,angle.z))<0.) normal=-normal;
    if (!overhead && dot(normal,casting ? sun*vec3(1.,1.,1.633) : vec3(angle.xy*angle.w,angle.z))<=0.) {
        gl_Position=vec4(2.,2.,2.,1.);
        return;
    }
    gl_Position=project(origin+position);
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
        padXY=position.xy-24.*vec2(quarter&1,quarter>>1);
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

// Per landing: two rising waves, twelve shafts, 72 sparks and, with walls
// visible, four sloping seams and four edges around the square opening.
const fluxVertex = `#version 300 es
${projection}
uniform float phase;
out vec2 q;
flat out int kind;
flat out float strength;
void main() {
    int i=gl_VertexID/6;
    int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
    q=vec2(corner&1,corner>>1)*2.-1.;
    vec3 p=cell.xyz*vec3(24.,24.,20.)+vec3(24.,24.,0.);
    if (i<2) {
        kind=0;
        float t=fract(phase+.5*float(i));
        strength=sin(3.141593*t);
        p+=vec3(q*(18.5+4.*t),3.8+16.*t);
    } else if (i>=86) {
        // Trace the curtain from its circular foot to the square cap.
        // Expand in screen space so a grazing angle never flattens the glow.
        kind=i<90 ? 3 : 4;
        vec2 cornerXY=vec2[4](vec2(1,1),vec2(-1,1),vec2(-1,-1),vec2(1,-1))[(i-86)%4];
        vec2 axis=normalize(cornerXY);
        vec3 tip=p+vec3(24.*cornerXY,20.);
        vec3 base=kind==3 ? p+vec3(19.5*axis,3.6) : p+vec3(24.*vec2(-cornerXY.y,cornerXY.x),20.);
        vec4 start=project(base), end=project(tip);
        vec2 line=(end.xy-start.xy)/scale;
        float len=length(line);
        // Favor the silhouette over the seam crossing the center lamp.
        float faceOn=abs(dot(axis,angle.xy))*angle.w;
        float edge=kind==3 ? .95-.61*faceOn*faceOn : .74;
        strength=edge*smoothstep(0.,4.,len);
        gl_Position=mix(start,end,q.y*.5+.5);
        gl_Position.xy+=scale*vec2(-line.y,line.x)/max(.01,len)*q.x*2.4;
        return;
    } else {
        float id=float(i-2);
        float a=id*.52359878;
        vec2 right=vec2(angle.y,-angle.x);
        if (i<14) {
            kind=1;
            strength=.72+.28*cos(2.*a-6.283185*phase);
            p+=vec3(17.3*vec2(cos(a),sin(a))+right*q.x*3.5,11.8+8.2*q.y);
        } else {
            kind=2;
            float seed=fract(id*.618034);
            float t=fract(phase*(1.+mod(id,2.))+seed);
            strength=sin(3.141593*t)*(.5+.5*seed);
            a+=t*(.4+seed)+2.*seed;
            float r=(4.+13.*fract(id*.7548777))*(1.+.12*t);
            vec3 up=vec3(-angle.xy*angle.z,angle.w/1.633);
            p+=vec3(r*vec2(cos(a),sin(a)),4.+15.2*t);
            p+=(vec3(right,0.)*q.x+up*q.y*1.45)*(.72+.68*seed);
        }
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
    if (kind==0) {
        float r=length(q), d=abs(r-.86);
        float width=max(.007,fwidth(r));
        float arc=1.-smoothstep(0.,width,d);
        light=.92*arc*(.007/width)+.36*exp(-38.*d)+.16*max(0.,1.-r);
        glow+=vec3(.33,.13,.12)*arc;
    } else if (kind==1) {
        float t=q.y*.5+.5, d=abs(q.x);
        light=(.22*exp(-5.*d*d)+.45*exp(-90.*d*d))*(1.-t);
        glow=mix(vec3(1.,.46,.04),glow,smoothstep(.0,.18,t));
    } else if (kind>=3) {
        float t=q.y*.5+.5, d=abs(q.x);
        float pulse=kind==3 ? pow(.5+.5*cos(6.283185*(t-2.*phase)),6.) : pow(abs(q.y),10.);
        float width=max(.07,fwidth(q.x));
        float core=(1.-smoothstep(0.,width,d))*(.07/width);
        light=(.78*core+.34*exp(-7.*d)+.12*exp(-5.*d*d))*(.78+.52*pulse);
        glow+=vec3(.18,.18,.16)*core;
        // Tint the bright pad behind the seams. The other lights only add.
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
uniform vec4 source;
${window.relief}
${weatherNoise}
vec3 shadingNormal;
uniform vec2 liftColor;
uniform float phase;
// Dynamic lighting rig, chosen per setting: 0 open-air city block,
// 1 underground base, 2 alien dimension, 3 crashed craft in the city,
// 4 megastructure interior. Roofless top floors of an interior map are
// cut off by the map, not open to the sky.
uniform highp sampler2D skyDepth;
uniform bool relit;
uniform int profile, passView;
uniform vec3 skyLight, roomLight, keyLight;
uniform float night, wet, glow;
float exposure, reflectivity, emission;
layout(location=0) out vec4 color;
layout(location=1) out vec4 info;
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
// Mean of four depth tests against the overhead map, taken a little way
// out along the normal so a wall samples the open ground in front of it.
float skyExposure(vec3 n) {
    vec3 s=skySpace(world+n*3.+vec3(0.,0.,1.5));
    vec2 texel=1./vec2(textureSize(skyDepth,0));
    float open=0.;
    for (int i=0;i<4;i++) {
        vec2 o=(vec2(i&1,i>>1)-.5)*texel;
        open+=step(s.z,texture(skyDepth,s.xy+o).r+.0015);
    }
    return open*.25;
}
vec3 lightSurface(vec3 paint) {
    vec3 albedo=paint;
    if(relit && finish==0 && !glazing){
        vec4 m=texture(materials,uv/vec2(2048.,float(textureSize(atlas,0).y)*2048./float(textureSize(atlas,0).x)));
        shadingNormal=mappedNormal(normal,world,uv,(m.rg-.502)*1.25);
        paint*=mix(1.,m.b*1.992,.6);
    }
    vec3 p=lightSpace(world);
    float visible=.25*(textureOffset(sunDepth,p,ivec2(-1,0))+textureOffset(sunDepth,p,ivec2(1,0))+
                       textureOffset(sunDepth,p,ivec2(0,-1))+textureOffset(sunDepth,p,ivec2(0,1)));
    vec3 key=normalize(sun*vec3(1.,1.,1.633));
    vec3 eye=vec3(angle.xy*angle.w,angle.z);
    float direct=max(0.,dot(shadingNormal,key))*visible;
    vec3 ambient=vec3(.71,.76,.84)+.055*shadingNormal.z;
    vec3 keyColor=vec3(.36,.29,.19);
    float glass=smoothstep(.16,.44,paint.b-paint.r)*smoothstep(.25,.6,paint.b);
    float sheen=0.;
    if (relit && !glazing) {
        // Underground and alien interiors never see rain. Everywhere else
        // the overhead map decides between room light and the night sky.
        exposure=profile==1 || profile==4 ? 0. : skyExposure(normal);
        ambient=mix(roomLight,skyLight,exposure)+.05*shadingNormal.z;
        keyColor=keyLight;
        float level=smoothstep(.6,.92,shadingNormal.z);
        float pool=puddles(world.xy)*level;
        // Organic alien floors glisten without rain.
        float soak=profile==2 ? .55*level*(.35+.65*pool) : wet*exposure*(1.-glass);
        paint*=1.-soak*(.16+.32*pool);
        sheen=soak*(.25+.75*pool);
        reflectivity=wet*exposure*pool*(1.-glass)*.82+(profile==2 ? .42*pool*level : 0.);
        if (passView==1) return paint;
        if (passView==2) return shadingNormal*.5+.5;
        if (passView==3) return mix(vec3(.85,.46,.16),vec3(.32,.7,1.),exposure)*(.35+.65*dot(albedo,vec3(.3,.59,.11)));
        if (passView==4) return vec3(sheen,reflectivity,soak);
    }
    vec3 rgb=paint*(ambient+keyColor*direct);
    if (sheen>0.) {
        float fresnel=pow(1.-clamp(dot(shadingNormal,eye),0.,1.),4.);
        rgb+=mix(roomLight,skyLight,exposure)*sheen*(.05+.35*fresnel)+keyColor*sheen*pow(max(0.,dot(shadingNormal,normalize(key+eye))),60.)*visible*2.;
    }

    // Use the city palette cues conservatively: rooms also have blue paint
    // and wooden furniture, and their sprites already contain highlights.
    float brass=smoothstep(.25,.58,paint.r-paint.b)*smoothstep(.07,.31,paint.g-paint.b);
    float chroma=max(abs(paint.b-paint.r),abs(paint.b-paint.g));
    float steel=(1.-smoothstep(.12,.25,chroma))*smoothstep(.28,.64,paint.b);
    float shine=pow(max(0.,dot(shadingNormal,normalize(key+eye))),24.)*visible;
    float rim=pow(1.-clamp(dot(shadingNormal,eye),0.,1.),3.);
    vec3 reflection=glass*vec3(.65,.89,1.)*(.04+.18*rim+.24*shine);
    reflection+=(steel*vec3(.86,.92,1.)+brass*vec3(1.,.79,.39))*(.22*shine+.065*rim);
    rgb+=(1.-rgb)*reflection;
    float lamp=smoothstep(.83,.97,min(paint.r,paint.g))*(1.-smoothstep(.72,.87,paint.b));
    if (relit && !glazing) {
        // Night windows: glazing on an outside wall shows the lit room behind it.
        float upright=1.-smoothstep(.2,.5,abs(normal.z));
        float pane=glass*upright*exposure*night;
        vec3 roomGlow=mix(vec3(1.,.63,.27),vec3(.78,.9,1.),step(.5,fract(sin(dot(floor(world/vec3(24.,24.,20.)),vec3(12.9,78.2,37.7)))*437.6)));
        rgb=mix(rgb,roomGlow*(.55+.45*paint.b),pane*.72*glow);
        // Saturated cells on alien tissue and craft hulls glow and pulse
        // in the composite pass.
        float hi=max(paint.r,max(paint.g,paint.b)), lo=min(paint.r,min(paint.g,paint.b));
        float vivid=smoothstep(.3,.55,hi-lo)*smoothstep(.5,.85,hi);
        emission=(profile==2 || profile==3) ? vivid*(profile==2 ? 1. : .7) : 0.;
        emission=max(emission,lamp*night);
        rgb=mix(rgb,paint*(1.+.5*glow*night),lamp);
        return mix(rgb,paint*(1.+.4*glow),emission*glow*((profile==2 || profile==3) ? .55 : 0.));
    }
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
void shade() {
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
}
void main(){
    shadingNormal=normal;
    exposure=reflectivity=emission=0.;
    info=vec4(0.);
    shade();
    if (classic) return;
    // Normal, sky exposure and puddle reflectivity for the composite.
    info=vec4(octEncode(shadingNormal),exposure,reflectivity);
    if (glazing) return;
    // Without lift spill the same alpha carries emission for the pulse.
    if (relit && source.w==0.) color.a=(128.+126.*emission)/255.;
    if(source.w>0. && !glazing){
        // Cache the response in opaque alpha. The lower half remains reserved for empty space.
        vec3 delta=(source.xyz-world)*vec3(1.,1.,1.633);
        float fall=1.-smoothstep(12.,153.,length(delta));
        // Floors and ceilings stop the spill.
        fall*=smoothstep(-15.,-12.,world.z-source.z)*(1.-smoothstep(5.,8.,world.z-source.z));
        float incidence=max(0.,dot(shadingNormal,normalize(delta)));
        color.a=(128.+127.*fall*fall*(.15+.85*incidence))/255.;
    }
}`;

// Rebuild the world point under a composite pixel from the scene depth.
// This inverts project() above, including its 1/6000 depth scale.
const viewMath = `
uniform vec2 scale, pan, viewport;
vec3 toWorld(vec2 frag, float d, out float near) {
    vec2 s=((frag/viewport)*2.-1.-pan)/scale;
    float z=-6000.*(2.*d-1.);
    near=z*angle.w-s.y*angle.z;
    float h=z*angle.z+s.y*angle.w;
    vec2 xy=near*angle.xy+s.x*vec2(angle.y,-angle.x);
    return center+vec3(xy/1.41421356,h/2.30940108);
}
vec4 toClip(vec3 p) {
    vec3 v=(p-center)*vec3(1.41421356,1.41421356,2.30940108);
    float depth=dot(v.xy,angle.xy);
    vec2 screen=vec2(dot(v.xy,vec2(angle.y,-angle.x)),v.z*angle.w-depth*angle.z);
    return vec4(screen*scale+pan,-(depth*angle.w+v.z*angle.z)/6000.,1.);
}`;

const fullScreen = `#version 300 es
void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }`;

// Runs every animated frame over the cached scene: lift spill, alien
// pulse, puddle reflections and ripples, wall runoff, lightning and fog.
const compositeFragment = `#version 300 es
precision highp float;
uniform vec4 angle;
uniform vec3 center;
${viewMath}
${weatherNoise}
uniform highp sampler2D image, normals, sceneDepth;
uniform highp sampler3D windows;
uniform vec3 light, flashColor, fogColor, skyColor;
uniform vec4 flash;
uniform vec2 fog;
uniform float time, rain, front;
uniform int profile, steps;
uniform bool weather;
out vec4 color;
vec2 ripples(vec2 xy, float t) {
    vec2 g=xy/6.5, base=floor(g-.5), push=vec2(0.);
    for (int j=0;j<4;j++) {
        vec2 id=base+vec2(j&1,j>>1);
        float h=hash(id);
        vec2 o=(id+.2+.6*vec2(h,hash(id+7.31)))*6.5;
        float life=fract(t*(.8+.4*h)+h*13.7);
        vec2 d=xy-o;
        float r=length(d);
        float ring=exp(-6.*(r-.5-4.*life)*(r-.5-4.*life))*(1.-life)*(1.-life);
        push+=d/max(r,.01)*ring;
    }
    return push;
}
void main() {
    ivec2 px=ivec2(gl_FragCoord.xy);
    vec4 c=texelFetch(image,px,0);
    float d=texelFetch(sceneDepth,px,0).r;
    gl_FragDepth=d;
    color=c;
    if (c.a==0.) return;
    color.a=min(1.,c.a*2.);
    float response=max(0.,(255.*c.a-128.)/127.);
    vec4 n4=texelFetch(normals,px,0);
    float near;
    vec3 world=toWorld(gl_FragCoord.xy,d,near);
    vec3 rgb=c.rgb;
    if (light!=vec3(0.)) {
        float beat=1.;
        // Alien tissue and craft lights breathe out of phase across the map.
        if ((profile==2 || profile==3)) beat=.35+.65*(.5+.5*sin(time*(profile==2 ? 1.6 : 3.1)+dot(world.xy,vec2(.023,.017))+6.*noise(world.xy*.012)));
        rgb+=light*beat*response*(.17+rgb);
    }
    if (weather && n4!=vec4(0.)) {
        vec3 n=octDecode(n4.rg);
        float sky=n4.b, mirror=n4.a;
        vec3 eye=vec3(angle.xy*angle.w,angle.z);
        if (rain>0. && sky>0.) {
            if (n.z>.7) {
                vec2 push=ripples(world.xy,time);
                n=normalize(n+vec3(push*(mirror>.05 ? .7 : .25),0.));
                // Drops striking the open floor between puddles.
                vec2 cell=floor(world.xy/2.3);
                float spark=step(.985,hash(cell+floor(time*7.)));
                rgb+=vec3(.55,.65,.8)*spark*sky*.18;
            } else if (abs(n.z)<.35) {
                // Runoff: rivulets follow the wall down at uneven speeds.
                vec2 side=normalize(vec2(-n.y,n.x));
                float u=dot(world.xy,side)/2.4, lane=floor(u);
                float h=hash(vec2(lane,3.7));
                float flow=smoothstep(.52,.86,noise(vec2(lane*1.9,(world.z+time*(14.+16.*h))*.11)));
                float bead=1.-abs(fract(u)-.5)*2.;
                float streak=flow*smoothstep(.25,.85,bead)*sky*rain;
                float grazing=pow(1.-abs(dot(n,eye)),2.);
                rgb=rgb*(1.-.22*streak)+skyColor*streak*(.12+.45*grazing)+vec3(.6,.7,.85)*streak*.06;
            }
        }
        if (mirror>.02 && n.z>.5) {
            // Screen-space reflection: march the mirrored view ray through
            // the cached depth. Misses fall back to the sky colour.
            vec3 ray=reflect(-eye,n);
            vec3 hit=skyColor+flashColor*flash.w*.6;
            float stride=5.;
            for (int i=0;i<24;i++) {
                if (i>=steps) break;
                vec3 p=world+ray*stride*float(i+1)*(1.+.12*float(i));
                vec4 clip=toClip(p);
                vec2 st=clip.xy*.5+.5;
                if (any(lessThan(st,vec2(0.))) || any(greaterThan(st,vec2(1.)))) break;
                ivec2 probe=ivec2(st*viewport);
                float scene=texelFetch(sceneDepth,probe,0).r;
                if (clip.z*.5+.5>scene+.00002 && texelFetch(image,probe,0).a>0.) {
                    hit=texelFetch(image,probe,0).rgb;
                    break;
                }
            }
            float fresnel=.35+.65*pow(1.-clamp(dot(n,eye),0.,1.),3.);
            rgb=mix(rgb,hit*.85,clamp(mirror*fresnel,0.,.8));
        }
        if (flash.w>0.) {
            vec3 toward=flash.xyz-world;
            float dist=length(toward*vec3(1.,1.,1.633));
            float close=1./(1.+dist*dist/4900.);
            float facing=max(0.,dot(n,normalize(toward)));
            // Rooms catch the flash only near glazing in an outside wall.
            vec3 cellPos=(world+n*2.)/vec3(24.,24.,20.)/vec3(textureSize(windows,0));
            vec2 glazing=texture(windows,cellPos).rg;
            float pane=profile==4 ? glazing.r : max(glazing.r,glazing.g);
            float lit=flash.w*(sky*(.3+1.4*close*facing)+(1.-sky)*pane*(.3+.9*close));
            rgb+=flashColor*lit*(.1+rgb);
        }
    }
    if (weather && fog.x>0.) {
        float haze=1.-exp(-max(0.,front-near)*fog.x);
        // Ground mist outdoors; spores drift through alien rooms as well.
        float open=n4==vec4(0.) ? 1. : n4.b;
        haze+=fog.y*exp(-max(0.,world.z)/26.)*(profile==2 ? .6+.8*noise(world.xy*.011+vec2(time*.05,time*.031)) : open);
        rgb=mix(rgb,fogColor+flashColor*flash.w*(profile==4 ? 0. : .15),clamp(haze,0.,.75));
    }
    color.rgb=rgb;
}`;

// Streaks fall to the first surface the overhead map finds. A drop above
// a roof that the floor cutaway hides is not drawn at all.
const rainVertex = `#version 300 es
${lighting}
${viewMath}
uniform highp sampler2D skyDepth;
uniform float time, cut, top;
uniform vec4 area;
uniform vec2 pixel, wind;
out vec2 q;
flat out float fade;
flat out int splash;
float h1(float n) { return fract(sin(n*12.9898+4.1)*43758.5453); }
void main() {
    float id=float(gl_InstanceID);
    int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
    q=vec2(corner&1,corner>>1)*2.-1.;
    vec2 xy=mix(area.xy,area.zw,vec2(h1(id),h1(id+.37)));
    float ground=skyHeight(texture(skyDepth,skySpace(vec3(xy,0.)).xy).r);
    float t=fract(time*(.75+.35*h1(id+.71))+h1(id+.13));
    splash=0;
    fade=0.;
    gl_Position=vec4(2.,2.,2.,1.);
    if (ground>cut+2.) return;
    if (t<.88) {
        float z=mix(top,ground,t/.88);
        vec3 tip=vec3(xy-wind*(z-ground),z), tail=tip+vec3(wind,1.)*10.;
        vec4 a=toClip(tip), b=toClip(tail);
        vec2 line=(b.xy-a.xy)/pixel;
        gl_Position=mix(a,b,q.y*.5+.5);
        gl_Position.xy+=pixel*vec2(-line.y,line.x)/max(.01,length(line))*q.x*.9;
        fade=.32+.3*h1(id+.5);
    } else {
        float s=(t-.88)/.12;
        gl_Position=toClip(vec3(xy+q*(.8+3.4*s),ground+.4));
        fade=(1.-s)*.75;
        splash=1;
    }
}`;

const rainFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in float fade;
flat in int splash;
uniform vec3 tint;
out vec4 color;
void main() {
    float a;
    if (splash==1) {
        float r=length(q);
        a=exp(-60.*(r-.8)*(r-.8))*step(r,1.);
    } else a=(1.-q.x*q.x)*(.25+.75*(q.y*.5+.5));
    color=vec4(tint,1.)*a*fade;
}`;

// Bolt channels and arcs as instanced segments widened on screen.
const boltVertex = `#version 300 es
uniform vec4 angle;
uniform vec3 center;
${viewMath}
layout(location=0) in vec3 from;
layout(location=1) in vec3 to;
layout(location=2) in vec2 style;
uniform vec2 pixel;
out vec2 q;
flat out float power;
void main() {
    int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
    q=vec2(corner&1,corner>>1)*2.-1.;
    vec4 a=toClip(from), b=toClip(to);
    vec2 line=(b.xy-a.xy)/pixel;
    float len=max(.01,length(line));
    gl_Position=mix(a,b,q.y*.5+.5);
    gl_Position.xy+=pixel*(vec2(-line.y,line.x)/len*q.x+line/len*q.y*.5)*style.x;
    power=style.y;
}`;

const boltFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in float power;
uniform vec3 tint;
out vec4 color;
void main() {
    float d=abs(q.x);
    float core=exp(-40.*d*d), halo=exp(-4.*d)*.4;
    color=vec4((tint*(core+halo)+vec3(core*core*.9))*power,0.);
}`;

// Settings by tileset group. Night city rigs match the city study at 21:00.
export const rigs = {
    city: {sky:[.42,.48,.66], room:[.88,.82,.72], key:[.26,.3,.42], night:1, fog:[.1,.15,.25], haze:[.00032,.1],
           flash:[.72,.84,1], bolt:[.6,.74,1], skyColor:[.2,.27,.42], rain:true, storm:true},
    base: {sky:[.82,.88,.92], room:[.82,.88,.92], key:[.27,.29,.31], night:0, fog:[.1,.13,.16], haze:[.0002,0],
           flash:[0,0,0], bolt:[0,0,0], skyColor:[.42,.48,.54], rain:false, storm:false},
    alien: {sky:[.9,.72,.72], room:[.74,.66,.86], key:[.46,.32,.18], night:0, fog:[.3,.16,.34], haze:[.00018,.09],
            flash:[.82,.55,1], bolt:[.8,.45,1], skyColor:[.62,.4,.56], rain:false, storm:true, psi:true, bio:[.2,.95,.55]},
    interior: {sky:[.86,.84,.8], room:[.86,.84,.8], key:[.24,.24,.26], night:0, fog:[.1,.12,.16], haze:[.00015,0],
               flash:[.72,.84,1], bolt:[0,0,0], skyColor:[.3,.36,.46], rain:false, storm:true, indoor:true},
    ufo: {sky:[.42,.48,.66], room:[.84,.84,.82], key:[.26,.3,.42], night:1, fog:[.1,.15,.25], haze:[.00032,.1],
          flash:[.72,.84,1], bolt:[.6,.74,1], skyColor:[.2,.27,.42], rain:true, storm:true, bio:[.35,.9,1], arcs:true},
};
const profiles = ['city','base','alien','ufo','interior'];

export function renderer(canvas) {
    // The opaque scene is cached offscreen. Animated frames redraw only the
    // composite, glass, lift light, rain and lightning on top of it.
    const gl = canvas.getContext('webgl2', {alpha:true, antialias:!window.touchGPU});
    if (!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.');
    function link(fs, vs=vertex, names=[]) {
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
        for (const name of ['angle','pan','scale','center','floors','walls','classic','decal','casting','sunDepth','mesh','glazing','liftColor','phase','metal','overhead',...names]) {
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return uniforms;
    }
    const caster = link(shadowFragment), uniforms = link(fragment, vertex,
        ['source','skyDepth','relit','profile','passView','skyLight','roomLight','keyLight','night','wet','glow']);
    const flux = link(fluxFragment,fluxVertex);
    const composite = link(compositeFragment, fullScreen, ['image','normals','sceneDepth','light','flashColor','fogColor',
        'skyColor','flash','fog','time','rain','front','profile','steps','weather','viewport','windows']);
    const rain = link(rainFragment, rainVertex, ['skyDepth','time','cut','top','area','pixel','wind','tint']);
    const bolt = link(boltFragment, boltVertex, ['pixel','tint']);
    gl.useProgram(composite.program);
    for (const [name, unit] of [['image',2],['normals',3],['sceneDepth',4],['windows',7]]) gl.uniform1i(composite[name], unit);
    gl.useProgram(rain.program);
    gl.uniform1i(rain.skyDepth, 6);
    gl.useProgram(caster.program);
    gl.uniform1i(caster.casting, true);
    gl.useProgram(uniforms.program);
    gl.uniform1i(uniforms.skyDepth, 6);
    const depth = gl.createTexture(), shadow = gl.createFramebuffer(), resolution = window.touchGPU ? 1024 : 1536;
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
    gl.uniform1i(gl.getUniformLocation(uniforms.program,'materials'),5);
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
    const materials = gl.createTexture();
    let atlasPixels;
    function setAtlas({vertices: data, atlas}) {
        atlasPixels = atlas;
        upload(vertices, data);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 32, 24);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.width, atlas.height, 0,
                      gl.RGBA, gl.UNSIGNED_BYTE, null);
        window.uploadRows(gl, atlas.width, atlas.height, gl.RGBA, gl.UNSIGNED_BYTE, atlas.pixels);
        gl.generateMipmap(gl.TEXTURE_2D);
        window.materialMap(gl,atlas.width,atlas.height,atlas.pixels,null,materials);
    }

    // Overhead depth for shelter. One texel covers about three units, a
    // little over one sprite pixel, and it is rebuilt only for a new map.
    const skyFrame = gl.createFramebuffer();
    let skyTexture, skySize = 0;
    function buildSky() {
        const size = Math.min(window.touchGPU ? 1024 : 2048,
            Math.max(256, 2**Math.ceil(Math.log2(Math.max(map.size[0], map.size[1])*8))));
        gl.activeTexture(gl.TEXTURE6);
        if (size !== skySize) {
            gl.deleteTexture(skyTexture);
            skyTexture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, skyTexture);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size, size);
            for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
                                  [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
                gl.texParameteri(gl.TEXTURE_2D, k, v);
            gl.bindFramebuffer(gl.FRAMEBUFFER, skyFrame);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, skyTexture, 0);
            gl.drawBuffers([gl.NONE]);
            gl.readBuffer(gl.NONE);
            skySize = size;
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, skyFrame);
        gl.useProgram(caster.program);
        gl.uniform1i(caster.overhead, true);
        for (const i of [0, 1, 3]) gl.enableVertexAttribArray(i);
        setView(caster, map.size[2], false, true);
        gl.disable(gl.SCISSOR_TEST);
        gl.enable(gl.DEPTH_TEST);
        gl.viewport(0, 0, size, size);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1, 2);
        gl.bindBuffer(gl.ARRAY_BUFFER, instances);
        drawParts(caster, map.size[2], false, parts);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.uniform1i(caster.overhead, false);
        gl.bindTexture(gl.TEXTURE_2D, skyTexture);
        gl.activeTexture(gl.TEXTURE0);
        gl.useProgram(uniforms.program);
    }

    // Color, normal/exposure/reflectivity and depth for the composite.
    // Desktop renders multisampled and resolves; phones render directly.
    const samples = window.touchGPU ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const sceneFrame = gl.createFramebuffer(), resolveFrame = gl.createFramebuffer();
    const sceneTextures = [gl.createTexture(), gl.createTexture(), gl.createTexture()];
    let renderbuffers = [], targetW, targetH;
    function sizeTargets(w, h) {
        if (w === targetW && h === targetH) return;
        targetW = w;
        targetH = h;
        for (const [i, texture] of sceneTextures.entries()) {
            gl.activeTexture(gl.TEXTURE2+i);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, i===2 ? gl.DEPTH_COMPONENT24 : gl.RGBA8, w, h, 0,
                          i===2 ? gl.DEPTH_COMPONENT : gl.RGBA, i===2 ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        }
        gl.activeTexture(gl.TEXTURE0);
        const attach = (frame, targets, buffer) => {
            gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
            for (const [i, target] of targets.entries()) {
                const point = i===2 ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0+i;
                if (buffer) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, target);
                else gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, target, 0);
            }
            gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Cannot create the scene buffer.');
        };
        if (samples) {
            for (const buffer of renderbuffers) gl.deleteRenderbuffer(buffer);
            renderbuffers = [gl.RGBA8, gl.RGBA8, gl.DEPTH_COMPONENT24].map(format => {
                const buffer = gl.createRenderbuffer();
                gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
                gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
                return buffer;
            });
            attach(sceneFrame, renderbuffers, true);
            attach(resolveFrame, sceneTextures, false);
        } else attach(sceneFrame, sceneTextures, false);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    function resolve() {
        if (!samples) return;
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sceneFrame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFrame);
        for (const i of [0, 1]) {
            gl.readBuffer(gl.COLOR_ATTACHMENT0+i);
            gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
            gl.blitFramebuffer(0, 0, targetW, targetH, 0, 0, targetW, targetH,
                               gl.COLOR_BUFFER_BIT | (i ? 0 : gl.DEPTH_BUFFER_BIT), gl.NEAREST);
        }
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Weather geometry has its own vertex state.
    const rainVAO = gl.createVertexArray(), boltVAO = gl.createVertexArray(), boltBuffer = gl.createBuffer();
    gl.bindVertexArray(boltVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, boltBuffer);
    for (const [i, size, offset] of [[0,3,0],[1,3,12],[2,2,24]]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, offset);
        gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);

    let map, shadowKey, solid, glass, lifts, parts, cells, savedView, tops, hull, skyReady;
    // Each lift shaft gets a solid pad on every floor it passes through,
    // in place of the see-through glazing that the sprites draw there.
    function landings(scene) {
        const [w, h, d] = scene.size, n = w*h;
        const ground = new Uint8Array(n*d), glazed = new Uint8Array(n*d);
        const each = (batch, f) => {
            for (let i = batch.offset/2; i < batch.offset/2+4*batch.copies; i += 4) f(scene.instances.subarray(i, i+4));
        };
        for (const b of scene.batches) each(b, ([x, y, z, c]) => {
            if (b.glass) glazed[x+y*w+z*n] = 1;
            else if ((c&3) === 0) ground[x+y*w+z*n] = 1;
        });
        const pads = [], shaft = new Set();
        for (const b of scene.batches) if (b.effect === 'lift') each(b, ([x0, y0, z0]) => {
            const foot = [], ring = [];
            for (let y = y0-1; y <= y0+2; y++) for (let x = x0-1; x <= x0+2; x++) {
                if (x < 0 || y < 0 || x >= w || y >= h) continue;
                (x >= x0 && x <= x0+1 && y >= y0 && y <= y0+1 ? foot : ring).push(x+y*w);
            }
            for (let z = z0+1; z < d; z++) {
                const glassUp = foot.some(i => glazed[i+z*n] || glazed[i+1+z*n] || glazed[i+w+z*n]);
                const hole = !foot.some(i => ground[i+z*n]) && ring.some(i => ground[i+z*n]);
                if (!glassUp && !hole) break;
                pads.push({batch: b, x: x0, y: y0, z});
                for (let y = y0; y <= y0+2; y++) for (let x = x0; x <= x0+2; x++) shaft.add(x+y*w+z*n);
            }
        });
        const out = [], list = [];
        for (const b of scene.batches) {
            const keep = [];
            each(b, c => {
                if (!(b.glass && shaft.has(c[0]+c[1]*w+c[2]*n))) keep.push(...c);
            });
            if (keep.length) list.push({...b, keep});
        }
        // The pad is four quarter meshes; only the first carries the lift
        // effect. Repeat every floor and feature piece of the footprint.
        for (const {batch, x, y, z} of pads) {
            const z0 = batch.z;
            for (const b of scene.batches) {
                if (b.glass || b.z !== z0) continue;
                const keep = [];
                each(b, ([cx, cy, cz, c]) => {
                    if (cx >= x && cx <= x+1 && cy >= y && cy <= y+1 && ((c&3) === 0 || (c&3) === 3)) keep.push(cx, cy, z, c);
                });
                if (keep.length) list.push({...b, z, keep});
            }
        }
        for (const b of list) {
            b.offset = out.length*2;
            b.copies = b.keep.length/4;
            out.push(...b.keep);
            delete b.keep;
        }
        return {parts: list, cells: Uint16Array.from(out)};
    }
    // Light from a storm reaches a room only near glazing in an outside wall:
    // on the map edge or facing a column open to the sky.
    const windowTexture = gl.createTexture();
    function buildWindows() {
        const [w, h, d] = map.size, n = w*h, src = map.classic ?? map.instances;
        const scale = atlasPixels.width/2048, memo = new Map();
        function glassy(id) {
            if (memo.has(id)) return memo.get(id);
            const bx = Math.round(((id%32)*64+8)*scale), by = Math.round((Math.floor(id/32)*80+16)*scale);
            let blue = 0, total = 0;
            for (let y = 0; y < 65*scale; y++) for (let x = 0; x < 49*scale; x++) {
                const p = ((by+y)*atlasPixels.width+bx+x)*4, px = atlasPixels.pixels;
                if (!px[p+3]) continue;
                total++;
                if (px[p+2] > px[p]+40 && px[p+2] > px[p+1]+25 && px[p+2] > 100) blue++;
            }
            memo.set(id, total && blue/total > .18);
            return memo.get(id);
        }
        const roof = new Int16Array(n).fill(-1);
        for (let i = 0; i < src.length; i += 4) if ((src[i+3]&3) === 0) roof[src[i]+src[i+1]*w] = Math.max(roof[src[i]+src[i+1]*w], src[i+2]);
        const open = (x, y, z) => x < 0 || y < 0 || x >= w || y >= h || roof[x+y*w] <= z;
        // R: glazing on the map's outer walls. G: glazing beside a column
        // open to the sky, which counts only in open-air settings.
        const light = new Uint8Array(n*d*2);
        for (let i = 0; i < src.length; i += 4) {
            const [x, y, z, c] = src.subarray(i, i+4), kind = c&3;
            if ((kind !== 1 && kind !== 2) || !glassy(c>>3)) continue;
            const edge = x <= 1 || y <= 1 || x >= w-2 || y >= h-2;
            const sky = kind === 1 ? open(x-1, y, z) || open(x, y, z) : open(x, y-1, z) || open(x, y, z);
            if (!edge && !sky) continue;
            for (let v = Math.max(0, y-3); v <= Math.min(h-1, y+3); v++) for (let u = Math.max(0, x-3); u <= Math.min(w-1, x+3); u++) {
                const f = Math.max(0, 1-Math.hypot(u-x+(kind===1 ? .5 : 0), v-y+(kind===2 ? .5 : 0))/3.2);
                const j = 2*(u+v*w+z*n)+(edge ? 0 : 1);
                light[j] = Math.max(light[j], Math.round(255*f));
            }
        }
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_3D, windowTexture);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, w, h, d, 0, gl.RG, gl.UNSIGNED_BYTE, light);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0);
    }
    function setMap(scene) {
        map = scene;
        ({parts, cells} = landings(scene));
        solid = parts.filter(b=>!b.glass);
        glass = parts.filter(b=>b.glass);
        lifts = solid.filter(b=>b.effect==='lift');
        savedView = null;
        shadowKey = null;
        skyReady = false;
        storm.next = 0;
        storm.strike = null;
        storm.arcs = [];
        if (map.classic) upload(sprites, map.classic);
        upload(instances, cells);
        buildWindows();
        // Highest surface per tile for picking lightning targets, and the
        // raised tiles of a craft hull for its arcs.
        const [w, h] = map.size;
        tops = new Float32Array(w*h);
        for (const {offset, copies} of parts) {
            for (let i = offset/2; i < offset/2+4*copies; i += 4) {
                const [x, y, z, kind] = cells.subarray(i, i+4);
                if (x >= w || y >= h) continue;
                const top = (kind&3) ? (z+1)*20 : z*20+2;
                tops[x+y*w] = Math.max(tops[x+y*w], top);
            }
        }
        hull = [];
        for (let i = 0; i < tops.length; i++) if (tops[i] > 22) hull.push(i);

    }
    function setView(pass, level, solo, walls) {
        gl.uniform3f(pass.center, map.size[0]*12, map.size[1]*12, map.size[2]*10);
        gl.uniform2f(pass.floors, solo ? level-1 : 0, level-1);
        gl.uniform1i(pass.walls, walls);
    }
    function drawParts(pass, level, solo, batches=solid, walls=false) {
        for (const {z, count, start, offset, copies, effect} of batches) {
            if (z >= level || (solo && z !== level-1)) continue;
            gl.uniform1i(pass.decal, !count);
            gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, 0, offset);
            const metal=effect==='bronze' ? 1 : effect==='gilt' ? 2 : 0;
            if (metal) gl.uniform1i(pass.metal,metal);
            if (pass===flux) gl.drawArraysInstanced(gl.TRIANGLES,0,6*(2+12+72+(walls?8:0)),copies);
            else if (count) gl.drawArraysInstanced(gl.TRIANGLES, start, count, copies);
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
        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFrame);
        gl.useProgram(uniforms.program);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.SCISSOR_TEST);
        shadowKey = key;
    }

    // One localized strike at a time: a forked channel from the clouds to
    // the tallest exposed point near a random spot in view, then arcs that
    // crawl over the struck roof. Craft hulls arc on their own.
    const storm = {next: 0, strike: null, arcs: [], hullNext: 0};
    function jagged(out, a, b, pieces, spread, width, power) {
        let p = a;
        const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
        const length = Math.hypot(dx, dy, dz);
        for (let i = 1; i <= pieces; i++) {
            const t = i/pieces, wobble = i === pieces ? 0 : spread*length/pieces;
            const q = [a[0]+dx*t+(Math.random()-.5)*wobble*2, a[1]+dy*t+(Math.random()-.5)*wobble*2,
                       a[2]+dz*t+(Math.random()-.5)*wobble*.6];
            out.push([p, q, width, power]);
            p = q;
        }
        return out;
    }
    function surfacePoint(tile) {
        const w = map.size[0];
        return [(tile%w+.2+.6*Math.random())*24, (Math.floor(tile/w)+.2+.6*Math.random())*24, tops[tile]];
    }
    function nearbyPoint(tile, reach) {
        const [w, h] = map.size;
        const x = Math.min(w-1, Math.max(0, tile%w+Math.round((Math.random()-.5)*2*reach)));
        const y = Math.min(h-1, Math.max(0, Math.floor(tile/w)+Math.round((Math.random()-.5)*2*reach)));
        return surfacePoint(x+y*w);
    }
    function strikeAt(area, rig, now, ceiling) {
        const [w] = map.size;
        let best = -1;
        // Lightning favours the tallest of a few candidate spots in view,
        // skipping roofs that the floor cutaway hides.
        for (let i = 0; i < 24; i++) {
            const x = Math.floor((area[0]+Math.random()*(area[2]-area[0]))/24);
            const y = Math.floor((area[1]+Math.random()*(area[3]-area[1]))/24);
            const tile = Math.min(map.size[0]-1, Math.max(0, x))+Math.min(map.size[1]-1, Math.max(0, y))*w;
            if (tops[tile] <= ceiling && (best < 0 || tops[tile] > tops[best])) best = tile;
        }
        if (best < 0) return;
        const target = surfacePoint(best), cloud = map.size[2]*20+340;
        const start = [target[0]+(Math.random()-.5)*160, target[1]+(Math.random()-.5)*160, cloud];
        const channel = jagged([], start, target, 26, .45, 7, 1);
        for (let b = 0; b < 3; b++) {
            const [from] = channel[6+Math.floor(Math.random()*14)];
            const end = [from[0]+(Math.random()-.5)*130, from[1]+(Math.random()-.5)*130, from[2]-60-Math.random()*90];
            jagged(channel, from, end, 9, .5, 3.5, .55);
        }
        // Indoors the storm is outside the walls: no channel, only a
        // flicker through the building and thunder.
        if (rig.indoor) channel.length = 0;
        storm.strike = {target, channel, start: now, tile: best, color: rig.bolt, flash: rig.flash, indoor: rig.indoor};
        const middle = [map.size[0]*12, map.size[1]*12];
        const distance = Math.hypot(target[0]-middle[0], target[1]-middle[1]);
        window.rumble?.(.35+distance/1400, rig === rigs.alien);
    }
    // Strike power: return stroke, a dark gap, a restrike, then decay.
    function envelope(age) {
        if (age < 70) return 1;
        if (age < 140) return .3;
        if (age < 230) return .95;
        return Math.max(0, Math.exp(-(age-230)/260)-.02);
    }
    function weather(rig, camera, area, now) {
        const segments = [];
        let flash = null;
        if (rig.storm && camera.storm) {
            if (now === null) {
                // Reduced motion: hold one strike at reduced brightness.
                if (!storm.strike) strikeAt(area, rig, 0, camera.level*20+2);
                if (!storm.strike) return {segments, flash};
                storm.strike.start = 0;
                flash = [...storm.strike.target, .6];
                for (const s of storm.strike.channel) segments.push([s[0], s[1], s[2], s[3]*.6]);
            } else {
                if (!storm.next) storm.next = now+1500;
                if (now >= storm.next) {
                    strikeAt(area, rig, now, camera.level*20+2);
                    storm.next = now+5500+Math.random()*8000;
                }
                const strike = storm.strike;
                if (strike) {
                    const age = now-strike.start, power = envelope(age);
                    if (age < 520) for (const s of strike.channel) segments.push([s[0], s[1], s[2]*(age<230 ? 1 : .7), s[3]*power]);
                    // Residual arcs crawl over the struck roof for a second.
                    if (age > 120 && age < 1500 && !strike.indoor) {
                        if (!strike.crawl || now-strike.crawl > 65) {
                            strike.crawl = now;
                            strike.arcs = [];
                            for (let i = 0; i < 3; i++)
                                jagged(strike.arcs, strike.target, nearbyPoint(strike.tile, 1.2), 6, .6, 2.4, .5+.5*Math.random());
                        }
                        const fade = 1-(age-120)/1380;
                        for (const s of strike.arcs) segments.push([s[0], s[1], s[2], s[3]*fade]);
                        power < .2 && (flash = [...strike.target, .18*fade]);
                    }
                    if (power >= .2) flash = [...strike.target, power];
                    if (age > 1600) storm.strike = null;
                }
            }
        }
        // Damaged craft short out across their hulls whenever lit.
        if (rig.arcs && hull.length && now !== null) {
            const shown = hull.filter(i => tops[i] <= camera.level*20+2);
            if (now >= storm.hullNext && shown.length) {
                const tile = shown[Math.floor(Math.random()*shown.length)];
                storm.hullArc = {tile, from: surfacePoint(tile), start: now, life: 280+Math.random()*420};
                storm.hullNext = now+900+Math.random()*2200;
            }
            const arc = storm.hullArc;
            if (arc && now-arc.start < arc.life) {
                if (!arc.shape || now-arc.shaped > 55) {
                    arc.shaped = now;
                    arc.shape = jagged([], arc.from, nearbyPoint(arc.tile, 1.5), 7, .7, 2.6, .7+.3*Math.random());
                }
                for (const s of arc.shape) segments.push(s);
                if (!flash || flash[3] < .25) flash = [...arc.from, .22*(.6+.4*Math.random())];
            }
        }
        return {segments, flash};
    }

    // World rectangle under the screen, for placing rain near the camera.
    function visibleArea(camera, w, h) {
        const {yaw, pitch, zoom, x, y} = camera;
        const cos = Math.cos(yaw), sin = Math.sin(yaw), tilt = Math.max(.05, Math.sin(pitch)), rise = Math.cos(pitch);
        const xs = [], ys = [];
        for (const px of [0, w]) for (const py of [0, h]) for (const z of [0, map.size[2]*20]) {
            const sx = (px-w/2-x)/zoom, sy = (h/2-py+y)/zoom;
            const vz = (z-map.size[2]*10)*2.30940108;
            const a = (vz*rise-sy)/tilt;
            xs.push((a*cos+sx*sin)/Math.SQRT2+map.size[0]*12);
            ys.push((a*sin-sx*cos)/Math.SQRT2+map.size[1]*12);
        }
        return [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)),
                Math.min(map.size[0]*24, Math.max(...xs)), Math.min(map.size[1]*24, Math.max(...ys))];
    }

    function draw(camera, time) {
        if (!map) return;
        const {yaw, pitch, zoom, x, y, level, solo, walls, mode, split} = camera;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        // Phones and tablets keep about 2.2 million shaded pixels. That is
        // full resolution on an iPhone and close to it on an iPad.
        const ratio = Math.min(devicePixelRatio, 2, window.touchGPU ? Math.sqrt(2200000/(w*h)) : 2);
        if (canvas.width !== Math.round(w*ratio) || canvas.height !== Math.round(h*ratio)) {
            canvas.width = Math.round(w*ratio);
            canvas.height = Math.round(h*ratio);
        }
        sizeTargets(canvas.width, canvas.height);
        if (!skyReady) {
            buildSky();
            skyReady = true;
        }
        const cut = mode === 'compare' ? Math.round(canvas.width*split) : mode === 'classic' ? canvas.width : 0;
        const close=mode!=='mesh' && cut<canvas.width && zoom*ratio>2/3;
        // Stop scheduling frames when zoomed into a room away from the
        // lifts. A 2×2 landing fits within 54 projected units of its center.
        const cos=Math.cos(yaw), sin=Math.sin(yaw), tilt=Math.sin(pitch), rise=Math.cos(pitch);
        function visible({z,offset,copies,effect}) {
            if (z>=level || (solo && z!==level-1)) return false;
            const center=effect==='lift' ? 1 : .5;
            for (let i=offset/2;i<offset/2+4*copies;i+=4) {
                const u=(cells[i]+center-map.size[0]/2)*24*Math.SQRT2;
                const v=(cells[i+1]+center-map.size[1]/2)*24*Math.SQRT2;
                const px=w/2+x+zoom*(u*sin-v*cos);
                const py=y+zoom*((u*cos+v*sin)*tilt-(z+.5-map.size[2]/2)*20*2.30940108*rise);
                const extent=(camera.spill && effect==='lift' ? 220 : 54)*zoom;
                if (px+extent>=cut/ratio && px-extent<w && Math.abs(py)<h/2+extent) return true;
            }
            return false;
        }
        const lit = !!camera.lit && mode !== 'classic';
        const rig = rigs[camera.profile] ?? rigs.city;
        const pass = lit ? camera.pass || 0 : 0;
        const live = lit && !pass && cut < canvas.width;
        const raining = live && rig.rain && camera.rain;
        const emit=close && lifts.some(visible);
        const animate=time!=null && (live && (raining || (rig.storm && camera.storm) || rig.bio) ||
            close && (emit || glass.some(b=>(cells[b.offset/2+3]&4) && visible(b))));
        const spill=camera.spill && emit ? camera.spill : 0;
        const glow = camera.glow ?? 1;
        const view=[w,h,ratio,yaw,pitch,zoom,x,y,level,solo,walls,cut,!!spill,mode,lit,camera.profile,raining,pass,glow].join(':');
        const reuse=view===savedView;
        const phase=time!=null && animate ? time%2000/2000 : .28;
        const pulse=.5-.5*Math.cos(phase*2*Math.PI);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFrame);
        gl.viewport(0, 0, canvas.width, canvas.height);
        function cameraView(pass) {
            gl.uniform4f(pass.angle, cos, sin, tilt, rise);
            gl.uniform2f(pass.scale, 2*zoom/w, 2*zoom/h);
            gl.uniform2f(pass.pan, 2*x/w, -2*y/h);
            setView(pass, level, solo, walls);
        }
        if (!reuse) {
            gl.disable(gl.SCISSOR_TEST);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            gl.useProgram(uniforms.program);
            cameraView(uniforms);
            gl.uniform1i(uniforms.relit, lit);
            gl.uniform1i(uniforms.profile, profiles.indexOf(camera.profile) < 0 ? 0 : profiles.indexOf(camera.profile));
            gl.uniform1i(uniforms.passView, pass);
            gl.uniform3fv(uniforms.skyLight, rig.sky);
            gl.uniform3fv(uniforms.roomLight, rig.room);
            gl.uniform3fv(uniforms.keyLight, rig.key);
            gl.uniform1f(uniforms.night, rig.night);
            gl.uniform1f(uniforms.wet, raining || (lit && pass && rig.rain && camera.rain) ? 1 : 0);
            gl.uniform1f(uniforms.glow, glow);
            gl.uniform2f(uniforms.liftColor,(101+122*pulse)/255,(182-81*pulse)/255);
            // Spill from the highest lit landing in view. It stays on that floor.
            const top=emit ? lifts.filter(visible).reduce((a,b)=>b.z>a.z ? b : a) : null;
            const i=top ? top.offset/2 : 0;
            gl.uniform4f(uniforms.source,(cells[i]+1)*24,(cells[i+1]+1)*24,(top?.z??0)*20+13,spill);
            gl.uniform1i(uniforms.mesh, mode==='mesh');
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
                drawParts(uniforms, level, solo);
            }
            resolve();
            savedView=view;
        }

        // Composite onto the canvas and restore its depth for the overlays.
        const now = time ?? null;
        const area = visibleArea(camera, w, h);
        const sky = live ? weather(rig, camera, area, now) : {segments: [], flash: null};
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.disable(gl.SCISSOR_TEST);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.ALWAYS);
        gl.useProgram(composite.program);
        cameraView(composite);
        gl.uniform2f(composite.viewport, canvas.width, canvas.height);
        gl.uniform1i(composite.weather, live);
        gl.uniform1i(composite.profile, Math.max(0, profiles.indexOf(camera.profile)));
        gl.uniform1i(composite.steps, window.touchGPU ? 8 : 14);
        gl.uniform1f(composite.time, (now ?? 0)/1000);
        gl.uniform1f(composite.rain, raining ? 1 : 0);
        gl.uniform3fv(composite.skyColor, rig.skyColor);
        gl.uniform3fv(composite.fogColor, rig.fog);
        gl.uniform3fv(composite.flashColor, sky.flash ? (storm.strike?.flash ?? rig.flash) : [0, 0, 0]);
        gl.uniform4fv(composite.flash, sky.flash ?? [0, 0, 0, 0]);
        if (sky.flash && rig.arcs && !storm.strike) gl.uniform3f(composite.flashColor, .55, .85, 1);
        gl.uniform2fv(composite.fog, rig.haze);
        // Depth of the map's nearest corner: fog grows with distance from it.
        gl.uniform1f(composite.front, 12*Math.SQRT2*(map.size[0]*Math.abs(cos)+map.size[1]*Math.abs(sin)));
        if (spill) {
            const power=1.6*spill*(.8+.5*pulse);
            gl.uniform3f(composite.light,.015*power,(101+122*pulse)/255*power,((182-81*pulse)/255+.18)*power);
        } else if (live && rig.bio) gl.uniform3fv(composite.light, rig.bio.map(c => c*.9*glow));
        else gl.uniform3f(composite.light, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthFunc(gl.LESS);
        gl.useProgram(uniforms.program);
        if (cut >= canvas.width) return false;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(cut, 0, canvas.width-cut, canvas.height);
        gl.bindBuffer(gl.ARRAY_BUFFER, instances);
        cameraView(uniforms);
        // Test against the interior without occluding other panes.
        if (glass.length || lifts.length) {
            // Keep the two-second palette cycle in sync with the rising light.
            function field(pass) {
                gl.uniform1f(pass.phase,phase);
                gl.uniform2f(pass.liftColor,(101+122*pulse)/255,(182-81*pulse)/255);
            }
            field(uniforms);
            gl.uniform1i(uniforms.glazing, true);
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(mode==='mesh');
            drawParts(uniforms, level, solo, glass);
            gl.uniform1i(uniforms.glazing, false);
            if (emit) {
                gl.useProgram(flux.program);
                cameraView(flux);
                field(flux);
                gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
                drawParts(flux,level,solo,lifts,walls);
                gl.useProgram(uniforms.program);
            }
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }
        if (raining || sky.segments.length) {
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            if (raining) {
                gl.bindVertexArray(rainVAO);
                gl.useProgram(rain.program);
                cameraView(rain);
                gl.uniform2f(rain.pixel, 2/w, 2/h);
                gl.uniform1f(rain.time, (now ?? 0)/1000);
                gl.uniform1f(rain.cut, level*20);
                gl.uniform1f(rain.top, map.size[2]*20+70);
                gl.uniform4fv(rain.area, area);
                gl.uniform2f(rain.wind, .16, -.07);
                gl.uniform3f(rain.tint, ...(storm.strike ? [.75, .82, .95] : [.42, .5, .62]));
                const drops = Math.round(Math.min(window.touchGPU ? 2400 : 4800, w*h/(window.touchGPU ? 380 : 240)));
                gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, drops);
            }
            if (sky.segments.length) {
                const data = new Float32Array(sky.segments.length*8);
                sky.segments.forEach(([a, b, width, power], i) => data.set([...a, ...b, width, power], i*8));
                gl.bindVertexArray(boltVAO);
                gl.bindBuffer(gl.ARRAY_BUFFER, boltBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
                gl.useProgram(bolt.program);
                cameraView(bolt);
                gl.uniform2f(bolt.pixel, 2/w, 2/h);
                gl.uniform3fv(bolt.tint, storm.strike?.color ?? [.55, .85, 1]);
                gl.blendFunc(gl.ONE, gl.ONE);
                gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, sky.segments.length);
            }
            gl.bindVertexArray(null);
            gl.useProgram(uniforms.program);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }
        return animate;
    }
    return {setAtlas, setMap, draw};
}
