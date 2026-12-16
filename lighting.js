// Rasterize each rebuilt top into the same height field used by the map and shadows.
for(const item of instances)rasterize(worldVertices(item));
function rasterize(v){
for(let i=0;i<v.length;i+=24){
 const x=v[i],y=v[i+1],z=v[i+2],u=v[i+8],w=v[i+9],a=v[i+16],b=v[i+17];
 const det=(u-x)*(b-y)-(a-x)*(w-y);if(Math.abs(det)<1e-5)continue;
 for(let j=Math.floor(Math.min(y,w,b));j<Math.max(y,w,b);j++)for(let k=Math.floor(Math.min(x,u,a));k<Math.max(x,u,a);k++){
  const r=((k+.5-x)*(b-y)-(j+.5-y)*(a-x))/det,t=((u-x)*(j+.5-y)-(w-y)*(k+.5-x))/det;
  if(r>=0&&t>=0&&r+t<=1){const p=j*3200+k;height[p]=Math.max(height[p],Math.round(z+(v[i+10]-z)*r+(v[i+18]-z)*t))}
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
// Only the offline model needs the skyline before lighting is switched off.
const shade=sharedShapes?null:skyline(height);
