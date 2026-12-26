import {it,expect} from 'vitest'
import {acceptSample,frameDelay} from '../src/studio/clipTools'

it('takes at most one sample for a presented frame and skips backwards clocks',()=>{
 const times:number[]=[]
 for(const t of [0,0,.02,.067,.06,.13,.13,.20,NaN,Infinity,-1]){
  if(acceptSample(times.at(-1),t,true))times.push(t)
 }
 expect(times).toEqual([0,.067,.13,.2])
})
it('skips lost fits without throwing away earlier usable frames',()=>{
 expect(acceptSample(undefined,0,false)).toBe(false)
 expect(acceptSample(.2,.3,false)).toBe(false)
 expect(acceptSample(.2,.4,true)).toBe(true)
})
it('supports short 15 fps clips with either 12 or 24 frames and uses media time for replay',()=>{
 for(const limit of [12,24]){
  const frames:{time:number}[]=[]
  for(let i=0;i<limit;i++){
   const t=i/15
   if(acceptSample(frames.at(-1)?.time,t,true))frames.push({time:t})
  }
  expect(frames).toHaveLength(limit)
  expect(frameDelay(frames,0)).toBe(67)
  expect(frameDelay(frames,limit-1)).toBe(67)
 }
})
