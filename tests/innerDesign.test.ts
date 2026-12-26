import {expect,it} from 'vitest'
import {braidDefaults,layout,newRail} from '../src/studio/rails'
import {assemble} from '../src/studio/MaterialFactory'
import {railSweep,strands,projectedStrands} from '../src/studio/railSweep'
import {designFacts} from '../src/studio/designAnswers'
import {workshopCommands} from '../src/studio/workshopCommands'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import type {Mesh} from 'three'
import {fresh,uid,object,pattern} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {garmentMesh} from '../src/modules/surface'
import {projectSchema,sectionError,type SectionPoint} from '../src/contracts'
import {collar,editablePaper,outlineOps,relocate} from '../src/studio/paperTopology'
import {inlay,ellipse,dart} from '../src/studio/panelInlay'
import type {XY} from '../src/studio/drafting'
const area=(r:XY[])=>Math.abs(r.reduce((s,[x,y],i)=>s+x*r[(i+1)%r.length][1]-y*r[(i+1)%r.length][0],0))/2
const total=(rows:XY[][])=>rows.reduce((s,r)=>s+area(r),0)
it('keeps sleeve pairings and depths for neckline changes across the standard tops',()=>{
 for(const id of [0,1,2,3,4,5,6,7,10,11]){
  const p={...fresh(),template:pattern(id)},base=editablePaper(p)
  for(const shape of ['圆领','V 领','方领','船形领']){
   const t=collar(base,shape,.19)
   expect(t.sections![0].some(([,v])=>Math.abs(v-.19)<1e-6)).toBe(true)
   expect(t.stitches).toHaveLength(base.stitches!.length)
   expect(projectSchema.safeParse({...p,template:t}).success).toBe(true)
  }
 }
})
it('cuts an interior opening out of real panels and preserves all existing seam lengths',()=>{
 const p=fresh(),t=editablePaper(p),engine=new DesignEngine(p)
 const loop=ellipse([.42,.32],[.58,.52])
 const cut=inlay(t,0,loop,false)
 expect(cut.sections).toHaveLength(4)
 expect(total(cut.sections!)).toBeCloseTo(total(t.sections!)-area(loop),8)
 expect(cut.bindings).toHaveLength(2)
 expect(cut.wrapEdges?.length).toBe(t.wrapEdges?.length)
 const batch={projectId:p.id,id:uid(),baseRevision:0,operations:outlineOps(p,cut)}
 const preview=engine.preview(batch)
 const mesh=garmentMesh(preview)
 expect(mesh.points.every(v=>Number.isFinite(v.x+v.y+v.z))).toBe(true)
 expect(mesh.points.some(v=>Math.hypot(v.u-.5,v.v-.42)<.06)).toBe(false)
 expect(engine.getSnapshot().revision).toBe(0)
 engine.execute(batch)
 expect(engine.getSnapshot().revision).toBe(1)
})
it('keeps an inverse-wound custom insert bound along all sides and rejects bad outlines',()=>{
 const p=fresh(),t=editablePaper(p)
 const shape:XY[]=[[.5,.3],[.42,.43],[.50,.54],[.55,.45],[.53,.4]]
 const next=inlay(t,0,shape,true)
 expect(next.sections).toHaveLength(5)
 expect(next.bindings).toHaveLength(7)
 expect(total(next.sections!)).toBeCloseTo(total(t.sections!),8)
 const moved=relocate(next,[4,0],[.5,.425])
 expect(projectSchema.parse({...p,template:moved})).toBeDefined()
 expect(()=>inlay(t,0,ellipse([.02,.02],[.55,.55]),true)).toThrow()
 expect(()=>inlay(t,0,[[.4,.4],[.6,.5],[.6,.4],[.4,.5]],false)).toThrow()
 expect(t.sections).toHaveLength(3)
})
it('creates two matched dart legs and leaves adjacent side seams intact',()=>{
 const p=fresh(),t=editablePaper(p)
 const next=dart(t,[0,5],[.56,.62],.5,.16)
 expect(next.stitches?.at(-1)).toEqual([[0,6],[0,7]])
 expect(next.wrapEdges).toContainEqual([0,8])
 expect(next.wrapEdges).not.toContainEqual([0,7])
 const mesh=garmentMesh({...p,template:next})
 const hem=mesh.points.filter(v=>v.v>.83)
 const width=Math.max(...hem.map(v=>v.x))-Math.min(...hem.map(v=>v.x))
 expect(width).toBeGreaterThan(.37)
 const stitched=new Map<number,number[]>()
 for(const v of mesh.points){
  const id=v.wear?.seam
  if(id===undefined)continue
  if(stitched.has(id))expect([v.x,v.y,v.z]).toEqual(stitched.get(id))
  else stitched.set(id,[v.x,v.y,v.z])
 }
 expect(projectSchema.parse({...p,template:next})).toBeDefined()
 expect(()=>dart(t,[0,5],[0,0],.5,.16)).toThrow()
 expect(()=>dart(t,[0,4],[.5,.55],.5,.16)).toThrow()
})
it('transports each wire through a closed braid, keeps its colour and depth, and serializes the editable path',async()=>{
 const p=fresh(),a={...object('brooch','手镯','front0',3),rails:[newRail('素环')]}
 p.parts.push(a)
 const ops=workshopCommands('路径1三股平编，路径1编织周期6，路径1反向编织，路径1循环色#de8a69#d1d9df',p,a.id)
 const e=new DesignEngine(p)
 e.execute({projectId:p.id,id:uid(),baseRevision:0,operations:ops})
 const result=e.getSnapshot(),part=result.parts.at(-1)!
 expect(designFacts(result,a.id)).toContain('3 股平编 · 6 周期')
 const item=layout(part.rails!)[0],cords=strands(item,a.color)
 expect(cords.map(s=>s.color)).toEqual([a.color,'#de8a69','#d1d9df'])
 for(const {item:{path}} of cords){
  expect(path.getPointAt(0).distanceTo(path.getPointAt(1))).toBeLessThan(1e-5)
  expect(path.points.some(v=>v.z>0)).toBe(true)
  expect(path.points.some(v=>v.z<0)).toBe(true)
 }
 const paths=projectedStrands(item,a.color)
 expect(new Set(paths.map(p=>p.color)).size).toBe(3)
 expect(paths.some(p=>/NaN|Infinity/.test(p.d))).toBe(false)
 const solid=assemble(part)
 expect(solid.children).toHaveLength(3)
 for(const mesh of solid.children)expect((mesh as Mesh).geometry.attributes.normal.array.every(Number.isFinite)).toBe(true)
 expect((await unpackProject(await packProject(result))).project).toEqual(result)
 e.undo()
 expect(e.getSnapshot().parts.at(-1)!.rails![0].braid).toBeUndefined()
})
it('builds a concave hollow profile with open ends and a continuous internal wall',()=>{
 const outer:SectionPoint[]=[[-1,-1],[-1,1],[0,.7],[1,1],[1,-1]]
 const hole:SectionPoint[]=[[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]]
 const r={...newRail('开口弧'),section:{outer,hole},turns:2}
 const item=layout([r])[0],g=railSweep(item),pos=g.attributes.position
 expect(pos.count).toBe((145*2+2)*9)
 expect(g.attributes.tangent.count).toBe(pos.count)
 const cap=g.index!.array.slice(144*9*6)
 expect(cap.length).toBe(2*9*3)
 for(let i=0;i<cap.length;i+=3){
  const centre=item.path.getPointAt(i<cap.length/2?0:1).multiplyScalar(.01)
  const ids=cap.slice(i,i+3)
  const delta=(k:number)=>Array.from(ids,id=>pos.getComponent(id,k)-centre.getComponent(k))
  const lengths=[0,1,2].map(delta)
  expect(Math.hypot(...lengths.map(v=>v.reduce((a,b)=>a+b)/3))).toBeGreaterThan(.006)
 }
 expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true)
 expect(sectionError({outer,hole})).toBe('')
 expect(sectionError({outer,hole:[[0,0],[1.5,0],[0,.4]]})).toBeTruthy()
 expect(sectionError({outer:[[-1,-1],[1,1],[-1,1],[1,-1]]})).toBeTruthy()
 const p=fresh()
 p.parts.push({...object('brooch','戒指','front0',2),rails:[r]})
 expect(projectSchema.safeParse(p).success).toBe(true)
 r.section.hole[0]=[-1,-1]
 expect(projectSchema.safeParse(p).success).toBe(false)
})
it('validates strand mode, number and precision across commands and project loading',()=>{
 const p=fresh(),r={...newRail('曲线'),braid:{...braidDefaults,strands:6}}
 const a={...object('brooch','胸针','front0',2),rails:[r]}
 p.parts.push(a)
 expect(assemble(a).children).toHaveLength(6)
 expect(()=>workshopCommands('路径1编织周期25',p,a.id)).toThrow()
 r.braid.style='平编'
 expect(projectSchema.safeParse(p).success).toBe(false)
 r.braid.strands=3
 expect(projectSchema.safeParse(p).success).toBe(true)
 r.braid.cycles=0
 expect(projectSchema.safeParse(p).success).toBe(false)
})
