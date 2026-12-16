// Offline only. Never copy the private page, sprite atlas, tile IDs, hit
// masks or simulation records into the viewer. Everything emitted is public.
import {mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';
import {loadModel} from './model.mjs';

// Turn exposed voxel patches into the same kind of quads as the buildings.
// Discard the alternate collision hull and bake reflected UVs here, not in the client.
function exteriors({rectangles:r,model,instances}){
 const shapes=new Map();
 for(let i=0;i<r.length;){
  const start=i,x=r[i],y=r[i+1],z=r[i+2]%16;
  const keys=[];
  for(;i<r.length&&r[i]===x&&r[i+1]===y&&r[i+2]%16===z;i+=8){
   if(r[i+2]<16||r[i+2]>=32)keys.push(i);
  }
  if(!keys.length)continue;
  const key=r.subarray(start,i).filter((_,j)=>j%8>=3||j%8===2).join();
  if(!shapes.has(key)){
   const shape=model();
   for(const j of keys){
    const d=r[j+3]>>3,dir=r[j+3]&7,u=r[j+4]%32,v=r[j+4]>>5,w=r[j+5]%64,h=r[j+5]>>6;
    const rear=r[j+7],id=rear%1024;
    const at=(a,b)=>dir<2?[d,a,b]:dir<4?[a,d,b]:[a,b,d];
    function paint(a,b,c){
     if(id>=169&&id<=174)return [-1,-1];
     if(rear>=32768){a=32-a;b=32-b}
     if(dir===1)a=1+(rear>>10)%32;
     if(dir===3)b=1+(rear>>10)%32;
     return [80*(id%32)+40+a-b,64*(id>>5)+24+(a+b)/2-c];
    }
    // Keep the paved lot's shadow receiver offset without exporting tile IDs.
    const paving=dir===4&&id>=941&&id<=946;
    shape.quad(at(u,v),at(u+w,v),at(u+w,v+h),at(u,v+h),paint,[.68,.92,.87,.74,1][dir],paving?2:0);
   }
   shapes.set(key,shape);
  }
  instances.push({shape:shapes.get(key),x:x*32,y:y*32,z:z*16,k:0,radius:46});
 }
}

// Paint a new low-resolution swatch in each face's own coordinates. Average
// four samples, discard alpha, quantize to RGB444 and pad for interpolation.
// Repeated windows, panels, and trees share one swatch.
function materials(scene){
 const images=[scene.paint(),scene.paint(scene.evening)];
 const size=4096,data=new Uint32Array(size*size),cache=new Map(),rows=new Map();
 let next=0;
 function color(u,v,flat){
  if(u===-1&&v===-1)return 0x454334;
  const x=Math.floor(u),y=Math.floor(v),stride=scene.atlasWidth;
  // Curved glazing interpolates along the last palette row, never below it.
  if(y===scene.atlasHeight-1)flat=true;
  const p=4*(y*stride+x),dx=flat?0:u-x<.5?-4:4,dy=flat?0:v-y<.5?-4*stride:4*stride;
  let packed=0;
  for(const pixels of images)for(let c=p;c<p+3;c++){
   const sum=pixels[c]+pixels[c+dx]+pixels[c+dy]+pixels[c+dx+dy];
   packed=packed*16+Math.round(sum/68);
  }
  if(!Number.isFinite(packed))throw Error(`Invalid swatch sample at ${u},${v}`);
  return packed;
 }
 function swatch(v,start){
  const uv=[0,8,16,40].map(j=>[v[start+j+4],v[start+j+5]]),flat=v[start+6];
  const key=uv.join();
  if(cache.has(key))return cache.get(key);
  const span=(a,b)=>Math.hypot(uv[a][0]-uv[b][0],uv[a][1]-uv[b][1]);
  const samples=(a,b,c,d)=>Math.min(64,Math.max(1,Math.ceil(Math.max(span(a,b),span(c,d))*.5)));
  const w=samples(0,1,3,2),h=samples(0,3,1,2);
  let row=rows.get(h);
  if(!row||row.x+w+4>size){
   row={x:0,y:next};rows.set(h,row);next+=h+4;
   if(next>=size)throw Error('Surface sheet overflow');
  }
  const x=row.x+2,y=row.y+2;row.x+=w+4;
  for(let j=-2;j<h+2;j++)for(let i=-2;i<w+2;i++){
   const a=(Math.min(w-1,Math.max(0,i))+.5)/w,b=(Math.min(h-1,Math.max(0,j))+.5)/h;
   const coord=k=>(1-b)*((1-a)*uv[0][k]+a*uv[1][k])+b*((1-a)*uv[3][k]+a*uv[2][k]);
   data[(y+j)*size+x+i]=color(coord(0),coord(1),flat);
  }
  const result=[x,y,w,h];cache.set(key,result);return result;
 }
 return {swatch,pixels:()=>data.subarray(0,size*(next+1))};
}

function bake(scene){
 exteriors(scene);
 const {swatch,pixels}=materials(scene),models=new Map(),meshes=[],placements=[];
 for(const {shape,x,y,z,k,radius} of scene.instances){
  if(!models.has(shape)){
   const v=shape.vertices,mesh=[];
   for(let i=0;i<v.length;i+=48){
    const [u,t,w,h]=swatch(v,i);
    for(const j of [0,8,16,40]){
     const p=i+j;
     mesh.push(...v.slice(p,p+3).map(a=>Math.round(a*128)),Math.round(v[p+3]*1024),
               u+(j===8||j===16?w:0),t+(j>=16?h:0),v[p+6]|(v[p+7]<<1));
    }
   }
   if(mesh.some(a=>!Number.isInteger(a)||Math.abs(a)>32767))throw Error('Invalid vertex');
   models.set(shape,meshes.length);meshes.push(new Int16Array(mesh));
  }
  placements.push(models.get(shape),x,y,z,k,Math.ceil(radius));
 }
 const surface=pixels(),meta=Buffer.from(JSON.stringify(scene.views));
 const header=new Uint32Array([0x3344504d,surface.length,meshes.length,placements.length,meta.length]);
 const lengths=new Uint32Array(meshes.map(m=>m.length));
 const parts=[header,lengths,surface,new Float32Array(placements),...meshes,new Uint8Array(scene.outside),meta];
 return gzipSync(Buffer.concat(parts.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))));
}

const [, , input,output]=process.argv;
if(!input||!output)throw Error('Usage: node bake.mjs private/index.html scenes');
const load=loadModel(input);
mkdirSync(output,{recursive:true});
for(let number=1;number<=5;number++){
 const scene=await load(number),bytes=bake(scene);
 writeFileSync(join(output,`city-${number}.bin`),bytes);
 writeFileSync(join(output,`sprites-${number}.bin`),gzipSync(await scene.loadSprites()));
 console.log(`Map ${number}: ${bytes.length} bytes`);
}
