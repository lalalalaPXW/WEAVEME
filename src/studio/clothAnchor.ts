import * as T from 'three'

// UV runs right and down when viewing each side from outside. Recover the
// tangent frame from those derivatives, independent of triangle winding.
export function clothAnchor(geo:T.BufferGeometry,[u,v]:[number,number]){
 const {uv,position}=geo.attributes,index=geo.index
 if(!index||!uv)return
 for(let n=0;n<index.count;n+=3){
  const i=index.getX(n),j=index.getX(n+1),k=index.getX(n+2)
  const x=uv.getX(i),y=uv.getY(i)
  const a=uv.getX(j)-x,b=uv.getY(j)-y,c=uv.getX(k)-x,d=uv.getY(k)-y
  const det=a*d-b*c
  if(Math.abs(det)<1e-11)continue
  const s=((u-x)*d-(v-y)*c)/det,t=((v-y)*a-(u-x)*b)/det
  if(s< -1e-6||t< -1e-6||s+t>1.000001)continue
  const origin=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3(),normal=new T.Vector3(),basis=new T.Matrix4()
  return (node:T.Object3D,spin:number,clearance:number)=>{
   origin.fromBufferAttribute(position,i)
   ab.fromBufferAttribute(position,j).sub(origin)
   ac.fromBufferAttribute(position,k).sub(origin)
   right.copy(ab).multiplyScalar(d/det).addScaledVector(ac,-b/det)
   up.copy(ab).multiplyScalar(c/det).addScaledVector(ac,-a/det)
   normal.crossVectors(right,up)
   if(normal.lengthSq()<1e-12||!Number.isFinite(normal.lengthSq()))return false
   normal.normalize();right.normalize();up.crossVectors(normal,right)
   node.position.copy(origin).addScaledVector(ab,s).addScaledVector(ac,t).addScaledVector(normal,clearance)
   node.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,normal))
   node.rotateZ(spin)
   return true
  }
 }
}

// Leave a narrow gap at the deepest point of the assembled setting.
export function offsetFor(jewel:T.Object3D){
 const box=new T.Box3().setFromObject(jewel)
 return .035+Math.max(0,-box.min.z)
}
