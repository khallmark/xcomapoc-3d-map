// City units already include VELOCITY_SCALE_CITY (32,32,16). The explorer
// drops the native border and first floor, so level 6 is centered at Z=88.
function encounter(height,downtown,random=Math.random){
 const level=z=>1+Math.floor(z/16),center=l=>16*l-8;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const heading=(a,b)=>Math.atan2(a.y-b.y,a.x-b.x);
 const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const tile=p=>(p.x>>5)+100*(p.y>>5)+10000*level(p.z);
 const actors=[],pulses=[];
 let ticks=0,remainder=0;

 // Both exports have the rendered skyline, but only the private build has
 // occupancy masks. Cache 4x4 maxima for swept hull and sight checks.
 const roofs=new Uint8Array(800*800);
 for(let y=0;y<3200;y++)for(let x=0;x<3200;x++){
  const k=(y>>2)*800+(x>>2);
  roofs[k]=Math.max(roofs[k],height[3200*y+x]);
 }
 function clear(x,y,z,r){
  if(x-r<0||y-r<0||x+r>=3200||y+r>=3200||z>=192||z<0)return false;
  for(let j=(y-r)>>2;j<=(y+r)>>2;j++)for(let i=(x-r)>>2;i<=(x+r)>>2;i++){
   if(roofs[j*800+i]>z-Math.min(r,8))return false;
  }
  return true;
 }
 function corridor(a,b,r){
  const steps=Math.ceil(distance(a,b)/3);
  for(let i=1;i<=steps;i++){
   const t=i/steps;
   if(!clear(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t,r))return false;
  }
  return true;
 }
 function visible(v,target){
  if(!corridor(v,target,0))return false;
  const dx=target.x-v.x,dy=target.y-v.y,dz=target.z-v.z;
  for(const a of actors){
   if(a===v||a===target)continue;
   const t=((a.x-v.x)*dx+(a.y-v.y)*dy+(a.z-v.z)*dz)/(dx*dx+dy*dy+dz*dz);
   if(t>0&&t<1&&Math.abs(a.z-v.z-dz*t)<8&&Math.hypot(a.x-v.x-dx*t,a.y-v.y-dy*t)<a.radius)return false;
  }
  return true;
 }
 // Reserve the next segment as well as the current tile. A sidestep can
 // cross a neighbor's path even if both destinations are free.
 function available(v,p){
  for(const other of actors){
   if(other===v)continue;
   const q=other.goal||other;
   if(tile(p)===tile(other)||tile(p)===tile(q))return false;
   const gap=v.radius+other.radius;
   if(Math.max(v.x,p.x)+gap<Math.min(other.x,q.x)||Math.min(v.x,p.x)-gap>Math.max(other.x,q.x)||
      Math.max(v.y,p.y)+gap<Math.min(other.y,q.y)||Math.min(v.y,p.y)-gap>Math.max(other.y,q.y)||
      Math.max(v.z,p.z)+16<Math.min(other.z,q.z)||Math.min(v.z,p.z)-16>Math.max(other.z,q.z))continue;
   for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
    const dx=v.x+(p.x-v.x)*i/4-other.x-(q.x-other.x)*j/4;
    const dy=v.y+(p.y-v.y)*i/4-other.y-(q.y-other.y)*j/4;
    const dz=v.z+(p.z-v.z)*i/4-other.z-(q.z-other.z)*j/4;
    if(dx*dx+dy*dy<gap*gap&&Math.abs(dz)<16)return false;
   }
  }
  return corridor(v,p,v.radius);
 }

 // ISO non-4 UFO2P.EXE, vehicle records at 0x189c8c. Loaded speeds
 // include the default engines and VehicleType's light-load bonus.
 function spawn(model,x,y,speed,aggression,range,radius){
  const v={model,x:32*(downtown[0]+x)+16,y:32*(downtown[1]+y)+16,z:center(6),
   speed,aggression,range,radius,altitude:6,mode:1,turn:speed*Math.PI/(36*32*1.5),
   angle:model==='scout'?-Math.PI/2:Math.PI/2,bank:0,pitch:0,goal:null,target:null,
   action:'Patrol',nextAction:0,nextPulse:0};
  while(v.z<center(12)&&!clear(v.x,v.y,v.z,radius))v.z+=16;
  actors.push(v);
  return v;
 }
 const bike=spawn('bike',0,5,14,120,350,5),valk=spawn('valk',1,3,13,350,600,17);
 spawn('hawk',-1,2,14,450,700,17);
 const scout=spawn('scout',0,-5,12,550,300,21);
 function acquire(v){
  let best=v.range;
  for(const other of actors){
   if((other===scout)===(v===scout)||!other.aggression)continue;
   const d=distance(v,other);
   if(d<best){best=d;v.target=other}
  }
 }
 function neighbor(p,i,j,k){
  return {x:((p.x>>5)+i)*32+16,y:((p.y>>5)+j)*32+16,z:center(level(p.z)+k)};
 }
 // Bounded A* toward the target's column at our own altitude. Keep only
 // the first hop: the target and the other craft can move before arrival.
 function route(v,target){
  const tx=target.x>>5,ty=target.y>>5;
  const remaining=p=>Math.hypot((p.x>>5)-tx,(p.y>>5)-ty,level(p.z)-v.altitude);
  const open=[{p:v,cost:0}],costs=new Map([[tile(v),0]]);
  let closest=Infinity,step;
  for(let n=0;n<80&&open.length;n++){
   let index=0;
   for(let i=1;i<open.length;i++)if(open[i].score<open[index].score)index=i;
   const {p,cost,first}=open[index];open[index]=open[open.length-1];open.pop();
   if(cost>costs.get(tile(p)))continue;
   const left=remaining(p);
   if(first&&left<closest){closest=left;step=first}
   if(first&&(left===0||v.target&&left<=1&&level(p.z)===v.altitude))break;
   for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    if(!i&&!j&&!k)continue;
    const q=neighbor(p,i,j,k),id=tile(q),h=level(q.z);
    const toward=h===v.altitude||Math.sign(v.altitude-h)===k;
    const bias=toward ? .5 : 0;
    const g=cost+Math.sqrt(i*i+j*j+k*k)-bias;
    if(costs.get(id)<=g||!clear(q.x,q.y,q.z,v.radius))continue;
    if(first?!corridor(p,q,v.radius):!available(v,q))continue;
    costs.set(id,g);open.push({p:q,cost:g,score:g+remaining(q),first:first||q});
   }
  }
  return step;
 }
 function sidestep(v,preferred){
  let best=Infinity,step;
  for(let i=0;i<6;i++){
   const q={x:v.x+64*random()-32,y:v.y+64*random()-32,z:v.z+16*Math.sign(v.altitude-level(v.z))};
   const error=Math.abs(distance(q,v.target)-preferred);
   if(error<best&&tile(q)!==tile(v)&&available(v,q)){best=error;step=q}
  }
  return step;
 }
 function dodge(v){
  if(!v.aggression||random()>=[.1,.5,.8,1][v.mode])return;
  const threat=pulses.find(p=>p.target===v&&distance(v,p.to)<v.radius);
  if(!threat)return;
  const choices=[];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   if(i||j){
    const a=Math.abs(delta(Math.atan2(j,i)-heading(threat.from,v)));
    if(a<Math.PI/2||a>Math.PI*.75)continue;
   }
   for(let k=-1;k<=1;k++){
    const q=neighbor(v,i,j,k);
    if((i||j||k)&&available(v,q))choices.push(q);
   }
  }
  return choices[Math.floor(random()*choices.length)];
 }
 function decide(v){
  if(!v.target){
   v.action='Patrol';
   if(!v.waypoint||tile(v.waypoint)===tile(v)){
    v.waypoint={x:32*(downtown[0]+random()*24-12),y:32*(downtown[1]+random()*24-12),z:center(v.altitude)};
   }
   return route(v,v.waypoint);
  }
  if(ticks>=v.nextAction){
   v.nextAction=ticks+36;
   const step=dodge(v);
   if(step){v.action='Dodging';return step}
  }
  const preferred=v.range/[4,3,2,1.5][v.mode];
  if(distance(v,v.target)<preferred&&visible(v,v.target)){
   v.action='Sidestep';
   return sidestep(v,preferred);
  }
  v.action='Pursuit';
  return route(v,v.target);
 }
 // FlyingVehicleMover advances facing and translation independently. A
 // short hop with a long turn slows down for the whole leg, not each frame.
 function startLeg(v,p){
  const d=distance(v,p),yaw=p.x===v.x&&p.y===v.y?v.angle:heading(v,p);
  const a=delta(yaw-v.angle),omega=Math.sign(a)*Math.min(v.turn,Math.abs(a));
  const turns=omega?Math.floor(a/omega):0;
  let speed=v.speed/36;
  if(Math.max(Math.floor(d/speed)-5,2)<turns)speed*=Math.abs(omega)*38.893;
  v.goal={...p,yaw,omega,turns,speed,move:Math.floor(d/speed)};
 }
 function move(v){
  const p=v.goal;
  if(!p)return;
  // Ease into the sprite's bank state instead of snapping the 3D mesh.
  v.bank+=((p.turns?-Math.sign(p.omega)*.35:0)-v.bank)*.1;
  v.pitch+=((!p.turns&&p.move?Math.sign(p.z-v.z)*.24:0)-v.pitch)*.1;
  if(p.turns){
   p.turns--;
   if(p.turns)v.angle+=p.omega;
   else{v.angle=p.yaw;v.nextAction=ticks}
  }
  if(p.move>1){
   const u=p.speed/distance(v,p);
   v.x+=(p.x-v.x)*u;v.y+=(p.y-v.y)*u;v.z+=(p.z-v.z)*u;p.move--;
  }else{v.x=p.x;v.y=p.y;v.z=p.z;p.move=0}
  if(!p.turns&&!p.move){v.goal=null;v.bank=v.pitch=0}
 }
 function pilot(v,controls){
  v.goal=null;v.bank=v.pitch=0;v.action='Manual';
  controls.angle+=controls.turn*v.turn;
  v.angle+=Math.max(-v.turn,Math.min(v.turn,delta(controls.angle-v.angle)));
  const d=v.speed/36/(Math.hypot(controls.forward,controls.up)||1);
  const q={x:v.x-Math.cos(v.angle)*controls.forward*d,y:v.y-Math.sin(v.angle)*controls.forward*d,z:v.z+controls.up*d};
  if(available(v,q))Object.assign(v,q);
 }
 function advance(dt,controls,paused=false){
  remainder+=dt*144;
  const count=Math.floor(remainder+1e-9);remainder-=count;
  for(let i=0;i<count;i++){
   if(controls)pilot(controls.v,controls);
   if(paused)continue;
   ticks++;
   while(pulses.length&&pulses[0].end<=ticks)pulses.shift();
   for(const v of actors){
    if(!v.target)acquire(v);
    if(v!==controls?.v){
     if(!v.goal&&ticks>=(v.retry||0)){
      const p=decide(v);
      if(p)startLeg(v,p);else v.retry=ticks+36;
     }
     move(v);
    }
    // Illustrative contact effects only. No timed kills or damage model.
    if(ticks>=v.nextPulse&&v.target&&v.mode!==3){
     v.nextPulse=ticks+144;
     if(distance(v,v.target)<v.range&&visible(v,v.target)){
      const point=({x,y,z})=>({x,y,z});
      pulses.push({from:point(v),to:point(v.target),target:v.target,source:v,end:ticks+72});
     }
    }
   }
  }
 }
 return {bike,valk,scout,actors,pulses,advance,heading,get ticks(){return ticks}};
}
