// CITY 94–109. The lofts are collision proxies (even full cubes for dense
// woods). The same individual trees recur in different clumps in the art.
const vegetation=new Set();
{
 const pixel=(t,u,v)=>u>=0&&u<65&&v>=0&&v<49?art[t*3185+v*65+u]:0;
 const uv=(t,u,v)=>[8+(t%32)*80+u,8+(t>>5)*64+v];
 const bark=c=>c===86||c===87||c===25||c===27;
 function install(shape,p,replace=true){
  if(replace)vegetation.add(p);
  place(shape,p,0,+replace);
 }
 // Pack the four park floors and the small crown swatches side by side.
 const width=160,image=new Uint8Array(width*240);
 sheet(image,width,240);
 const {x:ox,y:oy}=sheets.at(-1);
 let slot=0;
 function foliage(t,u,v,w,h,stem){
  const x=90+slot%4*20,y=4+(slot>>2)*30;
  slot++;
  // No background, trunk or pond pixels on the far side of a crown.
  for(let j=-4;j<26;j++)for(let i=-10;i<10;i++){
   const c=pixel(t,u+clamp(i,-(w>>1),w>>1),v+clamp(j,0,Math.floor(h-stem)-1));
   image[(y+j)*width+x+i]=c===47||c===50||c===107||c>=109&&c<=111?c:110;
  }
  return {x:ox+x+.5,y:oy+y+.5,w,h,stem};
 }
 // Windows on relatively unobstructed specimens: centre, top, width, total
 // height, clear trunk. Exclude the painted ground shadow (index 108).
 const samples=[
  [100,31,6,6,16,1.7],[102,5,20,5,12,1.5],[101,6,16,5,13,1.5],
  [108,30,11,6,10,2],[106,13,24,3,9,4],[101,32,8,3,12,4],
  [102,35,27,5,14,5],[106,6,25,7,9,1.5],[103,38,31,9,10,1.5],
  [107,8,17,14,18,2],[104,41,0,8,23,2]
 ].map(([t,u,v,w,h,stem])=>{
  const mask=[];
  for(let j=0;j<h;j++)for(let i=-Math.floor(w/2);i<=Math.floor(w/2);i++){
   const c=pixel(t,u+i,v+j);
   if(!c||c===108||Math.abs(i)>1+w*.5*Math.min(1,j/(h-stem)*1.5))continue;
   if(j>=h-1&&Math.abs(i)>1)continue;
   mask.push([j*65+i,c]);
  }
  return {...foliage(t,u,v,w,h,stem),mask};
 });
 function grove(t){
  const candidates=[],image=art.subarray(t*3185,(t+1)*3185);
  for(const sample of samples){
   const {w,h,mask}=sample;
   for(let base=18;base<=46;base++)for(let u=w>>1;u<65-(w>>1);u++){
    const start=(base-h)*65+u;
    if(!image[start]&&!bark(image[start+65*(h-1)]))continue;
    const hits=[];let empty=0;
    for(const [d,c] of mask){
     const i=start+d;
     if(i<0)continue;
     if(image[i]===c)hits.push(i);
     else if(!image[i]||image[i]===108)empty++;
    }
    if(hits.length>=mask.length*.46&&empty<=mask.length*.1)
     candidates.push({sample,u,base,hits,score:hits.length**2/mask.length});
   }
  }
  // Allow the front row to obscure part of a crown, but do not plant a
  // second copy to explain the same pixels in an overlapping window.
  const used=new Uint8Array(3185),trees=[];
  for(const tree of candidates.sort((a,b)=>b.score-a.score)){
   const {hits,sample,u,base}=tree;
   if(hits.filter(i=>!used[i]).length<sample.mask.length*.4)continue;
   if(trees.some(other=>Math.abs(u-other.u)<3&&Math.abs(base-other.base)<3))continue;
   for(const i of hits)used[i]=1;
   trees.push(tree);
  }
  return trees;
 }

 function plant({quad},{u,base,sample},ground,clearance){
  const {w,h,stem}=sample;
  // Invert the isometric transform at the foot, not the top. In particular
  // a pair of superimposed trees can be on opposite sides of the tile.
  const x=clamp(base-32+(u+.5-32)/2,-15,15),y=clamp(base-32-(u+.5-32)/2,-15,15);
  const r=w*(ground?.37:.41),H=Math.min(clearance-ground,h+.5),crown=H-stem;
  const origin=[x,y,ground+stem],tip=[x,y,ground+H];
  const phase=base*1.7+u;
  function ring(radius,z,twist,n=6){
   return Array.from({length:n},(_,i)=>{
    const a=phase+twist+i*2*Math.PI/n;
    return [x+radius*Math.cos(a),y+radius*Math.sin(a),ground+z];
   });
  }
  const foot=ring(Math.min(.72,r*.34),-.2,0,3),shaft=ring(Math.min(.51,r*.26),stem+1,0,3);
  for(let i=0;i<3;i++){
   const j=(i+1)%3;
   quad(foot[i],foot[j],shaft[j],shaft[i],stem>=4?[25,27,27][i]:[86,87,87][i]);
  }
  const round=ground&&h<=10||stem>=4&&w<=5;
  const skirt=ring(r,stem+crown*.11,0),middle=ring(r*(round?.93:.6),stem+crown*.59,.29);
  const skin=(a,b,z)=>[sample.x+(a-x-b+y)*.81,sample.y+(ground+H-z)*(h-stem-1)/crown];
  for(let i=0;i<6;i++){
   const j=(i+1)%6,k=(i+2)%6;
   const light=1.03-.14*Math.cos(phase+i*Math.PI/3+.8);
   quad(skirt[i],skirt[j],middle[j],middle[i],skin,light);
   if(i%2===0){
    quad(origin,skirt[i],skirt[j],skirt[k],110,.85);
    quad(tip,middle[i],middle[j],middle[k],skin,light*1.06);
   }
  }
 }

 // The gardens have different trees. Trace each connected trunk back up
 // through its own column, and measure the crown before removing the tree
 // pixels from the path and pond texture.
 function garden(t){
  const trees=[],isStem=c=>t===94?c===145||c===147:c===86||c===87;
  const leaf=c=>c===110||c===50;
  if(t!==97)for(let u=0;u<65;u++)for(let base=18;base<48;base++){
   if(!isStem(pixel(t,u,base-1))||isStem(pixel(t,u,base)))continue;
   if(trees.some(tree=>Math.abs(tree.u-u)<=1&&Math.abs(tree.base-base)<3))continue;
   let j=base-1;
   while(isStem(pixel(t,u,j)))j--;
   const stem=base-1-j;
   let w=0;
   while(leaf(pixel(t,u,j))||leaf(pixel(t,u+1,j))){
    let l=u,r=u+1;
    while(l>u-4&&leaf(pixel(t,l-1,j)))l--;
    while(r<u+4&&leaf(pixel(t,r+1,j)))r++;
    w=Math.max(w,r-l+1);j--;
   }
   trees.push({u,base,sample:foliage(t,u,j+1,w,base-1-j,stem)});
  }
  return trees;
 }
 function landscape(shape,t){
  const left=8,top=4+60*(t-94);
  // Keep the original art intact for Projection. Inpaint only this copy,
  // bridging the water and paths interrupted by trunks and the monument.
  const surface=c=>c>27&&c!==50&&c!==86&&c!==87&&(c<102||c>111)&&c!==145&&c!==147;
  for(let v=12;v<53;v++)for(let u=0;u<65;u++){
   let c=pixel(t,u,v);
   if(c!==108||t===97){
    for(let d=1;d<=10&&!surface(c);d++){
     c=pixel(t,u-d,v);
     if(!surface(c))c=pixel(t,u+d,v);
    }
    if(!surface(c))c=pixel(2,u,v-16)||43;
   }
   image[(top+v)*width+left+u]=c;
  }
  const surfaceUV=(x,y)=>[ox+left+32+x-y,oy+top+32+(x+y)/2];
  const point=(x,y)=>{
   if(Math.abs(x)===16||Math.abs(y)===16)return [x,y,0];
   const c=image[(top+32+Math.floor((x+y)/2))*width+left+32+x-y];
   const z=c>=129&&c<=134?.1:c>=137&&c<=144?.45:.25;
   return [x,y,z];
  };
  for(let x=-16;x<16;x+=2)for(let y=-16;y<16;y+=2)
   shape.quad(point(x,y),point(x+2,y),point(x+2,y+2),point(x,y+2),surfaceUV);
 }

 function monument({quad,frustum}){
  // The circular footprint of the plinth comes from the middle loft slice.
  let radius=0;
  while(occupied(97,8*1024+16*32+16+radius))radius++;
  const p=(i,r,z)=>[r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8),z];
  const bronze=[109,109,108,107,106,105,103,104,106,107,108,109,109,110,110,109];
  for(let i=0;i<16;i++){
   quad(p(i,radius,0),p(i+1,radius,0),p(i+1,radius,4),p(i,radius,4),bronze[i]);
   quad(p(i,radius,4),p(i+1,radius,4),p(i+1,2,6),p(i,2,6),bronze[i],1.12);
  }
  const silver=[26,109,19,21];
  frustum(0,0,2,5,0,0,2,7,silver,19);
  frustum(0,0,1.7,7,-1,1,1.15,15,silver);
  frustum(-1,1,1.15,15,-2,1,2.1,18,silver,21);
  frustum(-2,1,1.35,18,-2,1,1.35,21,silver,19);
  frustum(-3,2,.9,16,-4,2,.8,23,silver,19);
  frustum(-2,0,.9,16,1,-4,.8,16.6,silver,19);
  frustum(1,-4,.8,16,1,-4,.7,18,silver,19);
 }

 // The clean and derelict shafts share an L-shaped collision mask. Revolve
 // the fluted inner lining and extend the four lips to the pavement.
 function shaft(t){
  const shape=model(),{quad}=shape;
  let rim=0;
  while(occupied(t,16*32+rim))rim++;
  const radius=16-rim/2;
  const ring=(a,r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
  const corner=(a,z)=>ring(a,16/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))),z);
  const lining=(x,y,z)=>uv(t,32+(x-y)*1.04,8+(16-z)*.77);
  const stone=(x,y,z)=>uv(t,32+x-y,32+Math.abs(x+y)/2-z);
  const lip=t===13?22:(x,y)=>uv(171,32+x-y,16+(x+y)/2);
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
   quad(corner(a,0),corner(b,0),corner(b,16),corner(a,16),stone);
   quad(corner(a,16),corner(b,16),ring(b,radius,16),ring(a,radius,16),lip);
   quad(ring(a,radius,16),ring(b,radius,16),ring(b,radius-.5,15),ring(a,radius-.5,15),t===13?20:145);
   quad(ring(a,radius-.5,15),ring(b,radius-.5,15),ring(b,radius-1,0),ring(a,radius-1,0),lining);
   if(i%2===0)quad([0,0,.1],ring(a,radius-1,.1),ring(b,radius-1,.1),ring(b+Math.PI/16,radius-1,.1),t===13?25:87);
  }
  return shape;
 }
 function scaffold(){
  const shape=model(),{quad,frustum}=shape;
  const metal=[147,145,143,144];
  // The corner posts of 211 remain continuous across a stack. The crossing
  // braces meet halfway along each face, not in the centre of the volume.
  for(let k=0;k<4;k++){
   const at=(u,v,z)=>[...turnXY(u,v,k),z];
   const [x,y]=turnXY(11,11,k);
   frustum(x,y,.78,0,x,y,.78,16,metal,144);
   for(const edge of [-11,11])frustum(...turnXY(edge,11,k),.32,0,...turnXY(0,11,k),.32,16,metal);
   for(const v of [10.65,11.35])quad(at(-11,v,15.2),at(11,v,15.2),at(11,v,16),at(-11,v,16),145);
   quad(at(-11,10.65,16),at(11,10.65,16),at(11,11.35,16),at(-11,11.35,16),144);
  }
  return shape;
 }
 // The lamp starts thirteen rows above its base in both street orientations.
 // It has no loft at all: keep the road beneath it, including its markings.
 function lamp(t){
  const shape=model(),{frustum,quad}=shape;
  const u=t%2?6:56,x=t%2?-14:11,y=t%2?11:-14;
  const metal=(a,b,z)=>uv(t,u+(a-x)+.95,26-(z-2));
  frustum(x,y,.53,2,x,y,.41,15,metal,185);
  const rect=z=>[[-5.6,-.65],[.6,-.65],[.6,.65],[-5.6,.65]].map(([d,s])=>
   t%2?[x+s,y+d,z]:[x+d,y+s,z]);
  const l=rect(14.3),h=rect(15.6);
  for(let i=0;i<4;i++)quad(l[i],l[(i+1)%4],h[(i+1)%4],h[i],i===2?185:191);
  quad(...h,185);quad(...l,229);
  return shape;
 }
 // The original collision volumes hid some or all of the ground below.
 const floors=new Map();
 function floor(p){
  const ground=layout[p-10000];
  if(!floors.has(ground)){
   const shape=model();
   shape.quad([-16,-16,.04],[16,-16,.04],[16,16,.04],[-16,16,.04],(x,y)=>uv(ground,32+(x-y)*.97,16+(x+y)*.48));
   floors.set(ground,shape);
  }
  install(floors.get(ground),p,false);
 }
 const groups=new Map(),shapes=new Map();
 for(let p=0;p<layout.length;p++){
  const t=layout[p];
  // The street mesh replaces the road, but its lamp is a separate placement.
  if(t>=14&&t<=51&&pixel(t,t%2?6:56,13)===185){
   if(!shapes.has(t))shapes.set(t,lamp(t));
   install(shapes.get(t),p,false);continue;
  }
  if(!t||replaced.has(p))continue;
  if(t===13||t===177||t===211){
   if(!shapes.has(t))shapes.set(t,t===211?scaffold():shaft(t));
   if(t===211&&occupied(layout[p-10000],15*1024))floor(p);
   install(shapes.get(t),p);continue;
  }
  if(t<94||t>109)continue;
  const park=t<98,above=layout[p+10000],limit=above?15:26;
  if(!groups.has(t))groups.set(t,park?garden(t):grove(t));
  const key=t*32+limit;
  if(!shapes.has(key)){
   const shape=model();
   if(park)landscape(shape,t);
   if(t===97)monument(shape);
   for(const tree of groups.get(t))plant(shape,tree,park?.3:0,limit);
   shapes.set(key,shape);
  }
  install(shapes.get(key),p);
  if(!park)floor(p);
 }
}
