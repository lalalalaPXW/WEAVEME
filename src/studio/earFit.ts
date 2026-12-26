import {Quaternion,Vector3,type Object3D} from 'three'

export const earScale=(drop:boolean)=>(drop?.23:.105)
const axis=new Vector3(0,0,1)

// Each side has its own attachment point. Keep it fixed when sizing a
// stone, tilting the head, or swinging a drop under gravity.
export {earGate as earVisibility} from '../../vendor/bridges/ears'
export function fitEarPair(root:Object3D,drop:boolean,turn:number,size=1,tilt=0,hidden=0){
 const adjust=new Quaternion().setFromAxisAngle(axis,turn)
 adjust.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),tilt))
 const k=earScale(drop)*size
 for(const child of root.children){
  const basis=child.userData.earBase??(child.userData.earBase={
   position:child.position.clone(),q:child.quaternion.clone(),scale:child.scale.clone()
  })
  const x=child.userData.earAnchor??Math.sign(basis.position.x)*.22
  child.visible=!hidden||Math.sign(x)!==hidden
  child.quaternion.copy(basis.q).premultiply(adjust)
  child.scale.copy(basis.scale).multiplyScalar(k)
  child.position.copy(basis.position)
  child.position.x-=x
  if(drop)child.position.y-=.32
  child.position.multiplyScalar(k).applyQuaternion(adjust)
  child.position.x+=x
 }
}
