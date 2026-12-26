import {it,expect} from 'vitest'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {drapeGeometry} from '../src/modules/surface'
import {applyWork,construct,workSteps,localWork} from '../src/studio/garmentWork'
import {garmentDraft,planGarment} from '../src/studio/garmentAgent'
import {restylePlan} from '../src/studio/refitPlan'
import {editLook,combinedSteps} from '../src/studio/lookWork'
import {railDraft,splitLook,shawlExample} from '../src/studio/railAgent'
import type {Batch,Project} from '../src/contracts'
const full='设计一件雾灰色不对称粗花呢裹身长大衣，象牙白绒领，收腰大摆，双侧披肩，袖口和腰间垂下鼠尾草绿长混纱穗；缝合肩袖和侧缝，再配一对银色水滴环双链耳坠，右侧加两条逐节摆动垂链，节间弯角16度，无流苏'
it('keeps path and garment instructions after the accessory separate from its design parameters',()=>{
 const split=splitLook(full+'；路径4连接杆半径0.65；左侧披肩流苏改成酒红色')!
 expect(split.jewel).not.toContain('连接杆半径')
 expect(split.edits).toEqual(['路径4连接杆半径0.65','左侧披肩流苏改成酒红色'])
})
const coat=splitLook(full)!.garment.split('；')[0]
const batch=(p:Project,operations:Batch['operations'])=>({id:uid(),projectId:p.id,baseRevision:p.revision,operations})
const made=()=>{
 const p=fresh()
 return new DesignEngine(p).preview(batch(p,construct(p,planGarment(coat),['缝合肩袖和侧缝']).ops))
}
it('builds both shoulder panels with mixed yarn, independently of cuff and waist',()=>{
 const plan=planGarment(coat)
 expect(plan).toMatchObject({shawlSide:'双',shape:'裹身长衣',fringeStyle:'混纱穗',sites:['袖','腰']})
 const draft=garmentDraft(plan)
 expect(draft.layers).toHaveLength(18)
 expect(draft.layers.filter(l=>l.shawlEdge)).toHaveLength(2)
 expect(new Set(draft.roles.values()).size).toEqual(draft.layers.length)
 for(const layer of draft.layers.filter(l=>l.shawlEdge)){
  const mesh=drapeGeometry(layer)
  expect(mesh.vertices.length).toBeGreaterThan(3500)
  expect(mesh.vertices.length).toBeLessThan(64000)
  expect(mesh.indices.every(i=>i>=0&&i<mesh.vertices.length)).toBe(true)
  expect(mesh.vertices.every(v=>Object.values(v).every(Number.isFinite))).toBe(true)
  const fibre=mesh.tufts![0].first+17
  expect(mesh.vertices[fibre]).not.toEqual(drapeGeometry({...layer,fringeStyle:'散穗'}).vertices[fibre])
  expect(mesh.vertices[fibre]).toEqual(drapeGeometry(layer).vertices[fibre])
 }
})
it('edits only the left shawl, removes the right, then changes sleeve trim without touching shawl yarn',async()=>{
 const p=made(),engine=new DesignEngine(p)
 const q='左侧披肩流苏改成酒红色；原稿去掉右侧披肩；双袖口流苏改成冰蓝'
 expect(localWork(q)).toBe(true)
 const work=applyWork(p,[],workSteps(q))
 const b=batch(p,work.ops)
 const changed=engine.preview(b)
 expect(changed.template.couture?.shawlSide).toBe('左')
 expect(changed.drapes!.filter(l=>l.shawlEdge)).toHaveLength(1)
 expect(changed.drapes!.find(l=>l.shawlEdge)?.color).toBe('#721e37')
 expect(changed.drapes!.filter(l=>l.color==='#a5c6d6')).toHaveLength(2)
 expect(changed.template.wrapEdges).toEqual(p.template.wrapEdges)
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(b)
 const again=(await unpackProject(await packProject(engine.getSnapshot()))).project
 const after=applyWork(again,[],workSteps('给原稿加右侧披肩'))
 const both=new DesignEngine(again).preview(batch(again,after.ops))
 expect(both.drapes!.filter(l=>l.shawlEdge)).toHaveLength(2)
 expect(both.drapes!.find(l=>l.color==='#721e37')).toEqual(changed.drapes!.find(l=>l.shawlEdge))
 engine.undo()
 expect(engine.getSnapshot().drapes).toEqual(p.drapes)
})
it('respects a selected side, drape length, no trim, and old drawings',()=>{
 const plan=planGarment('黑色大衣，偏右，左侧披肩，无流苏')
 expect(plan).toMatchObject({shawlSide:'左',trim:'无'})
 const draft=garmentDraft(plan)
 expect(draft.layers.find(l=>draft.roles.get(l.id)==='披肩左')?.nodes[1][0]).toBeLessThan(.5)
 expect(draft.layers.some(l=>l.shawlEdge)).toBe(false)
 const g=made(),v=g.template.couture!
 const before=g.drapes!.find(l=>l.shawlEdge)!
 const work=restylePlan(g,{...v,shawlDrop:.24},true)
 const longer=new DesignEngine(g).preview(batch(g,work.ops))
 expect(longer.drapes!.find(l=>l.id===before.id)!.nodes[0][1]).toBeGreaterThan(before.nodes[0][1])
 expect(longer.template.wrapEdges).toEqual(g.template.wrapEdges)
 expect(planGarment('雾灰色长大衣，右肩流苏')).not.toHaveProperty('shawlSide')
 expect(planGarment('长大衣，不要披肩')).not.toHaveProperty('shawlSide')
})

it('amends both sides of a set in one batch, and rolls everything back on a late invalid path',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const pair=splitLook(shawlExample)!
 const {part}=railDraft(p,pair.jewel)
 const initial=construct(p,planGarment(coat),['缝合肩袖和侧缝'])
 const prepared=editLook(p,[...initial.ops,{type:'add',part}],pair.edits,part.id)
 expect(prepared.companion.rails![3].joinRadius).toBe(.65)
 const steps=combinedSteps('左侧披肩流苏改成酒红色；路径4连接杆半径0.85；拆开左侧缝')!
 const changed=editLook(p,prepared.ops,steps)
 expect(changed.after.template.wrapEdges).toHaveLength(14)
 expect(changed.after.drapes!.filter(l=>l.color==='#721e37')).toHaveLength(1)
 expect(changed.companion.rails![3].joinRadius).toBe(.85)
 expect(()=>editLook(p,prepared.ops,[...steps,'路径99原位倒转'])).toThrow(/第 4 步/)
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(batch(p,changed.ops))
 expect(engine.getSnapshot().revision).toBe(1)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 const next=editLook(saved,[],['路径4连接杆半径0.71','缝合侧缝'])
 expect(next.after.template.wrapEdges).toHaveLength(16)
 expect(next.companion.rails![3].joinRadius).toBe(.71)
 expect(()=>editLook({...saved,parts:[...saved.parts,{...part,id:uid(),zIndex:12}]},[],steps)).toThrow(/选中/)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(p.parts)
})
