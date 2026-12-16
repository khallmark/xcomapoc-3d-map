// Rasterize each rebuilt top into the same height field used by the map and shadows.
const occupancy=new Uint8Array(400*400*24),lights=new Uint8Array(400*400*4);
const rooftops=[];
// Inject the luminous facade samples into a coarser RGB irradiance volume.
const radiance=new Uint8Array(200*200*12*4);
function inject(x,y,z,r,g,b){
 if(x<0||y<0||z<0||x>=3200||y>=3200||z>=192)return;
 const p=((z>>4)*40000+(y>>4)*200+(x>>4))*4;
 radiance[p]=Math.max(radiance[p],r);radiance[p+1]=Math.max(radiance[p+1],g);radiance[p+2]=Math.max(radiance[p+2],b);
}
for(const item of instances){
 const v=worldVertices(item);
 rasterize(v);
 if(sharedShapes && item.high>21){
  const raw=item.shape.vertices;
  for(let i=0;i<v.length;i+=24){
   if(Math.max(v[i+2],v[i+10],v[i+18])-Math.min(v[i+2],v[i+10],v[i+18])<1)continue;
   const u=Math.floor((raw[i+4]+raw[i+12]+raw[i+20])/3),w=Math.floor((raw[i+5]+raw[i+13]+raw[i+21])/3);
   const c=surface[u+w*atlasWidth],day=c>>12;
   const warm=(c&4095)>=0xed0 && ((c>>4)&15)>=13 && (c&15)<11 && (day>>8)<13;
   if(!warm && (day&15)-(day>>8)<6)continue;
   const p=(v[i]+v[i+8]+v[i+16])/3,q=(v[i+1]+v[i+9]+v[i+17])/3,h=(v[i+2]+v[i+10]+v[i+18])/3;
   if(h>21)inject(p,q,h,warm?255:62,warm?145:109,warm?64:191);
  }
 }
 // Separate lamp placements from vegetation.js: five pole faces and six head faces.
 if(v.length!==528 || item.shape.low!==2 || Math.abs(item.shape.high-15.6)>.01)continue;
 const x=(v[432]+v[448])/2,y=(v[433]+v[449])/2,z=item.z+15;
 inject(x,y,z-8,200,120,50);
 for(let j=Math.max(0,(y>>3)-5);j<=Math.min(399,(y>>3)+5);j++)for(let i=Math.max(0,(x>>3)-5);i<=Math.min(399,(x>>3)+5);i++){
  const p=(j*400+i)*4,dx=x-8*i-4,dy=y-8*j-4,d=Math.hypot(dx,dy);
  if(d>=40 || lights[p+3] && lights[p+3]>=255-d*5)continue;
  lights.set([128+dx*2,128+dy*2,z,255-d*5],p);
 }
}
// Diffuse across six neighbors, attenuating transmission through occupied cells.
for(let z=0;z<12;z++)for(let y=0;y<200;y++)for(let x=0;x<200;x++){
 const p=2*(x+400*y+160000*z);
 radiance[4*(x+y*200+z*40000)+3]=occupancy[p]||occupancy[p+160000];
}
const spread=radiance.slice();
for(let step=0;step<4;step++){
 const src=step%2?spread:radiance,dst=step%2?radiance:spread;
 for(let z=1;z<11;z++)for(let y=1;y<199;y++)for(let x=1;x<199;x++){
  const i=4*(x+y*200+z*40000),weight=src[i+3]?.115:.156;
  for(let k=i;k<i+3;k++)dst[k]=Math.max(src[k],weight*(src[k-4]+src[k+4]+src[k-800]+src[k+800]+src[k-160000]+src[k+160000]));
 }
}
function rasterize(v){
let roof,score=0;
for(let i=0;i<v.length;i+=24){
 const x=v[i],y=v[i+1],z=v[i+2],u=v[i+8],w=v[i+9],a=v[i+16],b=v[i+17];
 const det=(u-x)*(b-y)-(a-x)*(w-y);if(Math.abs(det)<1e-5)continue;
 // Keep a point strictly inside a substantial, near-horizontal roof triangle.
 const h=(z+v[i+10]+v[i+18])/3,area=Math.abs(det);
 if(h>=26 && area>24 && Math.max(Math.abs(z-v[i+10]),Math.abs(z-v[i+18]))<3 && h+Math.sqrt(area)*.25>score){
  roof=[(x+u+a)/3,(y+w+b)/3,h];score=h+Math.sqrt(area)*.25;
 }
 for(let j=Math.floor(Math.min(y,w,b));j<Math.max(y,w,b);j++)for(let k=Math.floor(Math.min(x,u,a));k<Math.max(x,u,a);k++){
  const r=((k+.5-x)*(b-y)-(j+.5-y)*(a-x))/det,t=((u-x)*(j+.5-y)-(w-y)*(k+.5-x))/det;
  if(r>=0&&t>=0&&r+t<=1){
   const p=j*3200+k,h=Math.round(z+(v[i+10]-z)*r+(v[i+18]-z)*t);
   height[p]=Math.max(height[p],h);
   occupancy[(h>>3)*160000+(j>>3)*400+(k>>3)]=255;
  }
 }
}
if(roof)rooftops.push(roof);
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
const shade=sharedShapes?null:skyline(height);
