import {clothCraft} from '../src/studio/clothCraft'
import shirt from '../vendor/bridges/clothcraft-shirt.json'
import {portraitRect} from '../vendor/bridges/portrait'
import {panelNet} from '../src/modules/surface'
import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {drillPlan} from '../src/contracts/drill'
import {previewBand} from '../src/studio/cutBand'
import {bandGeometry} from '../src/studio/RingBand'
import {workshopCommands} from '../src/studio/workshopCommands'
import {layout,newRail} from '../src/studio/rails'
import {includeTurn,safeHistory} from '../src/studio/LocalAssistant'
import {airView} from '../src/studio/airView'
import {graphs} from '../src/studio/fabricExchange'
import {expandFrame} from '../vendor/bridges/expand'
import {measureXML} from '../src/studio/MeasureExchange'

it('drills the correct named seats and rejects an overwide bore atomically',async()=>{
 const p=fresh(),a=object('brooch','戒指','front0',8)
 p.parts.push(a)
 const e=new DesignEngine(p)
 const operations=workshopCommands('戒圈带宽6毫米，戒臂通孔36%，镶位1R2留空',p,a.id)
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations})
 const {project}=await unpackProject(await packProject(e.getSnapshot()))
 const b=project.parts.at(-1)!,plan=drillPlan(b)
 expect(plan.holes).toHaveLength(8)
 expect(plan.holes.find(h=>h.id==='1R2')).toBeUndefined()
 expect(plan.warning).toBe('')
 const carved=previewBand(b),stock=bandGeometry(b.band!)
 expect(carved.attributes.position.count).not.toBe(stock.attributes.position.count)
 expect(carved.attributes.position.array.every(Number.isFinite)).toBe(true)
 carved.dispose();stock.dispose()
 const invalid=workshopCommands('主石直径8毫米，戒圈带宽3毫米，戒臂通孔70%',project,a.id)
 expect(()=>e.execute({id:uid(),projectId:p.id,baseRevision:1,operations:invalid})).toThrow()
 expect(e.getSnapshot().revision).toBe(1)
})
it('supports rational paths with clamped ends, periodic loops and attached branches',()=>{
 for(const shape of ['素环','开口弧']){
  const r=newRail(shape),branch=newRail('曲线',[r],0)
  const k=3,weights=r.nodes.map((_,i)=>i===k?8:1)
  const rows=layout([{...r,nurbs:weights},branch])
  const path=rows[0].path
  expect(path.getPoint(0).distanceTo(path.points[0])).toBeLessThan(1e-6)
  expect(path.getPoint(1).distanceTo(r.closed?path.getPoint(0):path.points.at(-1)!)).toBeLessThan(1e-6)
  expect(path.getPointAt(branch.at).distanceTo(rows[1].path.getPoint(0))).toBeLessThan(1e-6)
  expect(path.getPoint(.32).distanceTo(layout([{...r,nurbs:weights.map(()=>1)},branch])[0].path.getPoint(.32))).toBeGreaterThan(.01)
 }
})
it('only quotes a chosen old public turn, never a private pair',()=>{
 const h=['首款','已应用 · 戒圈','笔记','待核验 · 用户笔记','调色','好','改回','好']
 expect(includeTurn(h,0)).toEqual(['[引用旧对话，仅作背景] 首款',h[1],'改回','好'])
 expect(safeHistory(includeTurn(h,2))).toEqual(h.slice(-4))
})
it('one-hand zoom keeps orbit unchanged and releases without drift',()=>{
 const view=airView(),h={x:.3,y:.55,pinch:1,gap:1,angle:0,spread:false,scissors:false,middlePinch:true}
 view([h],0)
 const z=view([{...h,y:.34}],50)
 expect(z.zoom).toBeGreaterThan(1.5)
 expect(view([{...h,middlePinch:false,x:.72}],90)).toEqual(z)
 expect(view([],120)).toEqual(z)
})
it('preserves expanded edge direction, mask channels and avoids executing graphs',()=>{
 expect(expandFrame(100,240,'top',25)).toMatchObject({dy:60,h:180,startY:60})
 const g=graphs('left',25,512,512)
 expect(g.core[2].inputs.left).toBe(128)
 expect(g.diffusers[2].inputs.alignment).toBe('Right')
 expect(g.flux[3].inputs.mask).toEqual(['2',1])
 expect(g.expand[6].inputs.direction).toBe('left')
})
it('remaps the native ClothCraft shirt to reverse sewing and preserves placement',()=>{
 const t=clothCraft(shirt),p=fresh(),e=new DesignEngine(p)
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'template',template:t}]})
 expect(t.stitches).toHaveLength(8)
 const net=panelNet(t)
 for(const [a,b] of net.seams){
  const v=net.placed![a],w=net.placed![b]
  expect(v.x).toBeCloseTo(w.x)
  expect(v.y).toBeCloseTo(w.y)
 }
 const sample=structuredClone(shirt)
 sample.seams[0].reverse_b=true
 expect(()=>clothCraft(sample)).toThrow()
})
it('centres a portrait recording with the chosen horizontal framing',()=>{
 expect(portraitRect(1920,1080)).toEqual({x:656,y:0,width:608,height:1080})
 expect(portraitRect(720,1440)).toEqual({x:0,y:80,width:720,height:1280})
})
it('exports only mapped measurements and rejects invalid numbers',()=>{
 const xml=measureXML({chest:880,notes:222},'smis')
 expect(xml).toContain('name="bust_circ" value="880"')
 expect(xml).not.toContain('222')
 expect(()=>measureXML({chest:NaN},'vit')).toThrow()
})
