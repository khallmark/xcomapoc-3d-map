async function fetchScene(name){
 const response=await fetch(`${name}-${number}.bin`);
 if(!response.ok)throw Error('Map unavailable. Reload the page or choose a different city.');
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).arrayBuffer();
}
async function loadSprites(){
 const image=new Uint8Array(await fetchScene('sprites'));
 if(image.length!==2048+6400*3360)throw Error('Incomplete sprite image');
 return image;
}
const {surface,instances,outside,views}=decodeScene(await fetchScene('city'));
const atlasWidth=4096,atlasHeight=surface.length/atlasWidth;
const colors=12,evening=0;
// A second full RGBA sheet costs up to 27 MiB before WebKit copies it to
// the GPU. Reuse one strip for both initial rendering and palette changes.
const strip=new Uint8Array(64*atlasWidth*4);
function uploadPaint(shift){
 for(let y=0;y<atlasHeight;y+=64){
  const rows=Math.min(64,atlasHeight-y),start=y*atlasWidth;
  for(let i=0;i<rows*atlasWidth;i++){
   const rgb=surface[start+i]>>shift;
   strip[4*i]=17*((rgb>>8)&15);strip[4*i+1]=17*((rgb>>4)&15);strip[4*i+2]=17*(rgb&15);
   strip[4*i+3]=255;
  }
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,atlasWidth,rows,gl.RGBA,gl.UNSIGNED_BYTE,strip.subarray(0,rows*atlasWidth*4));
 }
}
// All public surfaces are triangles, including streets and terrain.
const sharedShapes=true;
const height=new Uint8Array(3200*3200),chunks=[],rectangles=new Uint16Array();
const turnXY=(x,y,k)=>[[x,y],[-y,x],[-x,-y],[y,-x]][k];
const pickSurface=(bx,by,dx,dy,hit)=>hit;
