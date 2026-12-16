// Rasterize each rebuilt top into the same height field used by the map and shadows.
const occupancy=new Uint8Array(400*400*24),lights=new Uint8Array(400*400*4);
for(const item of instances){
 const v=worldVertices(item);
 rasterize(v);
 // Separate lamp placements from vegetation.js: five pole faces and six head faces.
 if(v.length!==528 || item.shape.low!==2 || Math.abs(item.shape.high-15.6)>.01)continue;
 const x=(v[432]+v[448])/2,y=(v[433]+v[449])/2,z=item.z+15;
 for(let j=Math.max(0,(y>>3)-5);j<=Math.min(399,(y>>3)+5);j++)for(let i=Math.max(0,(x>>3)-5);i<=Math.min(399,(x>>3)+5);i++){
  const p=(j*400+i)*4,dx=x-8*i-4,dy=y-8*j-4,d=Math.hypot(dx,dy);
  if(d>=40 || lights[p+3] && lights[p+3]>=255-d*5)continue;
  lights.set([128+dx*2,128+dy*2,z,255-d*5],p);
 }
}
function rasterize(v){
for(let i=0;i<v.length;i+=24){
 const x=v[i],y=v[i+1],z=v[i+2],u=v[i+8],w=v[i+9],a=v[i+16],b=v[i+17];
 const det=(u-x)*(b-y)-(a-x)*(w-y);if(Math.abs(det)<1e-5)continue;
 for(let j=Math.floor(Math.min(y,w,b));j<Math.max(y,w,b);j++)for(let k=Math.floor(Math.min(x,u,a));k<Math.max(x,u,a);k++){
  const r=((k+.5-x)*(b-y)-(j+.5-y)*(a-x))/det,t=((u-x)*(j+.5-y)-(w-y)*(k+.5-x))/det;
  if(r>=0&&t>=0&&r+t<=1){
   const p=j*3200+k,h=Math.round(z+(v[i+10]-z)*r+(v[i+18]-z)*t);
   height[p]=Math.max(height[p],h);
   occupancy[(h>>3)*160000+(j>>3)*400+(k>>3)]=255;
  }
 }
}
}
// Sweep the skyline toward the lower-right, storing the local shadow ceiling.
function skyline(height){
const shade=new Uint8Array(height.length);
for(let x=1;x<3200;x++)for(let k=x;k<height.length;k+=3200){
 const prev=k-1+((x&1)?3200:0);
 if(prev<height.length)shade[k]=Math.max(height[prev]-1,shade[prev]-1,0);
}
return shade;
}
const shade=skyline(height);
