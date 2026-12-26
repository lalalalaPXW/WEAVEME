import {it,expect} from 'vitest'
import {layerRequest,shapeLayers,layerExample,edgeExample} from '../src/studio/layerCommands'
import {newLayer} from '../src/studio/drapeDraft'
import {alongEdge,edges} from '../src/studio/edgeTrim'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {planGarment,buildGarment} from '../src/studio/garmentAgent'
import {packProject,unpackProject} from '../src/modules/project-delivery'
const panel=newLayer('叠片','front',[[.1,.1,1],[.8,.2,1],[.6,.4,1],[.85,.75,1],[.23,.61,.5]],{fabric:'缎面'})
it('walks either way across a closed panel seam, retaining custom knot widths without sharing nodes',()=>{
 expect(edges(panel,3,1)).toEqual([panel.nodes[3],panel.nodes[4],panel.nodes[0],panel.nodes[1]])
 expect(edges(panel,3,1,true)).toEqual([panel.nodes[3],panel.nodes[2],panel.nodes[1]])
 const trim=alongEdge(panel,4,4,true,'褶带')
 expect(trim.nodes.at(-1)).toEqual(panel.nodes[4])
 expect(trim.fabric).toBe('缎面')
 trim.nodes[0][0]=.4
 expect(panel.nodes[4][0]).toBe(.23)
 expect(()=>alongEdge(panel,1,7,false,'流苏')).toThrow(/起止/)
})
it('adds a separate trim using the face-local layer number after reordering',()=>{
 const p=fresh()
 p.drapes=[{...panel,id:uid(),side:'back'},panel]
 expect(layerRequest(edgeExample)).toBe(true)
 const result=shapeLayers(p,edgeExample)
 expect(result.layers.slice(0,2)).toEqual(p.drapes)
 expect(result.layers[2]).toMatchObject({color:'#efe5d0',kind:'绒边',side:'front'})
 expect(result.layers[2].nodes.at(-1)).toEqual(panel.nodes[2])
 expect(()=>shapeLayers(p,'沿正面第 3 层从 1 点到 4 点加流苏')).toThrow(/层号/)
})
it('targets two cuffs then one cuff, retaining the other layers, M05 revision and lock checks',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const plan=planGarment('设计一件灰绿裹身长衣，袖口和下摆垂下流苏')
 const b={projectId:p.id,id:uid(),baseRevision:0,operations:buildGarment(p,plan)}
 const coat=engine.preview(b)
 expect(layerRequest(layerExample)).toBe(true)
 expect(layerRequest('如何把袖口流苏改成金色？')).toBe(false)
 const gold=shapeLayers(coat,layerExample)
 expect(gold.ids.length).toBe(2)
 const ice=shapeLayers({...coat,drapes:gold.layers},'把左袖口流苏换成冰蓝，密度改成38')
 expect(ice.ids.length).toBe(1)
 const final=shapeLayers({...coat,drapes:ice.layers},'方向改为15度',ice.ids)
 const command={...b,operations:[...b.operations.filter(op=>op.type!=='drapes'),{type:'drapes' as const,layers:final.layers}]}
 const preview=engine.preview(command)
 expect(preview.drapes?.find(l=>l.id===ice.ids[0])).toMatchObject({color:'#a5c6d6',density:38,angle:15})
 expect(preview.drapes?.filter(l=>!gold.ids.includes(l.id))).toEqual(coat.drapes?.filter(l=>!gold.ids.includes(l.id)))
 expect(engine.getSnapshot().revision).toBe(0)
 const result=engine.execute(command)
 expect(result.revision).toBe(1)
 expect((await unpackProject(await packProject(engine.getSnapshot()))).project.drapes).toEqual(final.layers)
 engine.undo()
 expect(engine.getSnapshot().drapes).toBeUndefined()
 const locked=structuredClone(coat);locked.parts[0].locked=true
 expect(()=>new DesignEngine(locked).preview({...b,baseRevision:locked.revision,operations:[{type:'drapes',layers:gold.layers}]})).toThrow(/锁定/)
 expect(()=>shapeLayers(coat,'所有流苏加长999%')).toThrow(/穗长/)
 expect(()=>shapeLayers(coat,'袖口流苏和下摆流苏换成金色')).toThrow(/一组/)
})


import {drapeGeometry} from '../src/modules/surface'
it.each(['卷穗','绞穗'] as const)('preserves the requested %s in the garment and builds seeded strand volumes',fringeStyle=>{
 const p=fresh(),engine=new DesignEngine(p)
 const plan=planGarment('设计一件裹身长衣，袖口金色'+fringeStyle)
 expect(plan.fringeStyle).toEqual(fringeStyle)
 const coat=engine.preview({id:uid(),projectId:p.id,baseRevision:0,operations:buildGarment(p,plan)})
 const sample=coat.drapes!.find(l=>l.kind==='流苏')!
 expect(sample.fringeStyle).toBe(fringeStyle)
 const g=drapeGeometry(sample)
 expect(g.indices.every(i=>i>=0&&i<g.vertices.length)).toBe(true)
 expect(g.vertices.length).toBeLessThan(50000)
 const first=g.tufts![0].first
 const depth=g.vertices.slice(first,first+5).map(v=>v.z)
 expect(Math.max(...depth)-Math.min(...depth)).toBeGreaterThan(.0001)
 expect(g.vertices.at(-1)).toEqual(drapeGeometry({...sample}).vertices.at(-1))
 const old=shapeLayers(coat,'袖口流苏改成散穗')
 expect(old.layers.find(l=>l.id===sample.id)?.fringeStyle).toBe('散穗')
})

import {cutSource} from '../src/studio/edgeTrim'
import {body} from '../src/studio/drapeDraft'
import {cutExample} from '../src/studio/layerCommands'
import {applyWork,workSteps} from '../src/studio/garmentWork'
it('uses the original concave panel, including reverse paths on a reflected rear cut, with no prior decorative layer',async()=>{
 const p=fresh()
 p.template=body([[.22,.17],[.83,.14],[.76,.72],[.51,.56],[.22,.81]])
 p.template.wrapEdges=[[0,1],[0,4]]
 const t=structuredClone(p.template)
 const arc=cutSource(p.template,'back',0,'#333333')
 expect(arc.nodes[0]).toEqual([.78,.17,1])
 expect(edges(arc,0,3,true)).toEqual([arc.nodes[0],arc.nodes[4],arc.nodes[3]])
 expect(layerRequest(cutExample)).toBe(true)
 const work=applyWork(p,[],workSteps(cutExample+'；密度改为 37'))
 expect(work.ops).toHaveLength(1)
 const b={projectId:p.id,id:uid(),baseRevision:p.revision,operations:work.ops}
 const engine=new DesignEngine(p)
 const candidate=engine.preview(b)
 expect(candidate.template).toEqual(t)
 expect(candidate.drapes).toHaveLength(1)
 const layer=candidate.drapes![0]
 expect(layer).toMatchObject({side:'back',kind:'流苏',color:'#d8bb84',fringeStyle:'绞穗',density:37})
 expect(layer.nodes[0]).toEqual(arc.nodes[1])
 expect(layer.nodes.at(-1)).toEqual(arc.nodes[4])
 expect(layer.nodes).toContainEqual(arc.nodes[3])
 engine.execute(b)
 expect((await unpackProject(await packProject(engine.getSnapshot()))).project.template).toEqual(t)
 engine.undo()
 expect(engine.getSnapshot().drapes).toBeUndefined()
 expect(()=>shapeLayers(p,'沿正面第 2 片从第 1 点到第 3 点加褶带')).toThrow(/片号/)
 expect(()=>shapeLayers(p,'沿第 1 片从第 0 点到第 3 点加褶带')).toThrow(/起止点/)
 expect(p.template).toEqual(t)
})
it('selects separate front and rear contours and refuses an overlong single trim',()=>{
 const t=fresh().template
 t.sections=[[[.2,.14],[.7,.15],[.51,.7]],[[.4,.82],[.56,.78],[.61,.92]]]
 t.backPanels={sections:[[[.21,.19],[.9,.15],[.51,.76]]],panelRoles:[],wrapEdges:[]}
 expect(cutSource(t,'front',1,'#000000').nodes[0]).toEqual([.4,.82,1])
 expect(cutSource(t,'back',0,'#000000').nodes[0]).toEqual([.79,.19,1])
 expect(()=>cutSource(t,'back',1,'#000000')).toThrow()
 const source=cutSource(t,'front',0,'#000000')
 source.nodes=Array.from({length:65},(_,i)=>[.3+.1*Math.sin(i),.4+.15*Math.cos(i),1])
 expect(()=>alongEdge(source,0,0,false,'褶带')).toThrow(/64/)
})
