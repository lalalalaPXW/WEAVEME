import {expect,it} from 'vitest'
import {fresh,object,pattern} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {garmentMesh} from '../src/modules/surface'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {airActions} from '../src/studio/airActions'
import {airView} from '../src/studio/airView'
import {cutHem} from '../src/studio/cutHem'
import type {Hand} from '../src/studio/gestures'

const v=(x:number,y=.67):Hand=>({x,y,pinch:1,gap:.9,angle:0,scissors:true,spread:false})
const grab=(x:number,pinch=.1):Hand=>({...v(x,.5),pinch,scissors:false})
const stroke=[.19,.29,.42,.54,.64,.8].map(x=>v(x,.62+x*.1))
it.each(['front','back'])('cuts from %s across both panels with one undo and a persistent mesh',async side=>{
 const p=fresh(),engine=new DesignEngine(p),act=airActions()
 const steps=(side==='front'?stroke:stroke.slice().reverse()).map((h,i)=>act([h],i*70,p,side))
 const edit=steps.at(-1)!
 expect(steps.slice(0,-1).every(e=>e.kind==='cut')).toBe(true)
 if(edit.kind!=='edit'||!edit.final)throw Error('missing cut')
 engine.execute({id:'cut',projectId:p.id,baseRevision:0,operations:edit.ops})
 const after=engine.getSnapshot()
 expect(after.revision).toBe(1)
 expect(after.parts).toEqual(p.parts)
 const edge=(id:string)=>after.template.regions.find(r=>r.id===id+'0')!.outline.slice(6,-1)
 const back=edge('back').reverse()
 expect(back).toHaveLength(17)
 edge('front').forEach(([x,y],i)=>{
  expect(back[i][0]).toBeCloseTo(1-x)
  expect(back[i][1]).toBeCloseTo(y)
 })
 for(const worn of [false,true]){
  const body=garmentMesh(after,true,false,worn).points.filter(a=>!a.arm)
  expect(Math.max(...body.map(a=>a.v))).toBeLessThan(.71)
 }
 expect(act([v(.8)],430,after,side).kind).toBe('point')
 expect((await unpackProject(await packProject(after,{}))).project).toEqual(after)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
 engine.redo()
 expect(engine.getSnapshot().template).toEqual(after.template)
 expect(()=>cutHem(after,side,stroke.map(h=>v(h.x,.75)))).toThrow()
})
it('applies short hems to the parametric tops and dress while retaining their sleeves',()=>{
 for(const n of [0,1,2,3,4,5,6,7,10,11]){
  const p={...fresh(),template:pattern(n)},engine=new DesignEngine(p)
  const ops=cutHem(p,'front',stroke.map(h=>v(h.x,.56)))
  engine.execute({id:'hem',projectId:p.id,baseRevision:0,operations:ops})
  const after=engine.getSnapshot()
  expect(after.template.regions[1]).toEqual(p.template.regions[1])
  expect(after.template.regions[0].outline).toHaveLength(24)
  expect(garmentMesh(after).points.every(a=>Number.isFinite(a.x+a.y+a.z))).toBe(true)
 }
})
it('uses the midpoint for paired edits, returning a single transform on release',()=>{
 const p=fresh(),act=airActions()
 p.parts.push({...object('brooch','胸针','front0',5),anchorXY:[.5,.5]})
 const pair=(d:number,time:number,pinch=.1)=>act([grab(.5-d,pinch),grab(.5+d,pinch)],time,p,'front')
 expect(pair(.1,10,.8).kind).toBe('view')
 for(const [i,d] of [.1,.11,.12].entries()){
  expect(pair(d,60+50*i)).toMatchObject({kind:'edit',final:false})
 }
 const e=pair(.13,230,.8)
 if(e.kind!=='edit'||!e.final)throw Error('missing pair edit')
 const engine=new DesignEngine(p)
 engine.execute({id:'grab',projectId:p.id,baseRevision:0,operations:e.ops})
 expect(engine.getSnapshot().parts.at(-1)!.sizeXY[0]).toBeCloseTo(1.2*p.parts.at(-1)!.sizeXY[0])
})
it('requires a continuous edge crossing and protects layers, armholes and unsupported cuts',()=>{
 const p=fresh(),act=airActions()
 expect(act([v(.51)],0,p,'front').kind).toBe('point')
 expect(act([v(.15)],50,p,'front').kind).toBe('cut')
 expect(act([],120,p,'front').kind).toBe('point')
 expect(act([v(.8)],200,p,'front').kind).toBe('point')
 expect(()=>cutHem(p,'front',stroke.map(h=>v(h.x,.26)))).toThrow()
 expect(()=>cutHem({...p,template:pattern(8)},'front',stroke)).toThrow()
 for(const locked of [false,true]){
  const q=fresh()
  if(locked)q.parts[0].locked=true
  else q.parts.push({...object('brooch','胸针','front0',5),anchorXY:[.5,.8]})
  const e=new DesignEngine(q)
  expect(()=>e.execute({id:'guard',projectId:q.id,baseRevision:0,operations:cutHem(q,'front',stroke)})).toThrow()
  expect(e.getSnapshot().revision).toBe(0)
 }
})
it('holds the target until release, pans empty space, and cancels on revision changes',()=>{
 const p=fresh(),act=airActions()
 p.parts.push({...object('brooch','胸针','front0',5),anchorXY:[.5,.5]})
 expect(act([grab(.15)],30,p,'front').kind).toBe('pan')
 expect(act([grab(.5)],80,p,'front').kind).toBe('pan')
 expect(act([grab(.5,.7)],150,p,'front').kind).toBe('view')
 for(const [i,x] of [.5,.55,.58].entries()){
  expect(act([grab(x)],200+i*50,p,'front')).toMatchObject({kind:'edit',final:false})
 }
 expect(act([grab(.6,.8)],360,p,'front')).toMatchObject({kind:'edit',final:true,ops:[{patch:{anchorXY:[.58,.5]}}]})
 act([grab(.5,.8)],400,p,'front')
 act([grab(.5)],440,p,'front')
 expect(act([grab(.5,.8)],480,{...p,revision:1},'front').kind).toBe('point')
})
it('keeps tracking through a duplicate detection during a turn across the angle boundary',()=>{
 const view=airView()
 const flips=[-2.6,-2.6,-2.7,-2.6,-2.6,2.7,1.5,.96,.4,.25,.23,.2].map((angle,i)=>{
  const h={...grab(.5,1),angle,palm:{x:.5,y:.48},facing:Math.cos(angle)*.55}
  return view(i===6?[{...h,palm:{x:.5,y:.32}},h]:[h],i*120).flip
 })
 expect(flips.filter(Boolean)).toHaveLength(1)
})
