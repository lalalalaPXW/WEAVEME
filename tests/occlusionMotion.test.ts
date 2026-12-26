import {expect,it} from 'vitest'
import {registerMask} from '../src/studio/matte'

const image=()=>({width:100,height:100,data:new Uint8ClampedArray(40000)}) as ImageData
function sample(){
 const pose=Array.from({length:17},(_,i)=>({x:i%2?.75:.25,y:.25,z:0,visibility:1}))
 pose[0].x=.5;pose[0].y=.12
 pose[13].y=.5;pose[15].y=.5;pose[15].x=.45
 const labels=new Uint8Array(10000).fill(4),reference=image(),current=image()
 for(const [k,id] of [[5060,2],[1250,3],[1247,1]]){
  labels[k]=id
  reference.data.set([190,110,100,255],k*4)
 }
 return {pose,frame:{time:100,labels,pose,reference,width:100,height:100},current}
}
it('supports independent head and forearm translation only where current pixels match the observation',()=>{
 const {pose,frame,current}=sample()
 const next=structuredClone(pose)
 next[0].x=.57
 next[15].x=.51;next[15].y=.32
 for(const k of [1257,4163])current.data.set([178,98,94,255],4*k)
 const f=registerMask(frame,next,320,current)!
 expect(f.labels[1257]).toBe(3)
 expect(f.labels[1254]).not.toBe(1)
 expect(f.labels[1250]).not.toBe(3)
 expect(f.labels[4163]).toBe(2)
 expect(f.labels[5060]).not.toBe(2)
 expect(frame.labels[5060]).toBe(2)
 current.data.set([60,150,230,255],4*4163)
 expect(registerMask(frame,next,320,current)?.labels[4163]).not.toBe(2)
 expect(registerMask(frame,next,480,current)?.labels[1257]).not.toBe(3)
})
it('removes stale foreground pixels on a static torso and suppresses untrusted head movement',()=>{
 const {pose,frame,current}=sample()
 current.data.set([220,135,114,255],5060*4)
 const still=registerMask(frame,pose,200,current)!
 expect(still.labels[5060]).toBe(2)
 expect(still.labels[1250]).not.toBe(3)
 const next=structuredClone(pose)
 next[0].x=.57;next[0].visibility=.1
 current.data.set([190,110,100,255],1257*4)
 expect(registerMask(frame,next,200,current)?.labels[1257]).not.toBe(3)
})
