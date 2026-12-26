import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {fitPose,garmentMesh} from '../src/modules/surface'
import {hand,type Hand} from '../src/studio/gestures'
import {airActions} from '../src/studio/airActions'
import {fillGround} from '../src/studio/veilFill'
import {workshopCommands,metalChanges} from '../src/studio/workshopCommands'
import {assemble} from '../src/studio/MaterialFactory'
import {fitEarPair} from '../src/studio/earFit'

const grab=(x:number,y=.5,pinch=.1):Hand=>({x,y,pinch,spread:false,scissors:false,angle:0,gap:.8})
it('continues a single drag as a two hand rotation about the held point despite switched detector order',()=>{
 const p=fresh(),a=object('brooch','胸针','front0',5)
 a.anchorXY=[.5,.5];p.parts.push(a)
 const act=airActions()
 let t=0
 const step=(...hands:Hand[])=>act(hands,t+=40,p,'front')
 expect(step(grab(.5)).kind).toBe('edit')
 expect(step(grab(.81,.5,.9),grab(.53)).kind).toBe('edit')
 for(const y of [.5,.55,.61])expect(step(grab(.54),grab(.8,y))).toMatchObject({kind:'edit',final:false})
 const e=step(grab(.8,.61,.9),grab(.54,.5,.9))
 if(e.kind!=='edit'||!e.final)throw Error('expected release')
 const engine=new DesignEngine(p)
 engine.execute({operations:e.ops,id:uid(),baseRevision:0,projectId:p.id})
 const after=engine.getSnapshot().parts.at(-1)!
 expect(after.anchorXY[0]).toBeCloseTo(.54)
 expect(after.anchorXY[1]).toBeCloseTo(.5)
 expect(after.rotationDeg).toBeGreaterThan(20)
 expect(after.sizeXY[0]).toBeGreaterThan(a.sizeXY[0])
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)).toEqual(a)
})
it('still cancels a combined transform on loss of either hand',()=>{
 const p=fresh(),act=airActions()
 p.parts.push({...object('brooch','胸针','front0',5),anchorXY:[.5,.5]})
 act([grab(.5)],10,p,'front')
 act([grab(.5),grab(.8)],40,p,'front')
 expect(act([grab(.5)],80,p,'front').kind).toBe('point')
})
it('lets an extended index finger aim without activating a pinch or scissors',()=>{
 const points=Array.from({length:21},()=>({x:.5,y:.6,z:0}))
 points[0].y=.8;points[5].x=.43;points[17].x=.58
 points[8].y=.25
 const h=hand(points,points)
 expect(h.pointing).toBe(true)
 expect(h.scissors).toBe(false)
 points[12].y=.28
 expect(hand(points,points).pointing).toBe(false)
})
it('measures finger distance in camera pixels for wide and portrait crops',()=>{
 const points=Array.from({length:21},(_,i)=>({x:.3+i*.01,y:.4+i*.014,z:.04}))
 points[4].x=points[8].x+.03
 const ref=hand(points,points)
 for(const aspect of [.56,1.78]){
  const sample=hand(points.map(p=>({...p,x:p.x/aspect})),points,aspect)
  expect(sample.pinch).toBeCloseTo(ref.pinch)
  expect(sample.facing).toBeCloseTo(ref.facing!)
 }
})
it('fills only connected ground, respecting protected thread, transparency and image borders',()=>{
 const data=new Uint8ClampedArray(6*3*4).fill(255)
 const src={data,width:6,height:3} as ImageData,mask=new Int8Array(18)
 data[2*4+3]=0;mask[8]=-100;data[14*4+1]=20
 expect(fillGround(mask,src,{seed:0,tolerance:30})).toBe(6)
 expect(mask[8]).toBe(-100)
 expect(mask[5]).toBe(0)
 expect(fillGround(mask,src,{seed:2,tolerance:30})).toBe(0)
 expect(fillGround(mask,src,{seed:8,tolerance:30})).toBe(0)
})
it('keeps the earring posts fixed under repeated scaling, pendulum motion and tilt',()=>{
 const a=object('brooch','耳坠','front0',5),root=assemble(a)
 const posts=root.children.filter(c=>c.position.y===.32)
 expect(posts).toHaveLength(2)
 for(const t of [.4,-.2,0]){
  fitEarPair(root,true,t,1+t,.3)
  expect(posts[0].position.toArray()).toEqual([-.22,0,0])
  expect(posts[1].position.toArray()).toEqual([.22,0,0])
 }
 expect(posts[0].scale.x).toBeCloseTo(.23)
})
it('changes the projected cuff width and reach while preserving the entire sleeve seam',()=>{
 const p=fresh(),{points}=garmentMesh(p,true,false,true)
 const pose=Array.from({length:33},(_,i)=>({x:i%2?.65:.35,y:i<13?.27:i<15?.57:.84,z:0,visibility:1}))
 const short=fitPose(pose,900,690,'cut0',1,1,.68,.72)!,long=fitPose(pose,900,690,'cut0',1,1,1.5,1.35)!
 const changes=points.filter(v=>v.arm&&v.tee).map(v=>{
  const a=new Vector3(),b=new Vector3()
  short(v,a);long(v,b)
  return {t:v.along,d:a.distanceTo(b)}
 })
 expect(changes.length).toBeGreaterThan(100)
 expect(changes.filter(v=>v.t===0).every(v=>v.d===0)).toBe(true)
 expect(Math.max(...changes.filter(v=>v.t===1).map(v=>v.d))).toBeGreaterThan(70)
})
it('preserves multiple settings in one reversible command and refuses invalid inputs',()=>{
 const p=fresh(),a=object('brooch','戒指','front0',5)
 p.parts.push(a)
 const command=(s:string)=>workshopCommands(s,p,a.id)
 const operations=command('主石祖母绿，六爪，主石水滴，配石用蓝宝石，配石渐小28%，戒圈带宽3毫米，配石直径2毫米，预留弧长0.2毫米，每侧配石3颗')
 expect(operations).toHaveLength(1)
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),baseRevision:0,projectId:p.id,operations})
 const result=engine.getSnapshot().parts.at(-1)!
 expect(result).toMatchObject({band:{width:3},ringSet:{side:2,fade:.28,pairs:3,gap:.2,accent:'#2457bd'},prongs:6,jewel:{shape:'水滴',accent:'#008664'}})
 expect(metalChanges(a,result).join()).toContain('主石色样 祖母绿')
 for(const bad of ['主石红宝石，配石渐小70%','主石直径6毫米，戒圈带宽1毫米','配石猫眼','配石直径2颗'])expect(()=>command(bad)).toThrow()
})
