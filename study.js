// RG: signed relief slopes. B: inverse broad illumination. A: dusk emission.
window.materialMap=(gl,width,height,pixels,palette)=>{
 const luma=new Uint8Array(width*height),data=new Uint8ClampedArray(luma.length*4);
 for(let i=0;i<luma.length;i++){
  const p=4*i;
  luma[i]=(pixels[p]*3+pixels[p+1]*6+pixels[p+2])/10;
 }
 for(let i=0;i<luma.length;i++){
  const p=i*4,v=luma[i],x=i%width;
  const sample=j=>pixels[4*j+3]?luma[j]:v;
  const left=x?sample(i-1):v,right=x+1<width?sample(i+1):v;
  const up=sample(i-width),down=sample(i+width);
  const r=pixels[p],g=pixels[p+1],b=pixels[p+2];
  const glass=b-r>48 && b>88,leaf=g>r+14 && g>b+8,metal=!glass && (r>b+42 || v>175);
  const relief=glass?.14:leaf?.8:metal?.38:.55;
  data[p]=128+relief*(left-right);data[p+1]=128+relief*(up-down);
  const mean=(v*4+left+right+up+down+(x>=4?sample(i-4):v)+(x+4<width?sample(i+4):v)+sample(i-4*width)+sample(i+4*width))/12;
  const target=leaf?90:metal?176:glass?134:141;
  data[p+2]=128*Math.min(1.65,Math.max(.72,Math.pow(target/(mean+15),glass?.22:leaf?.32:metal?.4:.54)));
  if(palette){
   const dusk=palette[i]&4095;
   if((dusk>>8)>=14 && ((dusk>>4)&15)>=13 && (dusk&15)<=10 && pixels[p]<222)data[p+3]=255;
  }
 }
 gl.activeTexture(gl.TEXTURE5);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(data.buffer));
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
window.study=(city,refresh)=>{
 const panel=document.createElement('div');
 panel.id='study';
 panel.innerHTML=`<style>
 #study{position:fixed;z-index:9;bottom:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:5px;background:#091929f7;padding:5px;border:1px solid #507184;border-radius:10px;font:13px system-ui;color:white;white-space:nowrap}
 #study button{padding:0 10px;min-height:36px;width:auto} #study label{margin-left:6px;color:#b4cbdb} #study output{width:44px;color:#ffd188;font-variant-numeric:tabular-nums} #study input{width:min(17vw,180px);accent-color:#ffbf6c}
 #hint,#lighting,#ground,#location,#layout,footer:not(:has(#map)),#modes,#styles,.airborne #study,.airborne #weather,.airborne #passes{display:none!important}
 #rain{position:fixed;inset:0;pointer-events:none;width:100%;height:100%}
 #weather{position:fixed;right:152px;top:18px;background:#0b1c30;color:#a8ecf5;border:1px solid #507184;height:38px}
 #weather[aria-pressed=true]{background:#94e3f1;color:#0d2535}
 @media(max-width:1130px){#nav #mode{flex-direction:column}}
 #study a{color:#99eef7;text-decoration:none;padding:6px} #camera{bottom:76px}
 @media(max-width:1060px){#mode{flex-direction:column}#study input{width:13vw}}
 @media(max-width:860px){footer:has(#map){bottom:72px}}
 @media(max-width:760px){#study{bottom:6px;gap:2px;font-size:11px}#study button{padding:0 5px;font-size:11px}#study label{display:none}#study output{width:34px}#camera{bottom:61px}aside.tool{bottom:115px}footer:has(#map){bottom:65px}}
 #dusk{display:none} #passes{position:fixed;right:16px;top:18px;width:128px;background:#0b1c30;color:#a8ecf5;border:1px solid #507184;border-radius:7px;height:38px}
 @media(max-width:800px){#passes{right:10px;top:65px}#weather{top:65px;right:144px}}
 </style><button id="fixed">Current</button><button id="dynamic">Dynamic</button><label for="amount">${city?'Time':'Spill'}</label><input aria-label="${city?'Time of day':'Lift spill'}" id="amount" type="range" min="${city?6:0}" max="${city?22:150}" step="${city?.25:5}" value="${city?21:100}"><output></output><a href="${city?'ground/#02/13/1':'../#57'}">${city?'Lift':'City'} ↗</a>`;
 document.body.append(panel);
 const [fixed,dynamic,slider,out]=panel.querySelectorAll('button,input,output');
 const passes=document.createElement('select');
 const weather=document.createElement('button'),rain=document.createElement('canvas');
 let animation;
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 function drops(time){
  const w=innerWidth,h=innerHeight;
  if(rain.width!==w || rain.height!==h){rain.width=w;rain.height=h}
  const ctx=rain.getContext('2d');
  ctx.clearRect(0,0,w,h);
  for(let layer=1;layer<=3;layer++){
   ctx.beginPath();ctx.strokeStyle=`rgba(186,218,255,${.066*layer})`;
   for(let i=1;i<w*h/(1200*layer);i++){
    const y=(i*139.71+layer*87+time*(.33+.115*layer))%(h+30)-15;
    const x=(i*i*7.153+layer*131+w+h-y*.235)%(w+30)-15;
    ctx.moveTo(x,y);ctx.lineTo(x-layer*1.38,y+layer*5.9);
   }
   ctx.stroke();
  }
  if(!still.matches)animation=requestAnimationFrame(drops);
 }
 if(city){
  rain.id='rain';document.getElementById('city').after(rain);
  weather.id='weather';weather.textContent='Rain';weather.setAttribute('aria-pressed','true');
  weather.onclick=()=>{weather.setAttribute('aria-pressed',weather.getAttribute('aria-pressed')!=='true');change(true)};
  document.body.append(weather);
  passes.id='passes';passes.setAttribute('aria-label','Lighting pass');
  for(const name of ['Lit city','Base color','Normals','Voxel shade','Emission','Painted','Indirect light','Materials','Reflections'])passes.add(new Option(name));
  document.body.append(passes);passes.onchange=()=>change(true);
 }
 function change(on){
  fixed.setAttribute('aria-pressed',!on);dynamic.setAttribute('aria-pressed',on);
  const n=+slider.value;
  out.textContent=city?`${Math.floor(n)}:${String(n*60%60).padStart(2,'0')}`:n+'%';
  if(city)passes.style.opacity=on?1:.6;
  const wet=weather.getAttribute('aria-pressed')==='true';
  cancelAnimationFrame(animation);rain.hidden=!wet || !on || passes.selectedIndex!==0;
  if(!rain.hidden)drops(performance.now());
  refresh(on?n:null,passes.selectedIndex,wet);
 }
 fixed.onclick=()=>change(false);dynamic.onclick=slider.oninput=()=>change(true);change(true);
};
