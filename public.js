const response=await fetch(`city-${number}.bin`);
if(!response.ok)throw Error('Map unavailable. Reload the page or choose a different city.');
const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
const {surface,instances,outside,views}=decodeScene(await new Response(stream).arrayBuffer());
const atlasWidth=4096,atlasHeight=surface.length/atlasWidth;
const colors=12,evening=0;
function paint(shift=colors){
 const rgba=new Uint8Array(surface.length*4);
 for(let i=0;i<surface.length;i++){
  const rgb=surface[i]>>shift;
  rgba[4*i]=17*((rgb>>8)&15);rgba[4*i+1]=17*((rgb>>4)&15);rgba[4*i+2]=17*(rgb&15);
  rgba[4*i+3]=255;
 }
 return rgba;
}
// All public surfaces are triangles, including streets and terrain.
const sharedShapes=true;
const height=new Uint8Array(3200*3200),chunks=[],rectangles=new Uint16Array();
const turnXY=(x,y,k)=>[[x,y],[-y,x],[-x,-y],[y,-x]][k];
const pickSurface=(bx,by,dx,dy,hit)=>hit;
