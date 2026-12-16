// Trace in camera space against the same depth buffer used to hide the fleet.
const mirrors=link(`#version 300 es
out vec2 st;
void main(){st=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(st*2.-1.,0.,1.);}`,
`#version 300 es
precision highp float;
uniform highp sampler2D image,normals,depthMap;
uniform vec2 scale;
uniform vec4 basis;
uniform vec3 camera,impact;
uniform float flash,waterTime;
uniform bool flight,debugHits;
in vec2 st;
out vec4 color;
float depth(vec2 uv){
 float z=texture(depthMap,uv).r;
 return flight?.5/max(1e-6,1.-z):(z-.5)*10000.;
}
// Invert project() for both the overview and perspective camera. The city
// compresses vertical distances before (flight) or during (overview) rotation.
vec3 worldPoint(vec2 uv,float d){
 vec2 xy=(2.*uv-1.)/scale*(flight?d:1.);
 float c=basis.w*(flight?1.:sqrt(2./3.)),t=basis.z;
 vec2 plane=vec2(-t*xy.y-c*d,c*xy.y-t*d)/(t*t+c*c);
 return camera+vec3(vec2(basis.y,-basis.x)*xy.x+basis.xy*plane.x,plane.y*(flight?sqrt(1.5):1.));
}
vec4 illuminate(vec4 base,vec4 m,vec3 world){
 if(flash<=0.)return base;
 vec3 tint=vec3(.64,.79,1.);
 if(base.a==0.)return flight?vec4(tint*flash*.52,flash*.68):base;
 vec3 delta=impact+vec3(0.,0.,7.)-world;
 float falloff=1./(1.+dot(delta,delta)*.0014);
 vec3 normal=m.rgb*2.-1.;
 float local=falloff*(.32+1.7*max(0.,dot(normal,normalize(delta))));
 float sky=.24+.39*max(normal.z,0.);
 vec3 light=(sky+local)*(.07+1.36*base.rgb+.23*m.a);
 base.rgb+=(1.-base.rgb)*min(vec3(.97),light*tint*flash);
 return base;
}
// Each patch of asphalt has its own drop clock. The crest deflects the
// reflection ray as well as catching the light from the sky.
void water(vec3 p,bool road,inout vec3 n,inout vec3 rgb){
 float pixels=scale.x*float(textureSize(image,0).x)*.5;
 if(flight)pixels/=max(1.,length(camera-p));
 if(pixels<.85)return;
 float glint=0.;
 if(road){
  vec2 cell=floor(p.xy/13.);
  float clock=waterTime*1.22+fract(dot(cell,vec2(.438,.769)));
  vec3 hash=fract(vec3(cell,floor(clock))*.1031);
  hash+=dot(hash,hash.yzx+33.33);
  vec2 center=.31+.38*fract((hash.xx+hash.yz)*hash.zy);
  vec2 r=p.xy-13.*(cell+center);
  float age=fract(clock),radius=length(r),wave=radius-age*4.;
  float envelope=(1.-age)*smoothstep(0.,.08,age);
  float ridge=(1.-smoothstep(.08,.36,abs(wave)))*envelope;
  glint=ridge+.5*(1.-smoothstep(.06,.27,abs(wave+.78)))*envelope;
  n.xy+=r/max(.1,radius)*.19*ridge;
 }else if(abs(n.z)<.24 && p.z>3. && p.z<170.){
  float u=abs(n.x)>abs(n.y)?p.y:p.x;
  float lane=floor(u/6.),seed=fract(lane*.61803);
  float flow=fract(p.z/21.+waterTime*(.6+.5*seed)+seed*13.);
  float track=mod(u,6.)-1.-seed*4.+.19*sin(p.z*.45+seed*8.);
  glint=(1.-smoothstep(.05,.28,abs(track)))*(1.-smoothstep(.01,.54,flow));
  n.z-=.06*glint;
 }
 rgb+=vec3(.42,.73,1.)*glint*(road?.29:.14)*smoothstep(.85,2.,pixels)*(1.+flash);
}
void main(){
 vec4 base=texture(image,st),m=texture(normals,st);
 bool road=m.a>.5;
 if(road)m.a-=.5;
 float d=depth(st);
 vec3 world=worldPoint(st,d);
 color=debugHits?vec4(0.,0.,0.,1.):illuminate(base,m,world);
 if(base.a==0.)return;
 vec3 n=normalize(2.*m.rgb-1.);
 if(waterTime>=0. && !debugHits)water(world,road,n,color.rgb);
 if(m.a<.08)return;
 vec2 xy=(2.*st-1.)/scale;
 vec3 pos=vec3(xy*(flight?d:1.),d);
 float forward=dot(n.xy,basis.xy);
 vec3 viewNormal=normalize(vec3(dot(n.xy,vec2(basis.y,-basis.x)),n.z*basis.w-forward*basis.z,-forward*basis.w-n.z*basis.z));
 vec3 dir=reflect(flight?normalize(pos):vec3(0.,0.,1.),viewNormal);
 float previous=0.,last=0.;
 const int steps=${window.touchGPU?11:22};
 for(int i=1;i<=steps;i++){
  float stepIndex=float(i)*22./float(steps);
  float t=stepIndex*(.74+.17*stepIndex);
  vec3 p=pos+t*dir;
  if(flight && p.z<.5)break;
  vec2 uv=.5+.5*scale*p.xy/(flight?p.z:1.);
  vec2 edge=min(uv,1.-uv);
  if(min(edge.x,edge.y)<=0.)break;
  float diff=p.z-depth(uv);
  if(diff>=0. && previous<0.){
   float lo=last,hi=t;
   for(int j=0;j<4;j++){
    float mid=(hi+lo)*.5;
    vec3 test=pos+dir*mid;
    vec2 probe=.5+.5*scale*test.xy/(flight?test.z:1.);
    if(test.z>=depth(probe)){hi=mid;uv=probe;}else lo=mid;
   }
   if(pos.z+dir.z*hi-depth(uv)>3.)break;
   vec3 hit=illuminate(texture(image,uv),texture(normals,uv),worldPoint(uv,depth(uv))).rgb;
   float weight=m.a*smoothstep(0.,.08,min(edge.x,edge.y))*(1.-smoothstep(56.,100.,t));
   color.rgb=debugHits?hit:mix(color.rgb,hit,weight);
   break;
  }
  previous=diff;last=t;
 }
}`);
const sceneFrame=gl.createFramebuffer(),targets=[gl.createTexture(),gl.createTexture(),gl.createTexture()];
let targetW,targetH;
function beginReflections(w,h){
 gl.bindFramebuffer(gl.FRAMEBUFFER,sceneFrame);
 if(w===targetW && h===targetH)return;
 for(const [i,texture] of targets.entries()){
  const depth=i===2;
  gl.activeTexture(gl.TEXTURE10+i);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h,0,depth?gl.DEPTH_COMPONENT:gl.RGBA,depth?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
  for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,i?gl.NEAREST:gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,texture,0);
 }
 gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Reflection buffer unavailable');
 gl.activeTexture(gl.TEXTURE0);targetW=w;targetH=h;
}
function reflectScene(){
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.useProgram(mirrors);
 const loc=name=>gl.getUniformLocation(mirrors,name);
 for(const [i,name] of ['image','normals','depthMap'].entries())gl.uniform1i(loc(name),10+i);
 gl.uniform1i(loc('flight'),flying);gl.uniform1i(loc('debugHits'),lightingPass===8);
 gl.uniform3f(loc('camera'),X,Y,Z);
 gl.uniform3fv(loc('impact'),impact??[0,0,-10000]);
 gl.uniform1f(loc('flash'),flash);gl.uniform1f(loc('waterTime'),waterTime);
 const zoom=flying?flightZoom:s;
 gl.uniform4f(loc('basis'),Math.cos(angle),Math.sin(angle),Math.sin(tilt),Math.cos(tilt));
 gl.uniform2f(loc('scale'),zoom*2/innerWidth,zoom*2/innerHeight);
 gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,3);
 if(flying && flash && impact && !lightingPass){
  const distance=Math.hypot(impact[0]-X,impact[1]-Y);
  if(distance<385){
   drawBolt??=flightBolt();drawBolt(flash*clamp((385-distance)/60,0,1));
  }
 }
 gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
 if(sunHour>17 && !lightingPass)bloom(Math.min(1,(sunHour-17)/2)*(1.-flash*.72));
}
