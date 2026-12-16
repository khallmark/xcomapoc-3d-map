gl.frontFace(gl.CW);
const ctx=map.getContext('2d'), mini=ctx.createImageData(400,400);
for(let y=0;y<400;y++)for(let x=0;x<400;x++){
 const z=height[(y*8+4)*3200+x*8+4],idx=(y*400+x)*4;
 const c=z>30?[74+z,102+z,116+z]:z>16?[126,165,177]:outside[(y>>2)*100+(x>>2)]?[30,49,61]:[47,91,96];
 mini.data.set([...c,255],idx);
}
let X,Y,Z,angle,tilt,s,style=0,turn=false,queued=false,settle,fit=false;
const rad=Math.PI/180;
const downtown=[[60,57],[28,34],[34,23],[60,57],[65,37]][number-1];
let flying=false;
// At 45° yaw and 30° pitch a 32-unit step projects to (32,16), while
// a 16-slice floor must rise by 16 pixels, not 16 * sqrt(3/2).
const vertical=pitch=>Math.sqrt(2/3)*Math.cos(pitch);
function fitScale(yaw=angle,pitch=tilt){
 const side=3200*(Math.abs(Math.sin(yaw))+Math.abs(Math.cos(yaw)));
 return Math.min((innerWidth-32)/side,Math.max(1,innerHeight-100)/(side*Math.sin(pitch)+160*vertical(pitch)));
}
function plane(u,v,z=Z){
 const a=Math.cos(angle),b=Math.sin(angle),d=(v/s+(z-Z)*vertical(tilt))/Math.sin(tilt);
 return [X+b*u/s+a*d,Y-a*u/s+b*d];
}
let sunHour=21,lightingPass=0,raining=true,flightZoom,inMotion=false;
function draw(moving=false){
 inMotion=moving;
 queued=false;
 if(fit)s=fitScale();
 bakeSun(sunHour);
 const budget=window.touchGPU?(moving?360000:1600000):(moving?720000:3600000);
 const w=innerWidth,h=innerHeight,k=Math.min(moving?1:devicePixelRatio,Math.sqrt(budget/(w*h)));
 const fast=flying&&moving,density=fast?k*quality:k;
 const width=Math.round(w*density),height=Math.round(h*density);
 if(!picture.hidden)drawSprites(width,height);
 if(picture.hidden||!divider.hidden)drawCity(w,h,width,height,moving);
 if(flying)return;
 ctx.putImageData(mini,0,0);ctx.beginPath();
 for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
  const [x,y]=plane(w*i/2,h*j/2,16);ctx.lineTo(x/8,y/8);
 }
 ctx.closePath();ctx.fillStyle='#84d9ff30';ctx.fill();ctx.lineWidth=5;ctx.strokeStyle='#ffda8d';ctx.stroke();
 ctx.beginPath();ctx.arc(X/8,Y/8,6,0,Math.PI*2);ctx.fillStyle='#ffda8d';ctx.fill();
 $('xy').textContent=[X,Y].map(v=>String(Math.min(99,v>>5)).padStart(2,'0')).join(', ');
 $('scale').textContent=(s/fitScale(30*rad,27*rad)).toFixed(1)+'×';
 $('reset').firstElementChild.style.transform=`rotate(${45-angle/rad}deg)`;
}
function drawCity(w,h,pixelWidth,pixelHeight,moving){
 const fast=flying && moving;
 if(city.width!==pixelWidth||city.height!==pixelHeight){city.width=pixelWidth;city.height=pixelHeight}
 const reflective=sunHour!==null && (!lightingPass || lightingPass===8);
 if(reflective)beginReflections(pixelWidth,pixelHeight);
 gl.viewport(0,0,pixelWidth,pixelHeight); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const a=Math.cos(angle),b=Math.sin(angle),t=Math.sin(tilt),c=flying?Math.cos(tilt):vertical(tilt);
 const focal=Math.min(.82*w,Math.max(Math.min(.58*w,1.04*h),.86*h));
 const visibility=fast?Math.max(650*quality,Math.min(440,2*Z)):880;
 if(moving && !lightingPass && sunHour!==null && !style && picture.hidden && $('mesh')?.getAttribute('aria-pressed')!=='true'){
  activeProgram=travelProgram;gl.useProgram(activeProgram);
 }
 gl.uniform1f(uniform('wet'),raining?1:0);
 if(fast && sunHour===null){
  activeProgram=movingProgram;gl.useProgram(activeProgram);
  gl.uniform3f(uniform('toSun'),-1,.5,1);gl.uniform1f(uniform('evening'),-1);
  gl.uniform1f(uniform('visibility'),visibility);
  gl.uniform1i(uniform('lighting'),quality>.6&&lighting.getAttribute('aria-pressed')==='true');
  gl.uniform1i(uniform('dusk'),$('dusk').getAttribute('aria-pressed')==='true');
 }
 gl.uniform1i(uniform('flight'),flying);
 gl.uniform3f(uniform('center'),X,Y,Z);gl.uniform4f(uniform('angle'),a,b,t,c);
 const zoom=flying?focal:s;
 gl.uniform2f(uniform('scale'),zoom*2/w,zoom*2/h);gl.uniform1i(uniform('style'),style);
 function visible(dx,dy,r,low=0,high=160){
  const side=Math.abs(dx*b-dy*a),depth=dx*a+dy*b;
  if(!flying)return side<=w/(2*s)+r && depth*t-(high-Z)*c<=h/(2*s)+r*t &&
                    (low-Z)*c-depth*t<=h/(2*s)+r*t;
  // Bound the whole vertical column, including bridges and rooftop details.
  if(dx*dx+dy*dy>(visibility+r)**2)return false;
  const mid=((low+high)*.5-Z)*Math.sqrt(2/3),half=(high-low)*.5*Math.sqrt(2/3);
  const far=(r-depth)*c-mid*t+half*Math.abs(t);
  return far>0&&side<=r+far*w/(2*focal)&&Math.abs(mid*c-depth*t)<=r*Math.abs(t)+half*c+far*h/(2*focal);
 }
 if(sunHour===null&&!style&&!skylineTexture)skylineTexture=upload(1,'shadows',3200,3200,shade??skyline(height));
 if(style&&!comparisonShade)comparisonShade=upload(3,'shadows',3200,3200,referenceShadows());
 gl.uniform1i(uniform('shadows'),style?3:1);
 let first=-1,end=0;
 function flush(){
  if(first<0)return;
  gl.drawElements(gl.TRIANGLES,(end-first)*6,gl.UNSIGNED_INT,first*24);first=-1;
 }
 for(const chunk of chunks){
  const dx=chunk.x-X,dy=chunk.y-Y;
  if(!visible(dx,dy,114)){flush();continue}
  if(first<0)first=chunk.start;end=chunk.start+chunk.n;
 }
 flush();
 if(!style){
  gl.bindVertexArray(detailVAO);gl.disable(gl.CULL_FACE);gl.uniform1i(uniform('detail'),1);
  function finish(){if(first>=0)gl.drawArrays(gl.TRIANGLES,first,end-first);first=-1}
  for(const item of instances){
   const dx=item.x-X,dy=item.y-Y;
   if(!visible(dx,dy,item.radius,item.low,item.high)){finish();continue}
   if(first<0)first=item.first;end=item.first+item.n;
  }
  finish();
  if(flying)drawPatrol(focal);
  gl.bindVertexArray(null);gl.enable(gl.CULL_FACE);gl.uniform1i(uniform('detail'),0);
 }
 if(activeProgram!==program){activeProgram=program;gl.useProgram(program)}
 if(reflective){flightZoom=focal;reflectScene(moving);repaintWeather()}
}
function update(){
 if(flying)return;
 X=clamp(X,0,3200);Y=clamp(Y,0,3200);tilt=clamp(tilt,9*rad,Math.PI/2);
 // A late motion frame must not replace a full-resolution comparison or settled view.
 if(!queued){queued=true;requestAnimationFrame(()=>{if(queued)draw(true)})}
 clearTimeout(settle);settle=setTimeout(()=>draw(),150);
}
function jump(place){
 fit=place==='all';angle=30*rad;tilt=31*rad;
 if(fit){X=Y=1600;Z=26;tilt=27*rad;s=fitScale()}
 else if(place==='center'){
  // The Novice skyline falls on open ground on Easy and Medium.
  const [x,y]=downtown;
  X=x*32;Y=y*32;Z=54;s=Math.min(Math.max(innerWidth/1050,innerHeight/1080),innerHeight/620);angle=33*rad;
 }else{
  const [x,y,z,w,h,yaw,pitch]=views[place];
  X=x;Y=y;Z=z;s=Math.min(innerWidth/w,innerHeight/h);angle=yaw*rad;tilt=pitch*rad;
 }
 if(!picture.hidden){freeAngle=[angle,tilt];angle=45*rad;tilt=30*rad}
 $('go').value='';update();
}
// Intersect one screen ray with the same occupied cells that generate the mesh.
function pick(u,v){
 const [px,py]=plane(u,v,160),[bx,by]=plane(u,v,0);
 const dx=(px-bx)/160,dy=(py-by)/160,hit=style?0:detailHeight(bx,by,dx,dy);
 const z=pickSurface(bx,by,dx,dy,hit);
 return z?[bx+dx*z,by+dy*z,z]:[...plane(u,v),Z];
}
function zoom(mult,u=0,v=0){
 const [x,y,z]=pick(u,v);
 s=clamp(s*mult,fitScale()*.8,18);fit=false;
 Z=z;[X,Y]=[x,y];const [tx,ty]=plane(u,v);X+=x-tx;Y+=y-ty;update();
}
function pan(dx,dy){fit=false;[X,Y]=plane(-dx,-dy);update()}
function orbit(dx,dy){if(picture.hidden){angle+=dx*rad;tilt+=dy*rad;update()}}
const pointers=new Map();let rotate=false,lastTap;
city.oncontextmenu=e=>e.preventDefault();
city.onpointerdown=e=>{
 city.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
 rotate=turn!==Boolean(e.shiftKey||e.button!==0);
 if(e.pointerType==='touch'){
  if(pointers.size>1)lastTap=null;
  else if(lastTap&&e.timeStamp-lastTap[2]<330&&Math.hypot(e.clientX-lastTap[0],e.clientY-lastTap[1])<20){focusPoint(e);lastTap=null}
  else lastTap=[e.clientX,e.clientY,e.timeStamp];
 }
};
city.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return;
 const [x,y]=pointers.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y;
 pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(pointers.size===2){
  const [a,b]=[...pointers].find(([i])=>i!==e.pointerId)[1];
  const ratio=Math.hypot(e.clientX-a,e.clientY-b)/Math.max(1,Math.hypot(x-a,y-b));
  zoom(ratio,(x+a-innerWidth)/2,(y+b-innerHeight)/2);pan(dx/2,dy/2);
 }else if(rotate&&picture.hidden)orbit(dx*.36,dy*.27);else pan(dx,dy);
};
city.onlostpointercapture=e=>pointers.delete(e.pointerId);
city.addEventListener('wheel',e=>{
 e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?innerHeight:1);
 zoom(Math.exp(-clamp(delta*(e.ctrlKey?.012:.002),-.65,.65)),e.clientX-innerWidth/2,e.clientY-innerHeight/2);
},{passive:false});
function focusPoint(e){[X,Y,Z]=pick(e.clientX-innerWidth/2,e.clientY-innerHeight/2);fit=false;s=Math.min(18,s*2.5);update()}
city.ondblclick=e=>{if(e.pointerType!=='touch'&&!e.sourceCapabilities?.firesTouchEvents)focusPoint(e)};
function navigate(e){
 const r=map.getBoundingClientRect();X=(e.clientX-r.left)/r.width*3200;Y=(e.clientY-r.top)/r.height*3200;
 Z=45;if(fit)s=Math.min(innerWidth/780,innerHeight/480);fit=false;update();
}
map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);navigate(e)};
map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))navigate(e)};
$('go').onchange=e=>{jump(e.target.value);e.target.blur()};$('all').onclick=()=>jump('all');
const lighting=$('lighting');
gl.uniform1i(uniform('lighting'),1);
lighting.onclick=()=>{
 const on=lighting.getAttribute('aria-pressed')!=='true';
 lighting.setAttribute('aria-pressed',on);gl.uniform1i(uniform('lighting'),on);update();
};
$('dusk').onclick=()=>{
 const dusk=$('dusk').getAttribute('aria-pressed')!=='true';
 $('dusk').setAttribute('aria-pressed',dusk);
 gl.uniform1i(uniform('dusk'),dusk);
 const palette=dusk?evening:colors;
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas);
 window.uploadRows(gl,atlasWidth,atlasHeight,gl.RGBA,paintType,paint(palette));
 gl.generateMipmap(gl.TEXTURE_2D);update();
};
for(const id of ['pan','orbit'])$(id).onclick=()=>{
 turn=id==='orbit';city.classList.toggle('turn',turn);
 const labels=$('hint').querySelectorAll('b');labels[0].textContent=turn?'Right-drag':'Drag';labels[1].textContent=turn?'Drag':'Right-drag';
 $('pan').setAttribute('aria-pressed',!turn);$('orbit').setAttribute('aria-pressed',turn);
};
const modes=[...$('styles').children];
function setMode(i){
 requestedMode=null;spriteStatus.hidden=true;
 const mode=modes[i],mesh=mode.id==='mesh',compare=mode.id==='compare';
 const locked=compare||mode.id==='sprites',upscale=i===0||compare;
 if(locked){
  freeAngle??=[angle,tilt];angle=45*rad;tilt=30*rad;
  if(turn)$('pan').click();
 }else if(freeAngle&&!flying){[angle,tilt]=freeAngle;freeAngle=null}
 document.body.classList.toggle('locked',locked);
 for(const id of ['orbit','reset','left','right'])$(id).disabled=locked;
 picture.hidden=!locked;divider.hidden=!compare;
 if(compare)slide(split);else picture.style.clipPath='';
 style=mode.classList.contains('source')?i-1:0;
 lighting.disabled=i>1&&!compare;
 gl.uniform1i(uniform('unpainted'),mesh);
 gl.uniform1i(uniform('upscale'),upscale);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,upscale?gl.LINEAR:gl.NEAREST);
 modes.forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
}
setMode(0);
modes.forEach((b,i)=>b.onclick=()=>requestMode(i));
$('reset').onclick=()=>{angle=45*rad;tilt=30*rad;update()};
$('left').onclick=()=>orbit(-30,0);$('right').onclick=()=>orbit(30,0);
$('plus').onclick=()=>zoom(1.45);$('minus').onclick=()=>zoom(1/1.45);
window.onkeydown=e=>{
 if(flying)return flightKey(e);
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT'||e.target.tagName==='INPUT')return;
 if(e.key.toLowerCase()==='f'&&!e.repeat)modes[modes[0].getAttribute('aria-pressed')==='true'?1:0].click();
 const act={arrowup:()=>pan(0,45),arrowdown:()=>pan(0,-45),arrowleft:()=>pan(45,0),arrowright:()=>pan(-45,0),
  w:()=>orbit(0,4),s:()=>orbit(0,-4),q:()=>orbit(-6,0),e:()=>orbit(6,0),r:$('reset').onclick,home:$('all').onclick,
  '+':$('plus').onclick,'=':$('plus').onclick,'-':$('minus').onclick}[e.key.toLowerCase()];
 if(act){e.preventDefault();act()}
};
window.onresize=()=>{if(!divider.hidden)slide(split);update()};
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!gl.isContextLost())flying?refreshFlight():update();
});
for(const option of [...$('go').options])if(option.value&&option.value!=='center'&&!views[option.value])option.remove();
const initial=location.hash.slice(1);
jump(initial&&[...$('go').options].some(o=>o.value===initial)?initial:'center');$('loading').hidden=true;
if (!$('ground').hidden) {
 // Landmark keys follow the Novice cameras, not lot indices on other maps.
 // Match the building function at each camera. Transit and park closeups
 // use their own terrain even where they run through another building.
 const terrain={1:1,2:number===4?6:7,3:28,4:28,9:2,18:14,20:3,25:15,30:12,35:11,
  37:10,38:6,44:8,50:number===1?19:4,52:33,53:number===4?19:27,57:32,
  62:[25,22,25,25,26][number-1],park:11,terminal:8,tubes:35,transfer:35,lift:35};
 const saved=url.searchParams.get('view')?.split(',').map(Number);
 if (!initial && saved?.length===6 && saved.every(Number.isFinite) && saved[5]>0 && saved[5]<=18) {
  [X,Y,Z,angle,tilt,s]=saved;update();
 }
 $('ground').onclick=()=>{
  let set=2,best=96;
  for(const [key,[x,y]] of Object.entries(views)){
   const distance=Math.hypot(x-X,y-Y);
   if(!fit && terrain[key] && distance<best){best=distance;set=terrain[key]}
  }
  const target=new URL('ground/',location.href);
  target.searchParams.set('map',number);
  if(!picture.hidden)target.searchParams.set('mode',divider.hidden?'sprites':'compare');
  target.searchParams.set('view',[X,Y,Z,angle,tilt,s].map(n=>+n.toFixed(5)).join(','));
  target.hash=String(set).padStart(2,'0');
  location.assign(target);
 };
}
const repaintWeather=window.study(true,(hour,pass,rain)=>{
 if(targetW && raining===rain && lightingPass===pass && sunHour===hour)return;
 const scrubbing=hour!==null && sunHour!==null && hour!==sunHour;
 raining=rain;
 lightingPass=pass;
 gl.uniform1i(uniform('passView'),pass);
 sunHour=hour;
 if(scrubbing && !flying){update();return}
 if(!queued){queued=true;requestAnimationFrame(()=>{if(queued)draw()})}
},stormFrame);
if(url.searchParams.has('bench'))window.renderStudy=h=>{if(h!==undefined)sunHour=h;draw()};
const requested=url.searchParams.get('mode');
if(initial==='fly')$('fly').click();
else if(requested==='sprites'||requested==='compare')$(requested)?.click();
