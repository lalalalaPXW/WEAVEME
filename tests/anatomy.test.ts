import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {armFrame,anatomy,repel} from '../src/modules/surface'
import {strain,pendulum} from '../src/modules/surface'
it('keeps a round sleeve pointing towards the lens and smooths the elbow',()=>{
 const sample=armFrame([new Vector3(),new Vector3(0,0,200),new Vector3(200,0,200)],1)
 expect(sample(0).center.length()).toBeCloseTo(0)
 expect(sample(2).center.x).toBeCloseTo(200)
 expect(sample(.999).across.distanceTo(sample(1.001).across)).toBeLessThan(.02)
 for(const t of [0,.9,1,1.5]){
  const {front,across}=sample(t)
  expect(front.length()).toBeCloseTo(1)
  expect(front.dot(across)).toBeCloseTo(0)
 }
})
it('separates sleeves from the arm without moving distant vertices',()=>{
 const c={a:new Vector3(),b:new Vector3(0,10,0),r:2,arm:1}
 const p=new Vector3(0,4,1)
 repel(p,c)
 expect(p.z).toBe(2)
 p.x=10;repel(p,c);expect(p.x).toBe(10)
})
it('only exposes tracked skin beyond the cuff to the depth pass',()=>{
 const j=Array.from({length:33},(_,i)=>({x:i%2?.65:.35,y:i*.1,z:0,visibility:1}))
 const short=anatomy(j,600,600,'cut0'),long=anatomy(j,600,600,'cut1')
 expect(short.depth.length).toBeGreaterThan(long.depth.length)
 j[13].visibility=0
 expect(anatomy(j,600,600,'cut0').depth.some(c=>c.arm===1)).toBe(false)
})
it('folds only on compression, not on rotation or uniform rescaling',()=>{
 const rest=[new Vector3(),new Vector3(1,0,0),new Vector3(0,1,0)]
 const sample=strain(rest,[[0,1,2,0]])
 const posed=[rest[0],new Vector3(0,0,2),new Vector3(0,2,0)]
 expect(sample(posed,2,1)[0]).toBe(0)
 posed[2].y=1
 expect(sample(posed,2,1)[1]).toBe(1)
})

it('dangles from motion, settles and resets after tracking loss',()=>{
 const swing=pendulum()
 expect(swing(100,100,100)).toBe(0)
 expect(swing(114,100,160)).toBeLessThan(0)
 for(let t=180;t<3000;t+=20)swing(114,100,t)
 expect(swing(114,100,3000)).toBeCloseTo(0,3)
 expect(swing(200,100,3500)).toBe(0)
})
