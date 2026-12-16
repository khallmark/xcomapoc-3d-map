// Moving vehicles share the city depth buffer, not the static shadow pass.
const cockpit=$('cockpit'),keys=new Set();
let previousView,following,carrier=false,paused,clock,lastFrame,animation,drag;
let battle,rider;
let fleet,quality=1,frameTime=0,frames=0;
const patrolVAO=gl.createVertexArray(),patrolBuffer=gl.createBuffer();
gl.bindVertexArray(patrolVAO);gl.bindBuffer(gl.ARRAY_BUFFER,patrolBuffer);
for(let i=0;i<2;i++){
 gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
}
gl.bindVertexArray(null);

function ride(){
 X=rider.x;Y=rider.y;Z=rider.z;
 if(!following)return;
 // Track the contact with the camera, independently of the hull's turn.
 const target=rider.target;
 angle=target?battle.heading(rider,target):rider.angle;
 tilt=.105+(target?Math.atan2((Z-target.z)*Math.sqrt(2/3),Math.hypot(X-target.x,Y-target.y)):0);
 tilt=clamp(tilt,-1.2,1.4);
}
function flightFrame(now){
 if(!hangar.hidden){drawHangar();return}
 const elapsed=now-lastFrame,dt=clamp(elapsed/1000,0,.5);lastFrame=now;
 // Let fast GPUs keep the skyline. Only adjust after several consecutive
 // frames, with headroom before increasing resolution again.
 if(!paused&&elapsed>0&&elapsed<1000){
  frameTime+=elapsed;
  if(++frames===8||frames>=3&&frameTime>350){
   const ms=frameTime/frames;
   if(ms>38)quality=Math.max(.5,quality*(ms>120?.5:ms>70?.7:.88));
   else if(ms<24)quality=Math.min(1,quality+.08);
   frames=frameTime=0;
  }
 }
 const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
 const controls=following?null:{v:rider,angle,forward:axis('w','s'),turn:axis('d','a'),up:axis('e','q')};
 battle.advance(dt,controls,paused);
 if(controls)angle=controls.angle;
 clock=battle.ticks/144;
 ride();
 draw(!paused||keys.size>0||!!drag);
 if(!paused||keys.size)animation=requestAnimationFrame(flightFrame);
}
function refreshFlight(){
 if(!flying)return;
 cancelAnimationFrame(animation);lastFrame=performance.now();
 animation=requestAnimationFrame(flightFrame);
}
function follow(on){
 following=on;$('follow').setAttribute('aria-pressed',on);
 if(on)keys.clear();
 refreshFlight();
}
function pause(on){
 paused=on;$('hold').textContent=paused?'Resume':'Pause';refreshFlight();
}
$('fly').onclick=()=>{
 if(lightingPass){$('passes').selectedIndex=0;$('passes').onchange()}
 fleet??=makeFleet();frames=frameTime=0;
 previousView=[X,Y,Z,angle,tilt,s,fit,modes.findIndex(b=>b.getAttribute('aria-pressed')==='true')];
 clearTimeout(settle);queued=fit=false;flying=true;pointers.clear();lastTap=null;
 setMode(previousView[7]===0?0:1);
 document.body.classList.add('airborne');cockpit.hidden=false;clock=0;
 battle=encounter(height,downtown);
 $(carrier?'valk':'bike').click();pause(matchMedia('(prefers-reduced-motion: reduce)').matches);
 $('follow').focus({preventScroll:true});
};
$('land').onclick=()=>{
 cancelAnimationFrame(animation);keys.clear();drag=null;flying=false;
 document.body.classList.remove('airborne');cockpit.hidden=true;city.style.background='';
 [X,Y,Z,angle,tilt,s,fit]=previousView;setMode(previousView[7]);draw();$('fly').focus({preventScroll:true});
 if(location.hash==='#fly')history.replaceState(null,'',location.href.split('#')[0]);
};
for(const id of ['bike','valk'])$(id).onclick=()=>{
 carrier=id==='valk';cockpit.classList.toggle('carrier',carrier);
 $('bike').setAttribute('aria-pressed',!carrier);$('valk').setAttribute('aria-pressed',carrier);
 rider=battle[id];$('altitude').value=rider.altitude;$('stance').selectedIndex=rider.mode;
 follow(true);ride();
};
$('altitude').onchange=()=>{rider.altitude=+$('altitude').value;follow(true)};
$('stance').onchange=()=>{rider.mode=$('stance').selectedIndex;follow(true)};
$('follow').onclick=()=>follow(!following);
$('hold').onclick=()=>pause(!paused);
function flightKey(e){
 if(e.altKey||e.metaKey||e.ctrlKey||e.target.tagName==='SELECT')return;
 const key=e.key.toLowerCase();
 if(!hangar.hidden){
  if(key==='escape')$('backFlight').click();
  else if(key==='+'||key==='=')$('larger').click();
  else if(key==='-')$('smaller').click();
  else if(key.startsWith('arrow')){
   e.preventDefault();
   rotateModel(yaw+(key==='arrowleft'?-10:key==='arrowright'?10:0),pitch+(key==='arrowup'?10:key==='arrowdown'?-10:0));
  }
  return;
 }
 if(key==='escape')$('land').click();
 else if(key==='f'&&!e.repeat)$('follow').click();
 else if(key==='p'&&!e.repeat)$('hold').click();
 else if(/^[wasdqe]$/.test(key)&&!e.repeat){keys.add(key);follow(false)}
}
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();drag=null});
window.addEventListener('resize',()=>{if(flying)refreshFlight()});
for(const button of $('stick').querySelectorAll('button')){
 button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);follow(false)};
 button.onlostpointercapture=()=>keys.delete(button.dataset.key);
}
cockpit.onpointerdown=e=>{
 if(e.target!==cockpit)return;
 cockpit.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY,angle,tilt];
};
cockpit.onpointermove=e=>{
 if(drag?.[0]!==e.pointerId)return;
 angle=drag[3]+(e.clientX-drag[1])*.005;tilt=clamp(drag[4]+(e.clientY-drag[2])*.004,-1.2,1.45);
 if(following)follow(false);else if(paused&&!keys.size)refreshFlight();
};
cockpit.onlostpointercapture=e=>{
 if(e.pointerId!==drag?.[0])return;
 drag=null;
 if(paused && hangar.hidden)refreshFlight();
};

// Inspect the same buffers in isolation. No city pass or ticking clock while
// the hangar is open, and no change to the pilot's view or pause state.
const hangar=$('hangar'),models=$('fleet').children;
const portraits={
 bike:[152,27,11,'40mm Auto Cannon · SD Standard'],
 valk:[157,12,35,'Lancer 7000 Laser Gun · Janitor Missile Array · SD Turbo'],
 hawk:[36,30,34,'Rendor Plasma Gun · Prophet Missile Array · Janitor Missile Array · SD Elite'],
 scout:[-60,24,43,'Light Disruptor Beam · Small Disruption Shield']
};
let selectedCraft,yaw,pitch,magnification;
function rotateModel(a,t){yaw=a;pitch=clamp(t,-90,90);refreshFlight()}
function modelView(a,t){magnification=1;rotateModel(a,t)}
function magnify(k){magnification=clamp(k*magnification,.5,3);refreshFlight()}
for(const button of models)button.onclick=()=>{
 selectedCraft=button.dataset.model;
 for(const other of models)other.setAttribute('aria-pressed',button===other);
 $('equipment').textContent=portraits[selectedCraft][3];$('portrait').click();
};
$('portrait').onclick=()=>modelView(portraits[selectedCraft][0],portraits[selectedCraft][1]);
$('plan').onclick=()=>modelView(-90,90);
$('belly').onclick=()=>modelView(90,-90);
$('smaller').onclick=()=>magnify(.8);$('larger').onclick=()=>magnify(1.25);
$('inspect').onclick=()=>{
 keys.clear();drag=null;cockpit.hidden=true;hangar.hidden=false;
 city.style.background='linear-gradient(#8fd8ff0c 1px,transparent 1px) center/32px 32px,linear-gradient(90deg,#8fd8ff0c 1px,transparent 1px) center/32px 32px,radial-gradient(ellipse,#21516d,#0c2035 75%)';
 const selected=models[carrier?1:0];selected.click();selected.focus();
};
$('backFlight').onclick=()=>{
 drag=null;hangar.hidden=true;cockpit.hidden=false;$('inspect').focus();refreshFlight();
};
hangar.onwheel=e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY*.002,-.4,.4)))};
hangar.onpointerdown=e=>{
 if(e.target!==hangar)return;
 hangar.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY,yaw,pitch];
};
hangar.onpointermove=e=>{
 if(e.pointerId===drag?.[0])rotateModel(drag[3]+(e.clientX-drag[1])*.6,drag[4]+(e.clientY-drag[2])*.5);
};
hangar.onlostpointercapture=cockpit.onlostpointercapture;
function drawHangar(){
 const w=innerWidth,h=innerHeight,k=Math.min(devicePixelRatio,Math.sqrt(3600000/(w*h)));
 const width=Math.round(w*k),height=Math.round(h*k);
 if(city.width!==width||city.height!==height){city.width=width;city.height=height}
 const top=$('fleet').getBoundingClientRect().bottom,bottom=$('fittings').getBoundingClientRect().top;
 gl.viewport(0,Math.round((h-top-bottom)*k/2),width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.disable(gl.CULL_FACE);
 const a=yaw*rad,t=pitch*rad,r=portraits[selectedCraft][2],d=3*r;
 const extent=Math.min(w*.92,(bottom-top)*(selectedCraft==='scout'?.96:.91+.34*Math.cos(t)**2));
 useFleet(d*Math.cos(a)*Math.cos(t),d*Math.sin(a)*Math.cos(t),d*Math.sin(t)*Math.sqrt(1.5),a,t,d*extent*magnification/r,false);
 fleet.place(fleet[selectedCraft],[0,0,0,0],0,0);
 activeProgram=program;gl.useProgram(program);gl.bindVertexArray(null);gl.enable(gl.CULL_FACE);
}
function useFleet(x,y,z,a,t,focal,dusk){
 activeProgram=fleet.shader;gl.useProgram(activeProgram);gl.bindVertexArray(fleet.vao);
 gl.uniform1i(uniform('flight'),1);gl.uniform1i(uniform('dusk'),dusk);
 gl.uniform1i(uniform('studio'),!hangar.hidden);
 gl.uniform1f(uniform('moonlight'),hangar.hidden?clamp((sunHour-17)/2,0,1):0);
 gl.uniform1f(uniform('time'),clock);gl.uniform3f(uniform('center'),x,y,z);
 gl.uniform4f(uniform('angle'),Math.cos(a),Math.sin(a),Math.sin(t),Math.cos(t));
 gl.uniform2f(uniform('scale'),2*focal/innerWidth,2*focal/innerHeight);
}
function drawPatrol(focal){
 const horizon=Math.round(innerHeight/2-focal*Math.tan(tilt)),dusk=$('dusk').getAttribute('aria-pressed')==='true';
 city.style.background=sunHour>=18?`linear-gradient(#050c20,#1b2b4a ${horizon}px)`:`linear-gradient(${dusk?'#342957':'#2876b2'} ${horizon-focal*.65}px,${dusk?'#fca87d':'#c4e3f5'} ${horizon}px)`;
 const label=following?(rider.action==='Manual'?'Resuming':rider.action):'Manual';
 if($('phase').textContent!==label)$('phase').textContent=label;
 const bearing=Math.round((angle/rad-90)%360+360)%360;
 const readout=`${following?'AUTO':'FREE'}  ${String(bearing).padStart(3,'0')}°  LVL ${1+Math.floor(Z/16)}`;
 if($('gauges').textContent!==readout)$('gauges').textContent=readout;

 // World-space triangles share the city's projection and depth buffer, so
 // the formation disappears behind buildings when the pilot dives.
 const vertices=[];
 function tri(a,b,c,rgb){
  for(const v of [a,b,c])vertices.push(v[0],v[1],v[2],...rgb,0,0);
 }
 const scene=activeProgram;
 useFleet(X,Y,Z,angle,tilt,focal,dusk);
 for(const v of battle.actors){
  if(v!==rider)fleet.place(fleet[v.model],[v.x,v.y,v.z,v.angle+Math.PI/2],v.bank,v.pitch);
 }
 activeProgram=scene;gl.useProgram(scene);
 for(const {from,to,source,end} of battle.pulses){
  const t=1-(end-battle.ticks)/72;
  const at=(u,z)=>[from.x+(to.x-from.x)*u,from.y+(to.y-from.y)*u,from.z+(to.z-from.z)*u+z];
  if(source===rider&&t<.2)continue;
  tri(at(t,-.45),at(t,.45),at(Math.max(.1,t-.1),0),source===battle.scout?[1,.22,.54]:[.32,1,1]);
 }
 if(!vertices.length)return;
 gl.bindVertexArray(patrolVAO);gl.bindBuffer(gl.ARRAY_BUFFER,patrolBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STREAM_DRAW);
 gl.uniform1i(uniform('traffic'),1);gl.drawArrays(gl.TRIANGLES,0,vertices.length/8);gl.uniform1i(uniform('traffic'),0);
}
