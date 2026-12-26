import {seamFinish} from '../src/studio/seamFinish'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {it,expect} from 'vitest'
import {fresh,pattern} from '../src/modules/garments'
import {fitPose,garmentMesh,dynamics,anatomy} from '../src/modules/surface'

it('closes the rendered seam after quilting without averaging an opposing crease',()=>{
 const charts=[0,1].map(sign=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([0,0,sign,0,0,sign,0,0,sign,0,0,sign],3))
  g.setAttribute('normal',new Float32BufferAttribute([0,1,0,0,1,0,0,.8,.6,0,-1,0],3))
  return g
 })
 const points=[0,1,0,1].map(junction=>({junction,x:0,y:0,z:0,u:0,v:0,light:1}))
 seamFinish(points,charts)()
 expect(charts[0].attributes.position.getZ(0)).toBe(.5)
 expect(charts[1].attributes.normal.getZ(2)).toBeCloseTo(.3162)
 expect(charts[1].attributes.normal.getY(3)).toBe(-1)
})
it.each([1,4,5,6,7,10,11])('cut%i keeps every cap and side station joined through pose, cuff edits and collision',n=>{
 const p={...fresh(),template:pattern(n)}
 const {points,faces}=garmentMesh(p,true,false,true)
 const pose=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:1}))
 for(const i of [11,12,13,14,15,16,23,24]){
  pose[i].x=i%2?.65:.35
  pose[i].y=i>=23?.79:i>=15?.75:i>=13?.55:.3
 }
 const move=dynamics(points,faces)
 const pairs=points.flatMap((v,i)=>v.junction!==undefined&&i!==v.junction?[[v.junction,i]]:[])
 const heads=points.filter(v=>v.along===0)
 expect(heads).toHaveLength(108)
 expect(heads.every(v=>v.junction!==undefined&&!points[v.junction].arm)).toBe(true)
 expect(pairs.length).toBeGreaterThan(210)
 for(const step of [0,1,2,3]){
  pose[13].x=.68+.07*step;pose[13].y=.56-.13*step;pose[13].z=-.06*step
  pose[23].visibility=step===0?1:.1
  const arm=.74+step*.23
  const fit=fitPose(pose,900,690,p.template.id,1+step*.06,.9,arm,.8+step*.17)!
  const targets=points.map(v=>{const q={x:0,y:0,z:0};fit(v,q);return q})
  const gap=()=>Math.max(...pairs.map(([i,j])=>Math.hypot(targets[i].x-targets[j].x,targets[i].y-targets[j].y,targets[i].z-targets[j].z)))
  expect(gap()).toBeLessThan(.0001)
  move(targets,1000+step*45,anatomy(pose,900,690,p.template.id,arm).collision)
  expect(gap()).toBeLessThan(.0001)
 }
})
