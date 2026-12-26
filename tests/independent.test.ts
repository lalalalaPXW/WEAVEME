import {projectQuestion} from '../src/studio/projectQuestions'
import {it,expect} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {panelNet,garmentMesh} from '../src/modules/surface'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {backSeams,paperSide,projectSchema} from '../src/contracts'
import {changeJoint,collar,editablePaper,withBack,outlineOps,relocate} from '../src/studio/paperTopology'
import {inlay,ellipse} from '../src/studio/panelInlay'
import {paperReport,paperDxf,panelMaterials} from '../src/studio/patternReport'

it('retains a solid back under a front keyhole and remaps closure vertices between unequal triangulations',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const base=collar(editablePaper(p),'圆领',.169)
 const pair=withBack(base,base,true)
 const cut=inlay(pair,0,ellipse([.43,.265],[.57,.377]),false)
 const t=withBack(cut,paperSide(cut,true))
 expect(t.backPanels!.panelRoles).toHaveLength(3)
 expect(t.panelRoles).toHaveLength(4)
 expect(t.backPanels!.sections).toEqual(base.sections)
 const mesh=panelNet(t,true)
 expect(mesh.uv.length).not.toBe(2*mesh.front)
 expect(mesh.frontIndices*2).not.toBe(mesh.tri.length)
 const joins=mesh.seams.filter(([i,j])=>i<mesh.front&&j>=mesh.front)
 expect(joins.length).toBeGreaterThan(10)
 for(const [i,j] of joins){
  expect(mesh.uv[i]).toEqual(mesh.uv[j])
  expect(mesh.closed.has(i)&&mesh.rearClosed.has(j)).toBe(true)
 }
 const batch={projectId:p.id,id:uid(),baseRevision:0,operations:outlineOps(p,t)}
 const preview=engine.preview(batch)
 for(const flat of [true,false]){
  const g=garmentMesh(preview,true,flat)
  const inside=g.points.filter(v=>Math.hypot(v.u-.5,v.v-.32)<.035)
  expect(inside.length).toBeGreaterThan(0)
  expect(inside.every(v=>flat?v.z<0:v.wear?.rear)).toBe(true)
  expect(g.points.every(v=>Number.isFinite(v.x+v.y+v.z))).toBe(true)
 }
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('exports separate rear inserts, material rows, and real back seam ids and rejects an unpaired side',()=>{
 const p=fresh(),t=editablePaper(p)
 t.referenceMm={width:700,height:700,source:'测试'}
 t.panelFabric![0]={kind:'缎面',angle:15,surcharge:4}
 const split=withBack(t,t,true)
 const b=inlay(paperSide(split,true),0,ellipse([.4,.3],[.6,.55]),true)
 b.panelFabric![4]={kind:'牛仔斜纹',angle:30,color:'#345678',surcharge:6}
 const both=withBack(t,b)
 expect(projectSchema.safeParse({...p,template:both}).success).toBe(true)
 expect(panelMaterials(both).reduce((s,v)=>s+(v.fabric.surcharge??0),0)).toBe(10)
 const query=(q:string)=>projectQuestion({...p,template:both},'zone0',q,[])
 expect(query('背面第5片什么面料')).toContain('#345678')
 expect(query('前片5什么面料')).toContain('只有 3 片')
 expect(query('前片1什么面料')).toContain('缎面')
 const report=paperReport(both)
 expect(report.parts).toHaveLength(8)
 expect(report.points.some(r=>r[0]==='背片 5')).toBe(true)
 expect(report.seamRows.filter(r=>r[0]==='正背连接')).toHaveLength(t.wrapEdges!.length)
 expect(paperDxf(both)).toContain('BACK_5')
 expect(()=>withBack(relocate(t,[0,0],[.24,.16]),b)).toThrow(/紫色/)
 const bad=structuredClone(both)
 bad.backPanels!.wrapEdges.pop()
 expect(backSeams(bad)).toBeNull()
 expect(projectSchema.safeParse({...p,template:bad}).success).toBe(false)
})
it('keeps joined outer edges paired while inserting, shaping, releasing and resewing after a rear-only opening',()=>{
 const p=fresh(),t=editablePaper(p)
 const pair=withBack(t,inlay(structuredClone(t),0,ellipse([.4,.3],[.6,.55]),false))
 const links=backSeams(pair)!
 const {front,back}=links.find(l=>l.front.join()!==l.back.join())!
 const divide=changeJoint(pair,true,back,'insert')
 expect(backSeams(divide)).toHaveLength(links.length+1)
 const [i,j]=front,[x,y]=divide.sections![i][j+1]
 const moved=changeJoint(divide,false,[i,j+1],{move:[x+.003,y]})
 expect(backSeams(moved)).toHaveLength(links.length+1)
 const restored=changeJoint(moved,true,[back[0],back[1]+1],'remove')
 expect(restored.sections).toEqual(pair.sections)
 expect(restored.backPanels!.sections).toEqual(pair.backPanels!.sections)
 const opened=changeJoint(restored,true,back,'release')
 expect(backSeams(opened)).toHaveLength(links.length-1)
 const joined=changeJoint(opened,false,front,'join')
 const curved=changeJoint(joined,true,back,{bend:[x+.005,y]})
 expect(backSeams(curved)).toHaveLength(links.length+7)
 expect(projectSchema.safeParse({...p,template:curved}).success).toBe(true)
 expect(panelNet(curved,true).rearClosed.size).toBeGreaterThan(0)
})
