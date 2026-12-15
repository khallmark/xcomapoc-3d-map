// Keep triangles grouped in spatial order for view culling. Store their
// world coordinates once for both drawing and exact cursor intersections.
instances.sort((a,b)=>(a.y>>7)-(b.y>>7)||a.x-b.x);
const detailData=new Float32Array(instances.reduce((n,i)=>n+i.shape.vertices.length,0));
let cursor=0;
for(const item of instances){
 const {shape,x,y,z,k}=item,v=shape.vertices;
 item.first=cursor/8;item.n=v.length/8;
 if(shape.low===undefined){
  shape.low=Infinity;shape.high=-Infinity;
  for(let i=2;i<v.length;i+=8){shape.low=Math.min(shape.low,v[i]);shape.high=Math.max(shape.high,v[i])}
 }
 item.low=z+shape.low;item.high=z+shape.high;
 for(let i=0;i<v.length;i+=8){
  const [dx,dy]=turnXY(v[i],v[i+1],k);
  detailData[cursor++]=x+dx;detailData[cursor++]=y+dy;detailData[cursor++]=z+v[i+2];
  for(let j=3;j<8;j++)detailData[cursor++]=v[i+j];
 }
}
function detailHeight(px,py,dx=0,dy=0){
 let best=0;
 for(const {x,y,radius,first,n} of instances){
  if(Math.abs(px+dx*80-x)>radius+80*Math.abs(dx)||Math.abs(py+dy*80-y)>radius+80*Math.abs(dy))continue;
  const v=detailData;
  for(let i=first*8;i<(first+n)*8;i+=24){
   const z=v[i+2],b=v[i+10]-z,c=v[i+18]-z;
   const bx=v[i+8]-v[i]-dx*b,by=v[i+9]-v[i+1]-dy*b,cx=v[i+16]-v[i]-dx*c,cy=v[i+17]-v[i+1]-dy*c;
   const det=bx*cy-by*cx;if(Math.abs(det)<1e-7)continue;
   const rx=px+dx*z-v[i],ry=py+dy*z-v[i+1];
   const u=(rx*cy-ry*cx)/det,w=(ry*bx-rx*by)/det;
   if(u>=0&&w>=0&&u+w<=1)best=Math.max(best,z+u*b+w*c);
  }
 }
 return best;
}
