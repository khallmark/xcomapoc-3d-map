const sharedShapes=false;
const count=TILE_COUNT;
const [packed,lots]=CITY_MAPS[number-1];
async function unpack(data){
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const layout=new Uint16Array(await unpack(packed)),buf=await unpack('CITY_CATALOG');
const colors=new Uint8Array(buf,0,768),bits=new Uint8Array(buf,768,count*2048);
const art=new Uint8Array(buf,768+bits.length,count*65*49),props=new Uint8Array(buf,buf.byteLength-count*3);
const evening=new Uint8Array(buf,art.byteOffset+art.length,768);
const ids=new Set(layout);ids.delete(0);
// Flatten the visible city in z/y/x order. Only the finished picture and
// its visible day/dusk colors leave the offline build, never a tile sheet.
async function loadSprites(){
 const image=new Uint8Array(2048+6400*3360);
 for(let p=0;p<layout.length;p++){
  if(!layout[p])continue;
  const x=p%100,y=Math.floor(p/100)%100,z=Math.floor(p/10000);
  const start=2048+32*(99+x-y)+6400*16*(9+x+y-z);
  let src=layout[p]*65*49;
  for(let j=0;j<49;j++)for(let i=0;i<65;i++){
   const pixel=art[src++];
   if(pixel)image[start+6400*j+i]=pixel;
  }
 }
 const remap=new Uint8Array(256);
 let next=1;
 for(let p=2048;p<image.length;p++){
  const index=image[p];if(!index)continue;
  if(!remap[index]){
   remap[index]=next++;
   for(const [i,palette] of [colors,evening].entries()){
    const offset=1024*i+4*remap[index];
    image.set(palette.subarray(3*index,3*index+3),offset);image[offset+3]=255;
   }
  }
  image[p]=remap[index];
 }
 return image;
}
/*surface*/
function uploadPaint(palette){
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,atlasWidth,atlasHeight,gl.RGBA,gl.UNSIGNED_BYTE,paint(palette));
}
const outside=Array.from(layout.subarray(0,10000),t=>t>=169&&t<=174);
function pickSurface(bx,by,dx,dy,hit){
 const steps=Math.ceil(480*Math.max(1,Math.abs(dx),Math.abs(dy)));
 for(let i=0;i<steps;i++){
  const z=160*(1-(i+.5)/steps),x=bx+dx*z,y=by+dy*z;
  if(hit&&z<hit+.5)return hit;
  if(x<0||y<0||x>=3200||y>=3200)continue;
  const p=(x>>5)+100*(y>>5)+10000*(z>>4),t=layout[p];
  if(!style&&replaced.has(p))continue;
  if(t&&occupied(t,(x&31)+32*(y&31)+1024*(z&15)))return z;
 }
 return hit;
}
