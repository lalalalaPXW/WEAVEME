import {Quaternion,Vector3} from 'three'
type Joint={x:number,y:number,z:number,visibility:number}
export type Capsule={a:Vector3,b:Vector3,r:number,arm:number}
export const sleeveLength=(cut:string)=>[.59,1.69,0,.59,1.53,1.18,.39,1.53,0,0,1.82,1.88][Number(cut.slice(3))]??.59
export function anatomy(j:Joint[],w:number,h:number,cut:string,armLength=1){
 const pos=j.map(p=>new Vector3(p.x*w,p.y*h,-p.z*w))
 const center=pos[11].clone().lerp(pos[12],.5)
 const span=pos[11].distanceTo(pos[12])
 const sleeve=Math.min(2,sleeveLength(cut)*Math.max(.68,Math.min(1.5,armLength)))
 const depth:Capsule[]=[],collision:Capsule[]=[]
 const neck=center.clone().add(new Vector3(0,-span*.26,0))
 if(Math.min(j[7].visibility,j[8].visibility)>.45)neck.lerp(pos[7].clone().lerp(pos[8],.5),.52)
 depth.push({a:center.clone().add(new Vector3(0,-span*.082,0)),b:neck,r:span*.142,arm:0})
 for(const i of [11,12]){
  const arm=i===11?1:-1
  for(const k of [0,1]){
   const n=i+k*2,a=pos[n],b=pos[n+2]
   if(Math.min(j[n].visibility,j[n+2].visibility)<.45||a.distanceTo(b)<span*.09)continue
   const r=span*(k?.084:.112)
   if(sleeve>k)collision.push({a,b,r,arm})
   const start=Math.max(0,sleeve-k)+r/a.distanceTo(b)
   if(start<1)depth.push({a:a.clone().lerp(b,start),b,r:r*.84,arm})
  }
 }
 return {depth,collision,span,center}
}
export function repel(p:{x:number,y:number,z:number},c:Capsule){
 const {a,b,r}=c,x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
 const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y+(p.z-a.z)*z)/(x*x+y*y+z*z||1)))
 const dx=p.x-a.x-t*x,dy=p.y-a.y-t*y,dz=p.z-a.z-t*z
 const d2=dx*dx+dy*dy+dz*dz
 if(d2>=r*r)return
 if(d2<1e-10){p.z+=r;return}
 const f=r/Math.sqrt(d2)-1
 p.x+=dx*f;p.y+=dy*f;p.z+=dz*f
}

// Parallel transport keeps the cross section circular even when the arm points at the lens.
export function armFrame(chain:Vector3[],sign:number){
 const [a,b,c]=chain
 const upper=b.clone().sub(a),lower=c.clone().sub(b)
 if(upper.lengthSq()<1)upper.set(0,1,0)
 if(lower.lengthSq()<1)lower.copy(upper)
 const dir=upper.clone().normalize()
 const normal=new Vector3(dir.y,-dir.x,0)
 if(normal.lengthSq()<1e-5)normal.set(1,0,0)
 normal.normalize().multiplyScalar(sign)
 const cache=new Map<number,{center:Vector3,across:Vector3,front:Vector3}>()
 return (t:number)=>{
  const known=cache.get(t)
  if(known)return known
  const u=Math.min(1,Math.max(0,(t-.8)/.4))
  const center=b.clone().addScaledVector(upper,Math.min(0,t-.8)+.2*(2*u-u*u-1)).addScaledVector(lower,Math.max(0,t-1.2)+.2*u*u)
  const tangent=upper.clone().lerp(lower,u)
  if(tangent.lengthSq()<1)tangent.copy(dir)
  tangent.normalize()
  const across=normal.clone().applyQuaternion(new Quaternion().setFromUnitVectors(dir,tangent))
  const front=across.clone().cross(tangent).normalize().multiplyScalar(sign)
  const frame={center,across,front}
  cache.set(t,frame)
  return frame
 }
}
