// WebGL renderer
// Project along the skyline sweep's sun direction onto z=0. Leave room at
// the edges for shadows from the highest (160 unit) buildings.
const sunlight=`
uniform bool casting;
uniform vec3 toSun;
uniform float evening;
vec3 lightSpace(vec3 point){
 vec2 ground=point.xy-point.z*toSun.xy;
 if(evening>=0.)return vec3((ground+8.+160.*max(toSun.xy,vec2(0.)))/(3216.+160.*abs(toSun.xy)),(168.-point.z)/192.);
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
void main(){
 if(detail){
  vec4 vertex=cell,material=rect;
  if(sharedShapes&&!traffic){
   int id=int(cell.x)*2;
   vec4 pose=modelData(id);
   int index=(gl_VertexID+int(modelData(id+1).x))*2;
   vertex=modelData(index);material=modelData(index+1);
   if(pose.w==1.)vertex.xy=vec2(-vertex.y,vertex.x);
   if(pose.w==2.)vertex.xy=-vertex.xy;
   if(pose.w==3.)vertex.xy=vec2(vertex.y,-vertex.x);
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
const fs=moving=>`#version 300 es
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
const bool inMotion=${moving};
uniform sampler2D atlas,shadows;
${window.relief}
uniform highp sampler3D voxels;
uniform highp sampler2D street;
uniform float night;
uniform float wet;
uniform highp sampler3D bounce;
uniform vec2 beacon;
${moving?'const int passView=0;':'uniform int passView;'}
layout(location=0) out vec4 color;
layout(location=1) out vec4 surfaceInfo;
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
 if(!upscale || inMotion)return textureGrad(atlas,coord/size,dx/size,dy/size);
 float footprint=sqrt(max(dot(dx,dx),dot(dy,dy)));
 // Fade into the existing mip chain before a screen pixel covers a whole texel.
 if(footprint<=.4)return vec4(reconstruct(coord),texelFetch(atlas,ivec2(coord),0).a);
 vec4 filtered=textureLod(atlas,coord/size,log2(footprint)-.22);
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
vec3 relight(vec3 paint,vec3 n,vec2 coord,vec2 size,float receiver){
 vec4 m=texture(materials,coord/size);
 bool flatColor=tile.z==1. || coord.y>size.y-1.;
 vec3 albedo=flatColor?paint:paint*m.b*1.992;
 vec3 N=inMotion?n:mappedNormal(n,world,coord,flatColor?vec2(0.):(m.rg-.502)*1.5);
 if(passView==1)return albedo;
 if(passView==2)return N*.5+.5;
 if(passView==5)return paint;
 vec3 q=(world+9.*n+vec3(0,0,3))/vec3(3200,3200,192);
 float ao=.85;
 if(!inMotion){
  float nearShade=texture(voxels,q).r;
  float overhead=textureLod(voxels,q+vec3(0,0,.075),1.).r;
  ao=clamp(1.-.38*nearShade-.58*overhead,.38,1.);
 }
 if(passView==3)return vec3(ao);
 vec3 eye=flight?normalize(center-world):normalize(vec3(angle.xy*angle.w,angle.z));
 vec3 indirect=texture(bounce,q).rgb;
 if(passView==6)return indirect;
 vec3 sun=normalize(toSun);
 vec3 p=lightSpace(vec3(world.xy,receiver));
 float visibility=${moving || window.touchGPU?'texture(sunDepth,p)':`.25*(textureOffset(sunDepth,p,ivec2(-1,0))+textureOffset(sunDepth,p,ivec2(1,0))+
                       textureOffset(sunDepth,p,ivec2(0,-1))+textureOffset(sunDepth,p,ivec2(0,1)))`};
 float glass=smoothstep(.14,.43,paint.b-paint.r)*smoothstep(.26,.64,paint.b);
 float leaf=smoothstep(.015,.12,paint.g-max(paint.r,paint.b));
 float road=step(.96,n.z)*(1.-smoothstep(20.,25.,world.z))*(1.-leaf);
 float metal=max(smoothstep(.45,.85,min(paint.r,paint.b)),smoothstep(.24,.52,paint.r-paint.b))*(1.-road);
 float puddles=wet*road*(inMotion?.81:.81+.12*sin(world.x*.72+sin(world.y*.6))+.07*sin(world.y*2.7));
 albedo*=1.-.21*puddles;
 N=normalize(mix(N,n,.68*puddles));
 if(passView==7)return vec3(metal+road*.6,leaf,glass+road*.6);
 // Reserve the upper half of alpha for wet paving, leaving roofs and vegetation dry.
 surfaceInfo=vec4(N*.5+.5,puddles>0.?.5+.38*puddles:.29*glass+.13*metal);
 float gloss=max(glass,.68*metal);
 vec3 sky=mix(vec3(.57,.63,.73),vec3(.36,.41,.59),evening)+.09*N.z;
 vec3 key=mix(vec3(.54,.45,.32),vec3(1.18,.62,.23),evening);
 vec3 halfWay=normalize(eye+sun);
 float shine=inMotion?0.:pow(max(0.,dot(N,halfWay)),mix(10.,56.,gloss));
 vec3 day=albedo*sky*ao+key*visibility*(albedo*max(0.,dot(N,sun))+shine*(.06+.55*gloss));
 vec3 moon=albedo*(vec3(.16,.225,.39)*ao+vec3(.16,.21,.32)*visibility*max(0.,dot(N,sun)));
 float fresnel=pow(1.-clamp(dot(eye,N),0.,1.),3.);
 vec3 rgb=mix(day,moon,night)+vec3(.38,.68,1.)*gloss*(.07+.42*fresnel);
 rgb+=night*indirect*(.14+.46*albedo)*ao;
 // Only use the warm dusk ramp on vertical glazing. Break up large continuous panes by floor.
 float u=abs(n.x)>abs(n.y)?world.y:world.x;
 vec2 pane=vec2(u/5.,world.z/6.);
 vec2 edge=abs(fract(pane)-.5);
 float mask=(1.-smoothstep(.33,.46,edge.x))*(1.-smoothstep(.25,.38,edge.y));
 float seed=fract(sin(dot(floor(pane),vec2(17.37,35.2)))*413.7);
 float panes=mix(mask*step(.38,seed),.21,smoothstep(.25,.9,length(fwidth(pane))));
 float windowLight=max(m.a,glass*.8)*panes*(1.-smoothstep(.08,.35,abs(n.z)))*step(21.,world.z);
 vec3 emission=mix(vec3(1.,.38,.06),vec3(1.,.81,.37),seed)*windowLight*1.12;
 rgb*=1.-.8*night*windowLight;
 ivec2 cell=ivec2(world.xy/8.);
 vec4 lamp=texelFetch(street,cell,0)*255.;
 if(lamp.w>0.){
  vec3 delta=vec3(vec2(cell)*8.+4.+(lamp.xy-128.)*.5,lamp.z)-world;
  float dist=length(delta),spot=1.-smoothstep(12.,35.,dist);
  float beam=smoothstep(.34,.95,delta.z/max(.01,dist));
  float head=(1.-smoothstep(2.9,4.,length(delta.xy)))*(1.-smoothstep(.8,1.3,abs(delta.z)));
  vec3 warm=vec3(1.,.66,.29);
  emission+=warm*head*1.2;
  rgb+=night*warm*(albedo+.07)*spot*beam*(.13+.81*max(0.,dot(N,normalize(delta))));
  float shineRoad=max(0.,dot(reflect(-normalize(delta),N),eye));
  rgb+=night*warm*puddles*pow(shineRoad,14.)*spot;
 }
 if(passView==4)return emission;
 rgb+=night*emission;
 float distanceToEye=flight?length(center-world):max(0.,125.+dot(center-world,eye));
 float fog=1.-exp(-max(0.,distanceToEye-75.)*(flight?.00166:.00021)*(1.+wet*1.45));
 rgb=mix(rgb,mix(vec3(.67,.78,.86),vec3(.105,.17,.29),night),fog);
 // Integrate the last stretch of the viewing ray up to the visible surface.
 if(!inMotion && night>0. && world.z<20.){
  float scatter=0.;
  const int samples=${window.touchGPU?5:12};
  float stride=min(32.,distanceToEye)/float(samples);
  for(int i=0;i<samples;i++){
   vec3 pos=world+eye*(float(i)+.5)*stride;
   ivec2 index=ivec2(pos.xy/8.);
   vec4 l=texelFetch(street,index,0)*255.;
   float h=l.z-pos.z;
   if(l.w>0. && h>0. && h<15.){
    vec2 off=vec2(index)*8.+4.+(l.xy-128.)*.5-pos.xy;
    scatter+=(1.-smoothstep(.1,1.,length(off)/(2.+h*.75)))*(1.-h/16.);
   }
  }
  rgb+=night*vec3(1.,.76,.42)*scatter*stride*(.006+wet*.012);
 }
 if(night>0. && distance(world.xy,beacon)<300.){
  // Nearest approach of this camera ray to the searchlight above the landmark.
  vec3 axis=normalize(vec3(.48,-.25,1.)),origin=vec3(beacon,80.);
  vec3 side=cross(eye,axis),rel=origin-world;
  float along=clamp(dot(cross(rel,axis),side)/max(.001,dot(side,side)),0.,distanceToEye);
  vec3 hit=eye*along-rel;
  float height=dot(hit,axis);
  float shaft=(1.-smoothstep(.1,1.,length(hit-height*axis)/(3.+.1*max(height,0.))))*step(0.,height)*(1.-smoothstep(0.,130.,height));
  rgb+=night*shaft*vec3(.33,.56,.84);
 }
 return rgb;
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
 surfaceInfo=vec4(0.);
 int dir=int(tile.z);
 float light=dir==4?1.:dir==0?.68:dir==1?.92:dir==2?.87:.74;
 // The camera basis is left-handed. This order faces the viewer even on
 // two-sided panels, independently of the model's triangle winding.
 vec3 normal=normalize(cross(dFdy(world),dFdx(world)));
 vec3 rgb;
 if(traffic){
  rgb=vec3(tile.x,uv);
 }else if(!inMotion && unpainted){
  rgb=vec3(.78,.87,.96)*(.7+.32*dot(normal,normalize(vec3(-.7,.45,1.))));
 }else if(inMotion || style==0){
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
  if(inMotion || evening>=0.)rgb=relight(sampleColor.rgb,normal,coord,size,receiver);
  else if(lighting)rgb=lightSurface(sampleColor.rgb,normal,receiver);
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
 if(flight && evening<0.){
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
const program=link(vs,fs(false)),travelProgram=link(vs,fs(true)),movingProgram=link(vs,movingFS);
gl.useProgram(travelProgram);
for(const [name,unit] of Object.entries({sunDepth:2,materials:5,voxels:6,street:7,bounce:9}))
 gl.uniform1i(gl.getUniformLocation(travelProgram,name),unit);
gl.uniform2f(gl.getUniformLocation(travelProgram,'beacon'),views[1][0],views[1][1]);
gl.useProgram(movingProgram);
gl.uniform1i(gl.getUniformLocation(movingProgram,'sunDepth'),2);
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
gl.enable(gl.CULL_FACE);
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
  data.set([x,y,z,k,shapes.get(shape)-first],id*8);
 }
 gl.bufferData(gl.ARRAY_BUFFER,ids,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,1,gl.UNSIGNED_SHORT,false,0,0);
 gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,2048,rows);
 window.uploadRows(gl,2048,rows,gl.RGBA,gl.FLOAT,data);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 for(const p of [movingProgram,travelProgram,program]){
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
const paintType=sharedShapes?gl.UNSIGNED_SHORT_4_4_4_4:gl.UNSIGNED_BYTE;
function upload(unit,name,w,h,bytes){
 gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texStorage2D(gl.TEXTURE_2D,unit?1:4,unit?gl.R8:sharedShapes?gl.RGBA4:gl.RGBA8,w,h);
 window.uploadRows(gl,w,h,unit?gl.RED:gl.RGBA,unit?gl.UNSIGNED_BYTE:paintType,bytes);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,unit?gl.LINEAR:gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,unit?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
 if(!unit){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3);gl.generateMipmap(gl.TEXTURE_2D)}
 gl.uniform1i(uniform(name),unit);
 return gl.getParameter(gl.TEXTURE_BINDING_2D);
}
const dayPixels=paint(),atlas=upload(0,'atlas',atlasWidth,atlasHeight,dayPixels);
window.materialMap(gl,atlasWidth,atlasHeight,dayPixels,sharedShapes?surface:null);
gl.uniform1i(uniform('materials'),5);
gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,400,400,24,0,gl.RED,gl.UNSIGNED_BYTE,occupancy);
gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAX_LEVEL,1);
for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,axis,gl.CLAMP_TO_EDGE);
gl.generateMipmap(gl.TEXTURE_3D);gl.uniform1i(uniform('voxels'),6);
gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,200,200,12,0,gl.RGBA,gl.UNSIGNED_BYTE,radiance);
gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,axis,gl.CLAMP_TO_EDGE);
gl.uniform1i(uniform('bounce'),9);
gl.uniform2f(uniform('beacon'),views[1][0],views[1][1]);
gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,400,400,0,gl.RGBA,gl.UNSIGNED_BYTE,lights);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.uniform1i(uniform('street'),7);
let comparisonShade,skylineTexture;
function createSun(){
 const size=window.touchGPU?2048:3376,depth=gl.createTexture(),frame=gl.createFramebuffer();
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,depth);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,size,size);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Cannot create the sun shadow map.');
 gl.bindTexture(gl.TEXTURE_2D,null);gl.uniform1i(uniform('sunDepth'),2);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 let last,box;
 return hour=>{
 const corners=[];
 if(flying)corners.push([X-880,Y-880],[X+880,Y+880]);
 else for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [0,160])corners.push(plane(x*innerWidth,y*innerHeight,z));
 const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
 if(last===hour && corners.every(([x,y])=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom))return;
 last=hour;
 box={left:Math.min(...xs)-100,right:Math.max(...xs)+100,top:Math.min(...ys)-100,bottom:Math.max(...ys)+100};
 const t=hour===null?0:hour>19?1-(hour-19)*.43:clamp((hour-12)/5,-1,1);
 const sun=hour===null?[-1,.5,1]:[2.1*t,.37-.9*t*t,1];
 for(const p of [travelProgram,program]){
  gl.useProgram(p);
  gl.uniform1f(gl.getUniformLocation(p,'night'),hour===null?0:clamp((hour-17)/2,0,1));
  gl.uniform3fv(gl.getUniformLocation(p,'toSun'),sun);
  gl.uniform1f(gl.getUniformLocation(p,'evening'),hour===null?-1:t*t);
 }
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
 gl.viewport(0,0,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.disable(gl.CULL_FACE);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.25,6);
 gl.uniform1i(uniform('casting'),1);
 gl.drawElements(gl.TRIANGLES,rectangles.length/8*6,gl.UNSIGNED_INT,0);
 gl.bindVertexArray(detailVAO);gl.uniform1i(uniform('detail'),1);
 // Include offscreen casters up to the maximum projected building height.
 let first=-1,end;
 function flush(){if(first>=0)gl.drawArrays(gl.TRIANGLES,first,end-first);first=-1}
 for(const {x,y,radius,first:start,n} of instances){
  const r=radius+4,dx=160*sun[0],dy=160*sun[1];
  if(x+r<box.left+Math.min(dx,0)||x-r>box.right+Math.max(dx,0)||
     y+r<box.top+Math.min(dy,0)||y-r>box.bottom+Math.max(dy,0)){flush();continue}
  if(first<0)first=start;
  end=start+n;
 }
 flush();
 gl.bindVertexArray(null);gl.uniform1i(uniform('detail'),0);gl.uniform1i(uniform('casting'),0);
 gl.enable(gl.CULL_FACE);gl.disable(gl.POLYGON_OFFSET_FILL);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.bindTexture(gl.TEXTURE_2D,depth);
 gl.activeTexture(gl.TEXTURE0);
 };
}
const bakeSun=createSun();

// Half-resolution light bleed. Reuse the same mip chain while orbiting.
const glowProgram=link(`#version 300 es
out vec2 st;
void main(){st=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(st*2.-1.,0.,1.);}`,
`#version 300 es
precision highp float;
uniform sampler2D image;
uniform float strength;
in vec2 st;
out vec4 color;
void main(){
 vec3 a=textureLod(image,st,1.6).rgb,b=textureLod(image,st,3.3).rgb;
 vec3 halo=a*smoothstep(.32,.8,a.r)*.23+b*smoothstep(.16,.55,b.r)*.41;
 color=vec4(halo*strength,0.);
}`);
const glowTexture=gl.createTexture(),glowFrame=gl.createFramebuffer();
let glowW,glowH;
function bloom(strength){
 const divisor=window.touchGPU?4:2;
 const w=Math.ceil(city.width/divisor),h=Math.ceil(city.height/divisor);
 gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,glowTexture);
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,glowFrame);
 if(w!==glowW || h!==glowH){
  glowW=w;glowH=h;
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,4);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,glowTexture,0);
 }
 gl.blitFramebuffer(0,0,city.width,city.height,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.LINEAR);
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);gl.generateMipmap(gl.TEXTURE_2D);
 gl.useProgram(glowProgram);
 gl.uniform1i(gl.getUniformLocation(glowProgram,'image'),8);
 gl.uniform1f(gl.getUniformLocation(glowProgram,'strength'),strength);
 gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE_MINUS_DST_COLOR,gl.ONE);
 gl.drawArrays(gl.TRIANGLES,0,3);
 gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
 gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);
}
