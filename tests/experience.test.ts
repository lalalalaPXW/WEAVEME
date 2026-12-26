import {describe,expect,it} from 'vitest'
import {carats,CUTS,STONES,gemLabels} from '../src/studio/gemLibrary'
import {cutStarts,gemCut} from '../src/contracts/gemCut'
import {Vector3} from 'three'
import {design,tones,setPalette,toolColors,styles,recolor} from '../src/studio/playDesign'
import {wearTracking} from '../src/studio/wearTracking'

it('validates editable cut profiles and uses JewelCraft gemlib units',()=>{
 expect(Object.keys(CUTS)).toHaveLength(17)
 expect(Object.keys(gemLabels).sort()).toEqual(Object.keys(STONES).sort())
 for(const start of Object.values(cutStarts))expect(gemCut.parse(start)).toEqual(start)
 expect(carats('DIAMOND','ROUND',[6.5,6.5,4])).toBe(1.020)
 expect(carats('SAPPHIRE','EMERALD',[5,7,4])).toBe(1.471)
 expect(carats('RUBY','HEART',[0,4,5])).toBeUndefined()
})
describe('guest design tool',()=>{
 const colors=['#eda037','#ffc688','#783561']
 const call={name:'propose_palette',arguments:{primary:'#EDA037',secondary:colors[1],accent:colors[2]}}
 it('accepts only the three named RGB arguments',()=>{
  expect(toolColors('<tool_call>\n'+JSON.stringify(call)+'\n</tool_call>')).toEqual(colors)
  for(const unexpected of [{...call,name:'edit'},{...call,extra:true},{...call,arguments:{...call.arguments,primary:'red'}},[call,call]]){
   expect(toolColors(JSON.stringify(unexpected))).toBeUndefined()
  }
 })
 for(const style of styles)it(style+' previews, commits and undoes as one revision',()=>{
  const e=design(style),original=e.getSnapshot(),b=setPalette(original,colors)
  expect(tones(e.preview(b))).toEqual(colors)
  expect(e.getSnapshot()).toEqual(original)
  e.execute(b)
  expect(e.getSnapshot().revision).toBe(original.revision+1)
  expect(tones(e.getSnapshot())).toEqual(colors)
  e.undo()
  expect(tones(e.getSnapshot())).toEqual(tones(original))
  const stale=setPalette(e.getSnapshot(),colors)
  recolor(e,0,'#333333')
  expect(()=>e.execute(stale)).toThrow()
  expect(tones(e.getSnapshot())[0]).toBe('#333333')
 })
 it('preserves all zones when one sleeve is locked',()=>{
  const e=design('tee'),p=e.getSnapshot()
  e.execute({...setPalette(p,colors),operations:[{type:'lock',target:p.parts[1].id,locked:true}]})
  expect(()=>e.execute(setPalette(e.getSnapshot(),colors))).toThrow()
  expect(tones(e.getSnapshot())).toEqual(tones(p))
 })
})
describe('wear filter',()=>{
 const sample=(x:number,roll=0)=>({center:new Vector3(x,100,0),size:55,roll,axis:new Vector3(0,1,0),normal:new Vector3(0,0,1),radius:15})
 it('attenuates static jitter, follows movement and clears stale tracking',()=>{
  const filter=wearTracking()
  const values=Array.from({length:20},(_,i)=>filter(sample(200+(i%2?2:-2)),i*33,'ring',960)!.center.x)
  expect(Math.max(...values.slice(10))-Math.min(...values.slice(10))).toBeLessThan(2)
  expect(filter(sample(250),660,'ring',960)!.center.x).toBeGreaterThan(225)
  expect(filter(sample(207),693,'index',960)!.center.x).toBeCloseTo(207)
  expect(filter(undefined,726,'index',960)).toBeUndefined()
  expect(filter(sample(244),759,'index',960)!.center.x).toBeCloseTo(244)
 })
 it('takes the short arc around pi and keeps an orthogonal frame',()=>{
  const filter=wearTracking()
  filter(sample(110,3.12),0,'ring',960)
  const a=filter(sample(113,-3.12),33,'ring',960)!
  expect(Math.abs(a.roll)).toBeGreaterThan(3)
  expect(a.axis!.dot(a.normal!)).toBeCloseTo(0)
 })
})
