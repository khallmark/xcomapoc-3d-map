// Edges in the original view project to (x-y, (x+y)/2-z). A ring of radius
// r therefore spans 2*sqrt(2)*r pixels, not two whole collision tiles.
function rings({quad},x,y,profile,steps=48){
 for(let i=0;i<steps;i++){
  const point=(j,r,h)=>[x+r*Math.cos(j*2*Math.PI/steps),y+r*Math.sin(j*2*Math.PI/steps),h];
  const light=.9+.1*Math.sin(2*Math.PI*(i+.5)/steps);
  for(let j=1;j<profile.length;j++){
   const [r,h]=profile[j-1],[R,H,paint]=profile[j];
   quad(point(i,r,h),point(i+1,r,h),point(i+1,R,H),point(i,R,H),paint,typeof paint==='number'?light:1);
  }
 }
}
function rotunda(rows){
 const shape=model(),{quad}=shape,view=domePaint(rows);
 const extra=(rows.length-6)*16,x=-15,y=11;
 // The upper sprite has a 150px gold cap, offset 26px from the tile
 // square's center. The drum and its entrance use that same center.
 // Below the far silhouette the original view contains the rim, not gold.
 // Mirror that section from the visible half instead of stretching the rim.
 const skin=(u,v,h)=>view(102+.94*(u-x-v+y),160+extra-h+Math.abs(u-x+v-y)*.43);
 const profile=[[0,0],[49,0,87],[49,3,86],[48,3,83],[48,18+extra,228],[54,18+extra,158],
  [55,20+extra,157],[55,38+extra,159],[56,40+extra,156],[56,43+extra,154],[52,43+extra,152]];
 for(let i=1;i<=24;i++){
  const a=i*Math.PI/48;
  profile.push([52*Math.cos(a),43+extra+37*Math.sin(a),skin]);
 }
 rings(shape,x,y,profile,96);
 for(let i=0;i<48;i++){
  const point=(j,z)=>[x+48.1*Math.cos(j*Math.PI/24),y+48.1*Math.sin(j*Math.PI/24),z];
  quad(point(i,3),point(i+.44,3),point(i+.44,18+extra),point(i,18+extra),i%2?84:86);
 }
 // Close the ceiling behind the glazing at each storey of the drum.
 for(let z=18;z<=18+extra;z+=16){
  rings(shape,x,y,[[0,z],[48,z,86]]);
  if(z<18+extra)rings(shape,x,y,[[48,z-2],[50,z,157],[50,z+1,154],[48,z+1,157]]);
 }
 for(let k=0;k<4;k++){
  const pt=(u,v,h)=>{const [a,b]=turnXY(u,v,k);return [x+a,y+b,h]};
  if(k!==0){
   for(const s of [-1,1]){
    const p=(u,z)=>pt(s*u,58-u/8,z+extra);
    quad(p(0,8),p(8,17),p(8,40),p(0,47),s>0?72:70);
    quad(p(8,17),pt(s*8,46,17+extra),pt(s*8,46,40+extra),p(8,40),75);
    quad(p(0,8),pt(0,46,8+extra),pt(s*8,46,17+extra),p(8,17),74);
    quad(p(0,47),p(8,40),pt(s*8,50,40+extra),pt(0,50,47+extra),68);
   }
   continue;
  }
  for(const sign of [-1,1]){
   const a=sign*6,b=sign*27,h=extra+41;
   const front=[pt(a,56,0),pt(b*.83,56,0),pt(b,61,h),pt(a,61,h)];
   quad(...front,bedding,.54);
   quad(front[3],front[2],pt(b,46,h),pt(a,46,h),68);
   quad(pt(a,38,0),front[0],front[3],pt(a,46,h),75);
   quad(pt(b*.83,38,0),front[1],front[2],pt(b,46,h),75);
  }
  const [u,v]=pt(0,57,0);
  rings(shape,u,v,[[6,0],[6,3,32],[5,3,35],[5,37+extra,9],[6,37+extra,34],
   [6,41+extra,32],[4,43+extra,33],[0,43+extra,31]],16);
 }
 return shape;
}
function spirePodium(rows){
 const shape=model(),{quad}=shape;
 rings(shape,0,0,[[39,0],[39,3,74],[38,3,70],[38,14,72],[36,16,68],[0,16,69]]);
 for(let k=0;k<4;k++){
  // A missing glazed wing does not imply a missing diagonal fin.
  const point=(i,j)=>{
   const a=i*Math.PI/20,b=j*Math.PI/24;
   return [...turnXY(27*Math.cos(a),34+13*Math.sin(a)*Math.cos(b),k),21*Math.sin(a)*Math.sin(b)];
  };
  if(rows[0][[14,4,1,11][k]])for(let i=0;i<20;i++)for(let j=0;j<24;j++){
   const shine=Math.hypot((i-9)/10,(j-7)/9);
   const c=k===0||k===3?Math.min(229,224+Math.round(shine*4)):Math.min(229,227+Math.floor(shine*2));
   quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),c);
  }
  const corner=[15,12,0,3][k];
  const rise=rows[2][corner]?42:rows[1][corner]?30:0;
  if(!rise)continue;
  const edge=(i,side)=>{
   const a=i*Math.PI/24,u=41+14*Math.cos(a),v=side*2;
   return [...turnXY(u+v,u-v,k),rise*Math.sin(a)];
  };
  for(let i=0;i<24;i++){
   for(const s of [-1,1]){
    const a=edge(i,s),b=edge(i+1,s);
    quad([a[0],a[1],0],[b[0],b[1],0],b,a,107);
   }
   quad(edge(i,-1),edge(i+1,-1),edge(i+1,1),edge(i,1),105);
  }
 }
 return shape;
}
for(let p=10000;p<layout.length;p++){
 const t=layout[p];
 if(t===824&&layout[p-202]===832){
  let h=1;
  while(layout[p+10000*h]===835)h++;
  if(layout[p+10000*(h+3)]===868)rebuild(p-302,4,4,h+4,rotunda,v=>v>=824&&v<=874);
 }
 if(t===466&&layout[p+10000]===441)rebuild(p-101,4,4,3,spirePodium,v=>v>=442&&v<=466);
}

// Two narrow window bands per floor. The straight portions meet the corner
// arcs tangentially. Only the cap carries the gravel, never the damaged top
// painted into an intermediate floor.
function bandedTower([[t]]){
 const shape=model(),{quad}=shape,cap=t===195;
 for(let k=0;k<4;k++){
  const wall=elevation(t,k),point=(i,r,z)=>{
   const angle=i*Math.PI/12;
   const u=i<0?-9:9+(r-9)*Math.sin(angle),v=i<0?-r:-9-(r-9)*Math.cos(angle);
   return [...turnXY(u,v,k),z];
  };
  for(let i=-1;i<6;i++){
   for(let z=0;z<(cap?8:16);z+=8){
    const levels=[[0,15],[1,15,87],[2,16,84],[6,16,wall],[7,15,83],[8,15,85]];
    for(let j=1;j<levels.length;j++){
     const [a,r]=levels[j-1],[b,R,paint]=levels[j];
     quad(point(i,r,z+a),point(i+1,r,z+a),point(i+1,R,z+b),point(i,R,z+b),paint);
    }
   }
   const h=cap?8:16;
   quad([0,0,h],point(i,15,h),point(i+1,15,h),[0,0,h],cap?tilePaint(t):84);
  }
 }
 return shape;
}
function piers([[t]]){
 const shape=model(),{frustum}=shape,open=t===156||t===157;
 if(open){
  extrusion(shape,-16,16,[[-16,0],[-16,16],[-9,16],[-9,0]],[75,74,73],74);
  extrusion(shape,-16,-9,[[-9,0],[-9,16],[16,16],[16,0]],[75,74,73],74);
 }else{
  if(t===147)frustum(0,0,16,0,0,0,12,4,73,69);
  frustum(0,0,9,t===147?4:0,0,0,8,16,[228,228,224,225],82);
 }
 for(let k=0;k<4;k++){
  const [x,y]=turnXY(12,12,k);
  frustum(x,y,3.6,0,x,y,3.6,13,[75,74,72,73]);
  frustum(x,y,3.6,13,x,y,4,16,72,69);
 }
 if(t===146||t===156)frustum(0,0,16,15,0,0,16,16,83,84);
 return shape;
}
function blueVault([[t]]){
 const shape=model(),{quad}=shape,cross=t===481||t===489;
 const pt=(u,v,z)=>cross?[v,u,z]:[u,v,z];
 const curve=(u,i,r)=>pt(u,r*Math.cos(i*Math.PI/16),6+r*Math.sin(i*Math.PI/16));
 for(let i=0;i<16;i++){
  const c=[134,133,132,131,130,10,9,8,7,8,9,10,131,132,133,134][i];
  quad(curve(-16,i,10),curve(16,i,10),curve(16,i+1,10),curve(-16,i+1,10),c);
  if(t===489)for(const x of [-9,7])quad(curve(x,i,10.5),curve(x+2,i,10.5),curve(x+2,i+1,10.5),curve(x,i+1,10.5),i<8?70:68);
  for(const x of [-16,16])quad(curve(x,i,10),curve(x,i+1,10),curve(x,i+1,7),curve(x,i,7),26);
 }
 for(const s of [-1,1]){
  for(const r of [7*s,10*s])quad(pt(-16,r,0),pt(16,r,0),pt(16,r,6),pt(-16,r,6),25);
  quad(pt(-16,0,0),pt(16,0,0),pt(16,s*10,0),pt(-16,s*10,0),26);
 }
 return shape;
}
function landing([[t]]){
 const shape=model(),{frustum,quad}=shape;
 if(t===142){
  extrusion(shape,-16,16,[[-16,0],[-16,13],[16,13],[16,0]],[74,bedding,73],75);
  extrusion(shape,-7,7,[[-16,0],[-16,15],[16,15],[16,0]],[10,8,10],10);
 }else if(t===159){
  for(const z of [0,8]){
   frustum(0,0,14,z,0,0,16,z+5,[27,229,105,108]);
   frustum(0,0,16,z+5,0,0,16,z+8,[147,26,27,87],slateRoof);
  }
 }else if(t===226){
  frustum(0,0,16,0,0,0,16,4,24,whiteRoof);
  capsule(shape,-9,9,6,[4,12,14],[11,22],whiteRoof);
 }else if(t===717||t===718){
  const side=t===717?-1:1;
  for(const x of [-14,13])frustum(x,14*side,1,0,x,14*side,1,6,27);
  extrusion(shape,-16,16,[[9*side,3],[9*side,7],[16*side,10],[16*side,3]],[24,whiteRoof,26],26);
 }else if(t===469||t===413){
  extrusion(shape,-16,16,[[-16,0],[-16,16],[t===413?-12:-9,16],[t===413?8:-9,0]],26,24);
 }else if(t===751){
  rings(shape,0,0,[[15,0],[15,3,84],[9,3,67],[8,7,24],[5,10,20],[0,11,18]],24);
  for(const x of [-10,0,10])frustum(x,0,1.5,3,x,0,.4,16,84);
 }else{
  frustum(0,0,16,0,0,0,16,16,[87,86,84,85],steelRoof);
  for(const s of [-1,1])for(const z of [1,13])quad([-16,16.1*s,z],[16,16.1*s,z],[16,16.1*s,z+2],[-16,16.1*s,z+2],26);
 }
 return shape;
}
// The shorter lanterns omit the pedestal and sometimes the white tip.
// The tall version repeats its two-storey light rather than stretching it.
function lantern(rows){
 const shape=model(),{quad}=shape,h=16*rows.length,tip=rows.at(-1)[0]===884;
 const shoulder=h-(tip?18:8);
 const profile=[[10,0]];
 for(let z=shoulder%32;z<shoulder;z+=32){
  if(z>0)profile.push([10,z,22]);
  profile.push([12,z,109],[12,z+2,33],[10,z+5,106]);
 }
 profile.push([10,shoulder,21],[9,shoulder+3,109],[8,shoulder+4,33],[7,h-3,18],[4,h-1,17],[0,h,16]);
 rings(shape,0,0,profile,24);
 for(let k=0;k<4;k++)for(let i=0;i<8;i++){
  const point=(j,u,v)=>{
   const a=j*Math.PI/16;
   return [...turnXY((u===0?5:10+u*Math.cos(a)),v,k),Math.pow(Math.sin(a),3)*(h-4)];
  };
  for(const s of [-1,1]){
   const p=(j,u)=>point(j,u,s*(u===6?0:3));
   quad(p(i,0),p(i,5),p(i+1,5),p(i+1,0),109);
   quad(p(i,5),p(i,6),p(i+1,6),p(i+1,5),s>0?106:108);
  }
 }
 return shape;
}
// Larger gardens are built in alternating one-tile strips. A violet strip
// carries the arch and buttresses, a green one carries a lower lantern.
function gardenStrip([[t]]){
 const shape=model(),{quad}=shape,arch=t===393;
 function greenhouse(y,h,r,paint){
  const profile=[[y-r,0],[y-r,h-5],[y-r*.75,h-2],[y,h],[y+r*.75,h-2],[y+r,h-5],[y+r,0]];
  extrusion(shape,-16,16,profile,[108,paint,paint,paint,paint,108],26);
  for(const x of [-16.08,16.08])for(let u=y-r+2;u<y+r-2;u+=6){
   const right=Math.min(u+5,y+r-1);
   for(let z=2;z<h-6;z+=10){
    const high=Math.min(z+9,h-6);
    quad([x,u,z],[x,right,z],[x,right,high],[x,u,high],x>0?228:229);
   }
  }
 }
 for(const y of [-36,-12,12,36])greenhouse(y,24,12,greenRoof);
 if(arch)extrusion(shape,-11,11,[[-64,0],[-42,34],[-12,36],[12,36],[42,34],[64,0]],violetRoof,156);
 greenhouse(0,arch?63:42,11,arch?violetRoof:greenRoof);
 return shape;
}
function furnaceBank(rows){
 const shape=model(),{quad,frustum}=shape,depth=rows[0].length/3;
 // Use a clean patch of the terracotta panel, clear of the broken edges.
 const panel=tilePaint(672);
 // A common spine passes through every bank, with the stacks opening
 // onto it. The short plant has no intermediate banks.
 const end=16*depth;
 extrusion(shape,-12,12,[[12-end,0],[12-end,44],[end-12,44],[end-12,0]],[26,steelRoof,26],26);
 for(let j=0;j<depth;j++){
  if(rows[2][3*j+1]!==698&&rows[2][3*j+1]!==673)continue;
  const y=16+32*j-end;
  const red=(u,v)=>panel(u*.10-4,(v-y)*.16+5,11);
  extrusion(shape,-25,25,[[y-24,0],[y-24,43],[y,43],[y+24,43],[y+24,0]],[87,red,steelRoof,87],27);
  for(const s of [-1,1]){
   for(let i=0;i<12;i++){
    const point=(a,z)=>[s*(25+22*Math.sin(a*Math.PI/12)),y+24*Math.cos(a*Math.PI/12),z];
    const top=a=>21+10*Math.sin(a*Math.PI/12);
    quad(point(i,0),point(i+1,0),point(i+1,top(i+1)),point(i,top(i)),i===0||i===11?27:224+Math.floor(i/2));
    quad(point(i,top(i)),point(i+1,top(i+1)),point(i+1,43),point(i,43),87);
    quad([s*25,y,43.1],point(i,43),point(i+1,43),[s*25,y,43.1],red);
   }
   frustum(34*s,y-17,6,35,34*s,y-17,6,44,182,36);
  }
  const rim=rows[3][3*j+1]===675?70:64;
  rings(shape,0,y-8,[[14,44],[12,52,147],[12,rim-5,244],[14,rim,87],[12,rim,85],[10,46,244],[0,46,244]],32);
  frustum(0,y+19,12,43,0,y+19,12,51,87);
  frustum(0,y+19,14,51,0,y+19,1,59,[21,22,18,19],17);
  if(j+3===depth){
   // The last hall ends in a glazed entrance, not another pipe span.
   for(let i=0;i<24;i++){
    const pt=(a,z)=>[6+23*Math.cos(a*Math.PI/24),y+22+35*Math.sin(a*Math.PI/24),z];
    quad(pt(i,0),pt(i+1,0),pt(i+1,23),pt(i,23),224+Math.floor(i/4));
    quad(pt(i,23),pt(i+1,23),pt(i+1,42),pt(i,42),87);
    quad([6,y+22,42],pt(i,42),pt(i+1,42),[6,y+22,42],steelRoof);
   }
  }
  if(j+3<depth)for(let i=0;i<16;i++){
   const p=(a,v)=>[5*Math.cos(a*Math.PI/8),v,48+5*Math.sin(a*Math.PI/8)];
   quad(p(i,y+23),p(i+1,y+23),p(i+1,y+81),p(i,y+81),[87,86,85,145,85,86,87,244][i%8]);
  }
 }
 return shape;
}
function terminalWing(rows){
 const shape=model(),{quad,frustum}=shape,half=rows[0].length*16;
 extrusion(shape,-half,half,[[-15,0],[-15,77],[-13,80],[13,80],[15,77],[15,0]],[27,24,steelRoof,24,27],26);
 for(let x=96-half;x<half-32;x+=128){
  capsule(shape,x-48,x+48,12,[80,88,93],[26,24],steelRoof);
  for(const a of [x-38,x,x+38])frustum(a,0,5,93,a,0,8,102,73,69);
  for(const s of [-1,1]){
   for(const d of [14,24,34,44]){
    const u=x+d*s;
    quad([u-3,15.2,0],[u+3,15.2,0],[u+3,15.2,17+d*.55],[u-3,15.2,17+d*.55],225);
   }
   for(const z of [54,57])quad([x,15.2,z],[x+s*64,15.2,z],[x+s*64,15.2,z+3],[x,15.2,z+3],z===54?73:69);
   const arch=(j,r)=>[x+s*r*Math.cos(j*Math.PI/16),16.2,69+r*Math.sin(j*Math.PI/16)];
   for(let j=0;j<8;j++)quad(arch(j,3),arch(j,10),arch(j+1,10),arch(j+1,3),71);
   quad([x+s*3,16.2,63],[x+s*10,16.2,63],[x+s*10,16.2,69],[x+s*3,16.2,69],71);
  }
  quad([x-9,15.3,0],[x+9,15.3,0],[x+9,15.3,20],[x-9,15.3,20],224);
 }
 return shape;
}
function watchtower(){
 const shape=model(),{quad,frustum}=shape;
 frustum(0,-16,13,0,0,-16,13,110,[147,27,26,147]);
 for(let k=0;k<4;k++){
  const p=(u,z)=>{const [x,y]=turnXY(u,-13.2,k);return [x,y-16,z]};
  quad(p(-5,86),p(5,86),p(11,110),p(-11,110),k%2?11:8);
 }
 frustum(0,-16,15,110,0,-16,16,112,147,steelRoof);
 extrusion(shape,-10,10,[[-5,64],[-5,70],[28,67],[28,65],[0,64]],[26,steelRoof,26,27],26);
 return shape;
}
function approach(rows){
 const shape=model(),offset=rows.length===2?16:0;
 if(offset){
  extrusion(shape,-30,30,[[-32,0],[-32,10],[-8,10],[0,5],[0,0]],[26,steelRoof,20,24],26);
  for(const x of [-14,0,14])shape.frustum(x,-10,2,10,x,-31,1,25,[74,72,68,66],68);
 }
 for(const s of [-1,1]){
  const paint=tilePaint(s<0?354:355);
  extrusion(shape,16*s-16,16*s+16,[[offset-16,0],[offset-16,5],[offset+16,1],[offset+16,0]],
   [24,(x,y,z)=>paint(x-16*s,y-offset,z),24],26);
 }
 return shape;
}
// The two cross-links are suspended between adjacent works at different
// heights. Never fill the air between them with a solid foundation.
function crossLink([[t]]){
 const shape=model(),h=t===400?2:0;
 extrusion(shape,-6,6,[[-16,h],[-16,h+5],[16,h+5],[16,h]],[26,steelRoof,26],26);
 shape.quad([-6,-16,h],[6,-16,h],[6,16,h],[-6,16,h],27);
 return shape;
}
function plinth(rows){
 const shape=model(),h=16*rows.length;
 shape.frustum(0,0,16,0,0,0,16,h-2,[87,86,84,85]);
 shape.frustum(0,0,16,h-2,0,0,16,h,26,masonry);
 if(rows[0][0]===590)for(const z of [0,16]){
  extrusion(shape,-16,16,[[13,z],[13,z+12],[16.2,z+12],[16.2,z]],[27,25,225],26);
 }
 return shape;
}
for(let p=10000;p<layout.length;p++){
 const t=layout[p];if(!t||replaced.has(p))continue;
 if(t===889||t===887||t===885){
  let q=p+10000;
  while(layout[q]>=884&&layout[q]<=889)q+=10000;
  if(layout[q-10000]===884||layout[q-10000]===885)rebuild(p,1,1,(q-p)/10000,lantern);
 }
 if(t===393&&layout[p+300]===392||t===397&&layout[p+300]===394)
  rebuild(p,1,4,4,gardenStrip,v=>v===356||v===357||v>=370&&v<=397);
 if(t===688&&layout[p+20000]===694){
  let q=p+301;
  while(layout[q]===678)q+=300;
  if(layout[q]===659)rebuild(p,3,1+(q-p-1)/100,layout[q+39800]===676?5:4,furnaceBank,v=>debris(v)||v>=657&&v<=702);
 }
 if(t===516&&layout[p+60000]===507)rebuild(p,1,2,7,watchtower,v=>v>=507&&v<=516&&v!==509);
 if(t===552&&layout[p+1]===559){
  let q=p+1;
  while(layout[q]===559&&layout[q+3]===562)q+=4;
  if(layout[q]===563)rebuild(p,q-p+1,1,7,terminalWing,v=>v>=517&&v<=563);
 }
 if(t===354&&layout[p+1]===355){
  if(layout[p-100]===351&&!replaced.has(p-100))rebuild(p-100,2,2,2,approach,v=>v>=344&&v<=355);
  else rebuild(p,2,1,1,approach);
 }
 if(t===590&&layout[p+10000]===585)rebuild(p,1,1,2,plinth);
}
const singleCells=new Map();
for(const t of [195,196])singleCells.set(t,bandedTower);
for(const t of [146,147,156,157])singleCells.set(t,piers);
for(const t of [481,483,489,491])singleCells.set(t,blueVault);
for(const t of [400,409])singleCells.set(t,crossLink);
for(const t of [142,159,226,413,469,607,717,718,751])singleCells.set(t,landing);
for(let p=10000;p<layout.length;p++){
 if(replaced.has(p)||!isPart(p))continue;
 const t=layout[p],build=singleCells.get(t);
 if(build)rebuild(p,1,1,1,build);
 if(t===356||t===357||t===363){
  let q=p+10000;
  while(!replaced.has(q)&&[356,357,363].includes(layout[q]))q+=10000;
  rebuild(p,1,1,(q-p)/10000,plinth);
 }
}
