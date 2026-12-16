// Each shape is keyed by the actual tiles, never by a parcel number.
const architecture=new Set(),patterns=new Map();
function rebuild(p,n,m,h,build,include){
 if(p<10000||p%100+n>100||Math.floor(p/100)%100+m>100||p+10000*(h-1)>=layout.length)return;
 const cells=[],rows=[];
 for(let z=0;z<h;z++){
  const row=[];
  for(let y=0;y<m;y++)for(let x=0;x<n;x++){
   const q=p+x+100*y+10000*z;
   if(include&&!include(layout[q],z)){row.push(0);continue}
   if(!layout[q]||replaced.has(q))return;
   cells.push(q);row.push(layout[q]);
  }
  rows.push(row);
 }
 if(!cells.length)return;
 const key=rows.join('|');
 if(!patterns.has(key))patterns.set(key,clad(build(rows)));
 const item=place(patterns.get(key),p,0,0,16*Math.hypot(n,m)+2);
 item.x+=16*(n-1);item.y+=16*(m-1);
 for(const q of cells){architecture.add(q);replaced.add(q);modules.set(q,item)}
}
// Project the two real exposures and turn them as a pair for the back.
function facade(view,u,v){
 const front=(x,y,z)=>view(u+x-y,v+(x+y)*.5-z),back=(x,y,z)=>front(-x,-y,z);
 return {front,back,walls:[back,front,front,back]};
}
function pitched(shape,profile,depth,front,back){
 const {quad}=shape;
 for(let i=1;i<profile.length;i++){
  const [x,z]=profile[i-1],[X,Z]=profile[i];
  quad([x,-depth,z],[X,-depth,Z],[X,depth,Z],[x,depth,z],x<0?back:front,x<0?1.06:1);
  for(const y of [-depth,depth])quad([x,y,0],[X,y,0],[X,y,Z],[x,y,z],y>0?front:back,y>0?1:.87);
 }
 for(const [x,z] of [profile[0],profile.at(-1)])quad([x,-depth,0],[x,depth,0],[x,depth,z],[x,-depth,z],x>0?front:back,x>0?1:1.08);
}
function littleRoof([[t]]){
 const shape=model(),{front,back,walls}=facade(stack(t),32,32);
 if(t===160){
  shape.frustum(0,0,16,0,0,0,16,3,walls,front);
  for(let k=0;k<4;k++){
   const edge=(x,y,z)=>[...turnXY(x,y,k),z];
   shape.quad(edge(-16,-16,3),edge(16,-16,3),edge(15,-15,4),edge(-15,-15,4),107);
   shape.quad(edge(-15,-15,4),edge(15,-15,4),edge(14,-14,3),edge(-14,-14,3),108);
  }
 }else if(t===896){
  shape.frustum(0,0,15,0,0,0,15,5,walls);
  shape.frustum(0,0,16,5,0,0,16,6,walls);
  shape.frustum(0,0,16,6,0,0,0,10,front);
 }else{
  const half=t===144?[[0,16],[5,15.5],[9,14],[12,11.5],[14,8],[14,4],[16,4]]:
   t===145?[[0,12],[2,11],[3,9],[13,4],[16,4]]:[[0,16],[2,15],[9,8],[16,6]];
  pitched(shape,half.slice(1).reverse().map(([x,z])=>[-x,z]).concat(half),16,front,back);
 }
 return shape;
}
function warehouse(rows){
 const n=rows[0].length/2;
 const padded=rows.map(row=>row.flatMap((t,i)=>i%2?[t,...Array(n-2).fill(0)]:[t]));
 const shape=model(),{front,back}=facade(composite(padded,n),32+16*n,64+8*n);
 pitched(shape,[[-32,30],[-27,34],[-16,40],[0,44],[16,40],[27,34],[32,30]],16*n,front,back);
 return shape;
}
function skylights(rows){
 const shape=model(),{front,back,walls}=facade(composite(rows,2),64,64);
 shape.frustum(0,0,26,0,0,0,26,33,walls);
 shape.frustum(0,0,28,33,0,0,28,34,walls);
 shape.frustum(0,0,28,34,0,0,0,40,[back,front,front,back]);
 for(const y of [-16,16])shape.frustum(3,y,7,35,3,y,5,40,19,17);
 return shape;
}
function louvers(){
 const shape=model(),{quad,frustum}=shape,{front,walls}=facade(stack(206),32,32);
 frustum(0,0,16,0,0,0,16,3,walls,(x,y)=>front(x,y,3));
 // Three equal curved cowls stand on each fortress roof. The collision
 // data represents all three as a single rectangular step.
 for(const y of [-10,0,10]){
  const profile=[[-10,3],[-10,10],[-9,14],[-7,16],[-4,16],[0,14],[3,10],[4,7],[4,3]];
  for(let i=1;i<profile.length;i++){
   const [x,z]=profile[i-1],[X,Z]=profile[i];
   quad([x,y-2,z],[x,y+2,z],[X,y+2,Z],[X,y-2,Z],[0,87,85,84,193,194,195,146,147][i]);
   for(const d of [-2,2])quad([x,y+d,3],[X,y+d,3],[X,y+d,Z],[x,y+d,z],d>0?85:87);
  }
 }
 return shape;
}
function cornerBays(){
 const shape=model(),{frustum}=shape,{walls,front}=facade(stack(900),32,32);
 frustum(0,0,16,0,0,0,16,4,walls,122);
 frustum(0,0,13,4,0,0,13,13,walls,121);
 for(let k=0;k<4;k++){
  const [x,y]=turnXY(10,10,k);
  const bay=(a,b,h)=>{
   const [u,v]=turnXY(a,b,(4-k)%4);return front(u,v,h);
  };
  frustum(x,y,5.7,4,x,y,5.7,10,bay);
  frustum(x,y,5.7,10,x,y,4.7,13,bay);
  frustum(x,y,4.7,13,x,y,3,14.5,bay,121);
 }
 return shape;
}
function octagon(){
 const shape=model(),{quad}=shape,{walls,front}=facade(stack(899),32,32);
 for(let k=0;k<4;k++){
  const p=(x,y,z)=>[...turnXY(x,y,k),z];
  for(const [a,b] of [[[-9,-16],[9,-16]],[[9,-16],[16,-9]]]){
   quad(p(...a,0),p(...b,0),p(...b,16),p(...a,16),walls[k]);
   quad([0,0,16],p(...a,16),p(...b,16),[0,0,16],front);
  }
 }
 return shape;
}
// Each gallery end is two quarter turns of the same glass vault. Sweep its
// section along a line or around a corner, continuing the gold ribs at joins.
function gallery([[t]]){
 const family=galleryTiles.findIndex(row=>row.includes(t));
 const k=galleryTiles[family].indexOf(t),corner=family%2===0,cap=family<2;
 const shape=model(),steps=corner?24:3;
 const plinth=family>=4;
 const profile=cap?Array.from({length:17},(_,i)=>[32*Math.sin(i*Math.PI/32),2+14*Math.cos(i*Math.PI/32)]):
  plinth?[[0,16],[32,16],[32,14],[31,13],[31,3],[32,2]]:[[0,16],[27,16],[30,15.6],[31.5,14.4],[32,12],[32,2]];
 profile.push([32,0]);
 const lit=cap?[225,225,225,225,225,225,224,224,226,226,225,225,224,225,226,226]:[225,226,226,225,226];
 const shade=cap?[225,226,226,227,228,228,229,229,229,228,227,226,226,227,228,229]:[225,226,227,228,229];
 function point(i,[r,z]){
  const a=i*Math.PI/(2*steps);
  return corner?[r*Math.cos(a)-16,r*Math.sin(a)-16,z]:[r-16,[-16,-14,14,16][i],z];
 }
 for(let i=0;i<steps;i++){
  // Pick the exposure at the middle of each curved panel before cladding it.
  const a=(corner?(i+.5)/steps:0)*Math.PI/2+k*Math.PI/2;
  const dark=clamp(.5+.55*(Math.cos(a)-Math.sin(a)),0,1);
  const band=(lo,hi)=>Math.round(lo+(hi-lo)*dark);
  const frame=i===0||i===steps-1;
  for(let j=1;j<profile.length;j++){
   const p=profile[j-1],q=profile[j];
   let color;
   if(plinth)color=j===4&&!frame?band(225,229):band(67,70);
   else if(q[1]===0)color=band(70,74);
   else if(frame||cap&&(j===1||j===16))color=band(68,69);
   else color=band(lit[j-1],shade[j-1]);
   shape.quad(point(i,p),point(i+1,p),point(i+1,q),point(i,q),color);
  }
 }
 for(const i of [0,steps])for(let j=1;j<profile.length;j++){
  const p=profile[j-1],q=profile[j];
  shape.quad(point(i,p),point(i,q),point(i,[q[0],0]),point(i,[p[0],0]),i?69:75);
 }
 // Composite placement uses map orientation. Rotate only after sampling the local glass bands.
 const v=shape.vertices;
 for(let i=0;i<v.length;i+=8)[v[i],v[i+1]]=turnXY(v[i],v[i+1],k);
 return shape;
}
function greenSpire(rows){
 const shape=model(),{quad}=shape,view=stack(...rows.flat());
 // The white lanterns and red lips repeat between four leaf-shaped ribs.
 for(let k=0;k<4;k++){
  const pt=(a,r,z)=>[...turnXY(r*Math.cos(a),r*Math.sin(a),k),z];
  const profile=[[0,12],[14,12],[16,14],[18,14],[20,10],[45,10],[48,12],[50,12],[52,9],[69,9],[71,12],[73,12],[76,9],[81,8],[83,9],[84,9],[89,7],[95,2],[96,0]];
  for(let i=0;i<8;i++)for(let j=1;j<profile.length;j++){
   const [z,r]=profile[j-1],[Z,R]=profile[j];
   const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
   const paint=(x,y,h)=>{
    const [u,v]=turnXY(x,y,(4-k)%4);
    return view(34+(u-v)*.83,112+(u+v)*.5-h);
   };
   const surface=Z>=89?(i<4?207:209):[18,50,73,84].includes(Z)?32:paint;
   quad(pt(a,r,z),pt(b,r,z),pt(b,R,Z),pt(a,R,Z),surface,[1,.94,.84,.93][k]);
  }
  const outline=[[0,15],[12,16],[55,16],[65,14],[72,11],[79,6]];
  for(let j=1;j<outline.length;j++){
   const [z,r]=outline[j-1],[Z,R]=outline[j],pt=(u,v,h)=>[...turnXY(u,v,k),h];
   for(const d of [-1,1]){
    quad(pt(5,3*d,z),pt(r,3*d,z),pt(R,3*d,Z),pt(5,3*d,Z),d<0?109:108);
    quad(pt(r,3*d,z),pt(r+1,0,z),pt(R+1,0,Z),pt(R,3*d,Z),j>3?106:109,d<0?.86:1);
   }
  }
 }
 return shape;
}
function goldSpire(rows){
 const shape=model(),{quad,frustum}=shape,view=composite(rows,2);
 const profile=[[0,22],[55,22],[58,21],[60,20],[61,27],[65,27],[106,23],[111,22],[112,20]];
 for(let k=0;k<4;k++){
  const pt=(x,y,z)=>[...turnXY(x,y,k),z];
  // Carry a whole corner around the shaft. Use the same local highlights
  // on each petal but separate the gold and green regions at the rim.
  const skin=(x,y,h)=>{
   const [u,v]=turnXY(x,y,(4-k)%4);
   return view(64+clamp((u-v)*.88,-25,25),clamp(169+(u+v)/2-h,54,162));
  };
  function corner(r,z,j){
   const a=j*Math.PI/16;
   return pt(r*(.51+.49*Math.cos(a)),r*(.51+.49*Math.sin(a)),z);
  }
  for(let i=1;i<profile.length;i++){
   const [z,r]=profile[i-1],[Z,R]=profile[i];
   for(let j=0;j<8;j++){
    const light=(.87+.13*Math.sin(j*Math.PI/8))*[1,.94,.89,.93][k];
    quad(corner(r,z,j),corner(r,z,j+1),corner(R,Z,j+1),corner(R,Z,j),Z>=111?69:Z===61?74:skin,light);
    if(Z===112)quad([0,0,Z],corner(R,Z,j),corner(R,Z,j+1),[0,0,Z],68);
   }
   for(const s of [-1,1]){
    const panel=(x,y,h)=>view(64+s*(16-Math.min(Math.abs(x),Math.abs(y))*.8),clamp(166-h,54,160));
    quad(pt(r,0,z),pt(r,.51*r*s,z),pt(R,.51*R*s,Z),pt(R,0,Z),Z>106?69:panel,.94);
    quad(pt(r+.3,0,z),pt(r+.3,1.2*s,z),pt(R+.3,1.2*s,Z),pt(R+.3,0,Z),s<0?108:106);
    if(Z===112)quad([0,0,Z],pt(R,0,Z),pt(R,.51*R*s,Z),[0,0,Z],68);
   }
  }
  const leaf=(i,j)=>{
   const a=i/10,b=j*Math.PI/6,w=8*Math.sin(Math.PI*a);
   return pt(26*a,w*Math.cos(b),110+17*a+w*.72*Math.sin(b));
  };
  for(let i=0;i<10;i++)for(let j=0;j<12;j++){
   const color=[108,106,104,105,106,107,108,109,110,110,109,108][j];
   quad(leaf(i,j),leaf(i+1,j),leaf(i+1,j+1),leaf(i,j+1),color,[1,1.05,.89,.95][k]);
  }
 }
 frustum(0,0,12,0,0,0,12,112,73,68);
 return shape;
}
function glassSpire(rows){
 const shape=model(),{quad}=shape,view=composite(rows,2),h=16*rows.length;
 const {front}=facade(view,80,h+24),back=(x,y,z)=>front(-10-x,-y,z);
 // The upper plates protrude above the blue walls. Use the same curved
 // section on every fin and match the stepped skyline at both ends.
 const fins=[-30,-19,-7,6,20],heights=[8,1,1,1,8];
 for(const sign of [1,-1]){
  const paint=sign>0?front:back;
  const pt=(x,y,z)=>[sign*(x+5)-5,sign*y,z];
  quad(pt(-30,15,0),pt(20,15,0),pt(20,15,h-23),pt(-30,15,h-23),paint);
  quad(pt(20,15,0),pt(20,-15,0),pt(20,-15,h-23),pt(20,15,h-23),paint);
 }
 for(let i=0;i<5;i++){
  const x=fins[i],top=h-heights[i],paint=(u,v,z)=>view(80+x-v,h+24+(x+v)/2-z);
  for(let j=0;j<12;j++){
   const y=-16+j*32/12,Y=y+32/12,z=top-6*(y/16)**2,Z=top-6*(Y/16)**2;
   for(const d of [-1,1])quad([x+d,y,h-23],[x+d,Y,h-23],[x+d,Y,Z],[x+d,y,z],d>0?paint:(u,v,z)=>paint(u,-v,z));
   quad([x-1,y,z],[x+1,y,z],[x+1,Y,Z],[x-1,Y,Z],17);
  }
  for(const y of [-16,16])quad([x-1,y,h-23],[x+1,y,h-23],[x+1,y,top-6],[x-1,y,top-6],19);
  if(i<4){
   const X=fins[i+1],z=h-23;
   quad([x,-15,z],[X,-15,z],[X,15,z],[x,15,z],131);
  }
 }
 return shape;
}
function glassBase(){
 const shape=model(),view=composite([[634,633,632],[639,638,636]],3);
 const {front,back}=facade(view,139,69.5);
 // Recover the canopy from the clear front row. The rear row is covered by
 // the tower in the original projection, even where its hit box is wider.
 pitched(shape,[[-37,26],[-25,26],[-24,29],[-13,32],[0,33],[13,32],[24,29],[25,26],[37,26]],16,front,back);
 for(let i=0;i<shape.vertices.length;i+=8)shape.vertices[i]+=11;
 return shape;
}
function glassPlinth(rows){
 const shape=model(),{front,back}=facade(composite(rows,2),80,56);
 const canopy=composite([[634,633,632],[639,638,636]],3);
 for(const s of [-1,1]){
  const x=32*s,y=16*s;
  shape.quad([x,-16,0],[x,16,0],[x,16,32],[x,-16,32],s>0?front:back);
  shape.quad([-32,y,0],[32,y,0],[32,y,32],[-32,y,32],(a,b,h)=>canopy(123+s*a,77+s*a*.5-h));
 }
 shape.quad([-32,-16,32],[32,-16,32],[32,16,32],[-32,16,32],133);
 return shape;
}
function whiteHall(rows){
 const shape=model(),{quad}=shape;
 // The same two end walls repeat under the clerestory. Use separate
 // reveals and window strips so no part of the roof projects down a wall.
 const h=rows.length*16-20;
 for(const s of [-1,1]){
  const x=s*39,y=s*25;
  quad([-39,y,0],[39,y,0],[39,y,h],[-39,y,h],23);
  quad([x,-25,0],[x,25,0],[x,25,12],[x,-25,12],25);
  quad([0,-25,h],[x,-25,h],[x,25,h],[0,25,h],whiteRoof);
  for(let z=h-16;z>=0;z-=16){
   for(const [a,b,c] of [[0,3,22],[3,5,10],[5,7,7],[7,9,10],[9,16,20]]){
    quad([x,-25,z+a],[x,25,z+a],[x,25,z+b],[x,-25,z+b],c);
   }
   for(const u of [-34,-26,-18,-10,10,18,26,34])
    quad([u-3,y+s*.1,z+2],[u+3,y+s*.1,z+2],[u+3,y+s*.1,z+14],[u-3,y+s*.1,z+14],18);
  }
  for(const w of [5,14,21]){
   const X=s*w,z=h+(w===5?16:4);
   quad([X,-24,0],[X,24,0],[X,24,z],[X,-24,z],26);
   quad([X-1,-24,z],[X+1,-24,z],[X+1,24,z],[X-1,24,z],16);
   for(const Y of [-26,26])quad([X-1,Y,0],[X+1,Y,0],[X+1,Y,z],[X-1,Y,z],21);
  }
 }
 extrusion(shape,-4.9,4.9,[[-24,h],[-24,h+11],[-21,h+15.9],[21,h+15.9],[24,h+11],[24,h]],whiteRoof,24);
 return shape;
}
function smallHangar(rows){
 const shape=model(),{quad}=shape,{front,back}=facade(composite(rows,3),96,96);
 pitched(shape,[[-33,12],[-31,20],[-24,29],[-13,36],[0,38],[13,36],[24,29],[31,20],[33,12]],40,front,back);
 for(const s of [-1,1]){
  const paint=s>0?front:back,x=s*33;
  quad([x,-22,11],[x,22,11],[x,22,30],[x,-22,30],paint);
  quad([x,-22,30],[x,22,30],[s*24,22,30],[s*24,-22,30],paint);
  for(const y of [-22,22])quad([x,y,11],[x,y,30],[s*24,y,30],[s*24,y,11],paint);
  quad([3*s,-40,36],[3*s,40,36],[3*s,40,46],[3*s,-40,46],paint);
  for(const y of [-40,40])quad([-3,y,36],[3,y,36],[3,y,46],[-3,y,46],121);
 }
 quad([-3,-40,46],[3,-40,46],[3,40,46],[-3,40,46],front);
 return shape;
}
function largeHangar(rows){
 const shape=model(),{quad}=shape,{front,back}=facade(composite(rows,4),128,144);
 const profile=[[0,73],[15,71],[30,65],[40,59],[45,54],[49,40],[51,26],[57,22],[57,0]];
 for(const s of [-1,1]){
  const paint=s>0?front:back;
  for(let i=1;i<profile.length;i++){
   const [y,z]=profile[i-1],[Y,Z]=profile[i];
   quad([-56,s*y,z],[56,s*y,z],[56,s*Y,Z],[-56,s*Y,Z],paint);
   quad([56,s*y,0],[56,s*Y,0],[56,s*Y,Z],[56,s*y,z],front);
   // Only the street side has a door. Carry the panelled side wall around the back.
   quad([-56,s*y,0],[-56,s*Y,0],[-56,s*Y,Z],[-56,s*y,z],(x,v,h)=>front(v,48,h));
  }
  quad([-39,0,79],[39,0,79],[39,s*27,73],[-39,s*27,73],paint);
  quad([-39,s*27,73],[39,s*27,73],[39,s*27,63],[-39,s*27,63],paint);
  for(const x of [-39,39])quad([x,0,79],[x,s*27,73],[x,s*27,63],[x,0,65],x>0?front:back);
 }
 return shape;
}
function steppedHall(rows){
 const shape=model(),{quad}=shape,{front,back}=facade(composite(rows,3),112,72);
 for(const s of [-1,1]){
  const pt=(x,y,h)=>[x*s,y*s,h],paint=s>0?front:back;
  for(const [z,Z,w,W] of [[0,9,39,35],[9,17,37,33],[17,25,35,31]]){
   quad(pt(w,-17,z),pt(w,17,z),pt(W,15,Z),pt(W,-15,Z),paint);
   quad(pt(-w,17,z),pt(w,17,z),pt(W,15,Z),pt(-W,15,Z),paint);
   const glass=(x,y)=>front(-16+.7*(Math.abs(x)-18),y*.68,22);
   quad(pt(0,0,Z),pt(w,0,Z),pt(w,17,Z),pt(0,17,Z),Z===25?glass:140);
   quad(pt(0,-17,Z),pt(w,-17,Z),pt(w,0,Z),pt(0,0,Z),Z===25?glass:140);
  }
  quad(pt(4,-28,0),pt(4,28,0),pt(4,28,32),pt(4,-28,32),paint);
  quad(pt(-4,28,0),pt(4,28,0),pt(4,28,32),pt(-4,28,32),paint);
  for(const d of [-1,1])quad(pt(6,d*14,25.1),pt(31,d*14,25.1),pt(31,d*12,25.1),pt(6,d*12,25.1),68);
 }
 quad([-4,-28,32],[4,-28,32],[4,28,32],[-4,28,32],front);
 return shape;
}
function terminal(rows){
 const shape=model(),{quad,frustum}=shape,{front}=facade(composite(rows,4),144,104);
 const back=(x,y,h)=>front(-x,-64-y,h);
 for(const s of [-1,1]){
  const pt=(x,y,z)=>[s*x,s*y-32,z],paint=s>0?front:back;
  quad(pt(-50,13,0),pt(50,13,0),pt(50,13,33),pt(-50,13,33),paint);
  quad(pt(50,-13,0),pt(50,13,0),pt(50,13,33),pt(50,-13,33),paint);
  quad(pt(-50,0,33),pt(50,0,33),pt(50,13,33),pt(-50,13,33),paint);
  for(const x of [-28,28]){
   frustum(x,-32+s*13,2,0,x,-32+s*13,1,42,[39,38,35,38],33);
  }
 }
 frustum(0,-32,10,33,0,-32,8,36,108,105);
 frustum(0,-32,1,36,0,-32,1,44,38);
 frustum(0,-32,2,42,0,-32,5,46,21);
 frustum(0,-32,5,46,0,-32,2,50,[19,25,17,20],16);
 for(const x of [-14,0,14])frustum(x,3,2,9,x,-19,1,24,[74,72,68,66],68);
 for(const [y,Y,z,Z] of [[-19,8,9,9],[8,14,9,4],[14,44,4,1]]){
  quad([-30,y,z],[30,y,z],[30,Y,Z],[-30,Y,Z],front);
  for(const x of [-30,30])quad([x,y,0],[x,Y,0],[x,Y,Z],[x,y,z],24);
 }
 return shape;
}
function broadcast(rows){
 const shape=model(),{quad,frustum}=shape,compact=rows[0].length===4;
 const view=composite(rows.map(row=>{
  const [a,b,c,d,e,f]=compact?[0,0,...row]:row;
  return [a,b,0,c,d,0,e,f,0];
 }),3);
 const {front}=facade(view,80,184),back=(x,y,h)=>front(-32-x,-y,h);
 for(const [z,Z,w,W] of [[0,14,27,27],[14,17,27,24],[17,27,24,23],[27,36,23,15]]){
  const reverse=(x,y,h)=>front(-x,32-y,h);
  frustum(0,16,w,z,0,16,W,Z,[reverse,front,front,reverse],front);
 }
 frustum(-16,0,14,27,-16,0,14,112,[back,front,front,back]);
 if(compact)frustum(-16,0,16,42,-16,0,18,50,[159,156,155,158],154);
 for(const s of [-1,1]){
  const pt=(x,y,z)=>[x*s-16,compact?Math.max(-16,y*s):y*s,z],paint=s>0?front:back;
  quad(pt(-15,33,110),pt(15,33,110),pt(15,33,114),pt(-15,33,114),159);
  quad(pt(-15,0,114),pt(15,0,114),pt(15,33,114),pt(-15,33,114),paint);
  quad(pt(15,-33,110),pt(15,33,110),pt(15,33,114),pt(15,-33,114),158);
  quad(pt(-15,0,110),pt(15,0,110),pt(15,33,110),pt(-15,33,110),159);
  quad(pt(14.1,-9,42),pt(14.1,-4,42),pt(14.1,-4,110),pt(14.1,-9,110),11);
  quad(pt(14.1,4,42),pt(14.1,9,42),pt(14.1,9,110),pt(14.1,4,110),11);
  frustum(-16,0,1,135,-16,s*9,.55,144,21,17);
 }
 frustum(-16,0,15,114,-16,0,15,132,[back,front,front,back],front);
 frustum(-16,0,4,132,-16,0,3,136,20,17);
 if(compact)for(let i=1;i<shape.vertices.length;i+=8)shape.vertices[i]-=16;
 return shape;
}
function coolingStack(rows){
 const shape=model(),{quad,frustum}=shape,view=composite(rows.map(([a,b])=>[a,0,b,0]),2);
 const {front,back}=facade(view,48,136);
 const profile=[[9,11],[27,11],[28,11.5],[29,11],[62,11],[63,11.5],[64,11],[74,11],[97,14],[99,14],[99,12],[95,12]];
 for(let i=0;i<24;i++){
  const pos=(j,r,z)=>[r*Math.cos(j*Math.PI/12),r*1.17*Math.sin(j*Math.PI/12),z];
  const paint=(x,y,h)=>{
   const u=46+(x-y)*.76;
   return view(clamp(u,33,58),136+(x+y)*.5-h);
  };
  for(let j=1;j<profile.length;j++){
   const [z,r]=profile[j-1],[Z,R]=profile[j];
   const color=j===9||j===10?16:j===11?26:j===8?i%6?85:87:j===2||j===5?108:paint;
   quad(pos(i,r,z),pos(i+1,r,z),pos(i+1,R,Z),pos(i,R,Z),color,.88+.12*Math.sin(i*Math.PI/12));
  }
  quad([0,0,95],pos(i,12,95),pos(i+1,12,95),[0,0,95],front);
 }
 for(const s of [-1,1]){
  const p=(x,y,z)=>[x*s,y*s,z];
  quad(p(-16,27,0),p(16,27,0),p(16,27,10),p(-16,27,10),24);
  quad(p(16,-27,0),p(16,27,0),p(16,27,10),p(16,-27,10),147);
  quad(p(-16,0,10),p(16,0,10),p(16,27,10),p(-16,27,10),s>0?front:back);
  frustum(0,23*s,3,10,0,13*s,2,42,[123,75,68,69]);
  frustum(12*s,0,1,10,14*s,0,1,100,[75,71,67,69]);
 }
 quad([-14,-1,100],[14,-1,100],[14,1,100],[-14,1,100],68);
 return shape;
}
function twinPlant(rows){
 const shape=model(),{quad,frustum}=shape;
 // CITY 684 repeats along the link. Compose one span for the texture even
 // when the map puts the two buildings farther apart.
 const length=rows[0].length/3,reach=41+16*(length-7);
 const view=composite(rows.map(row=>[0,1,2,3,length-3,length-2,length-1].flatMap(j=>
  [...row.slice(3*j,3*j+3),0,0,0,0])),7);
 // Unwrap each roof material into the unused margin. Keep the painted
 // pixels in place, looking through the stacks via the opposite wing.
 const {image,w,x:ox,y:oy}=sheets.at(-1);
 const sample=(u,v)=>image[v*w+u];
 for(let v=0;v<76;v++)for(let u=292;u<w;u++){
  const du=u-370;
  function wing(dv,min,max,patch){
   const front=sample(127+du,132+dv),back=sample(208-du,91-dv);
   return front>=min&&front<=max?front:back>=min&&back<=max?back:patch;
  }
  // Where neither wing is visible, repeat a contiguous patch of the same surface.
  image[v*w+u]=wing(v-30,176,181,sample(78+u%21,118+v%6));
  image[(76+v)*w+u]=wing(v-39,21,26,sample(145+u%24,80+v%11));
  image[(152+v)*w+u]=sample(246+u%24,122+v%12);
  image[(228+v)*w+u]=sample(217+u%18,121+v%12);
 }
 // Remove the pipe and its shadow from the gutters, preserving the cyan shading.
 for(const top of [90,124])for(let v=top;v<top+17;v++)for(let u=156;u<180;u++){
  const c=sample(u,v);
  if(!(c>=224&&c<=229||c>=21&&c<=27))image[v*w+u]=sample(217+u%18,121+v%12);
 }
 // At roof height the exposed fin's back corner projects to (202,109).
 const linkX=2,halfWidth=12,roofZ=44,nearEdge=16.8,farEdge=21;
 const lo=-8-reach+farEdge,hi=-8+reach-nearEdge;
 for(const s of [1,-1]){
  const origin=s*reach-8,inner=s>0?-nearEdge:-farEdge;
  const pt=(x,y,z)=>[s*x,origin+s*y,z];
  const roof=(x,y,z)=>view(127+s*(x-y+origin),176.5+s*(x+y-origin)/2-z);
  const wing=v=>(x,y)=>view(370+s*(x-y+origin),v+s*(x+y-origin)/2);
  const red=wing(30.5),metal=wing(115.5);
  const wall=(x,y,z)=>view(370-s*(y-origin),210+s*(y-origin)/2-z);
  const end=(x,y,z)=>view(340+Math.abs(x),277+Math.abs(x)*.5-z);
  for(const side of [-1,1]){
   const at=(x,y,z)=>pt(side*x,y,z);
   quad(at(47,inner,0),at(47,22,0),at(47,22,roofZ),at(47,inner,roofZ),wall,side>0?1:1.14);
   quad(at(0,inner,0),at(47,inner,0),at(47,inner,roofZ),at(0,inner,roofZ),end);
   quad(at(0,22,0),at(47,22,0),at(47,22,44),at(0,22,44),(x,y,z)=>view(350+Math.abs(x),210-z));
   quad(at(0,inner,roofZ),at(47,inner,roofZ),at(47,0,roofZ),at(0,0,roofZ),metal);
   quad(at(0,0,44),at(47,0,44),at(47,22,44),at(0,22,44),red);
   for(const [a,b,c] of [[-10,-9,86],[-9,-8,20],[-8,-7,87]])
    quad(at(47.1,a,0),at(47.1,b,0),at(47.1,b,44),at(47.1,a,44),c);
   quad(at(47.1,0,26),at(47.1,22,26),at(47.1,22,44),at(47.1,0,44),87);
   quad(at(34,22.1,26),at(47,22.1,26),at(47,22.1,44),at(34,22.1,44),(x,y,z)=>view(340+x,64-z),.57);
   quad(at(36,22.2,42),at(47,22.2,42),at(47,22.2,44),at(36,22.2,44),31);
   quad(at(36,20,44.1),at(47,20,44.1),at(47,22,44.1),at(36,22,44.1),32);
   quad(at(39,20,44.2),at(44,20,44.2),at(44,22,44.2),at(39,22,44.2),30);
   // Mirror the unobstructed bank below the rim to avoid projecting wall shadows.
   const fin=(x,y,z)=>{
    const depth=s*(origin-y)+inner,across=Math.abs(x-linkX)-halfWidth;
    return view(202+across-depth,153+(across+depth)/2-z);
   };
   const cap=(x,y,z)=>{
    x+=side*s*.2;y-=s*.2;
    if(side<0)return fin(x,y,z);
    y+=s*(41-reach);
    return view(160+x-y,160+(x+y)/2-z);
   };
   const corner=(x,y,z)=>[linkX+side*s*(halfWidth+x),origin+s*(inner-y),z];
   // All three tips project to the same depth in the original view.
   const depths=[0,3.25,7.875,12];
   for(let row=0;row<3;row++){
    const y=depths[row],endY=depths[row+1],x=15.625-endY,nextX=row===2?0:15.625-depths[row+2];
    quad(corner(0,y,roofZ),corner(x,y,roofZ),corner(x,endY,roofZ),corner(0,endY,roofZ),cap);
    for(const alongX of [false,true]){
     const a=z=>corner(x,endY,z),b=z=>alongX?corner(nextX,endY,z):corner(x,y,z);
     const light=alongX?(s>0?.86:1):(s*side>0?.83:.97);
     quad(a(0),b(0),b(3),a(3),147,light);
     const rim=side>0&&s>0&&!alongX,top=rim?roofZ-1:roofZ;
     // Preserve the exposed foot. Keep each upright inside its four sprite columns.
     const exposed=side<0&&s<0,base=exposed?14:3;
     if(exposed)quad(a(3),b(3),b(base),a(base),fin,light);
     const panel=(x,y,z)=>{
      const uv=fin(x,y,z);
      if(exposed&&z===base)return uv;
      const left=ox+206-8*row+(alongX?0:4);
      uv[0]=clamp(uv[0],left+.5,left+3.5);
      uv[1]=clamp(uv[1],oy+118.5,oy+154.5);
      if(row===2&&alongX&&z===base)uv[0]=Math.max(uv[0],left+2.5);
      return uv;
     };
     quad(a(base),b(base),b(top),a(top),panel,light);
     if(rim)quad(a(top),b(top),b(roofZ),a(roofZ),cap,light);
    }
   }
  }
  // Invert the classic projection at the foot of the curved facade. Each knot
  // gives the composite column and the bottom and top edges of the glazing.
  const bays=[
   [71,170.5,148.5],[64,175,153],[59,180,158],[58,185,163],[60,191,169],
   [63,196.75,176.5],[65,199.25,169],[67,201.75,167.33],[68,202.31,166.5],
   [75,206.25,169.03],[77,206.97,169.75],[84,209.5,176.56],[86,209.67,178.5],
   [90,210,187.75],[98,213.25,191.5],[114,212.25,190.45],[117,211.79,190.25],
   [127,210.25,188.29],[131,208.75,187.5],[133,208,186],[139,204.5,182.5]
  ];
  const bay=([u,foot],z)=>pt(foot-187.5+(u-105)/2,foot-165.5-(u-105)/2,z);
  const rear=(x,y,z)=>view(clamp(127+Math.abs(x)-s*(y-origin),99,131),206-.7*z);
  for(let i=1;i<bays.length;i++){
   const a=bays[i-1],b=bays[i],hidden=b[1]<196,arch=a[0]>=63&&a[0]<90&&!hidden;
   const pier=b[0]===63||b[0]===98||b[0]===139||i===1;
   const l=bay(a,a[1]-a[2]),r=bay(b,b[1]-b[2]);
   quad(bay(a,0),bay(b,0),r,l,pier?146:hidden?rear:roof);
   quad(l,r,bay(b,44),bay(a,44),arch?146:87);
   quad(pt(0,22,44),bay(a,44),bay(b,44),pt(0,22,44),arch?metal:red);
  }
  frustum(0,origin+s*32,13,44,0,origin+s*32,13,49,[146,87,146,87],146);
  frustum(0,origin+s*32,12,49,0,origin+s*32,12,56,[147,86,195,87],roof);
  // Flared mouths are elliptical in plan: their projected rims tilt in
  // the sprite despite lying in a horizontal plane.
  const profile=[[44,1.18],[48,1],[55,.87],[62,.87],[68,.97],[70,1],[70,.88],[65,.83],[47,.75]];
  const stackY=(lo+hi)/2+s*reach;
  for(let i=0;i<32;i++){
   const ring=(j,r,z)=>[linkX+s*11*r*Math.cos(j*Math.PI/16),stackY+s*17*r*Math.sin(j*Math.PI/16),z];
   const a=(i+.5)*Math.PI/16;
   const skin=[87,147,244,110,244,87,86,145,85,86,87,244,87,87,146,87][i>>1];
   const ledge=(j,r)=>{
    const p=ring(j,r,44.08);
    p[1]=s>0?Math.max(hi,p[1]):Math.min(lo,p[1]);
    return p;
   };
   quad(ledge(i,1),ledge(i+1,1),ledge(i+1,1.34),ledge(i,1.34),146,.8);
   for(let j=1;j<profile.length;j++){
    const [z,r]=profile[j-1],[Z,R]=profile[j];
    const color=j===6?195:j===5?145:j===7?87:j===8?244:skin;
    quad(ring(i,r,z),ring(i+1,r,z),ring(i+1,R,Z),ring(i,R,Z),color,1+.12*Math.sin(a));
   }
   quad([linkX,stackY,47],ring(i,.75,47),ring(i+1,.75,47),[linkX,stackY,47],244);
  }
 }
 for(const sign of [-1,1]){
  const x=linkX+halfWidth*sign;
  const link=(a,b)=>view(370+a-b,115.5+(a+b)/2);
  quad([x,lo,0],[x,hi,0],[x,hi,roofZ],[x,lo,roofZ],(a,b,z)=>view(370-b,210-z));
  quad([linkX,lo,roofZ],[linkX,hi,roofZ],[x,hi,roofZ],[x,lo,roofZ],link,.85);
  for(const dx of [6,10]){
   const a=linkX+dx*sign,b=a+sign*1.5;
   quad([a,lo,44.2],[a,hi,44.2],[b,hi,44.2],[b,lo,44.2],22);
  }
 }
 for(let i=0;i<16;i++){
  const pipe=(j,y)=>[linkX+5*Math.cos(j*Math.PI/8),y,47+5*Math.sin(j*Math.PI/8)];
  quad(pipe(i,lo-5.4),pipe(i,hi+5.4),pipe(i+1,hi+5.4),pipe(i+1,lo-5.4),[244,87,86,145,85,86,87,244][i%8]);
 }
 return shape;
}
// Sample the two intact elevations, not the demolition art on top. Flatten
// the sample plane even when the window or pier stands back from the edge.
function elevation(t,k){
 const paint=tilePaint(t);
 return (x,y,z)=>{
  const u=clamp([x,y,-x,-y][k],-15.5,15.5),h=clamp(z,1,15.5);
  return k%2?paint(16,u,h):paint(-u,16,h);
 };
}
function fortress([[t]]){
 const shape=model(),{quad,frustum}=shape;
 const walls=[0,1,2,3].map(k=>elevation(t,k));
 if(t===203||t===208){
  // The solid foundation mask conceals piers. The walk enters 208 between
  // the two corner piers at deck height; 203 has an extra centre support.
  const gate=t===208,beam=gate?11:12;
  frustum(0,0,gate?10:9,0,0,0,gate?10:9,beam,gate?244:147);
  for(let k=0;k<4;k++){
   const pier=(u,w)=>{
    const [x,y]=turnXY(u,-16+w,k);
    frustum(x,y,w,0,x,y,w,beam,walls);
   };
   pier(12.5,3.5);
   if(!gate)pier(0,3);
   const at=(u,r,z)=>[...turnXY(u,-r,k),z];
   if(gate)quad(at(-9,10,3),at(9,10,3),at(9,16,3),at(-9,16,3),86);
   quad(at(-16,16,beam),at(16,16,beam),at(16,16,16),at(-16,16,16),walls[k]);
   quad(at(-16,16,beam),at(16,16,beam),at(9,9,beam),at(-9,9,beam),87);
  }
 }else if(t===204){
  // The two courses repeat every eight rows. Only the lower four rows
  // are masonry. Keep the painted glass off the ribs and sloping sills.
  for(const z of [0,8]){
   frustum(0,0,16,z,0,0,16,z+1,87);
   frustum(0,0,16,z+1,0,0,16,z+3,walls);
   frustum(0,0,16,z+3,0,0,15,z+4,[147,146,85,147],86);
   frustum(0,0,14,z+4,0,0,14,z+8,111);
   for(let k=0;k<4;k++){
    const p=(u,r,h)=>[...turnXY(u,-r,k),z+h];
    if(!z)quad(p(-16,16,8),p(16,16,8),p(14,14,8),p(-14,14,8),87);
    for(let i=-12;i<=12;i+=4){
     const a=i===-12?-15:i-1,b=i===12?15:i+1;
     quad(p(a,15,4),p(b,15,4),p(b,15,8),p(a,15,8),k%2?147:27);
     for(const u of [a,b])if(Math.abs(u)<15)
      quad(p(u,14,4),p(u,15,4),p(u,15,8),p(u,14,8),87);
    }
   }
  }
 }else{
  for(const z of [0,8]){
   frustum(0,0,16,z,0,0,15.35,z+.8,walls);
   frustum(0,0,15.35,z+.8,0,0,15.35,z+7.4,walls);
   frustum(0,0,15.35,z+7.4,0,0,16,z+8,walls);
  }
 }
 quad([-16,-16,16],[16,-16,16],[16,16,16],[-16,16,16],86);
 return shape;
}
function serviceRoof([[t]]){
 const shape=model(),{frustum,quad}=shape,paint=tilePaint(t);
 frustum(0,0,16,0,0,0,16,3,85,paint);
 if(t===205){
  frustum(0,0,9,3,0,0,9,13,[147,87,27,146]);
  frustum(0,0,9,13,0,0,12,15,26,paint);
  for(const y of [-9.1,9.1])quad([-4,y,6],[4,y,6],[4,y,10],[-4,y,10],107);
 }else if(t===207){
  frustum(0,0,9,3,0,0,9,9,[147,87,27,146]);
  for(const s of [-1,1]){
   quad([0,-12,16],[0,12,16],[s*12,12,8],[s*12,-12,8],s>0?paint:(x,y,h)=>paint(-x,-y,h));
   for(const y of [-9,9])quad([0,y,9],[s*9,y,9],[s*9,y,10],[0,y,16],146);
  }
 }else{
  const point=(s,j)=>[...turnXY(s,6*Math.cos(j*Math.PI/10),202-t),3+5*Math.sin(j*Math.PI/10)];
  const back=(x,y,z)=>paint(-x,-y,z);
  for(let j=0;j<10;j++){
   quad(point(-10,j),point(10,j),point(10,j+1),point(-10,j+1),(j<5)===(t===202)?paint:back);
   for(const s of [-10,10]){
    const center=[...turnXY(s,0,202-t),3];
    quad(center,point(s,j),point(s,j+1),center,86);
   }
  }
 }
 return shape;
}
// Pull window strips back behind the masonry. The source art supplies the
// mullions and glazing, including both exposures of the dusk palette.
function storey([[t]]){
 const shape=model(),{quad}=shape;
 const roof=[141,151,153,158,164,167,890,891,892,898,901,902,903,907].includes(t);
 const [low,high,width]=t===140?[0,16,6]:t===158?[4,14,15]:t===901?[4,14,13]:
  t===141?[0,15,2]:t===907?[0,10,15]:t===908?[6,16,15]:[2,14,14];
 for(let k=0;k<4;k++){
  const p=(u,r,h)=>[...turnXY(u,-r,k),h],paint=elevation(t,k);
  const face=(a,b,z,Z,r)=>quad(p(a,r,z),p(b,r,z),p(b,r,Z),p(a,r,Z),paint);
  if(low)face(-16,16,0,low,16);
  if(high<16)face(-16,16,high,16,16);
  face(-width,width,low,high,14.8);
  for(const s of [-1,1]){
   const u=s*width;
   face(u,16*s,low,high,16);
   quad(p(u,16,low),p(u,14.8,low),p(u,14.8,high),p(u,16,high),t>=898?159:75);
  }
  for(const z of [low,high])if(z>0&&z<16)
   quad(p(-width,16,z),p(width,16,z),p(width,14.8,z),p(-width,14.8,z),z===high?87:paint);
 }
 if(roof)quad([-16,-16,16],[16,-16,16],[16,16,16],[-16,16,16],tilePaint(t));
 return shape;
}
function officeBase([[t]]){
 const shape=model(),{frustum}=shape,top=t===162?9:16;
 frustum(0,0,11,0,0,0,11,top,[229,229,225,225],75);
 for(let k=0;k<4;k++){
  const [x,y]=turnXY(12,12,k);
  frustum(x,y,4,0,x,y,4,top,[74,75,178,179],72);
 }
 if(t===162)frustum(0,0,16,9,0,0,16,16,[0,1,2,3].map(k=>elevation(t,k)),71);
 return shape;
}
function cornerOffice([[t]]){
 const shape=model(),{quad}=shape,round=t===161;
 for(let k=0;k<4;k++){
  const point=(x,y,z)=>[...turnXY(x,y,k),z],paint=elevation(t,k);
  const half=round?8:10,steps=round?6:1;
  const path=[[-half,-16]];
  for(let j=0;j<=steps;j++){
   const a=j*Math.PI/(2*steps);
   path.push([half+(16-half)*Math.sin(a),-half-(16-half)*Math.cos(a)]);
  }
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   quad(point(...a,0),point(...b,0),point(...b,16),point(...a,16),i===1?paint:round?[107,109,122,107,109,122][i-2]:73);
   quad([0,0,16],point(...a,16),point(...b,16),[0,0,16],round?106:71);
  }
 }
 return shape;
}
function trestle([[t]]){
 const shape=model(),{frustum}=shape;
 for(const i of [-1,1])for(const j of [-1,1]){
  const x=i*9,y=j*9;
  if(t===904){
   frustum(x,y,4,0,x,y,5,15,[123,123,176,119]);
  }else{
   const foot=[159,123,93,94];
   for(const d of [-1,1]){
    frustum(x+d*4,y,2.6,0,x+d,y,2,15,foot);
    frustum(x,y+d*4,2.6,0,x,y+d,2,15,foot);
   }
   frustum(x,y,3.5,14,x,y,4,16,foot,119);
  }
 }
 if(t===904)frustum(0,0,16,15,0,0,16,16,159,95);
 else if(t===906)frustum(0,0,3,0,0,0,3,16,[147,229,225,159],147);
 return shape;
}
const singles=new Map([[144,littleRoof],[145,littleRoof],[160,littleRoof],[896,littleRoof],[897,littleRoof],[899,octagon],[900,cornerBays],[206,louvers]]);
for(const t of [197,198,199,200,203,204,208])singles.set(t,fortress);
for(const t of [201,202,205,207])singles.set(t,serviceRoof);
for(const t of [140,141,148,149,150,151,153,154,158,164,165,166,167,890,891,892,893,894,895,898,901,902,903,907,908])singles.set(t,storey);
for(const t of [143,161])singles.set(t,cornerOffice);
for(const t of [155,162,163,168])singles.set(t,officeBase);
for(const t of [904,905,906])singles.set(t,trestle);
const galleryTiles=[[911,909,925,913],[912,910,924,926],[916,914,928,918],[917,915,927,929],
 [921,919,931,923],[922,920,930,932]];
for(const t of galleryTiles.flat())singles.set(t,gallery);
for(let p=10000;p<layout.length;p++){
 const t=layout[p];if(!t||replaced.has(p))continue;
 if(singles.has(t))rebuild(p,1,1,1,singles.get(t));
 if(t===889&&[888,887,886,885,884].every((v,j)=>layout[p+10000*(j+1)]===v))rebuild(p,1,1,6,greenSpire);
 if(t===257&&layout[p+1]===258){
  let q=p+100;
  while(layout[q]===255&&layout[q+1]===256)q+=100;
  if(layout[q]===253&&layout[q+1]===254)rebuild(p-20000,2,1+(q-p)/100,3,warehouse);
 }
 if(t===234&&layout[p+1]===235&&layout[p+100]===233&&layout[p+101]===236)rebuild(p-10000,2,2,2,skylights);
 if(t===417&&layout[p+1]===416&&layout[p+100]===415&&layout[p+101]===414&&layout[p-70000]===441)rebuild(p-70000,2,2,8,goldSpire);
 if(t===364&&layout[p+2]===313&&layout[p+20001]===301&&layout[p+20201]===299)rebuild(p,3,3,3,smallHangar,v=>debris(v)||v>=299&&v<=313);
 if(t===365&&layout[p+3]===823&&layout[p+30000]===782&&layout[p+40203]===793)rebuild(p,4,4,5,largeHangar,v=>debris(v)||v>=782&&v<=823);
 if(t===359&&layout[p+2]===287&&layout[p+10101]===281)rebuild(p,3,2,2,steppedHall,v=>debris(v)||v>=280&&v<=287);
 if(t===340&&layout[p+3]===343&&layout[p-19997]===353)rebuild(p-20000,4,3,3,terminal,v=>v>=340&&v<=357);
 if(t===612&&layout[p-10000]===614){
  const rear=layout[p-10100]===615?1:0;
  rebuild(p-80000-100*rear,2,2+rear,9,broadcast,v=>debris(v)||v>=612&&v<=631);
 }
 if(t===706&&layout[p+100]===705&&layout[p+60000]===716)rebuild(p,1,2,7,coolingStack);
 if(t===694&&layout[p+201]===686&&layout[p+301]===684){
  let n=4;while(layout[p+100*n+1]===684)n++;
  if(layout[p+100*n+1]===673&&layout[p+100*n+20001]===676)
   rebuild(p-20000,3,n+3,5,twinPlant,v=>debris(v)||v>=657&&v<=702);
 }
 if(t===655&&layout[p+1]===654)rebuild(p,1,1,1,()=>{
  const shape=model();
  shape.frustum(0,0,15,0,0,0,15,12,[135,133,131,135],131);
  for(let x=-12;x<=12;x+=4){
   shape.quad([x,-14,12],[x+2,-14,12],[x+2,14,12],[x,14,12],135);
   shape.quad([x,-15.1,3],[x+2,-15.1,3],[x+2,-15.1,10],[x,-15.1,10],130);
  }
  return shape;
 });
 if(t===654&&layout[p+1]===635&&layout[p+10000]===640&&layout[p+10001]===637)rebuild(p,2,1,2,glassPlinth);
 if(t===634&&!layout[p+10000]&&layout[p+10001]===638&&layout[p+10002]===636)
  rebuild(p,3,1,2,glassBase,v=>v>=632&&v<=638);
 if(t===639&&layout[p+1]===638&&layout[p+2]===636){
  if(layout[p-10000]===634)rebuild(p-10000,3,1,2,glassBase);
  else if(!layout[p-10000]&&layout[p-9999]===633&&layout[p-9998]===632){
   rebuild(p,3,1,1,glassBase);
   const item=modules.get(p);item.z-=16;
   for(const q of [p-9999,p-9998]){architecture.add(q);replaced.add(q);modules.set(q,item)}
  }
 }
 if(t===656&&layout[p+1]===641)for(const h of [5,7]){
  const q=p+10000*(h-1);if(layout[q]===652&&layout[q+1]===653)rebuild(p,2,1,h,glassSpire);
 }
}

const whiteRoof=16,steelRoof=23,greenRoof=106,bedding=140,violetRoof=151,slateRoof=241,limestone=64,masonry=81;
// Long roofs share a cross section in the YZ plane. Close the ends too:
// these buildings are often viewed from the road along their short axis.
function extrusion({quad},x,X,profile,skin,end){
 for(let i=1;i<profile.length;i++){
  const [y,z]=profile[i-1],[Y,Z]=profile[i];
  quad([x,y,z],[X,y,z],[X,Y,Z],[x,Y,Z],Array.isArray(skin)?skin[i-1]:skin);
  if(y!==Y)for(const a of [x,X])quad([a,y,profile[0][1]],[a,Y,profile[0][1]],[a,Y,Z],[a,y,z],end);
 }
}
function spaceportFin(){
 const shape=model(),{frustum}=shape;
 frustum(0,-16,16,0,0,-16,16,30,[87,87,146,87],slateRoof);
 frustum(0,-16,10,30,0,-16,9,32,147,steelRoof);
 const outline=[[-31,0],[-31,35],[-20,42],[-10,46],[-3,46],[3,40],[32,0]];
 extrusion(shape,-2,2,outline,[26,22,21,21,22,23],slateRoof);
 return shape;
}
function dish([[t]]){
 const shape=model(),{frustum,quad}=shape;
 frustum(0,0,16,0,0,0,16,2,147,slateRoof);
 frustum(0,0,7,2,0,0,4,7,[147,27,25,146],26);
 const point=(i,r)=>{
  const a=i*Math.PI/10,u=r*Math.cos(a),h=r*r/18;
  return [...turnXY(u*.8+h*.6,r*Math.sin(a),t===497?0:2),9+h*.8-u*.6];
 };
 for(let i=0;i<20;i++)for(const r of [0,4])
  quad(point(i,r),point(i+1,r),point(i+1,r+4),point(i,r+4),i<10?19:26);
 frustum(0,0,1,9,t===497?3:-3,0,.7,14,87,19);
 return shape;
}
// Preserve single-pixel mullions and lettering through the viewer's 2:1 surface bake.
function detailSheet(w,h,source){
 const stride=2*w+4,image=new Uint8Array(stride*(2*h+4));
 for(let y=0;y<h+2;y++)for(let x=0;x<w+2;x++){
  const c=source(clamp(x-1,0,w-1),clamp(y-1,0,h-1)),i=2*(y*stride+x);
  image[i]=image[i+1]=image[i+stride]=image[i+stride+1]=c;
 }
 const sample=sheet(image,stride,2*h+4,8);
 return (u,v)=>sample(2+2*u,2+2*v);
}
function starport(rows){
 const shape=model(),{frustum,quad}=shape;
 // Undo the half-pixel rise of the six front columns. The sign overlaps
 // the lintel in projection, so read the top floor separately.
 function front(u,h,sign){
  let c=0;
  for(let k=sign?6:0;k<=(sign?6:5);k++)for(let y=sign?0:1;y<=1;y++)for(let x=1;x<=6;x++){
   const a=128+u-32*(1+x-y),b=112+Math.floor(u/2)-h+16*(k-x-y);
   if(a>=0&&a<65&&b>=0&&b<49)c=art[rows[k][8*y+x]*3185+65*b+a]||c;
  }
  return c;
 }
 const crown=detailSheet(160,42,(x,y)=>{
  const c=front(x-77,98-y,false);
  // The floor above hides rubble along the crest. Extend the steel, not the debris.
  return y<6&&(c<66||c>75)?front(-39,83-y,false):c;
 });
 const doors=detailSheet(160,50,(x,y)=>front(x-77,56-y,false));
 const letters=detailSheet(42,14,(x,y)=>front(-12+38*Math.floor(x/14)+x%14,149-y,true));
 // Keep each panel below the bake's 64-sample limit. The projecting
 // keystone continues the same gold band but has a taller crown.
 function panel(wall,l,r,y,z,Z,v,V){
  quad([l,y,z],[r,y,z],[r,y,Z],[l,y,Z],[wall(l+80,v),wall(r+80,v),wall(r+80,V),wall(l+80,V)]);
 }
 extrusion(shape,-94,94,[[-31,0],[-31,64],[31,64],[31,0]],[27,25,147],27);
 panel(doors,-13,13,31.2,0,20,50,29);
 frustum(0,20,13,20,0,20,13,84,27,steelRoof);
 panel(doors,-13,13,33.1,20,48,29,0);
 panel(crown,-13,13,33.1,48,84,42,1);
 for(const s of [-1,1]){
  for(const x of [13,52]){
   const a=s*x,b=s*(x===13?52:76);
   panel(doors,a,b,32.1,0,48,50,0);
   panel(crown,a,b,32.1,48,79,42,9);
  }
  frustum(s*85,23,9.2,0,s*85,23,9.2,63,27,26);
  for(const z of [5,9,13,33,37,41,53,57,61])frustum(s*90,28,5,z,s*90,28,5,z+1,23);
  const x=s*112,top=rows[6][s<0?0:7]===507?112:80;
  frustum(x,-16,13,0,x,-16,13,64,[147,27,26,147]);
  frustum(x,-16,13,64,x,-16,13,top,[147,27,26,147],24);
  for(let k=0;k<4;k++){
   const p=(u,z)=>{const [a,b]=turnXY(u,-13.2,k);return [x+a,b-16,z]};
   quad(p(-5,top-26),p(5,top-26),p(11,top-2),p(-11,top-2),k%2?11:8);
  }
  frustum(x,-16,15,top-2,x,-16,16,top,147,25);
  for(const y of [-16,16])quad([s*94,y,66],[s*94,y,91],[s*120,y,71],[s*120,y,66],26);
 }
 extrusion(shape,-96,96,[[-32,63],[-32,79],[-28,81],[28,81],[32,79],[32,63]],[27,24,steelRoof,24,27],26);
 for(const s of [-1,1])frustum(65*s,0,14,81,75*s,0,3,95,25,23);
 capsule(shape,-42,42,15,[81,91,94],[27,24],steelRoof);
 capsule(shape,-51,51,19,[94,97],[27],steelRoof);
 for(const [i,x] of [-38,0,38].entries()){
  const point=(u,y,z)=>[x+u,y,97+z];
  for(const y of [-2,2])quad(point(-10,y,0),point(2,y,0),point(10,y,22),point(-10,y,22),71);
  quad(point(-10,2.1,4),point(4,2.1,4),point(4,2.1,18),point(-10,2.1,18),
   (a,b,h)=>letters(14*i+a-x+10,115-h));
  quad(point(-10,-2,22),point(10,-2,22),point(10,2,22),point(-10,2,22),68);
  for(const u of [-10,10])quad(point(u<0?u:2,-2,0),point(u<0?u:2,2,0),point(u,2,22),point(u,-2,22),74);
 }
 return shape;
}
// The perimeter wall turns through the two corner cells. Sweep the same
// blue crown around both bends, with the gold collars facing outwards.
function apronWall([[t]]){
 const shape=model(),{quad}=shape;
 const corner=t===487||t===495,across=t===488||t===496,east=t>=492;
 const path=(s,u,z)=>{
  if(across)return [s,u,z];
  if(!corner)return [u-(t===484?16:0),s,z];
  const sign=t===487?1:-1,a=(s+16)*Math.PI/64;
  return [sign*(16-(16-u)*Math.sin(a)),16-(16-u)*Math.cos(a),z];
 };
 const panel=(a,b,u,z,U,Z,color)=>quad(path(a,u,z),path(b,u,z),path(b,U,Z),path(a,U,Z),color);
 const steps=corner?12:1;
 for(let i=0;i<steps;i++){
  const a=i*32/steps-16,b=(i+1)*32/steps-16;
  for(const side of [-1,1])panel(a,b,side*7,0,side*7,21,across?steelRoof:87);
  for(let j=0;j<10;j++){
   const arc=k=>[-8*Math.cos(k*Math.PI/10),21+9*Math.sin(k*Math.PI/10)];
   panel(a,b,...arc(j),...arc(j+1),[11,10,9,8,7,6,7,8,9,11][j]);
  }
 }
 if(east&&!across&&!corner)for(const a of [-16,0]){
  panel(a,a+2,7.2,0,7.2,21,74);
  for(let j=0;j<8;j++){
   const arc=k=>[-8.4*Math.cos(k*Math.PI/8),21+9.5*Math.sin(k*Math.PI/8)];
   panel(a,a+2,...arc(j),...arc(j+1),[74,71,68,66,67,70,72,74][j]);
  }
 }
 if(t===484||t===492){
  const sign=east?-1:1;
  for(const [l,r,radius] of [[7,19,16],[19,27,12]]){
   const point=(x,j)=>[(east?0:-16)+sign*x,radius*Math.cos(j*Math.PI/12),radius*Math.sin(j*Math.PI/12)];
   for(let j=0;j<12;j++){
    quad(point(l,j),point(r,j),point(r,j+1),point(l,j+1),[72,71,70,69,68,67,66,66,67,68,69,70][j]);
    quad(point(r,j),point(r,j+1),point(r,0),point(r,0),l===7?74:87);
   }
  }
 }
 return shape;
}
function storefront([[t]]){
 const shape=model(),{quad,frustum}=shape,top=t<137,h=top?8:16;
 frustum(0,0,13,0,0,0,13,h,[11,11,7,7]);
 if(top){
  frustum(0,0,14,8,0,0,16,10,[122,122,119,119]);
  frustum(0,0,16,10,0,0,16,16,[146,75,72,146],86);
 }else frustum(0,0,14,0,0,0,14,2,[27,27,24,24],23);
 for(let k=0;k<4;k++){
  const [x,y]=turnXY(14,14,k);
  frustum(x,y,2,0,x,y,2,h,[27,27,25,25]);
  const p=(u,z)=>[...turnXY(u,-13.1,k),z];
  for(const u of [-9,-3,3,9])quad(p(u-.6,0),p(u+.6,0),p(u+.6,h),p(u-.6,h),k===2?173:122);
 }
 return shape;
}
// Read from the copper edge back towards the glass. Adjacent beds can touch
// on any side, and a short inset can end without the row of backing posts.
function rebuildBed(p){
 const x=p%100,y=Math.floor(p/100)%100;
 let n=2;
 while(x+n<=100&&layout[p+n-1]===247)n++;
 if(x+n>100||layout[p+n-1]!==248)return;
 function row(q,left,middle,right){
  if(layout[q]!==left||layout[q+n-1]!==right)return false;
  for(let i=1;i<n-1;i++)if(layout[q+i]!==middle)return false;
  return true;
 }
 if(!row(p+10000,0,0,0))return;
 let m=1;
 while(m<=y&&layout[p-100*m]===249){
  const q=p-100*m;
  if(!row(q,249,250,251)||!row(q+10000,243,242,240))return;
  m++;
 }
 if(m===1)return;
 const back=p-100*m;
 const posts=m<=y&&row(back,364,363,252)&&row(back+10000,244,245,241);
 if(posts)m++;
 else if(m<=y&&(!row(back,0,0,0)||!row(back+10000,0,0,0)))return;
 rebuild(p-100*(m-1),n,m,2,()=>sunBeds(n,m,posts),(t,z)=>!z||t!==0);
}
function sunBeds(n,m,posts){
 const shape=model(),{quad}=shape;
 const w=n*16,d=m*16;
 const lip=posts?[[d-70,16],[d-68,15],[d-56,15],[d-53,8]]:[[d-55,16],[d-54,15],[d-53,15],[d-51,8]];
 const profile=[[-d,0],[-d,16],...lip,[d,8],[d,0]];
 extrusion(shape,-w,w,profile,[75,bedding,140,bedding,73,bedding,141],bedding);
 for(let x=32-w;x<w;x+=32)quad([x-1,d-53,8.1],[x+1,d-53,8.1],[x+1,d-7,8.1],[x-1,d-7,8.1],74);
 for(const y of [d-52,d-28,d-7])quad([1-w,y,8.1],[w-1,y,8.1],[w-1,y+1,8.1],[1-w,y+1,8.1],73);
 const copper=tilePaint(247);
 for(let x=16-w;x<w;x+=32)for(const y of [d-40,d-16]){
  const point=(i,j)=>{
   const a=i*Math.PI/8,b=j*Math.PI/10,r=9*Math.cos(b);
   return [x+r*Math.cos(a),y+r*Math.sin(a),8+7*Math.sin(b)];
  };
  for(let i=0;i<16;i++)for(let j=0;j<5;j++){
   const paint=(u,v,z)=>copper((u-x)*.61-1,(v-y)*.61+2,6+(z-8)*.82);
   quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),paint);
  }
 }
 for(let y=-d+(posts?24:8);y<=d-56;y+=32){
  const roof=[[y-8,15],[y-8,21],[y-6,25],[y-2,28],[y+2,28],[y+6,25],[y+8,21],[y+8,15]];
  extrusion(shape,10-w,w-10,roof,[228,226,225,224,225,226,68],68);
  const rib=roof.map(([v,z])=>[v,z+.35]);
  for(let x=10-w;x<=w-11;x+=7.5)extrusion(shape,x,x+1,rib,68,69);
 }
 if(posts)for(const x of [7-w,w-7])shape.frustum(x,18-d,5,16,x,18-d,3,26,[74,73,68,69],67);
 return shape;
}
// Sweep the straight section and both round ends together so the glazing
// runs uninterrupted around the corners, including the two hidden ones.
function capsule({quad},l,r,radius,profile,colors,top){
 const ring=[];
 for(const side of [-1,1])for(let i=0;i<=12;i++){
  const a=Math.PI*i/12;
  ring.push([(side>0?r:l)+side*radius*Math.sin(a),-side*radius*Math.cos(a)]);
 }
 for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],z=profile.at(-1);
  for(let j=1;j<profile.length;j++)quad([...a,profile[j-1]],[...b,profile[j-1]],[...b,profile[j]],[...a,profile[j]],colors[j-1]);
  quad([(l+r)/2,0,z],[...a,z],[...b,z],[(l+r)/2,0,z],top);
 }
}
function concourse(){
 const shape=model();
 for(const x of [-32,32])capsule(shape,x,x,15.9,[0,12,14,16],[188,226,20],20);
 capsule(shape,-32,32,15.9,[16,22,24,28],[188,226,19],17);
 capsule(shape,-32,32,16,[28,29.5],[187],whiteRoof);
 return shape;
}
function works(rows){
 const shape=model(),{frustum,quad}=shape;
 capsule(shape,-32,8,15,[80,86,91,95,98],[27,11,10,25],steelRoof);
 const extra=16*(rows.length-7);
 for(let z=98;z<98+extra;z+=16) capsule(shape,-32,8,15,[z,z+12,z+16],[27,25],steelRoof);
 // Two inclined braces connect the lower machinery to the overhang.
 extrusion(shape,-47,46,[[-14,69],[-14,78],[-8,80],[8,80],[14,78],[14,69]],[27,25,steelRoof,25,27],26);
 frustum(-32,0,14,0,-32,0,12,69,[147,26,27,146],steelRoof);
 frustum(3,0,12,0,3,0,10,30,[146,26,27,146],steelRoof);
 frustum(0,0,6,30,0,0,6,69,[27,228,225,26]);
 for(const side of [-1,1]){
  const y=side*8;
  frustum(10,y,3,24,19,y,3,38,[75,73,68,69]);
  frustum(19,y,3,38,39,y,3,69,[229,228,225,226]);
 }
 for(const z of [42,52,62])frustum(-32,0,13,z,-32,0,14,z+4,[108,106,104,107],105);
 // A single bent pipe runs along the crown. Carry the highlight over
 // the elbows rather than wrapping a picture of the pipe around the roof.
 const path=[[-43,18,0],[-43,26,0],[-41,30,.75],[-37,32,Math.PI/2],[-1,32,Math.PI/2],[3,30,2.39],[5,26,Math.PI],[5,18,Math.PI]];
 const pipe=([x,z,a],j)=>{
  const b=j*Math.PI/6;
  return [x-3*Math.cos(a)*Math.cos(b),-5+3*Math.sin(b),80+extra+z+3*Math.sin(a)*Math.cos(b)];
 };
 for(let i=1;i<path.length;i++)for(let j=0;j<12;j++){
  const a=path[i-1],b=path[i];
  quad(pipe(a,j),pipe(b,j),pipe(b,j+1),pipe(a,j+1),[55,105,106,107,108,109,110,109,108,107,106,104][j]);
 }
 for(const x of [-43,5])frustum(x,-5,4,98+extra,x,-5,4,100+extra,146,27);
 return shape;
}
function redBays(){
 const shape=model(),{quad}=shape;
 // Three red headers over the two drive-through openings. Leave the
 // original road tiles below the doors available for picking.
 extrusion(shape,-48,1,[[-32,0],[-32,32],[32,32],[32,0]],[26,26,26],27);
 for(const y of [-16,16])quad([1.1,y-12,4],[1.1,y+12,4],[1.1,y+12,30],[1.1,y-12,30],147);
 for(const y of [-32,0,32]){
  extrusion(shape,0,40,[[y-2,0],[y-2,32],[y+2,32],[y+2,0]],[25,24,steelRoof],26);
  extrusion(shape,-14,48,[[y-6,32],[y-6,39],[y+6,39],[y+6,32]],[183,36,181],183);
  for(const d of [-4,0,4])quad([48.1,y+d-1,32],[48.1,y+d+1,32],[48.1,y+d+1,38],[48.1,y+d-1,38],244);
 }
 extrusion(shape,-17,-3,[[-38,32],[-38,40],[38,40],[38,32]],[183,35,181],183);
 extrusion(shape,-48,-17,[[-32,32],[-32,40],[32,40],[32,32]],[182,36,181],183);
 extrusion(shape,-39,-29,[[-19,40],[-13,44],[-6,46],[6,46],[13,44],[19,40]],16,86);
 return shape;
}
function terraces(){
 const shape=model(),profile=[[-46,0]],paints=[];
 // Four rows of curved glazing on each slope, separated by five continuous ribs.
 for(let i=0;i<4;i++){
  const y=-46+10*i,z=34+16*i;
  profile.push([y,z],[y,z+6],[y+1,z+9],[y+3,z+11],[y+5,z+12],[y+10,z+12]);
  paints.push(i?79:masonry,9,8,7,6,limestone);
 }
 profile.push([6,94],...profile.slice(0,-1).reverse().map(([y,z])=>[-y,z]));
 paints.push(limestone,...paints.slice().reverse());
 extrusion(shape,-47,31,profile,paints,85);
 const ribs=[[-48,0]];
 for(let i=0;i<4;i++)ribs.push([-48+i*10,48+i*16],[-38+i*10,48+i*16]);
 ribs.push([8,96],...ribs.slice(0,-1).reverse().map(([y,z])=>[-y,z]));
 for(let x=-48;x<=28;x+=19)extrusion(shape,x,x+4,ribs,limestone,83);
 return shape;
}
function senateBase(){
 const shape=model(),{quad}=shape;
 // Unbroken bays from the inner arcade, outside ribbon and drum. Wrap
 // each around the curve rather than projecting across the courtyard.
 const arcade=detailSheet(8,16,(x,y)=>art[780*3185+(10+y)*65+16+x]);
 const ribbon=detailSheet(7,14,(x,y)=>art[775*3185+(18+y)*65+34+x]);
 const glazing=detailSheet(7,10,(x,y)=>art[753*3185+(21+y)*65+38+x]);
 function bay(a,b,Z,sample,w,h){
  quad(a,b,[b[0],b[1],Z],[a[0],a[1],Z],[sample(0,h),sample(w,h),sample(w,0),sample(0,0)]);
 }
 // Carry the plinth under the stepped block and leave the approach road
 // between the two curved wings. Their end faces align with the lot edge.
 function drum(x,rx,ry,z,Z,color,cap){
  const p=(i,h)=>[x+rx*Math.cos(i*Math.PI/24),ry*Math.sin(i*Math.PI/24),h];
  for(let i=0;i<48;i++){
   quad(p(i,z),p(i+1,z),p(i+1,Z),p(i,Z),typeof color==='function'?color(i):color);
   if(cap)quad([x,0,Z],p(i,Z),p(i+1,Z),[x,0,Z],cap);
  }
 }
 const top=limestone;
 drum(-23,68,74,0,14,i=>i%2?85:84);
 drum(-23,70,76,14,16,80,top);
 for(const s of [-1,1]){
  const p=(i,r,z)=>[80-r*Math.cos(i*Math.PI/32),s*(28+r*Math.sin(i*Math.PI/32)),z];
  for(let i=0;i<16;i++){
   bay(p(i,52,0),p(i+1,52,0),20,arcade,8,16);
   const [x,y]=p(i,51.9,0);
   shape.frustum(x,y,.55,0,x,y,.55,20,[84,84,82,83],80);
   bay(p(i,82,0),p(i+1,82,0),20,ribbon,7,14);
   for(const r of [52,82])quad(p(i,r,20),p(i+1,r,20),p(i+1,r,21),p(i,r,21),80);
   quad(p(i,52,21),p(i,82,21),p(i+1,82,21),p(i+1,52,21),top);
  }
  quad(p(0,52,0),p(0,82,0),p(0,82,21),p(0,52,21),85);
  for(let y=80;y<110;y+=5){
   bay([80,s*y,0],[80,s*(y+5),0],20,ribbon,7,14);
   shape.frustum(80,s*y,.55,0,80,s*y,.55,20,83,80);
  }
  quad(p(16,52,20),p(16,82,20),p(16,82,21),p(16,52,21),80);
  // Continue the arcade to the two gateposts, leaving the road open.
  const gate=v=>[56-(v-16)*.8,s*v,0];
  for(let y=16;y<52;y+=6){
   const a=gate(y),b=gate(y+6);
   bay(a,b,17,arcade,8,16);
   quad([a[0],a[1],17],[b[0],b[1],17],[20,b[1],16.2],[20,a[1],16.2],top);
  }
 }
 // The drum and its stepped shoulders nest against the east end of the terraces.
 for(const s of [-1,1])for(let i=0;i<4;i++){
  const y=s*(29-4*i),z=26+10*i;
  shape.frustum(5,y,5,16,5,y,5,z,[147,27,146,147],23);
 }
 drum(22,23,21,16,56,i=>i<6||i>=42?86:masonry);
 const pane=i=>[22+23.2*Math.cos(i*Math.PI/24),21.2*Math.sin(i*Math.PI/24),16];
 for(let i=-6;i<6;i+=2)bay(pane(i),pane(i+2),56,glazing,7,10);
 drum(22,24,22,56,58,78,top);
 drum(22,16,15,58,62,133);
 drum(22,17,16,62,64,81,top);
 const dome=(i,j)=>{
  const a=i*Math.PI/12,b=j*Math.PI/10,r=9*Math.cos(b);
  return [22+r*Math.cos(a),r*Math.sin(a),64+8*Math.sin(b)];
 };
 for(let i=0;i<24;i++)for(let j=0;j<5;j++)quad(dome(i,j),dome(i+1,j),dome(i+1,j+1),dome(i,j+1),[27,25,22,19,17][j]);
 for(const s of [-1,1]){
  const y=15*s;
  shape.frustum(56,y,4.5,0,56,y,3.5,14,[83,84,81,84],limestone);
  extrusion(shape,48,61,[[10*s,13],[10*s,18],[22*s,22],[25*s,22],[25*s,13]],
   [82,top,top,82],81);
 }
 extrusion(shape,40,60,[[-12,11],[-12,18],[12,18],[12,11]],[83,top,83],84);
 for(const y of [-9,9])shape.frustum(22,y,1.4,64,22,y,.65,80,[26,27,24,25],21);
 return shape;
}
function arboretum(rows){
 const shape=model(),view=composite(rows.map(row=>row.flatMap((t,i)=>i%3===2?[t,0]:[t])),4);
 const {front}=facade(view,112,120);
 for(const y of [-36,-12,12,36]){
  const section=[[y-12,0],[y-12,20],[y-8,23],[y,24],[y+8,23],[y+12,20],[y+12,0]];
  extrusion(shape,-48,48,section,[108,greenRoof,greenRoof,greenRoof,greenRoof,108],(x,v,h)=>front(48,v,h));
  shape.quad([-48,y-12,20],[-48,y-11,21],[48,y-11,21],[48,y-12,20],97);
 }
 extrusion(shape,-10,10,[[-64,0],[-32,35],[-12,36],[12,36],[32,35],[64,0]],violetRoof,156);
 extrusion(shape,-11,11,[[-12,35],[-12,54],[-10,59],[-6,62],[0,63],[6,62],[10,59],[12,54],[12,35]], [156,violetRoof,151,149,150,151,violetRoof,155],(x,y,z)=>front(11,y,z));
 return shape;
}
// Match large assemblies after the small modules so sheets stay packed.
for(let p=10000;p<layout.length;p++){
 const t=layout[p];if(!t||replaced.has(p))continue;
 if(t>=134&&t<=139)rebuild(p,1,1,1,storefront);
 if(t===357&&layout[p+10000]===356&&layout[p+1]===139&&layout[p+10001]===135)rebuild(p,1,1,2,()=>{
  const shape=model();shape.frustum(0,0,16,0,0,0,16,32,[27,27,25,25],87);return shape;
 });
 if([484,486,487,488,492,494,495,496].includes(t)&&layout[p+10000]>=481&&layout[p+10000]<=493)
  rebuild(p,t===484?2:1,1,2,apronWall,v=>v>=481&&v<=496);
 if(t===478&&layout[p+100]===477&&layout[p+20000]===474)rebuild(p,1,2,3,spaceportFin,v=>v>=474&&v<=478);
 if(t===497||t===506)rebuild(p,1,1,1,dish);
 if(t===504&&layout[p+7]===516&&layout[p+60002]===518&&layout[p+60105]===527)
  rebuild(p,8,2,7,starport,v=>debris(v)||v>=498&&v<=564&&v!==506);
 if(t===498||t===509)rebuild(p,1,1,1,()=>{
  const shape=model(),s=t===498?1:-1;
  shape.frustum(s*14,0,14,0,-s*8,0,5,12,27,steelRoof);return shape;
 });
 if(t===246)rebuildBed(p);
 if(t===365&&layout[p+2]===278){
  let q=p+10000;
  while(layout[q]===270&&layout[q+102]===273)q+=10000;
  if(layout[q+1]===268&&layout[q+101]===267)rebuild(p,3,2,1+(q-p)/10000,whiteHall,v=>debris(v)||v>=267&&v<=278);
 }
 if(t===232&&layout[p+2]===231&&layout[p+10001]===227)rebuild(p,3,1,2,concourse,v=>v>=227&&v<=232);
 if(t===401&&layout[p+1]===402&&layout[p+10001]===399&&layout[p-50000]===470){
  let h=7;
  while(layout[p+10000*(h-5)]===398)h++;
  rebuild(p-50000,3,1,h,works,v=>v>=398&&v<=412||v>=468&&v<=473);
 }
 if(t===336&&layout[p+10001]===331&&layout[p+20301]===320)
  rebuild(p-1,3,4,3,redBays,v=>v===363||v>=314&&v<=339&&!props[3*v]);
 if(t===781&&layout[p+497]===770&&layout[p+40299]===751)
  rebuild(p-4,5,7,5,senateBase,(v,z)=>v>=751&&v<=781&&v!==776||z===0&&debris(v));
 if(t===719&&layout[p+2]===721&&layout[p-49898]===749)rebuild(p-50100,3,3,6,terraces,v=>debris(v)||v>=719&&v<=750);
 if(t===362&&layout[p+302]===394&&layout[p+30201]===370)rebuild(p,3,4,4,arboretum,v=>debris(v)||v>=370&&v<=397);
}
