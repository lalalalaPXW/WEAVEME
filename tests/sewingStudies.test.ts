import {it,expect} from 'vitest'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {drapeSolver} from '../src/modules/surface'
import {draft,catalog} from '../src/studio/sewingEngine'
import {assembleStudy,bodyStudies,studies,unfold,cutPlan} from '../src/studio/sewingStudies'
import {pairedDesigns} from '../src/studio/sewingAssembly'
const recipe={base:'A34',measurements:{},options:{}}
it('distinguishes existing assembly, study and unsewn single-panel designs',()=>{
 expect(Object.keys(catalog().designs).filter(id=>!studies[id]&&!pairedDesigns.includes(id)).sort()).toEqual(['bob','gozer','lunetius','tamiko'])
 expect(Object.keys(studies)).toHaveLength(52)
 expect(bodyStudies).toHaveLength(8)
 expect(pairedDesigns.every(id=>!studies[id])).toBe(true)
})
for(const [design,plan] of Object.entries(studies))it('connects the specified pieces of '+design+' without pinning a seam open',()=>{
 const {pieces}=draft({...recipe,design})
 const {template,measurements}=assembleStudy(pieces,plan)
 const p=fresh(),engine=new DesignEngine(p)
 const command={id:'study',baseRevision:p.revision,projectId:p.id,operations:[{type:'template' as const,template}]}
 engine.preview(command)
 expect(engine.getSnapshot().revision).toBe(p.revision)
 engine.execute(command,p.revision)
 expect(engine.getSnapshot().revision).toBe(1)
 expect(template.sections).toHaveLength(plan.parts.length)
 expect(measurements).toHaveLength(plan.joins.length)
 expect(measurements.every(m=>Math.abs(m.delta)<=.22*Math.min(m.l,m.r))).toBe(true)
 expect(template.stitches!.length).toBeGreaterThan(0)
 const sim=drapeSolver(template)
 for(let i=0;i<25;i++)sim.advance(1/60,'中厚',0,true)
 const x=sim.position
 expect(x.every(Number.isFinite)).toBe(true)
 const gaps=sim.net.seams.map(([a,b])=>Math.hypot(x[a*3]-x[b*3],x[a*3+1]-x[b*3+1],x[a*3+2]-x[b*3+2]))
 expect(gaps.length).toBeGreaterThan(0)
 expect(gaps.reduce((a,b)=>a+b,0)/gaps.length).toBeLessThan(.005)
})
it('preserves actual fold axes, counts, mirror instructions and extra fabrics',()=>{
 const {pieces}=draft({...recipe,design:'tiberius'})
 const flat=unfold(pieces[0])
 expect(flat.lines).toHaveLength(6)
 const xs=flat.lines.flat().map(p=>p[0])
 expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs))
 expect(cutPlan(pieces)[0]).toMatchObject({count:2,fold:'对折'})
 expect(cutPlan(draft({...recipe,design:'florence'}).pieces).map(p=>p.material)).toEqual(['fabric','lining'])
 expect(()=>unfold({...pieces[0],axis:[[-10,-10],[-10,20]]})).toThrow('穿过')
})
it('rejects changed contours, incompatible lengths, overlapping edges and orphan parts',()=>{
 const {pieces}=draft({...recipe,design:'tiberius'})
 const p=studies.tiberius
 expect(()=>assembleStudy(pieces,{...p,parts:[['tunica',7]]})).toThrow('轮廓')
 expect(()=>assembleStudy(pieces,{...p,joins:[[0,1,2,1,0,1]]})).toThrow('长度')
 expect(()=>assembleStudy(pieces,{...p,joins:[p.joins[0],p.joins[0]]})).toThrow('重叠')
 expect(()=>assembleStudy(pieces,{...p,joins:[[0,1,2,0,5,4]]})).toThrow('未参与')
})

