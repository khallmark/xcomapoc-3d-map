// WebGL renderer
// Project along the skyline sweep's sun direction onto z=0. Leave room at
// the edges for shadows from the highest (160 unit) buildings.
const sunlight=`
uniform bool casting;
const vec3 toSun=vec3(-1.,.5,1.);
vec3 lightSpace(vec3 point){
 vec2 ground=point.xy-point.z*toSun.xy;
 return vec3((ground+vec2(8.,88.))/3376.,(168.-point.z)/192.);
}`;
const projection=`
uniform vec3 center;
uniform vec2 scale;
uniform vec4 angle;
uniform bool flight;
vec4 project(vec3 point){
 if(casting)return vec4(lightSpace(point)*2.-1.,1.);
 vec3 p=point-center;
 float depth=dot(p.xy,angle.xy);
 if(flight){
  p.z*=sqrt(2./3.);
  float forward=-depth*angle.w-p.z*angle.z;
  vec2 screen=vec2(dot(p.xy,vec2(angle.y,-angle.x)),p.z*angle.w-depth*angle.z);
  // Near plane at half a unit; distant geometry disappears into haze.
  return vec4(screen*scale,forward-1.,forward);
 }
 return vec4(vec2(dot(p.xy,vec2(angle.y,-angle.x)),p.z*angle.w-depth*angle.z)*scale,
             -(depth*angle.w+p.z*angle.z)/5000.,1.);
}`;
const vs=`#version 300 es
${sunlight}
${projection}
layout(location=0) in vec4 cell;
layout(location=1) in vec4 rect;
uniform int style;
uniform bool detail;
uniform bool sharedShapes,traffic;
uniform highp sampler2D models;
vec4 modelData(int index){return texelFetch(models,ivec2(index%2048,index/2048),0);}
out vec3 world;
out vec2 uv;
flat out vec4 tile;
// Battle damage per placement: soot, collapse progress and a seed. A falling
// building leans away from its seed direction and settles into a rubble heap.
flat out vec3 harm;
vec3 collapse(vec3 v,vec3 h){
 float c=h.y,above=max(v.z,0.);
 float n=fract(sin(dot(floor(v.xy*.3)+h.z*31.,vec2(12.9898,78.233)))*43758.545);
 float rubble=min(above,2.+6.*n+.06*above);
 vec2 lean=vec2(cos(h.z*6.2832),sin(h.z*6.2832));
 v.xy+=lean*above*(.22*sin(3.1416*min(1.,c*1.3))+.1*c);
 v.z=mix(v.z,rubble,c*step(0.,v.z));
 return v;
}
void main(){
 harm=vec3(0.);
 if(detail){
  vec4 vertex=cell,material=rect;
  if(sharedShapes&&!traffic){
   int id=int(cell.x)*2;
   vec4 pose=modelData(id);
   vec4 state=modelData(id+1);harm=state.yzw;
   int index=(gl_VertexID+int(state.x))*2;
   vertex=modelData(index);material=modelData(index+1);
   if(pose.w==1.)vertex.xy=vec2(-vertex.y,vertex.x);
   if(pose.w==2.)vertex.xy=-vertex.xy;
   if(pose.w==3.)vertex.xy=vec2(vertex.y,-vertex.x);
   if(harm.y>0.)vertex.xyz=collapse(vertex.xyz,harm);
   vertex.xyz+=pose.xyz;
  }
  world=vertex.xyz;uv=material.xy;tile=vec4(vertex.w,-2.,material.zw);
  gl_Position=project(world);return;
 }
 int dir=int(cell.w)&7;
 vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1);
 vec2 xy=vec2(mod(rect.x,32.),floor(rect.x/32.))+vec2(mod(rect.y,64.),floor(rect.y/64.))*q;
 float d=floor(cell.w/8.);
 vec3 local=dir<2?vec3(d,xy):dir<4?vec3(xy.x,d,xy.y):vec3(xy,d);
 if((cell.z>=32.&&style!=0)||(cell.z>=16.&&cell.z<32.&&style==0)){
  gl_Position=vec4(2.,2.,2.,1.);return;
 }
 world=vec3(cell.xy,mod(cell.z,16.))*vec3(32.,32.,16.)+local;
 gl_Position=project(world);
 float plane=style==0?1.+mod(floor(rect.w/1024.),32.):32.-d;
 if(style==0 && rect.w>=32768.)local.xy=32.-local.xy;
 if(dir==1)local.x=plane;
 if(dir==3)local.y=plane;
 uv=vec2(32.+local.x-local.y,16.+(local.x+local.y)*.5-local.z);
 float id=mod(rect.w,1024.);
 tile=vec4(rect.z,id,float(dir),dir==4&&id>=941.&&id<=946.?2.:1.);
}`;
const fs=`#version 300 es
precision highp float;
precision highp int;
${sunlight}
uniform highp sampler2DShadow sunDepth;
uniform vec4 angle;
uniform vec3 center;
uniform bool lighting,dusk,flight,traffic;
in vec3 world;
in vec2 uv;
flat in vec4 tile;
uniform int style;
uniform bool upscale,unpainted;
uniform sampler2D atlas,shadows;
flat in vec3 harm;
// Battle scars (center, radius), their bounds, and short-lived explosion lights.
uniform vec4 blasts[64],blastBox,glows[8];
uniform vec3 glowColors[8];
uniform int blastCount,glowCount;
uniform float battleTime;
out vec4 color;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
}
vec2 lookup(float id){return vec2(mod(id,32.)*80.,floor(id/32.)*64.)+8.+clamp(uv,vec2(0.),vec2(64.,48.));}
// Reconstruct between texel centers in sprite space. Favor the diagonal whose
// endpoints agree, falling back to bilinear on flat areas or ambiguous dithering.
vec3 reconstruct(vec2 coord){
 vec2 p=coord-.5, f=fract(p);
 ivec2 i=ivec2(floor(p));
 vec3 a=texelFetch(atlas,i,0).rgb, b=texelFetchOffset(atlas,i,0,ivec2(1,0)).rgb;
 vec3 c=texelFetchOffset(atlas,i,0,ivec2(0,1)).rgb, d=texelFetchOffset(atlas,i,0,ivec2(1,1)).rgb;
 float ad=length(a-d), bc=length(b-c);
 float edge=(bc-ad)/(ad+bc+.08);
 float w=mix(f.x*f.y,edge>0.?min(f.x,f.y):max(f.x+f.y-1.,0.),abs(edge));
 vec4 weights=vec4(1.-f.x-f.y+w,f.x-w,f.y-w,w);
 // The original isometric trim advances two columns per row. If both
 // continuations agree, interpolate across the run in half-row increments.
 vec3 tl=texelFetchOffset(atlas,i,0,ivec2(-1,0)).rgb, tr=texelFetchOffset(atlas,i,0,ivec2(2,0)).rgb;
 vec3 bl=texelFetchOffset(atlas,i,0,ivec2(-1,1)).rgb, br=texelFetchOffset(atlas,i,0,ivec2(2,1)).rgb;
 float down=mix(length(tl-d),length(a-br),f.x), up=mix(length(bl-b),length(c-tr),f.x);
 float slope=(up-down)/(up+down+.025);
 float t=2.*f.y-(slope>0.?f.x:1.-f.x);
 vec4 run=max(vec4(0.),1.-abs(t-vec4(0.,-1.,2.,1.)));
 weights=mix(weights,slope>0.?run:run.yxwz,smoothstep(.4,.95,abs(slope)));
 mat4x3 taps=mat4x3(a,b,c,d);
 // Tighten transitions by reducing the weight of colors far from the estimate.
 // Reweight whole colors, not channels, to avoid false hues on neon trim.
 vec3 v=taps*weights;
 vec4 dist=vec4(dot(a-v,a-v),dot(b-v,b-v),dot(c-v,c-v),dot(d-v,d-v));
 weights/=.002+dist+.32*dot(weights,dist);
 return taps*weights/dot(weights,vec4(1.));
}
vec4 surfaceSample(vec2 coord,vec2 size){
 // The solid strips on custom meshes use a single palette entry, never its neighbors.
 if(tile.y==-2.&&tile.z==1.)return texelFetch(atlas,ivec2(coord),0);
 // Curved glass blends along the palette row, never into neighboring sprites.
 if(coord.y>size.y-1.)return textureLod(atlas,coord/size,0.);
 vec2 dx=dFdx(coord),dy=dFdy(coord);
 if(!upscale)return textureGrad(atlas,coord/size,dx/size,dy/size);
 float footprint=sqrt(max(dot(dx,dx),dot(dy,dy)));
 // Fade into the existing mip chain before a screen pixel covers a whole texel.
 if(footprint<=.4)return vec4(reconstruct(coord),texelFetch(atlas,ivec2(coord),0).a);
 vec4 filtered=textureLod(atlas,coord/size,log2(footprint)+.2);
 if(footprint<1.)filtered.rgb=mix(reconstruct(coord),filtered.rgb,smoothstep(.4,1.,footprint));
 return filtered;
}
// Compare heights before filtering to avoid stair steps along cast shadows.
vec4 shadowWeights(float f){
 vec4 d=vec4(-1.,0.,1.,2.)-f;
 vec4 w=1.-.25*d*d;
 w*=w;
 return w/dot(w,vec4(1.));
}
float shadowCoverage(float receiver){
 ivec2 size=textureSize(shadows,0);
 vec2 p=world.xy-.5;
 ivec2 base=ivec2(floor(p))-1;
 ivec4 cols=clamp(base.x+ivec4(0,1,2,3),0,size.x-1);
 vec4 wx=shadowWeights(fract(p.x)),wy=shadowWeights(fract(p.y));
 float coverage=0.;
 for(int y=0;y<4;y++){
  int row=clamp(base.y+y,0,size.y-1);
  vec4 ceiling=255.*vec4(texelFetch(shadows,ivec2(cols.x,row),0).r,
                         texelFetch(shadows,ivec2(cols.y,row),0).r,
                         texelFetch(shadows,ivec2(cols.z,row),0).r,
                         texelFetch(shadows,ivec2(cols.w,row),0).r);
  coverage+=wy[y]*dot(wx,smoothstep(1.,3.,ceiling-receiver));
 }
 return coverage;
}
vec3 lightSurface(vec3 paint,vec3 n,float receiver){
 vec3 eye=flight?normalize(center-world):normalize(vec3(angle.xy*angle.w,angle.z));
 vec3 sun=normalize(toSun);
 vec3 p=lightSpace(vec3(world.xy,receiver));
 float visible=.25*(textureOffset(sunDepth,p,ivec2(-1,0))+textureOffset(sunDepth,p,ivec2(1,0))+
                    textureOffset(sunDepth,p,ivec2(0,-1))+textureOffset(sunDepth,p,ivec2(0,1)));
 float direct=max(0.,dot(n,sun))*visible;

 // The palette already contains local contrast. Replace the old light
 // multiplier and attenuate broad shadows less on pre-painted surfaces.
 bool flatPaint=tile.y==-2.&&tile.z==1.;
 float strength=(flatPaint?1.:.72)*(dusk?.66:1.);
 vec3 ambient=vec3(.67,.72,.80)+.08*n.z;
 // A horizontal surface in open daylight should retain its palette color.
 vec3 key=dusk?vec3(.48,.29,.13):vec3(.375,.30,.18);
 vec3 rgb=paint*mix(vec3(1.),ambient+key*direct,strength);

 // No material IDs survive projection. Use soft palette families, so
 // blended texels and the same colors on a model respond alike.
 float glass=smoothstep(.16,.44,paint.b-paint.r)*smoothstep(.25,.6,paint.b);
 float brass=smoothstep(.25,.58,paint.r-paint.b)*smoothstep(.07,.31,paint.g-paint.b);
 float chroma=max(abs(paint.b-paint.r),abs(paint.b-paint.g));
 float steel=(1.-smoothstep(.12,.25,chroma))*smoothstep(.28,.64,paint.b);
 float shine=pow(max(0.,dot(n,normalize(sun+eye))),24.)*visible;
 float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
 vec3 sky=dusk?vec3(.92,.56,.59):vec3(.65,.89,1.);
 float horizon=1.-smoothstep(0.,.32,abs(reflect(-eye,n).z-.16));
 vec3 reflection=sky*glass*(.04+.25*rim+.26*shine+.20*horizon);
 reflection+=(steel*vec3(.86,.92,1.)+brass*vec3(1.,.79,.39))*(.32*shine+.08*rim+.10*horizon);
 rgb+=(1.-rgb)*reflection*(dusk?.62:1.);
 // Preserve the yellow lamp ramp, including illuminated dusk windows.
 float lamp=smoothstep(.83,.97,min(paint.r,paint.g))*(dusk?1.:1.-smoothstep(.72,.87,paint.b));
 return mix(rgb,paint,lamp);
}
void main(){
 if(casting)return;
 int dir=int(tile.z);
 float light=dir==4?1.:dir==0?.68:dir==1?.92:dir==2?.87:.74;
 // The camera basis is left-handed. This order faces the viewer even on
 // two-sided panels, independently of the model's triangle winding.
 vec3 normal=normalize(cross(dFdy(world),dFdx(world)));
 // Scorch marks follow the surface: walls use height, roofs use the plan.
 float scorch=0.,grain=0.;
 if(blastCount>0&&all(greaterThan(world.xy,blastBox.xy))&&all(lessThan(world.xy,blastBox.zw))){
  vec2 q=abs(normal.z)>.7?world.xy:vec2(world.x+world.y,world.z);
  grain=.6*noise2(q*.45)+.4*noise2(q*1.7);
  for(int i=0;i<64;i++){
   if(i>=blastCount)break;
   vec4 b=blasts[i];
   vec3 d=world-b.xyz;
   float r=length(d)/b.w+.45*(grain-.5);
   if(r>1.)continue;
   scorch=max(scorch,1.-smoothstep(.3,1.,r));
   // Large hits punch through walls. Detail meshes are hollow shells.
   if(tile.y==-2.&&b.w>=7.&&abs(normal.z)<.6&&world.z>6.&&r<.3)discard;
  }
 }
 vec3 rgb;
 if(traffic){
  rgb=vec3(tile.x,uv);
 }else if(unpainted){
  rgb=vec3(.78,.87,.96)*(.7+.32*dot(normal,normalize(vec3(-.7,.45,1.))));
 }else if(style==0){
  vec2 size=vec2(textureSize(atlas,0));
  vec2 coord=tile.y==-2.?uv:lookup(tile.y);
  vec4 sampleColor=surfaceSample(coord,size);
  // Quiet the repeating wasteland pattern outside the walls. Leave the
  // diagnostic projection, roads and every structure on top untouched.
  if(tile.y>=169.&&tile.y<=174.)
   sampleColor.rgb=mix(dusk?vec3(.16,.16,.22):vec3(.24,.30,.29),sampleColor.rgb,.09);
  // Paved lots receive shadows at the sidewalk height in both lighting modes.
  bool paving=tile.w==2.;
  float receiver=world.z+(paving?2.:0.);
  if(lighting)rgb=lightSurface(sampleColor.rgb,normal,receiver);
  else{
   float brightness=tile.y==-2.?tile.x:paving?1.:.56+.46*light;
   if(tile.w>0.){
    // Cancel the skyline's top-face bias on the vertical trim and piers.
    bool wall=tile.y==-2.&&abs(normal.z)<.01;
    brightness*=1.-.26*shadowCoverage(receiver-(wall?2.:0.));
   }
   rgb=sampleColor.rgb*brightness;
   if(sampleColor.r>.88&&sampleColor.g>.88&&sampleColor.b<.74)rgb=sampleColor.rgb;
  }
 }else{
  float h=texture(shadows,world.xy/3200.).r*255.;
  rgb=vec3(.78,.87,.96)*light*(1.-.26*smoothstep(1.,3.,h-world.z));
  if(style==1){
   vec4 old=texelFetch(atlas,ivec2(lookup(tile.x)),0);
   if(old.a>.5)rgb=old.rgb;
  }
 }
 if(harm.x>0.){
  float soot=noise2(vec2((world.x+world.y)*.3,world.z*.04+harm.z*9.));
  rgb*=1.-harm.x*(.18+.45*soot)-.5*harm.y;
 }
 if(scorch>0.){
  rgb*=1.-.88*scorch;
  float ember=smoothstep(.6,.95,grain)*pow(scorch,3.);
  rgb+=vec3(1.,.36,.07)*ember*(.55+.45*sin(battleTime*6.+world.x*.7+world.z));
 }
 for(int i=0;i<8;i++){
  if(i>=glowCount)break;
  vec3 l=glows[i].xyz-world;
  float d=length(l),f=max(0.,1.-d/glows[i].w);
  rgb+=glowColors[i]*f*f*(.3+.7*max(0.,dot(normal,l/max(d,.001))));
 }
 if(flight){
  vec3 mist=dusk?vec3(.99,.66,.49):vec3(.77,.89,.96);
  rgb=mix(rgb,mist,smoothstep(60.,880.,length(world-center)));
 }
 color=vec4(rgb,1.);
}`;
// Keep the reconstruction filter and reflection calculations out of the
// moving shader. Even a uniform branch can still run both paths on tiles.
const movingFS=`#version 300 es
precision highp float;
${sunlight}
uniform highp sampler2DShadow sunDepth;
uniform sampler2D atlas;
uniform vec3 center;
uniform float visibility;
uniform bool lighting,dusk,traffic;
in vec3 world;
in vec2 uv;
flat in vec4 tile;
out vec4 color;
void main(){
 vec3 paint;
 if(traffic)paint=vec3(tile.x,uv);
 else{
  vec2 size=vec2(textureSize(atlas,0));
  vec2 coord=tile.y<0.?uv:vec2(mod(tile.y,32.)*80.,floor(tile.y/32.)*64.)+8.+clamp(uv,vec2(0.),vec2(64.,48.));
  paint=tile.y<0.&&tile.z==1.?texelFetch(atlas,ivec2(coord),0).rgb:texture(atlas,coord/size).rgb;
  if(tile.y>=169.&&tile.y<=174.)paint=mix(dusk?vec3(.16,.16,.22):vec3(.24,.30,.29),paint,.09);
  if(lighting){
   vec3 n=normalize(cross(dFdy(world),dFdx(world)));
   vec3 receiver=world+vec3(0.,0.,tile.w==2.?2.:0.);
   float sun=max(0.,dot(n,normalize(toSun)))*texture(sunDepth,lightSpace(receiver));
   vec3 light=vec3(.72,.77,.83)+.06*n.z+(dusk?vec3(.39,.22,.09):vec3(.34,.26,.17))*sun;
   paint*=mix(light,vec3(1.),smoothstep(.8,.97,min(paint.r,paint.g)));
  }else if(tile.y<0.)paint*=tile.x;
 }
 vec3 mist=dusk?vec3(.99,.66,.49):vec3(.77,.89,.96);
 color=vec4(mix(paint,mist,smoothstep(visibility*.44,visibility,length(world.xy-center.xy))),1.);
}`;
function link(vertex,fragment){
 const result=gl.createProgram();
 for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(result,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(result);if(!gl.getProgramParameter(result,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(result));
 return result;
}
// All three vertices carry the same flat material. Let Metal use the first
// without rewriting millions of indices (WebKit bug 289601).
const provoking=gl.getExtension('WEBGL_provoking_vertex');
if(provoking)provoking.provokingVertexWEBGL(provoking.FIRST_VERTEX_CONVENTION_WEBGL);
const program=link(vs,fs),movingProgram=link(vs,movingFS);
gl.useProgram(movingProgram);
gl.uniform1i(gl.getUniformLocation(movingProgram,'sunDepth'),2);
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
gl.enable(gl.CULL_FACE);
let modelTexture;
function uploadMesh(){
 const vertices=new Uint16Array(rectangles.length*4),indices=new Uint32Array(rectangles.length/8*6);
 for(let i=0;i<rectangles.length/8;i++){
  const dir=rectangles[8*i+3]&7,base=i*4;
  const forward=dir===0||dir===3||dir===4;
  for(let j=0;j<32;j++)vertices[i*32+j]=rectangles[i*8+(j&7)];
  const a=forward?base+1:base+2,b=forward?base+2:base+1;
  indices.set([base,a,b,b,a,base+3],i*6);
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
}
uploadMesh();
for(let i=0;i<2;i++){
 gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.UNSIGNED_SHORT,false,16,i*8);
}
const detailVAO=gl.createVertexArray();gl.bindVertexArray(detailVAO);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
if(sharedShapes){
 // A single expanded city buffer costs up to 224 MB on both sides of the
 // WebGL boundary. Keep one copy per shape and only a placement ID per vertex.
 const ids=new Uint16Array(vertexCount),shapes=new Map();
 let count=instances.length;
 for(const {shape,n} of instances)if(!shapes.has(shape)){shapes.set(shape,count);count+=n}
 const rows=Math.ceil(count/1024);
 if(instances.length>65536||rows>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('City exceeds model limits');
 const data=new Float32Array(rows*1024*8);
 for(const [shape,start] of shapes)data.set(shape.vertices,start*8);
 for(const [id,{shape,first,n,x,y,z,k}] of instances.entries()){
  ids.fill(id,first,first+n);
  // gl_VertexID stays absolute even when the camera skips hidden ranges.
  instances[id].offset=shapes.get(shape)-first;
  data.set([x,y,z,k,instances[id].offset],id*8);
 }
 gl.bufferData(gl.ARRAY_BUFFER,ids,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,1,gl.UNSIGNED_SHORT,false,0,0);
 modelTexture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,modelTexture);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,2048,rows);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,2048,rows,gl.RGBA,gl.FLOAT,data);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 for(const p of [movingProgram,program]){
  gl.useProgram(p);
  gl.uniform1i(gl.getUniformLocation(p,'models'),4);
  gl.uniform1i(gl.getUniformLocation(p,'sharedShapes'),1);
 }
}else{
 gl.bufferData(gl.ARRAY_BUFFER,detailData,gl.STATIC_DRAW);
 for(let i=0;i<2;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
 }
}
gl.bindVertexArray(null);
let activeProgram=program;
const uniform=name=>gl.getUniformLocation(activeProgram,name);
function texture(unit){
 const result=gl.createTexture();
 gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,result);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,unit?gl.LINEAR:gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,unit?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
 return result;
}
const atlas=texture(0);
gl.texStorage2D(gl.TEXTURE_2D,4,gl.RGBA8,atlasWidth,atlasHeight);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3);
function repaint(palette){
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas);
 uploadPaint(palette);
 gl.generateMipmap(gl.TEXTURE_2D);
}
repaint(colors);
function uploadShadow(unit,bytes){
 const result=texture(unit);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,3200,3200,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
 return result;
}
let cityShade,comparisonShade;
// Static scene: draw both sets of triangles from the sun just once. Unlike
// the height field, this leaves space for light to pass under raised spans.
// Battle damage bakes again into the same texture and framebuffer.
let sunTexture,sunFrame;
function bakeSun(){
 const size=3376;
 gl.activeTexture(gl.TEXTURE2);
 if(!sunTexture){
  sunTexture=gl.createTexture();sunFrame=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,sunTexture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,size,size);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,sunFrame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,sunTexture,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Cannot create the sun shadow map.');
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,sunFrame);
 gl.bindTexture(gl.TEXTURE_2D,null);gl.uniform1i(uniform('sunDepth'),2);
 gl.viewport(0,0,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.disable(gl.CULL_FACE);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.25,6);
 gl.uniform1i(uniform('casting'),1);
 gl.drawElements(gl.TRIANGLES,rectangles.length/8*6,gl.UNSIGNED_INT,0);
 gl.bindVertexArray(detailVAO);gl.uniform1i(uniform('detail'),1);
 gl.drawArrays(gl.TRIANGLES,0,vertexCount);
 gl.bindVertexArray(null);gl.uniform1i(uniform('detail'),0);gl.uniform1i(uniform('casting'),0);
 gl.enable(gl.CULL_FACE);gl.disable(gl.POLYGON_OFFSET_FILL);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.bindTexture(gl.TEXTURE_2D,sunTexture);
}
bakeSun();
