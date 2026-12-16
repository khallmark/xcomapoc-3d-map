window.touchGPU=matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints>1;
// After GPU eviction, only the foreground viewer should rebuild its scene.
window.recoverViewer=(canvas,message)=>{
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();message.textContent='Restoring the 3D view…';message.hidden=false;
 });
 canvas.addEventListener('webglcontextrestored',()=>{
  if(document.hidden)document.addEventListener('visibilitychange',()=>location.reload(),{once:true});
  else location.reload();
 });
};
// Keep individual transfers small, including when a new ground atlas replaces the old one.
window.uploadRows=(gl,width,height,format,type,data)=>{
 const stride=width*(format===gl.RED || type===gl.UNSIGNED_SHORT_4_4_4_4?1:4);
 const rows=Math.max(1,Math.floor(1048576/(stride*data.BYTES_PER_ELEMENT)));
 for(let y=0;y<height;y+=rows){
  const strip=data.subarray(y*stride,(y+rows)*stride);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,width,Math.min(rows,height-y),format,type,strip);
 }
};
// RG: signed relief slopes. B: inverse broad illumination. A: dusk emission.
window.materialMap=(gl,width,height,pixels,palette,texture=gl.createTexture())=>{
 gl.activeTexture(gl.TEXTURE5);
 gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 const rows=Math.max(1,Math.floor(262144/width));
 const luma=new Uint8Array(width*height),data=new Uint8ClampedArray(rows*width*4);
 const bytes=new Uint8Array(data.buffer);
 for(let i=0;i<luma.length;i++){
  const p=4*i;
  const c=palette?palette[i]>>12:0;
  luma[i]=palette?((c>>8)*3+((c>>4)&15)*6+(c&15))*1.7:(pixels[p]*3+pixels[p+1]*6+pixels[p+2])/10;
 }
 for(let i=0;i<luma.length;i++){
  const p=i*4%data.length,v=luma[i],x=i%width;
  const sample=j=>palette?(luma[j]??v):pixels[4*j+3]?luma[j]:v;
  const left=x?sample(i-1):v,right=x+1<width?sample(i+1):v;
  const up=sample(i-width),down=sample(i+width);
  const c=palette?palette[i]>>12:0;
  const r=palette?(c>>8)*17:pixels[4*i],g=palette?((c>>4)&15)*17:pixels[4*i+1],b=palette?(c&15)*17:pixels[4*i+2];
  const glass=b-r>48 && b>88,leaf=g>r+14 && g>b+8,metal=!glass && (r>b+42 || v>175);
  const relief=glass?.14:leaf?.8:metal?.38:.55;
  data[p]=128+relief*(left-right);data[p+1]=128+relief*(up-down);
  const mean=(v*4+left+right+up+down+(x>=4?sample(i-4):v)+(x+4<width?sample(i+4):v)+sample(i-4*width)+sample(i+4*width))/12;
  const target=leaf?90:metal?176:glass?134:141;
  data[p+2]=128*Math.min(1.65,Math.max(.72,Math.pow(target/(mean+15),glass?.22:leaf?.32:metal?.4:.54)));
  if(palette){
   const dusk=palette[i]&4095;
   data[p+3]=(dusk>>8)>=14 && ((dusk>>4)&15)>=13 && (dusk&15)<=10 && r<222?255:0;
  }
  if(p+4===data.length || i+1===luma.length){
   const count=(p+4)/(width*4);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,(i+1)/width-count,width,count,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  }
 }
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.activeTexture(gl.TEXTURE0);
};
window.relief=`
uniform sampler2D materials;
vec3 mappedNormal(vec3 n,vec3 pos,vec2 uv,vec2 slope){
 vec3 x=dFdx(pos),y=dFdy(pos);
 vec3 u=cross(y,n),v=cross(n,x);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 vec3 t=u*dx.x+v*dy.x,b=u*dx.y+v*dy.y;
 float norm=inversesqrt(max(1e-9,max(dot(t,t),dot(b,b))));
 return normalize(n+(t*slope.x+b*slope.y)*norm*sign(dot(x,u)));
}`;
// A single forked channel per strike. Keep its shape fixed throughout the fade.
function lightning(x,y){
 const path=new Path2D();
 function branch(x,y,dx,dy,depth){
  path.moveTo(x,y);
  for(let i=0;i<16;i++){
   x+=dx/16+dy*(Math.random()-.5)*.095;y+=dy/16;
   path.lineTo(x,y);
   if(depth && (i===4 || i===10)){
    branch(x,y,dy*(i===4?.28:-.24),dy*.32,depth-1);
    path.moveTo(x,y);
   }
  }
 }
 branch(x,y,(Math.random()-.5)*y,-y,2);
 return path;
}
function thunder(audio,delay,deep){
 const sound=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
 const buffer=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate),samples=buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 sound.buffer=buffer;
 const start=audio.currentTime+(delay??.65+Math.random()*.85);
 filter.frequency.setValueAtTime(deep?380:640,start);filter.frequency.exponentialRampToValueAtTime(85,start+.55);
 gain.gain.setValueAtTime(0,start);
 for(const [t,v] of [[.03,.55],[.19,.26],[.51,.72],[1.3,.24],[1.7,.44],[4,0]])gain.gain.linearRampToValueAtTime(v,start+t);
 sound.connect(filter).connect(gain).connect(audio.destination);sound.start(start);
 return sound;
}
window.study=(city,refresh,illuminate)=>{
 const panel=document.createElement('div');
 panel.id='study';
 panel.innerHTML=`<style>
 #study{position:fixed;z-index:9;bottom:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:5px;background:#091929f7;padding:5px;border:1px solid #507184;border-radius:10px;font:13px system-ui;color:white;white-space:nowrap}
 #study button{padding:0 10px;min-height:36px;width:auto} #study label{margin-left:6px;color:#b4cbdb} #study output{width:44px;color:#ffd188;font-variant-numeric:tabular-nums} #study input{width:min(17vw,180px);accent-color:#ffbf6c}
 ${city?'#hint,#lighting,#ground,#location,#layout,footer:not(:has(#map)),#modes,#styles,.airborne #study,.airborne #weather,.airborne #passes':'#hint'}{display:none!important}
 #study #weather,#study #storm,#study #passes{position:static;height:36px;border-radius:7px;width:auto;padding:0 9px;font:600 13px system-ui}
 #study #passes{width:116px}#study [disabled]{opacity:.4;cursor:default}
 @media(max-width:760px){#study #passes{display:none}#study #weather,#study #storm{padding:0 5px;font-size:11px}}
 #rain{position:fixed;inset:0;pointer-events:none;width:100%;height:100%}
 #weather,#storm{position:fixed;right:152px;top:18px;background:#0b1c30;color:#a8ecf5;border:1px solid #507184;height:38px;width:60px;padding:0}
 #storm{right:218px;width:82px}.airborne #storm{display:none}
 #weather[aria-pressed=true],#storm[aria-pressed=true]{background:#94e3f1;color:#0d2535}
 @media(max-width:1130px){#nav #mode{flex-direction:column}}
 #study a{color:#99eef7;text-decoration:none;padding:6px} #camera{bottom:76px}
 @media(max-width:1060px){#mode{flex-direction:column}#study input{width:13vw}}
 @media(max-width:860px){footer:has(#map){bottom:72px}}
 @media(max-width:760px){#study{bottom:6px;gap:2px;font-size:11px}#study button{padding:0 5px;font-size:11px}#study label{display:none}#study output{width:34px}#camera{bottom:61px}aside.tool{bottom:115px}footer:has(#map){bottom:65px}}
 #dusk{display:none} #passes{position:fixed;right:16px;top:18px;width:128px;background:#0b1c30;color:#a8ecf5;border:1px solid #507184;border-radius:7px;height:38px}
 @media(max-width:900px){#passes{right:10px;top:65px}#weather{top:65px;right:144px}#storm{top:65px;right:210px}}
 </style><button id="fixed">Current</button><button id="dynamic">Dynamic</button><label for="amount">${city?'Time':'Glow'}</label><input aria-label="${city?'Time of day':'Lift spill and lamp glow'}" id="amount" type="range" min="${city?6:0}" max="${city?22:150}" step="${city?.25:5}" value="${city?21:100}"><output></output><a href="${city?'ground/#02/13/1':'../#57'}">${city?'Lift':'City'} ↗</a>`;
 document.body.append(panel);
 const [fixed,dynamic,slider,out]=panel.querySelectorAll('button,input,output');
 const passes=document.createElement('select');
 const weather=document.createElement('button'),rain=document.createElement('canvas');
 const storm=document.createElement('button');
 let animation,audio,sound,bolt,started,next=0,last=0;
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 function stopStorm(){
  if(bolt)illuminate(0,0,0);
  sound?.stop();sound=null;bolt=null;next=0;
 }
 function drops(time){
  if(!still.matches)animation=requestAnimationFrame(drops);
  if(time-last<(window.touchGPU?32:16) && time>last)return;
  last=time;
  const w=innerWidth,h=innerHeight;
  if(rain.width!==w || rain.height!==h){rain.width=w;rain.height=h}
  const ctx=rain.getContext('2d');
  ctx.clearRect(0,0,w,h);
  for(let layer=1;layer<=3;layer++){
   ctx.beginPath();ctx.strokeStyle=`rgba(186,218,255,${.052*layer})`;
   for(let i=1;i<w*h/(1200*layer);i++){
    const y=(i*139.71+layer*87+time*(.33+.115*layer))%(h+30)-15;
    const x=(i*i*7.153+layer*131+w+h-y*.235)%(w+30)-15;
    ctx.moveTo(x,y);ctx.lineTo(x-layer*1.38,y+layer*5.9);
   }
   ctx.stroke();
  }
  if(storm.getAttribute('aria-pressed')!=='true' || document.hidden)return;
  if(time>=next){
   const x=.2+Math.random()*.6,y=.28+Math.random()*.2;
   bolt={x,y,path:lightning(w*x,h*y)};started=time;next=time+7000+Math.random()*8000;
   if(audio)sound=thunder(audio);
  }
  if(!bolt)return;
  const age=time-started,power=still.matches?.6:age<90?1:age<1050?Math.exp(-(age-90)/285):0;
  illuminate(bolt.x,bolt.y,power);
  if(!power){bolt=null;return}
  ctx.save();ctx.globalAlpha=power;ctx.lineJoin='round';ctx.shadowColor='#98baff';
  ctx.shadowBlur=14;ctx.strokeStyle='#779fff';ctx.lineWidth=3;ctx.stroke(bolt.path);
  ctx.shadowBlur=4;ctx.strokeStyle='white';ctx.lineWidth=1.3;ctx.stroke(bolt.path);ctx.restore();
 }
 weather.id='weather';weather.textContent='Rain';weather.setAttribute('aria-pressed','true');
 storm.id='storm';storm.textContent='ϟ Storm';storm.setAttribute('aria-pressed',city?'false':'true');
 passes.id='passes';passes.setAttribute('aria-label','Lighting pass');
 if(!city){
  // Ground maps draw their own rain and lightning in 3D. Each setting
  // decides which weather it can have.
  for(const name of ['Lit','Base color','Normals','Sky exposure','Wet surfaces'])passes.add(new Option(name));
  storm.title='Localized lightning, arcs and thunder';
  storm.onclick=()=>{
   const on=storm.getAttribute('aria-pressed')!=='true';
   storm.setAttribute('aria-pressed',on);
   if(on && window.AudioContext){audio??=new AudioContext();audio.resume()}
   change(true);
  };
  weather.onclick=()=>{weather.setAttribute('aria-pressed',weather.getAttribute('aria-pressed')!=='true');change(true)};
  passes.onchange=()=>change(true);
  panel.append(weather,storm,passes);
  window.rumble=(delay,deep)=>{
   if(audio && storm.getAttribute('aria-pressed')==='true' && !document.hidden && !still.matches)sound=thunder(audio,delay,deep);
  };
 }
 if(city){
  rain.id='rain';document.getElementById('city').after(rain);
  storm.title='Lightning and thunder · reduced motion holds one still strike';
  storm.onclick=()=>{
   const on=storm.getAttribute('aria-pressed')!=='true';
   storm.setAttribute('aria-pressed',on);weather.setAttribute('aria-pressed','true');
   if(on && window.AudioContext){audio??=new AudioContext();audio.resume()}
   passes.selectedIndex=0;change(true);
  };
  weather.onclick=()=>{
   storm.setAttribute('aria-pressed','false');
   weather.setAttribute('aria-pressed',weather.getAttribute('aria-pressed')!=='true');change(true);
  };
  document.body.append(storm,weather);
  still.onchange=()=>{stopStorm();change(dynamic.getAttribute('aria-pressed')==='true')};
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden){cancelAnimationFrame(animation);stopStorm()}
   else if(!rain.hidden)drops(performance.now());
  });
  for(const name of ['Lit city','Base color','Normals','Voxel shade','Emission','Painted','Indirect light','Materials','Reflections'])passes.add(new Option(name));
  document.body.append(passes);passes.onchange=()=>change(true);
 }
 function change(on){
  fixed.setAttribute('aria-pressed',!on);dynamic.setAttribute('aria-pressed',on);
  const n=+slider.value;
  out.textContent=city?`${Math.floor(n)}:${String(n*60%60).padStart(2,'0')}`:n+'%';
  if(city)passes.style.opacity=on?1:.6;
  const wet=weather.getAttribute('aria-pressed')==='true';
  if(!city){
   const ok=b=>!b.disabled && b.getAttribute('aria-pressed')==='true';
   refresh(on?n:null,passes.selectedIndex,ok(weather),ok(storm));
   return;
  }
  cancelAnimationFrame(animation);rain.hidden=!wet || !on || passes.selectedIndex!==0;
  refresh(on?n:null,passes.selectedIndex,wet);
  if(rain.hidden || storm.getAttribute('aria-pressed')!=='true')stopStorm();
  last=0;
  if(!rain.hidden)drops(performance.now());
 }
 fixed.onclick=()=>change(false);dynamic.onclick=slider.oninput=()=>change(true);change(true);
 // Ground: enable only the weather a setting can have.
 return rig=>{
  weather.disabled=!rig.rain;storm.disabled=!rig.storm;
  weather.title=rig.rain?'Rain with puddles, ripples and runoff':'No rain here';
  storm.textContent=rig.rain||!rig.storm?'ϟ Storm':'ϟ Psi storm';
  change(dynamic.getAttribute('aria-pressed')==='true');
 };
};
