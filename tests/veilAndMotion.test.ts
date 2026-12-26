import {expect,it} from 'vitest'
import {paintVeil,mixVeil,type VeilStroke} from '../src/studio/sheerBrush'
import {photoRect} from '../src/studio/WearCrop'
import {registerMask} from '../src/studio/matte'
it('corrects residual ground while preserving embroidery and existing transparency',()=>{
 const img=()=>({data:new Uint8ClampedArray(40*40*4),width:40,height:40}) as ImageData
 const src=img(),auto=img(),out=img(),mask=new Int8Array(1600)
 for(let i=0;i<1600;i++)src.data.set([156,45,127,i===820?0:200],i*4)
 const stroke:VeilStroke={mode:'去残底',r:4,points:[[5,20],[36,20]]}
 paintVeil(mask,40,40,stroke,1)
 mixVeil(out,src,auto,mask,.25)
 expect([...out.data.slice(810*4,811*4)]).toEqual([229,228,222,50])
 expect(out.data[820*4+3]).toBe(0)
 paintVeil(mask,40,40,{...stroke,mode:'保留绣线'},1)
 mixVeil(out,src,auto,mask,.25)
 expect(out.data[810*4+3]).toBe(200)
 paintVeil(mask,40,40,{...stroke,mode:'恢复自动'},1)
 mixVeil(out,src,auto,mask,.25)
 expect(out.data[810*4+3]).toBe(0)
})
it('maps a drag through letterboxing, including reverse drags and empty regions',()=>{
 expect(photoRect([0,0],[960,720],960,864)).toEqual({x:0,y:0,width:960,height:864})
 expect(photoRect([800,540],[160,180],1600,800)).toEqual({x:267,y:100,width:1066,height:600})
 expect(photoRect([0,0],[40,710],960,864)).toBeUndefined()
})
it('rotates forearm skin across the torso, leaving hair and the original mask intact',()=>{
 const pose=Array.from({length:17},(_,i)=>({x:i%2?.75:.25,y:.25,z:0,visibility:1}))
 pose[13].y=.5;pose[15].y=.5;pose[15].x=.45
 pose[14].visibility=0
 const labels=new Uint8Array(10000).fill(4)
 labels[5060]=2;labels[4150]=1
 const next=structuredClone(pose)
 next[15].x=.51;next[15].y=.32
 const f={width:100,height:100,labels,pose,time:80}
 const frame=registerMask(f,next,260)!
 expect(frame.left).toBe(true)
 expect(frame.labels[4163]).toBe(2)
 expect(frame.labels[5060]).not.toBe(2)
 expect(frame.labels[4150]).toBe(1)
 expect(labels[4163]).toBe(4)
 // A second, stationary arm must not bring back the first arm's old location.
 pose[14].visibility=next[14].visibility=1
 pose[16].y=next[16].y=.55
 labels[4125]=2
 const both=registerMask(f,next,260)!
 expect(both.labels[4125]).toBe(2)
 expect(both.labels[4163]).toBe(2)
 expect(both.labels[5060]).not.toBe(2)
 next[15].visibility=.2
 expect(registerMask(f,next,260)?.left).toBe(false)
})
