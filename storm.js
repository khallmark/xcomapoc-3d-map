// Project the same world point on each frame, including while the pilot turns.
function stormPoint([x,y,z]){
 const a=Math.cos(angle),b=Math.sin(angle),t=Math.sin(tilt),c=Math.cos(tilt);
 const forward=(x-X)*a+(y-Y)*b,up=(z-Z)*Math.sqrt(2/3);
 const depth=-forward*c-up*t;
 if(flying && (depth<2 || depth>650*quality))return null;
 const scale=flying?flightZoom/depth:s;
 return [innerWidth/2+scale*((x-X)*b-(y-Y)*a),innerHeight/2-scale*(up*c-forward*t),scale];
}
function roofHeight(x,y){
 return x>=0 && y>=0 && x<3200 && y<3200?height[Math.floor(x)+3200*Math.floor(y)]:0;
}
function exposed([x,y,z]){
 if(Math.abs(roofHeight(x,y)-z)>1)return false;
 const range=flying?Math.hypot(X-x,Y-y):Math.min(465,(165-z)*vertical(tilt)/Math.sin(tilt));
 const dx=flying?(X-x)/range:Math.cos(angle),dy=flying?(Y-y)/range:Math.sin(angle);
 const dz=flying?(Z-z)/range:Math.sin(tilt)/vertical(tilt);
 for(let i=1;i<range;i+=1.5)if(roofHeight(x+dx*i,y+dy*i)>z+dz*i+1)return false;
 return true;
}
function chooseRoof(){
 let score=-Infinity,hit;
 for(const point of rooftops){
  const screen=stormPoint(point);
  if(!screen)continue;
  const u=screen[0]/innerWidth,v=screen[1]/innerHeight;
  if(u<.08 || u>.92 || v<.16 || v>.84)continue;
  const rank=Math.random()+point[2]/120-2*Math.hypot(u-.5,v-.48);
  if(rank>score && exposed(point)){score=rank;hit=point}
 }
 return hit;
}
function roofArcs([x,y,z]){
 const arcs=[];
 for(let i=0;i<8;i++){
  const angle=(i+Math.random()*.5)*Math.PI/4,dx=Math.cos(angle),dy=Math.sin(angle);
  const arc=[[x,y,z]],length=9+Math.random()*17;
  for(let r=1;r<length;r+=1.3){
   const jitter=Math.random()*1.8-.9,u=x+r*dx-jitter*dy,v=y+r*dy+jitter*dx;
   const h=roofHeight(u,v);
   if(h<22 || Math.abs(h-z)>4)break;
   arc.push([u,v,h+.45]);
  }
  if(arc.length>2)arcs.push(arc);
 }
 return arcs;
}
let impact,channel,arcs,flash=0,waterTime=-1,lastWater=-Infinity;
function stormFrame(ctx,time,age,power,newStrike){
 if(newStrike){
  impact=chooseRoof();
  if(impact){
   channel=lightning(0,innerHeight);
   arcs=roofArcs(impact);
  }
 }
 const active=ctx && hangar.hidden;
 const detailed=flying || s*targetW/innerWidth>=.85;
 const changed=flash!==power || active && detailed && time-lastWater>=(window.touchGPU?83:50) || !active && waterTime>=0;
 flash=active?power:0;waterTime=active?time*.001:-1;
 if(changed && !document.hidden && !queued && targetW && !lightingPass && sunHour!==null && picture.hidden &&
    (!flying || paused && hangar.hidden) && !gl.isContextLost()){
  lastWater=time;reflectScene();
 }
 if(!flash || !impact)return;
 paintStrike(ctx,age);
 return paintStrike;
}
function paintStrike(ctx,age){
 const p=stormPoint(impact);
 if(!p || !exposed(impact))return;
 const [x,y,scale]=p;
 ctx.save();ctx.translate(x,y-innerHeight);ctx.globalAlpha=flash;ctx.lineJoin='round';
 ctx.shadowColor='#98baff';ctx.shadowBlur=14;ctx.strokeStyle='#779fff';ctx.lineWidth=3;ctx.stroke(channel);
 ctx.shadowBlur=4;ctx.strokeStyle='white';ctx.lineWidth=1.3;ctx.stroke(channel);
 ctx.restore();
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sqrt(flash);
 const glow=ctx.createRadialGradient(x,y,0,x,y,clamp(scale*7,10,64));
 glow.addColorStop(0,'#e8ffff');glow.addColorStop(.26,'#509cffb0');glow.addColorStop(1,'#245aff00');
 ctx.fillStyle=glow;ctx.fillRect(x-64,y-64,128,128);
 ctx.shadowColor='#66bcff';ctx.shadowBlur=6;ctx.strokeStyle='#affaff';ctx.lineWidth=1.3;
 for(const [index,arc] of arcs.entries()){
  ctx.beginPath();ctx.moveTo(x,y);
  const end=arc.length*(.75+.25*Math.cos(index*5+age*.036));
  for(let i=1;i<end;i++){
   const q=stormPoint(arc[i]);if(!q)break;
   ctx.lineTo(q[0],q[1]-Math.sin(i*7+age*.042)*1.6);
  }
  ctx.stroke();
 }
 ctx.restore();
}
