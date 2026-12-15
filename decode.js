// Render-only MPD3 scene. The build and browser both check the entire file.
function decodeScene(buffer){
 let offset=0;
 function read(type,count){
  const result=new type(buffer,offset,count);
  offset+=result.byteLength;
  return result;
 }
 const [magic,area,n,count,length]=read(Uint32Array,5);
 if(magic!==0x3344504d||area%4096||area>4096**2||count%6||!n)throw Error('Invalid city scene');
 const sizes=read(Uint32Array,n),surface=read(Uint32Array,area),placements=read(Float32Array,count);
 if(surface.some(c=>c>0xffffff))throw Error('Invalid surface color');
 const shapes=[];
 for(const size of sizes){
  if(size%28)throw Error('Incomplete quad');
  const data=read(Int16Array,size),vertices=new Float32Array(size/28*48);
  let p=0;
  for(let i=0;i<size;i+=28)for(const j of [0,7,14,0,14,21]){
   const k=i+j;
   vertices[p++]=data[k]/128;vertices[p++]=data[k+1]/128;vertices[p++]=data[k+2]/128;
   vertices[p++]=data[k+3]/1024;vertices[p++]=data[k+4];vertices[p++]=data[k+5];
   // The low bit selects flat paint. The upper bits select the shadow receiver.
   vertices[p++]=data[k+6]&1;vertices[p++]=data[k+6]>>1;
  }
  shapes.push({vertices});
 }
 const instances=[];
 for(let i=0;i<count;i+=6){
  const [id,x,y,z,k,radius]=placements.subarray(i,i+6);
  if(!shapes[id]||!(radius>0)||k<0||k>3)throw Error('Invalid model placement');
  instances.push({shape:shapes[id],x,y,z,k,radius});
 }
 const outside=read(Uint8Array,10000);
 const views=JSON.parse(new TextDecoder().decode(read(Uint8Array,length)));
 if(offset!==buffer.byteLength||outside.some(x=>x>1)||!views[1]||!views[44]||
    Object.values(views).some(v=>v.length!==7||!v.every(Number.isFinite)))throw Error('Invalid map information');
 return {surface,instances,outside,views};
}
