type Vec={x:number,y:number,z:number}
function area(a:Vec,b:Vec,c:Vec){
 const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
 return Math.sqrt((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2)
}
// Compare intrinsic surface areas, independent of camera rotation and zoom.
export function strain(rest:Vec[],faces:number[][]){
 const reference=faces.map(([i,j,k])=>area(rest[i],rest[j],rest[k]))
 const total=new Float32Array(rest.length),compressed=total.slice(),smooth=total.slice()
 faces.forEach(([i,j,k],n)=>{
  const a=reference[n]
  total[i]+=a;total[j]+=a;total[k]+=a
 })
 return (points:Vec[],scale:number,gain=.35)=>{
  compressed.fill(0)
  const factor=1/Math.max(1e-9,scale*scale)
  for(let n=0;n<faces.length;n++){
   const [i,j,k]=faces[n]
   const loss=Math.max(0,reference[n]-area(points[i],points[j],points[k])*factor)
   compressed[i]+=loss;compressed[j]+=loss;compressed[k]+=loss
  }
  for(let i=0;i<total.length;i++){
   const target=Math.min(1,compressed[i]/Math.max(1e-9,total[i])*2.4)
   smooth[i]+=(target-smooth[i])*gain
  }
  return smooth
 }
}
