// Trace in camera space against the same depth buffer used to hide the fleet.
const mirrors=link(`#version 300 es
out vec2 st;
void main(){st=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(st*2.-1.,0.,1.);}`,
`#version 300 es
precision highp float;
uniform highp sampler2D image,normals,depthMap;
uniform vec2 scale;
uniform vec4 basis;
uniform bool flight,debugHits;
in vec2 st;
out vec4 color;
float depth(vec2 uv){
 float z=texture(depthMap,uv).r;
 return flight?.5/max(1e-6,1.-z):(z-.5)*10000.;
}
void main(){
 vec4 base=texture(image,st),m=texture(normals,st);
 color=debugHits?vec4(0.,0.,0.,1.):base;
 if(m.a<.08 || base.a==0.)return;
 float d=depth(st);
 vec2 xy=(2.*st-1.)/scale;
 vec3 pos=vec3(xy*(flight?d:1.),d);
 vec3 n=normalize(2.*m.rgb-1.);
 float forward=dot(n.xy,basis.xy);
 vec3 viewNormal=normalize(vec3(dot(n.xy,vec2(basis.y,-basis.x)),n.z*basis.w-forward*basis.z,-forward*basis.w-n.z*basis.z));
 vec3 dir=reflect(flight?normalize(pos):vec3(0.,0.,1.),viewNormal);
 float previous=0.,last=0.;
 for(int i=1;i<=22;i++){
  float t=float(i)*(.74+.17*float(i));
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
   vec3 hit=texture(image,uv).rgb;
   float weight=m.a*smoothstep(0.,.08,min(edge.x,edge.y))*(1.-smoothstep(56.,100.,t));
   color.rgb=debugHits?hit:mix(base.rgb,hit,weight);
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
function reflectScene(a,b,t,zoom,w,h){
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.useProgram(mirrors);
 const loc=name=>gl.getUniformLocation(mirrors,name);
 for(const [i,name] of ['image','normals','depthMap'].entries())gl.uniform1i(loc(name),10+i);
 gl.uniform1i(loc('flight'),flying);gl.uniform1i(loc('debugHits'),lightingPass===8);
 gl.uniform4f(loc('basis'),a,b,t,Math.cos(tilt));gl.uniform2f(loc('scale'),zoom*2/w,zoom*2/h);
 gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
}
