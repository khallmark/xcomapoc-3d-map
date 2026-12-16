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
function paint(shift=colors){
 // Each scene pixel already holds two RGB444 colors. Preserve every source bit.
 const rgba=new Uint16Array(surface.length);
 for(let i=0;i<surface.length;i++)rgba[i]=((surface[i]>>shift)<<4)|15;
 return rgba;
}
// All public surfaces are triangles, including streets and terrain.
const sharedShapes=true;
const height=new Uint8Array(3200*3200),chunks=[],rectangles=new Uint16Array();
const turnXY=(x,y,k)=>[[x,y],[-y,x],[-x,-y],[y,-x]][k];
const pickSurface=(bx,by,dx,dy,hit)=>hit;
