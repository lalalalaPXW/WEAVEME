import {expect,it} from 'vitest'
import {fitPose,garmentMesh} from '../src/modules/surface'
import {fresh,pattern,cuts} from '../src/modules/garments'
function frame(){
 const j=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:1}))
 for(const i of [11,12,13,14,15,16,23,24]){
  j[i].x=i%2?.65:.35
  j[i].y=i>=23?.72:i>=15?.75:i>=13?.5:.3
 }
 return j
}
it('hides on loss of shoulders and can estimate missing hips',()=>{
 const j=frame()
 j[23].visibility=0
 expect(fitPose(j,800,800,'cut0')).toBeDefined()
 j[11].visibility=0
 expect(fitPose(j,800,800,'cut0')).toBeUndefined()
})
it.each(cuts)('%s keeps front and back depth in opposite order after a turn',label=>{
 const template=pattern(cuts.indexOf(label)),{points}=garmentMesh({...fresh(),template})
 const j=frame()
 function depth(){
  const project=fitPose(j,800,800,template.id)!
  const result=points.map(v=>{const out={x:0,y:0,z:0};project(v,out);return out})
  expect(result.every(t=>Object.values(t).every(Number.isFinite))).toBe(true)
  return result[32].z-result[result.length/2+32].z
 }
 expect(depth()).toBeGreaterThan(0)
 j[11].x=.35;j[12].x=.65
 expect(depth()).toBeLessThan(0)
})
it('moving one elbow only changes its sleeve',()=>{
 const {points}=garmentMesh(fresh()),j=frame()
 const sample=()=>{const project=fitPose(j,800,800,'cut0')!;return [-1,1].map(side=>{
  const result={x:0,y:0,z:0}
  project(points.find(v=>v.arm===side&&v.along===1)!,result)
  return result
 })}
 const before=sample()
 j[13].x=.9
 const after=sample()
 expect(after[0]).toEqual(before[0])
 expect(after[1].x).toBeGreaterThan(before[1].x)
})