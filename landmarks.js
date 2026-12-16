// A destination is a camera, not a building record. The same structure can
// move, change elevation or appear several times between difficulties.
const views={};
function frameLot(key,index){
 const [x,X,y,Y]=lots[index];
 let top=16;
 for(let j=y*32;j<(Y+1)*32;j++)for(let i=x*32;i<(X+1)*32;i++)top=Math.max(top,height[j*3200+i]);
 const span=(X-x+Y-y+2)*23;
 views[key]=[16*(x+X+1),16*(y+Y+1),top*.5+10,span*1.24,span*.6+top*1.22,30,31];
}
function focusTile(key,tile,width,depth,dz,yaw=45,pitch=30){
 const p=layout.indexOf(tile);
 if(p<0)return;
 const item=modules.get(p);
 const x=item?.x??32*(p%100)+16,y=item?.y??32*(Math.floor(p/100)%100)+16;
 views[key]=[x,y,Math.floor(p/10000)*16+dz,width,depth,yaw,pitch];
}
if(number===1){
 for(const id of [3,18,38,50,52,53,62,20,37,2,9,44,30,35,4])frameLot(id,id);
 Object.assign(views,{
  tubes:[1984,569.6,40,282,188,32,33],transfer:[2448,1008,42,143,106,43,31],
  lift:[1276.8,2201.6,48,163,121,58,31],ramp:[1680,1872,24,120,90,23,25],
  vents:[2576,2800,51,148,112,45,31],park:[2192,1024,23,190,150,45,30],
  57:[2612,460,42,272,226,45,30],25:[2288,2720,66,485,360,45,31]
 });
}else{
 for(const [key,tile] of Object.entries({3:204,38:161,50:246,52:401,53:319,62:362,57:694,
                                         20:573,25:908,37:832,2:145,9:652,44:527,30:926,35:417})){
  const lot=footprints[layout.indexOf(tile)%10000]-1;
  if(lot>=0)frameLot(key,lot);
 }
 focusTile('tubes',73,282,188,6,32,33);
 focusTile('transfer',90,143,106,26,43,31);
 focusTile('lift',74,163,121,8,58,31);
 focusTile('ramp',54,120,90,8,23,25);
 focusTile('park',96,190,150,7);
 focusTile('vents',122,148,112,-13,45,31);
}
focusTile('1',781,340,282,40);
if(layout.includes(504))focusTile('terminal',504,366,242,57,70,23);
else focusTile('terminal',527,366,242,-39,70,23);
