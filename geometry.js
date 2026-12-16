// Keep spatial draw order, including ties between coplanar faces. Only the
// offline model needs a permanent world-space copy of every triangle.
instances.sort((a,b)=>(a.y>>7)-(b.y>>7)||a.x-b.x);
let vertexCount=0,largest=0;
for(const item of instances){
 const {shape,z}=item,v=shape.vertices;
 item.first=vertexCount;item.n=v.length/8;
 vertexCount+=item.n;largest=Math.max(largest,item.n);
 if(shape.low===undefined){
  shape.low=Infinity;shape.high=-Infinity;
  for(let i=2;i<v.length;i+=8){shape.low=Math.min(shape.low,v[i]);shape.high=Math.max(shape.high,v[i])}
 }
 item.low=z+shape.low;item.high=z+shape.high;
}
const detailData=new Float32Array(8*(sharedShapes?largest:vertexCount));
function worldVertices({shape,x,y,z,k,first,n}){
 const v=shape.vertices;
 const start=sharedShapes?0:first*8;
 const result=detailData.subarray(start,start+8*n);
 if(!sharedShapes)result.set(v);
 for(let i=0;i<v.length;i+=8){
  const [dx,dy]=turnXY(v[i],v[i+1],k);
  result[i]=x+dx;result[i+1]=y+dy;result[i+2]=z+v[i+2];
 }
 return result;
}
function detailHeight(px,py,dx=0,dy=0){
 let best=0;
 for(const item of instances){
  const {x,y,radius,first,n,low,high}=item;
  if(high<=best)continue;
  const mid=(low+high)*.5,half=(high-low)*.5;
  if(Math.abs(px+dx*mid-x)>radius+half*Math.abs(dx)||Math.abs(py+dy*mid-y)>radius+half*Math.abs(dy))continue;
  const v=sharedShapes?worldVertices(item):detailData.subarray(first*8,(first+n)*8);
  for(let i=0;i<v.length;i+=24){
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
