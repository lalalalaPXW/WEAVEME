type XY=[number,number]
export function validateRings(shapes:XY[][]){
 for(const r of shapes){
  if(r.length<3||r.length>96)throw Error('每片需要 3 至 96 个点')
  let area=0
  for(let i=0;i<r.length;i++){
   const a=r[i],b=r[(i+1)%r.length]
   if(a.some(x=>!Number.isFinite(x)||x<0||x>1))throw Error('裁片超出画板')
   if(Math.hypot(a[0]-b[0],a[1]-b[1])<.001)throw Error('节点过近')
   area+=a[0]*b[1]-b[0]*a[1]
   const cross=(p:XY,q:XY,v:XY)=>(q[0]-p[0])*(v[1]-p[1])-(q[1]-p[1])*(v[0]-p[0])
   for(let j=i+2;j<r.length;j++){
    if(!i&&j===r.length-1)continue
    const c=r[j],d=r[(j+1)%r.length]
    if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))continue
    if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)throw Error('轮廓不能自交')
   }
  }
  if(Math.abs(area)<(shapes.length>8?.00005:.001))throw Error('裁片面积过小')
 }
}
