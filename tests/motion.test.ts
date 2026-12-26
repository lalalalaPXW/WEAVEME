import type {ImageSegmenter} from '../vendor/pose/vision_bundle.mjs'
import {expect,it} from 'vitest'
import {matteStream,registerMask,maskDeadline} from '../src/studio/matte'

it('switches away from persistent worker lag but tolerates a single slow inference',()=>{
 const expired=maskDeadline()
 expect([700,510,700,800,600,520,521,565,701,640].map(expired)).toEqual([false,false,false,false,false,false,false,false,false,true])
})
it('uses the current frame on demand, releases each mask and shuts down once',async()=>{
 let released=0,closed=0
 const pixels=new Uint8Array([4,3])
 const local={close(){closed++},segmentForVideo(){
  return {categoryMask:{getAsUint8Array:()=>pixels,width:2,height:1},close(){released++;pixels.fill(0)}}
 }}
 const stream=matteStream(async()=>{throw Error('worker should stay disabled')},async()=>local as unknown as ImageSegmenter,true)
 await Promise.resolve()
 expect(stream.mode).toBe('同步')
 const mask=stream.read({} as HTMLCanvasElement,[],42)!
 expect(mask.time).toBe(42)
 expect([...mask.labels]).toEqual([4,3])
 expect(released).toBe(1)
 stream.close();stream.close()
 expect(closed).toBe(1)
 expect(stream.read({} as HTMLCanvasElement,[],100)).toBeUndefined()
})

const pose=Array.from({length:21},(_,i)=>({x:i%2?.65:.35,y:.45,z:0,visibility:.92}))
const labels=new Uint8Array(400)
labels[102]=1;labels[205]=4;labels[215]=2
const frame={pose,width:20,height:20,labels,time:200}
it('translates the silhouette, keeps all original pixels untouched and clips at the border',()=>{
 const moved=pose.map(p=>({...p,x:p.x-.05,y:p.y+.05}))
 const result=registerMask(frame,moved,450)!
 expect(result.labels[121]).toBe(1)
 expect(result.labels[224]).toBe(4)
 expect(result.labels[234]).toBe(2)
 expect(result.labels[215]).toBe(0)
 expect(labels[215]).toBe(2)
})
it('rejects stale, empty, reversed and displaced poses',()=>{
 expect(registerMask(frame,pose,800)).toBeUndefined()
 expect(registerMask(frame,pose,100)).toBeUndefined()
 expect(registerMask(frame,[],230)).toBeUndefined()
 expect(registerMask(frame,pose.map(t=>({...t,x:1-t.x})),220)).toBeUndefined()
 expect(registerMask(frame,pose.map(t=>({...t,y:t.y+.2})),225)).toBeUndefined()
})
it('drops only moving occluders, preserving a steady garment',()=>{
 const next=pose.map((p,i)=>[0,13,16].includes(i)?{...p,x:p.x+.12}:p)
 const prediction=registerMask(frame,next,300)!
 expect(prediction.left).toBe(false);expect(prediction.right).toBe(false)
 expect(prediction.labels[205]).toBe(4)
 expect(prediction.labels[102]).toBe(0)
 expect(prediction.labels[215]).toBe(0)
})
