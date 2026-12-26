import {Vector3} from 'three'
import {OneEuroFilter} from '../../vendor/webarkit/OneEuroFilter'
import type {Anchor} from './wearAnchor'

// Use seconds and relative coordinates. Keep a stationary ring still without
// delaying the next hand when someone leaves the frame.
export function wearTracking(){
 const position=new OneEuroFilter(1.7,55,2.2)
 const orientation=new OneEuroFilter(1.9,4,2.3)
 let last:Anchor|undefined,at=-1,key=''
 return (sample:Anchor|undefined,time:number,id:string,width:number):Anchor|undefined=>{
  if(!sample||!Number.isFinite(sample.size)||sample.size<=0){last=undefined;return}
  const {axis,normal,center,roll}=sample
  if(!last||id!==key||time-at>260||time<=at||Math.hypot(center.x-last.center.x,center.y-last.center.y)>sample.size*1.35||!!axis!==!!last.axis){
   position.reset();orientation.reset()
  }
  at=time;key=id
  const [x,y,z,size]=position.filter(time/1000,Float64Array.of(center.x/width,center.y/width,center.z/width,sample.size/width))
  const [cos,sin,ax,ay,az,nx,ny,nz,yaw]=orientation.filter(time/1000,Float64Array.of(Math.cos(roll),Math.sin(roll),
   axis?.x??0,axis?.y??0,axis?.z??0,normal?.x??0,normal?.y??0,normal?.z??0,sample.earYaw??0))
  const result:Anchor={center:new Vector3(x*width,y*width,z*width),size:size*width,roll:Math.atan2(sin,cos)}
  if(sample.earYaw!==undefined)result.earYaw=yaw
  if(axis&&normal){
   const dir=new Vector3(ax,ay,az).normalize()
   const face=new Vector3(nx,ny,nz)
   face.addScaledVector(dir,-dir.dot(face))
   if(dir.lengthSq()<.9||face.lengthSq()<.01){last=undefined;return sample}
   result.axis=dir;result.normal=face.normalize()
   result.radius=sample.radius!*result.size/sample.size
  }
  last=result
  return result
 }
}
