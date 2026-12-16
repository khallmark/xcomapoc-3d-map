const picture=$('picture'),divider=$('divider'),slider=divider.querySelector('button');
const spriteStatus=$('spriteStatus');
let spriteImage,spriteRequest,requestedMode,statusTimer,split=50,freeAngle;

// Keep the full map indexed. A 6400 × 3360 RGBA canvas exceeds the iOS
// canvas area limit. Expand only the same viewport the 3D camera draws.
function drawSprites(width,height){
 if(picture.width!==width||picture.height!==height){picture.width=width;picture.height=height}
 const ctx=picture.getContext('2d'),frame=ctx.createImageData(width,height);
 const pixels=new Uint32Array(frame.data.buffer);
 const palette=new Uint32Array(spriteImage.buffer,$('dusk').getAttribute('aria-pressed')==='true'?1024:0,256);
 // At 45°/30°, a 32-unit move along X shifts the original by (32,16)
 // and the 3D image by (32,16) * s/sqrt(2). Sample at pixel centers.
 const u=3200+X-Y,v=160+(X+Y)/2-Z;
 const dx=Math.SQRT2*innerWidth/(s*width),dy=Math.SQRT2*innerHeight/(s*height);
 const left=Math.max(0,Math.ceil(width/2-u/dx-.5));
 const right=Math.min(width,Math.ceil(width/2+(6400-u)/dx-.5));
 for(let y=0;y<height;y++){
  const row=Math.floor(v+(y+.5-height/2)*dy);
  if(row<0||row>=3360)continue;
  const src=2048+row*6400;
  for(let x=left;x<right;x++)pixels[y*width+x]=palette[spriteImage[src+Math.floor(u+(x+.5-width/2)*dx)]];
 }
 ctx.putImageData(frame,0,0);
}

// Moving the divider only clips the painted layer; neither view redraws.
function slide(value){
 split=clamp(value,8,92);
 divider.style.left=`${split}%`;
 divider.firstElementChild.hidden=innerWidth*split/100<78;
 divider.children[1].hidden=innerWidth*(100-split)/100<50;
 slider.setAttribute('aria-valuenow',Math.round(split));
 picture.style.clipPath=`inset(0 ${100-split}% 0 0)`;
}
divider.onpointerdown=e=>{divider.setPointerCapture(e.pointerId);slider.focus({preventScroll:true})};
divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId))slide(100*e.clientX/innerWidth)};
slider.onkeydown=e=>{
 const value={ArrowLeft:split-2,ArrowRight:split+2,ArrowUp:split+2,ArrowDown:split-2,Home:8,End:92}[e.key];
 if(value!==undefined){e.preventDefault();e.stopPropagation();slide(value)}
};

async function requestMode(i){
 clearTimeout(statusTimer);
 if(['sprites','compare'].includes(modes[i].id)&&!spriteImage){
  requestedMode=i;
  spriteStatus.textContent='Loading city sprites…';spriteStatus.hidden=false;
  if(spriteRequest)return;
  try{
   spriteRequest=loadSprites();spriteImage=await spriteRequest;
  }catch{
   if(requestedMode!==null){
    spriteStatus.textContent='Could not load sprites. Select the mode to retry.';
    statusTimer=setTimeout(()=>spriteStatus.hidden=true,4500);
   }
   return;
  }finally{spriteRequest=null}
  // The user may have switched modes or entered flight during the fetch.
  if(requestedMode===null)return;
  i=requestedMode;
 }
 setMode(i);draw();
 if(picture.hidden)url.searchParams.delete('mode');
 else url.searchParams.set('mode',modes[i].id);
}
