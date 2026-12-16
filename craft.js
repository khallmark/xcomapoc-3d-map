// SMALVEH / BIGVEH and the vehicle equipment wireframes constrain the plan
// views. Use the SAUCER broadsides and Ufopaedia plates for depth and finish.
// Local axes: starboard, nose, up. Upload once; only the poses change.
function makeFleet(){
 const shader=link(`#version 300 es
 ${sunlight}
 ${projection}
 layout(location=0) in vec4 vertex;
 layout(location=1) in vec3 normal;
 uniform mat3 pose;
 uniform vec3 origin;
 out vec3 p,n,eye;
 flat out int material;
 void main(){
  p=vertex.xyz;material=int(vertex.w);
  n=pose*normal;
  vec3 world=origin+pose*p*vec3(1.,1.,sqrt(1.5));
  eye=(center-world)*vec3(1.,1.,sqrt(2./3.));
  gl_Position=project(world);
 }`,`#version 300 es
 precision highp float;
 precision highp int;
 in vec3 p,n,eye;
 flat in int material;
 layout(location=0) out vec4 color;
 layout(location=1) out vec4 surfaceInfo;
 uniform float moonlight;
 uniform bool dusk,studio;
 uniform float time;
 float grain(vec3 v){
  v=fract(floor(v)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
 }
 float noise2(vec2 p){
  vec2 t=smoothstep(vec2(0.),vec2(1.),fract(p));
  vec3 q=vec3(floor(p),0.);
  return mix(mix(grain(q),grain(q+vec3(1,0,0)),t.x),
             mix(grain(q+vec3(0,1,0)),grain(q+vec3(1,1,0)),t.x),t.y);
 }
 void main(){
  vec3 N=normalize(n),V=normalize(eye);
  if(dot(N,V)<0.)N=-N;
  surfaceInfo=vec4(N*.5+.5,material==8?.32:material==1?.17:0.);
  vec3 L=normalize(vec3(-1.,.5,1.2));
  vec3 paint=vec3(.9,.014,.023),spec=vec3(1.,.67,.63);
  if(material==0){
   float row=atan(p.z,p.x)*4.45634;
   vec2 panel=vec2(row,p.y*.57+.5*mod(floor(row),2.));
   vec2 border=abs(fract(panel)-.5);
   float edge=max(border.x,border.y);
   paint*=.84+.14*grain(vec3(panel,0.));
   paint*=1.-.2*smoothstep(.45,.5,edge)+.07*smoothstep(.405,.44,edge);
  }else if(material==1){
   paint=vec3(.87,.9,.94);spec=vec3(1.);
  }else if(material==2){
   paint=vec3(.09,.092,.116);spec=vec3(.26);
  }else if(material==3){
   color=vec4(vec3(.35,.77,1.)*(.92+.08*sin(time*29.)),1.);return;
  }else if(material==4){
   // Break up the lower carapace independently of the sculpted upper ribs.
   float a=atan(p.y,p.x),z=p.z;
   vec2 q=p.xy+vec2(.73,-.59)*z;
   float fleck=grain(p*13.),mottle=noise2(q*.83),coarse=noise2(q*.3);
   paint=vec3(.85,.53,.065)*(.34+.45*fleck+.43*mottle+.36*coarse);
   spec=vec3(1.,.88,.67)*(.18+fleck*fleck*1.48);
   N=normalize(N+.19*vec3(fleck-.5,grain(p*6.)-.5,mottle-.5));
   if(z<1.8){
    float warp=(mottle-.5)*1.7+.45*noise2(q*2.9);
    float fork=abs(sin(3.*a+.1*warp+.065*z+.38*coarse));
    float seam=abs(z+4.6+3.5*sin(6.*a+.28)+sin(15.*a)+1.2*warp);
    float d=min(seam,15.*fork+.25*abs(z+5.)-1.1);
    if(d<.58)paint=mix(vec3(.46,.008,.08),vec3(1.,.54,.22),smoothstep(.05,.58,d));
    if(d<.16&&d>-.05)paint*=.21;
   }
  }else if(material==5){paint=vec3(.55,.016,.077);spec=vec3(1.,.68,.69);}
  else if(material==6){paint=vec3(.38,.39,.43);spec=vec3(.78,.81,.91);}
  else if(material==7){paint=vec3(1.,.73,.065);spec=vec3(1.,.91,.48);}
  else if(material==8){paint=vec3(.024,.035,.085);spec=vec3(.44,.59,.88);}
  else if(material==9){color=vec4(.32,.93,.21,1.);return;}
  else if(material==10){paint=vec3(.095,.005,.024);spec=vec3(.41,.21,.26);}
  else if(material==12){
   vec2 panel=fract(vec2(abs(p.x)*.72,p.y*.63));
   float edge=max(abs(panel.x-.5),abs(panel.y-.5));
   paint*=mix(.54,.9,smoothstep(2.4,6.,abs(p.x)))*(1.-.12*smoothstep(.46,.5,edge));
  }
  float shine=max(0.,dot(N,normalize(L+V)));
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
  vec3 rgb=paint*(.41+.15*N.z+.57*max(0.,dot(N,L)));
  if(studio){
   vec3 fill=normalize(vec3(.45,-.72,-1.));
   rgb+=paint*.57*max(0.,dot(N,fill))+.44*spec*pow(max(0.,dot(N,normalize(fill+V))),54.);
  }
  float sky=reflect(-V,N).z;
  float strip=.19*exp(-180.*(sky-.48)*(sky-.48));
  if(material==1||material==6||material==8)rgb*=.65+.48*smoothstep(-.15,.05,sky)+.32*abs(sky);
  rgb+=spec*(.14*pow(shine,16.)+.88*pow(shine,115.)+strip)+vec3(.23,.27,.33)*rim;
  if(dusk)rgb*=vec3(1.,.81,.79);
  rgb=mix(rgb,rgb*vec3(.64,.77,.94)+vec3(.06,.13,.24)*rim,moonlight);
  vec3 mist=mix(dusk?vec3(.99,.66,.49):vec3(.77,.89,.96),vec3(.105,.17,.29),moonlight);
  color=vec4(mix(rgb,mist,smoothstep(230.,820.,length(eye))),1.);
 }`);
 const hull=0,silver=1,dark=2,jet=3,shell=4,lip=5,steel=6,gold=7,glass=8,lime=9,crease=10,enamel=11,foil=12;
 const vertices=[],indices=[];
 let start=0,base=0;
 function finish(){
  const first=start,offset=base;start=vertices.length/7;base=indices.length;
  return [first,start-first,offset,base-offset];
 }
 // On slow devices sample every few meridians from the same mesh. Keep
 // the hard edges and the asymmetric fittings, even at low resolution.
 function quad(a,b,c,d,m,stride=1){
  if(stride){
   const i=vertices.length/7,j=i+6*(stride-1);
   indices.push(i,j+1,j+2,i,j+2,i+5);
  }
  // The city's Y axis points down the map. Mirror starboard once here.
  for(const v of [a,b,c,a,c,d])vertices.push(-v[0],v[1],v[2],m,-v[3],v[4],v[5]);
 }
 const tau=2*Math.PI;
 function normal(a,b,c,d){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=d[0]-c[0],v=d[1]-c[1],w=d[2]-c[2];
  const i=y*w-z*v,j=z*u-x*w,k=x*v-y*u,r=Math.hypot(i,j,k)||1;
  return [i/r,j/r,k/r];
 }
 function face(a,b,c,d,m){
  const n=normal(a,b,a,d);
  quad([...a,...n],[...b,...n],[...c,...n],[...d,...n],m);
 }
 // A station gives axial position, width radius, finish, optional height
 // radius and centre lift. Blend the normals only within one finish.
 function lathe(profile,x=0,z=0,count=32){
  const circle=Array.from({length:count},(_,i)=>[Math.cos(i*tau/count),Math.sin(i*tau/count)]);
  for(let i=1;i<profile.length;i++){
   const m=profile[i-1][2]??hull;
   function ring(index){
    const [h,r,,b=r,lift=0]=profile[index];
    const [y0,r0,,b0=r0,l0=0]=index>0&&(profile[index-1][2]??hull)===m?profile[index-1]:profile[i-1];
    const [y1,r1,,b1=r1,l1=0]=index+1<profile.length&&(profile[index][2]??hull)===m?profile[index+1]:profile[i];
    return circle.map(([u,v])=>{
     const n=normal([0,0,0],[(r1-r0)*u,y1-y0,(b1-b0)*v+l1-l0],[0,0,0],[-(r||1)*v,0,(b||1)*u]);
     return [x+r*u,h,z+b*v+lift,...n];
    });
   }
   const a=ring(i-1),b=ring(i);
   const step=count>=24?4:2;
   for(let j=0;j<count;j++){
    const k=(j+1)%count;
    quad(a[j],a[k],b[k],b[j],m,count>6&&j%step===0?step:0);
   }
  }
 }
 function block(x,y,z,w,l,h,m){
  const ring=k=>[[x-w/2,y-l/2,z+k],[x+w/2,y-l/2,z+k],[x+w/2,y+l/2,z+k],[x-w/2,y+l/2,z+k]];
  const a=ring(-h/2),b=ring(h/2);
  face(...a,m);face(...b,m);
  for(let i=0;i<4;i++){const j=(i+1)%4;face(a[i],a[j],b[j],b[i],m)}
 }
 // Solid tapered wings, including the metal leading edge visible from below.
 function wing(x,z,front,back,X,Z,tip,tail,trim=silver){
  const a=Math.atan2(Z-z,X-x),u=Math.cos(a),v=Math.sin(a);
  const ring=(x,z,f,b,t)=>[[x,f,z],[x-v*t,f-.5,z+u*t],[x-v*t,b,z+u*t],
                          [x+v*t,b,z-u*t],[x+v*t,f-.5,z-u*t]];
  const root=ring(x,z,front,back,.56),end=ring(X,Z,tip,tail,.17);
  for(let i=0;i<5;i++){
   const j=(i+1)%5;
   face(root[i],end[i],end[j],root[j],i===0||i===4?trim:foil);
  }
  face(end[1],end[2],end[3],end[4],trim);
  face(end[0],end[1],end[4],end[4],trim);
 }
 // F01, F04 and F05: recessed fan, alternating metal vanes and a spinner.
 function turbine(x,y,z,r,blades){
  lathe([[-.13,0,jet],[-.12,.75,dark],[-.4,.81,silver],[-.43,.92,steel],[-.3,1,dark],[.4,1]]
        .map(([h,w,m])=>[y+r*h,w*r,m]),x,z,blades*2);
  const at=(a,d,h)=>[x+r*d*Math.cos(a),y+h*r,z+r*d*Math.sin(a)];
  for(let i=0;i<blades;i++){
   const a=i*tau/blades;
   face(at(a,.25,-.26),at(a+.26,.77,-.33),at(a+.26+4/blades,.77,-.17),at(a+5/blades,.25,-.16),steel);
  }
  lathe([[y-.65*r,0,silver],[y-.37*r,.25*r,dark],[y,.31*r]],x,z,16);
 }
 function grille(x,y,z,r){
  lathe([[y-.5,r,enamel],[y,r,silver],[y+.04,r*.86,dark],[y+.02,0]],x,z,24);
  for(let i=-3;i<=3;i++)block(x,y+.06,z+i*.22*r,2*r*Math.sqrt(.72-(i*.22)**2),.08,.09*r,enamel);
 }
 // The different equipment bays are visible from below, not mirrored
 // copies. Slot positions are schematic; the fairing depth is inferred.
 function janitor(x,y,z){
  block(x,y-.6,z+.21,2.55,3.1,.84,steel);
  block(x,y-.62,z-.21,2.37,3,.19,dark);
  for(const dx of [-.78,0,.78]){
   lathe([[y-1.4,.34,dark],[y+.8,.34,steel],[y+1.36,.37,silver],[y+1.4,.32,dark],[y+1.4,0]],x+dx,z,12);
   for(let i=0;i<6;i++){
    const a=i*tau/6;
    lathe([[y+1.4,.074,steel],[y+1.44,.074,dark],[y+1.45,0]],x+dx+.208*Math.cos(a),z+.208*Math.sin(a),6);
   }
  }
 }
 // 03UFO-F: each fold changes width along the shoulder. Both the groove
 // and its raised lips are part of the surface, even at grazing angles.
 const sections=[[-13.8,.01],[-13.4,6],[-12,12],[-10,15.6],[-7,17.9],[-4,18.6],[-1,18.3],
   [.8,17.7],[1.6,16.8],[2.05,15.5],[2.5,14.8],[3.5,13.9],[5,12.6],[7.5,10.5],
   [10,8.1],[11.6,6.3],[12.25,5.5],[12.65,5.2],[13,5.5],[13.65,5.15],[14.6,3.9],[15.2,2],[15.3,.01]];
 const folds=sections.map(([z,r])=>Array.from({length:144},(_,j)=>{
  const k=j%12-6,t=clamp((z-2.05)/10.2,0,1),w=Math.sqrt(4*t*(1-t));
  const fraction=Math.abs(k)/6,offset=fraction<.67&&z>=2.05&&z<=12.25?fraction*(.09+.86*w):fraction;
  const a=(j-k+Math.sign(k)*offset*6)*tau/144;
  const ripple=.24*Math.sin(7*a+.8*z)+.11*Math.cos(19*a-.6*z);
  const lobe=.094*Math.cos(3*a+.37)*clamp((4-z)*.24,0,1);
  const relief=[-1.2,.24,.77,.28,-.09,.16,.2][Math.abs(k)];
  const radius=r*(1+lobe)+(w*relief+ripple)*Math.min(1,r/5);
  return [radius*Math.cos(a),radius*Math.sin(a),z+Math.min(1,r/5)*(.27*Math.sin(3*a)+ripple*.47)];
 }));
 const skin=folds.map((row,i)=>row.map((p,j)=>[...p,...normal(row[(j+143)%144],row[(j+1)%144],
     (folds[i-1]||row)[j],(folds[i+1]||row)[j])]));
 for(let i=1;i<skin.length;i++)for(let j=0;j<144;j++){
  const k=(j+1)%144,gap=Math.abs(j%12-5.5);
  const gill=i>9&&i<=16&&gap<3;
  const m=i===18?crease:i===19?lip:gill?(gap<1?crease:lip):shell;
  // Don't merge the red lips and dark centre into a single triangle.
  const stride=gill?1:j%3===0?3:0;
  quad(skin[i-1][j],skin[i-1][k],skin[i][k],skin[i][j],m,stride);
 }
 for(const k of [-1,1])lathe([[-1,0,lime],[0,1.04,dark],[1,1.2,steel],[4,1.15,dark],[6,.74,lime],
    [6.3,.7,dark],[10,.55,steel],[10.1,0]],1.46*k,-13,12);
 lathe([[-10,0,steel],[-8,1.4,lime],[-6,1,dark],[-5,0]],0,-12.76,16);
 const scout=finish();
 // 503 / 22STARFR. Broad lower delta, thin upper foils and splayed tail.
 lathe([[-14.6,1.45,silver],[-14.3,1.68,dark],[-13.8,1.72],[-11,2.1],[-7,2.55],
        [-1,3.18],[4,3.34],[7.8,2.94],[8.2,2.82,silver],[16.6,.06],[16.7,0]]);
 turbine(0,-14.1,0,1.47,18);
 lathe([[-11,0],[-7,1.75,hull,1.6,.95],[-2,2.03],[3.8,1.96,silver],[6.5,1.36,steel],
        [6.8,1.21,silver],[7,1,dark],[6.4,.8,steel],[6.37,0]],0,-2.85,24);
 for(const k of [-1,1]){
  wing(k*1.6,-1.05,6.4,-7.9,k*8.25,-2.95,-3.3,-10.2);
  wing(k*2,.13,4.7,1.55,k*9.2,1,-5.35,-6.7);
  wing(k*.8,1.25,-5.5,-12.4,k*6.25,6.4,-11.8,-14.5,enamel);
  block(k*4.81,-3,-2.53,1.2,3.7,.93,lip);
 }
 lathe([[-6,0,dark],[-5.7,.66,silver],[-4,.76,steel],[-3.8,.76,silver],[-1.35,.64,dark],
        [-1,.42,silver],[-.75,.13,steel],[1.9,.11,dark],[2.8,.14],[2.8,0]],-4.81,-2.99,16);
 for(const k of [-1,1])block(-4.81+k*.36,-.48,-3,.08,1.96,.11,dark);
 janitor(4.81,-3.1,-3.2);
 const valk=finish();
 // 559 / 17HAWK. VHAWK shows the forward sweep and wider rear collar.
 lathe([[-13.8,2.7,steel],[-13.56,4.5,silver],[-13.3,4.8],[-12.8,5.35],[-11,5.78],
        [-6.7,5.78,enamel],[-6.48,5.93,lip],[-6.4,4.27],[-1.8,4.1],[-1.6,4.12,enamel],
        [-1.4,4.27,lip],[-1.16,3.79],[1,3.67],[5,3.13],[8.7,2.32],[11.1,1.47,silver],[14.8,0]]);
 turbine(0,-13,0,3.49,24);
 lathe([[-14.8,0,enamel],[-13,1.06],[-10,1.39],[-5,1.42],[-3.6,1.29]],0,5.35,24);
 grille(0,-3.54,5.35,1.31);
 wing(0,5,-9.1,-13.5,0,7.84,-12.4,-14.5,enamel);
 lathe([[1,.4,steel],[2,.91,steel],[5,.89,silver],[6,.74,dark],[7,.53,steel],[7.26,.34,dark],
        [10.5,.22,steel],[10.6,0]],0,-3.23,16);
 for(const k of [-1,1]){
  wing(k*2,-.02,1.9,-4.7,k*10.24,-.21,5.33,2.24);
  wing(k*3.3,-1.15,-6.9,-11.6,k*9.6,-3.35,-11.42,-13.62,enamel);
  // The six gold tips are already on the 17HAWK hull plate.
  for(const x of [5.6,7.56,9.48]){
   const y=(x-5.6)*.58+.35;
   block(x*k,y,-.48,.42,2.68,.6,dark);
   lathe([[-2.4,0,steel],[-2.14,.57,silver],[-1.9,.61,dark],[-1,.58,steel],[-.73,.61,dark],
          [1.38,.48,silver],[1.56,.44,gold],[2.82,0]].map(([d,r,m])=>[d+y,r,m]),x*k,-.86,12);
  }
  block(k*4.65,-6,-2.8,1.37,4,1.45,lip);
 }
 janitor(4.75,-5.25,-3.6);
 block(-4.75,-5.2,-3.6,2.78,3.3,.48,steel);
 for(const x of [-5.8,-4.03])for(const z of [-3.44,-4.13]){
  lathe([[-7,0,dark],[-6.9,.38,steel],[-3.1,.38,dark],[-3,.33,silver],[-2.91,.27,dark],[-2.91,0]],x,z,10);
 }
 const hawk=finish();
 // 447 / 12BIKE2. The rider sits to port of the shorter equipment pod.
 lathe([[-4.75,.78,enamel],[-4.53,1.08,enamel],[-4.12,1.28,enamel],[-3.5,1.34,enamel],
        [-2.44,1.31,enamel],[-1.62,1.08,enamel,.76,-.25],[-.38,.96,enamel,.52,-.41],
        [1,1.06,enamel,.92,-.26],[1.62,1.27,enamel],[2.46,1.42,enamel],[3.2,1.42,enamel,1.32],
        [3.88,1.31,enamel,1.08],[4.5,1.03,enamel,.82],[4.91,.68,enamel,.53],[5.1,.31,enamel,.25],[5.14,0]],-.94);
 turbine(-.94,-4.55,0,.84,14);
 lathe([[-2,.74,dark],[-1,.98,dark,.39,-.09],[.49,.83,dark,.27,-.09],[1.5,.58]],-.94,.22,20);
 lathe([[.76,0,glass],[.93,.83,glass,.39,.31],[1.25,1.12,glass,.63,.37],[1.7,1.25,glass,.8,.39],
        [2.1,1.3,glass,.92,.35],[2.51,1.29,glass,.96,.29],[3,1.24,glass,.91,.17],
        [3.6,1.13,glass,.74,0],[4.17,.86,glass,.63,-.21],[4.47,.52,glass,.5,-.3],[4.57,0]],-.94,.82);
 lathe([[-3.5,0,enamel],[-3.24,.65,enamel],[-2.6,1.06,enamel],[-2.1,1.23,enamel],[-1.43,1.32,enamel],
        [-.55,1.31,enamel,.99],[.07,1.28,enamel,.91],[.95,1.16,enamel,.96],[1.47,1.04,enamel,.93],
        [2,.79,enamel,.7],[2.3,.51,enamel,.43],[2.46,0]],1.45,-.13);
 block(.28,-.69,-.32,1,3.7,.9,lip);
 lathe([[-2.22,.65,glass],[-1,.94,glass,.52],[-.44,.96,glass,.45],[.14,.88,glass,.3],[.74,.61,glass,.21],[1.13,0]],1.45,.63,24);
 for(const x of [-.94,1.45]){
  const y=x<0?-1.64:-1.35;
  lathe([[y-2.21,0,enamel],[y-1.16,.77,enamel],[y,.8,dark],[y+.08,.7,dark],[y+.08,0]],x,.86,24);
  for(let i=-3;i<=3;i++)block(x,y+.1,.86+.17*i,2*Math.sqrt(.45-(.17*i)**2),.1,.09,dark);
 }
 lathe([[-.8,0,steel],[-.4,.45,silver],[1.98,.38,dark],[2.88,.23,silver],[3.44,.21,dark],[3.53,0]],1.45,-.68,16);
 const bike=finish();
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW);
 for(let i=0;i<2;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4-i,gl.FLOAT,false,28,i*16);
 }
 gl.bindVertexArray(null);
 function place([first,count,offset,compact],[x,y,z,a],roll,pitch){
  const u=Math.cos(a),v=Math.sin(a),c=Math.cos(roll),s=Math.sin(roll),b=Math.cos(pitch),t=Math.sin(pitch);
  gl.uniform3f(uniform('origin'),x,y,z);
  gl.uniformMatrix3fv(uniform('pose'),false,[u*c-v*s*t,v*c+u*s*t,-s*b,-v*b,u*b,t,u*s+v*c*t,v*s-u*c*t,c*b]);
  if(hangar.hidden&&!paused&&quality<.8)gl.drawElements(gl.TRIANGLES,compact,gl.UNSIGNED_INT,offset*4);
  else gl.drawArrays(gl.TRIANGLES,first,count);
 }
 return {shader,vao,place,scout,valk,hawk,bike};
}
