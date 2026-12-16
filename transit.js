// CITYMAP.DAT orders the six track flags N, E, S, W, up, down. A transfer
// floor permits all directions; the neighboring track determines its sockets.
const track=TUBE_PORTS,delta=[-100,1,100,-1];
function incoming(p){
 let mask=0;
 for(let k=0;k<4;k++)if(track[layout[p+delta[k]]-72]&(1<<((k+2)%4)))mask|=1<<k;
 return mask;
}
// Straighten a clean stripe between painted ribs in each direction. Repeat it
// along the vault so the cap painted on the end of a sprite never tiles.
const stripe=(t,u,v)=>art[t*3185+v*65+u];
const blue=[15,16,17,18,20,22,23,24,26].map(v=>stripe(72,42,v));
const ice=[14,15,16,17,19,20,21,22,23].map(v=>stripe(73,20,v));
function span({quad},k,start,z=0){
 const lit=k%2,glass=lit?ice:blue;
 // The glass is inset from the ribs. Along a repeated run the glass and
 // sill span 17–18 rows; only the metal hoop reaches 21.
 const arc=[[0,11.3],[.8,11.25],[1.45,11.1],[2.35,10.75],[3.75,9.8],[4.5,8.25],[4.8,7.15],[5,6.4],[5.1,5.55],[5.1,4.55],[6,4.55],[6,3.5],[6,2.4],[4.6,.6],[0,.6]];
 const hoop=[[0,13.25],[1,13.2],[2,13],[3.3,12.7],[4.8,11.9],[5.8,10.6],[6.6,9.4],[7,8.25],[7.3,7],[7.5,6],[7.5,4.55],[7.5,4],[6,2.4],[4.6,.6],[0,.6]];
 const enamel=[...glass,68,lit?69:68,lit?71:73,lit?71:147,87];
 const ring=[68,68,68,69,69,71,141,71,188,190,71,72,73,74];
 const bands=start===0?[[0,1],[.65,1],[.9,0],[15.1,0],[15.35,1],[16,1]]:[[start,0],[15.1,0],[15.35,1],[16,1]];
 for(const side of [-1,1]){
  const front=side===(k<2?1:-1);
  const backStripe=lit?[14,13,12,12]:[16,16,14,14];
  const skin=front?enamel:[...backStripe.map(v=>stripe(lit?73:72,lit?20:42,v)),...enamel.slice(4)];
  function point(i,j){
   const [d,f]=bands[i],[r,h]=(f?hoop:arc)[j];
   return [...turnXY(side*r,-d,k),z+h];
  }
  for(let i=1;i<bands.length;i++){
   const a=bands[i-1][1],b=bands[i][1];
   const shine=front?1:.94;
   for(let j=0;j<arc.length-1;j++){
    const edge=j<6?71:j<8?190:j<10?141:86;
    const color=a!==b?(a===(k===1||k===2?1:0)?edge:68):a?ring[j]:skin[j];
    quad(point(i-1,j),point(i,j),point(i,j+1),point(i-1,j+1),color,shine);
   }
  }
 }
}
function flutedPost(shape,r,lo,hi){
 const metal=[87,189,75,69,71,18,75,73,18,19,69,74,75,87,194,87];
 const point=(i,z)=>[r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8),z];
 for(let i=0;i<16;i++)shape.quad(point(i,lo),point(i+1,lo),point(i+1,hi),point(i,hi),metal[i]);
}
function junction(ports,up){
 const shape=model(),{frustum,quad}=shape;
 quad([-5.5,-5.5,0],[5.5,-5.5,0],[5.5,5.5,0],[-5.5,5.5,0],147);
 frustum(0,0,8,2.4,0,0,8,14,[71,75,71,75]);
 frustum(0,0,5.5,0,0,0,8,2.4,[73,87,71,75]);
 for(let k=0;k<4;k++){
  const at=(u,d,z)=>[...turnXY(u,-d,k),z];
  // The same hood continues over connected arms in 83–85. The tube
  // enters below the rolled glass, above a wider brass threshold.
  const connected=ports&(1<<k);
  if(connected){
   span(shape,k,8);
   const edge=(s,d,h)=>at(s*7.55,d,h);
   quad(edge(-1,8,4.7),edge(1,8,4.7),edge(1,15,4.7),edge(-1,15,4.7),68);
   quad(edge(-1,8,.4),edge(1,8,.4),edge(1,15,.4),edge(-1,15,.4),87);
   for(const s of [-1,1])quad(edge(s,8,.4),edge(s,15,.4),edge(s,15,4.7),edge(s,8,4.7),k%2?71:74);
   quad(edge(-1,15,.4),edge(1,15,.4),edge(1,15,4.7),edge(-1,15,4.7),73);
  }
  // In 86 both panes are exposed. The aluminum follows the rolled top
  // of the glass before turning down the jambs to a bright lower sill.
  const profile=[[8,3.7],[12.4,3.7],[12.4,10],[12.1,11.5],[11.5,12.45],[10.6,13.35],[9.3,13.8],[8,13.8]];
  const paint=k%2?[133,11,11,11,10,11,11]:[9,7,7,6,7,7,8];
  const frame=k%2?[194,191,190,194]:[100,100,16,188];
  for(let i=1;i<profile.length;i++){
   const a=profile[i-1],b=profile[i];
   quad(at(-7,...a),at(7,...a),at(7,...b),at(-7,...b),paint[i-1]);
   for(const s of [-1,1]){
    quad(at(s*7,8,3.7),at(s*7,...a),at(s*7,...b),at(s*7,8,3.7),k%2?7:11);
    const trim=(u,[d,h])=>at(s*u,d+.22,h+.15);
    quad(trim(6.15,a),trim(7.25,a),trim(7.25,b),trim(6.15,b),frame[i<3?1:2]);
    for(const u of [6.15,7.25])quad(at(s*u,...a),trim(u,a),trim(u,b),at(s*u,...b),frame[3]);
   }
  }
  const rails=[[9.4,13.2,frame[2]]];
  if(!connected)rails.push([12.63,3.6,frame[0]]);
  for(const [d,h,c] of rails){
   quad(at(-7.25,d,h),at(7.25,d,h),at(7.25,d,h+1.1),at(-7.25,d,h+1.1),c);
   quad(at(-7.25,d,h+1.1),at(7.25,d,h+1.1),at(7.25,d-.5,h+1.1),at(-7.25,d-.5,h+1.1),frame[2]);
  }
 }
 frustum(0,0,8,13.4,0,0,8.2,14.8,[74,99,141,74]);
 frustum(0,0,8.2,14.8,0,0,8.2,16,[71,71,67,69],68);
 if(!up){
  frustum(0,0,5.9,16,0,0,5.6,16.65,[9,99,7,8]);
  frustum(0,0,5.6,16.65,0,0,.55,21.1,[9,10,6,7],7);
 }
 return shape;
}
const transferSkin=stack(90,89,88);
function transfer(code){
 const shape=model(),{quad,frustum}=shape;
 const roof=(x,y)=>transferSkin(32+x-y,15.7+(x+y)*.48);
 for(let k=0;k<4;k++){
  const at=(u,d,h)=>[...turnXY(u,-d,k),h];
  const local=(x,y)=>turnXY(x,y,(4-k)%4);
  const panel=(x,y,h)=>{
   // Stay between the painted posts. The model already supplies those.
   const u=local(x,y)[0]*.75;
   return transferSkin((k%2?47:17)-u,70+(k%2?u:-u)*.5-h);
  };
  const corner=(x,y,h)=>{
   const [a,b]=local(x,y);
   return transferSkin(32.5-a-b,75-h);
  };
  const shade=[.91,1,1,.95][k];
  quad(at(-8,13.5,0),at(8,13.5,0),at(8,13.5,43),at(-8,13.5,43),panel,shade);
  // The glass ends at row 68. Only the tapered lamp continues below it;
  // projecting the transparent rows would stretch its gold tip to the street.
  quad(at(8,13.5,7),at(13.5,8,7),at(13.5,8,43),at(8,13.5,43),corner,shade);
  quad(at(8,13.5,0),at(13.5,8,0),at(13.5,8,7),at(8,13.5,7),87,shade);
  quad(at(10.75,11.25,4),at(11.25,10.75,4),at(12,9.5,7),at(9.5,12,7),corner,shade);
  for(const s of [-1,1]){
   const [x,y]=turnXY(s*7.5,-13.75,k);
   const metal=k%2?[87,75,159,74]:[159,72,71,159];
   frustum(x,y,.88,0,x,y,.88,33,metal,69);
   for(const h of [12,24,33])frustum(x,y,1.1,h-1,x,y,1.1,h,[74,69,67,71],68);
   frustum(x,y,.64,33,x,y,.64,43,metal);
  }
  for(let i=0;i<3;i++)if(code&(1<<(4*i+k)))span(shape,k,13.4,16*i);
 }
 // Sprite 88 has a flat clipped crown over a dark reveal. The four short
 // extensions sit above the corner shafts, not along the entire eave.
 const course=(r,a,z)=>Array.from({length:8},(_,i)=>[...turnXY(i%2?a:r,i%2?r:a,i>>1),z]);
 const rings=[course(13.5,8,43),course(13.55,8,45.2),course(13.55,8,45.65),course(10.9,6,45.65),course(10.9,6,46.85),course(10.6,6.7,48)];
 for(let i=0;i<8;i++){
  const j=(i+1)%8;
  for(let b=1;b<rings.length;b++){
   const lower=rings[b-1],upper=rings[b];
   quad(lower[i],lower[j],upper[j],upper[i],[0,26,22,18,27,17][b]);
  }
  const cap=rings.at(-1);
  quad(cap[i],cap[j],[0,0,48],[0,0,48],roof);
 }
 // The far cap of 88 has an eight-pixel flat end widening to fourteen.
 // Repeat its footprint and paint in local space, including the rear bevel.
 const lip=[[7.4,2,46],[9.4,3.5,46],[11.8,3.5,46],[13.65,2,45.45]];
 for(let k=0;k<4;k++){
  const tab=(i,s,d=0)=>{
   const [r,w,h]=lip[i];return [...turnXY(r+s*w,r-s*w,k),h-d];
  };
  const top=(x,y)=>{
   const [a,b]=turnXY(x,y,(4-k)%4);
   return transferSkin(32+a-b,21.25-(a+b)*.5);
  };
  for(let j=1;j<lip.length;j++){
   quad(tab(j-1,-1),tab(j-1,1),tab(j,1),tab(j,-1),top);
   for(const s of [-1,1])quad(tab(j-1,s),tab(j,s),tab(j,s,1),tab(j-1,s,1),s>0?26:21);
   quad(tab(j-1,-1,1),tab(j-1,1,1),tab(j,1,1),tab(j,-1,1),27);
  }
  quad(tab(3,-1),tab(3,1),tab(3,1,1),tab(3,-1,1),22);
 }
 return shape;
}
// The industrial district uses open suspension walks for its tube routes.
// Project only the deck. A rail painted onto the deck disappears on edge.
function catwalk(t){
 const shape=model(),{quad,frustum}=shape,k=t-209,w=k?8:6;
 const at=(u,v,h)=>[...turnXY(u,v,k),h];
 const deck=stack(t),paint=(x,y)=>deck(32+x-y,29+(x+y)/2);
 quad(at(-16,-w,3),at(16,-w,3),at(16,w,3),at(-16,w,3),paint);
 quad(at(-16,-w,0),at(16,-w,0),at(16,w,0),at(-16,w,0),87);
 for(const v of [-w,w]){
  quad(at(-16,v,0),at(16,v,0),at(16,v,3),at(-16,v,3),k?147:195);
  for(const u of [-15.6,15.6]){
   const [x,y]=at(u,v,0);frustum(x,y,.42,0,x,y,.42,11,[87,147,195,86],195);
  }
  const h=u=>6+5*(u/16)**2;
  for(let u=-16;u<16;u+=4){
   const a=u+4;
   quad(at(u,v,h(u)),at(a,v,h(a)),at(a,v,h(a)-.6),at(u,v,h(u)-.6),87);
   quad(at(u,v-.32,h(u)),at(a,v-.32,h(a)),at(a,v+.32,h(a)),at(u,v+.32,h(u)),k?147:195);
  }
 }
 return shape;
}
const stations=new Map(),tracks=new Map(),towers=[],tubes=[],posts=[],walks=[];
const walkways=[catwalk(209),catwalk(210)];
for(let p=0;p<layout.length;p++){
 const t=layout[p];
 if(t===209||t===210)walks.push(place(walkways[t-209],p));
 else if(t===90&&layout[p+10000]===89&&layout[p+20000]===88){
  const code=incoming(p)|(incoming(p+10000)<<4)|(incoming(p+20000)<<8);
  if(!stations.has(code))stations.set(code,clad(transfer(code)));
  towers.push(place(stations.get(code),p,0,3));
 }else if(t>=72&&t<=87){
  // An incoming dead end still needs a visible sleeve, even if the original
  // scenery lacks a reciprocal walk flag. Never change the route data.
  const ports=track[t-72]|incoming(p);
  if(!tracks.has(ports)){
   let shape=model();
   if(ports===5||ports===10){
    const k=ports===5?0:1;span(shape,k,0);span(shape,k+2,0);
   }else if(ports===48)flutedPost(shape,7,0,16);
   else shape=junction(ports,ports&16);
   tracks.set(ports,shape);
  }
  tubes.push(place(tracks.get(ports),p));
 }else if(t>=91&&t<=93){
  const shape=model();
  const gap=!layout[p+10000]&&track[layout[p+20000]-72];
  const above=layout[p+10000];
  flutedPost(shape,4.5,layout[p-10000]===15?-14:0,gap?32.6:above>=91&&above<=93?16:16.6);
  posts.push(place(shape,p));
 }
}
