import {expect,it} from 'vitest'
import {fresh,pattern,cuts,object,uid} from '../src/modules/garments'
import {garmentMesh} from '../src/modules/surface'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {type Batch} from '../src/contracts'

it.each(cuts.map((label,index)=>({label,index})))('keeps both surfaces finite for $label',({index})=>{
 const p=new DesignEngine({...fresh(),template:pattern(index)}).getSnapshot()
 const {points,faces}=garmentMesh(p)
 expect(points.every(v=>Object.values(v).every(Number.isFinite))).toBe(true)
 for(const side of [0,1])expect(faces.some(f=>f[3]===side)).toBe(true)
 expect(p.template.regions).toHaveLength(8)
})
it('round trips jewelry changes in one edit independently of canvas scale',async()=>{
 const pin=object('brooch','耳坠','front0',4),p=fresh()
 p.parts.push(pin)
 const engine=new DesignEngine(p)
 const b:Batch={id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'edit',target:pin.id,patch:{
  jewel:{shape:'水滴',accent:'#445566',weight:1.25},widthMm:{value:32.5,source:'用户输入',datum:'正视图总宽',status:'estimated'}
 }}]}
 engine.execute(b)
 const next=engine.getSnapshot()
 expect(next.parts.at(-1)?.sizeXY).toEqual(pin.sizeXY)
 expect((await unpackProject(await packProject(next,{}))).project).toEqual(next)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(p.parts)
})
it('rejects invalid geometry and ornament settings',()=>{
 expect(()=>pattern(99)).toThrow()
 const p=fresh()
 p.parts.push({...object('brooch','戒指','front0',4),jewel:{shape:'圆形',accent:'#112233',weight:-1}})
 expect(()=>new DesignEngine(p)).toThrow()
})