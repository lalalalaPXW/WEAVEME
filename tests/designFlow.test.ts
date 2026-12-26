import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {combineLook} from '../src/studio/LookBuilder'
import {briefText,levels,readBrief} from '../src/studio/brief'
import {estimate} from '../src/studio/Costs'
import type {Batch,Project} from '../src/contracts'
import {packProject,unpackProject} from '../src/modules/project-delivery'

import {fitScreenshot} from '../src/modules/surface'
it('measures the shirt body independently from the cuffs and leaves box cuts alone',()=>{
 const tee:[number,number][]=[[0,0],[1,0],[1,.3],[.76,.3],[.76,1],[.24,1],[.24,.3],[0,.3]]
 const joints=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:0}))
 joints[11]={x:.6,y:.3,z:0,visibility:1}
 joints[12]={x:.4,y:.3,z:0,visibility:1}
 const project=(sections:[number,number][][],x:number)=>{
  const out={x:0,y:0,z:0}
  fitScreenshot(joints,1000,1000,{...fresh().template,sections,photoFit:'upper'})!(
   {x,y:0,z:0,u:x+.5,v:.7,light:1},out)
  return out.x
 }
 const box:[number,number][][]=[[[0,0],[1,0],[1,1],[0,1]]]
 expect(project([tee],.26)).toBeGreaterThan(project(box,.26)+20)
 expect(project([tee],.5)).toBeCloseTo(project(box,.5))
 expect(project([tee,tee],.26)).toBeCloseTo(project(box,.26))
})
function run(p:Project,operations:Batch['operations']){
 const e=new DesignEngine(p)
 e.execute({id:uid(),baseRevision:p.revision,projectId:p.id,operations})
 return e
}
it('combines all fifteen shoulder and body layouts and reverses the whole design',()=>{
 for(let body=0;body<3;body++)for(let sleeve=0;sleeve<5;sleeve++){
  const p=fresh(),e=run(p,combineLook(p,body,sleeve,'#880000'))
  expect(e.getSnapshot().revision).toBe(1)
  expect(e.getSnapshot().parts[3].color).toBe('#880000')
  expect(e.getSnapshot().template.referenceMm).toBeNull()
  e.undo()
  expect(e.getSnapshot().template).toEqual(p.template)
 }
})
it('keeps AI plans in the intended scope and preserves them in the project archive',async()=>{
 const args={silhouette:'圆形',material:'银',craft:'先打样',details:'蓝色主石'}
 const call={name:'design_brief',arguments:args}
 expect(readBrief('<tool_call>'+JSON.stringify(call)+'</tool_call>')).toEqual(args)
 expect(()=>readBrief(JSON.stringify({...call,arguments:{...args,price:1}}))).toThrow()
 const p=fresh(),ring=object('brooch','戒指','front0',5)
 p.parts.push(ring)
 const brief={...args,theme:'海浪',revision:0,target:ring.id}
 const e=run(p,[{type:'brief',brief}]),next=e.getSnapshot()
 expect(briefText(next,null).join('')).not.toContain(brief.theme)
 expect(briefText(next,ring.id).join('')).toContain(brief.theme)
 expect(levels(next,false,null)[2][1]).toContain('未达')
 expect((await unpackProject(await packProject(next,{}))).project.brief).toEqual(brief)
 e.undo()
 expect(e.getSnapshot().brief).toBeUndefined()
})
it('replaces the whole garment quote instead of adding it twice, preserving unknowns',()=>{
 const p=fresh()
 const costs:NonNullable<Project['costs']>={fabric:'待确认',process:'待确认',count:2,shirt:900,pin:0,printing:0,setup:20,breakdown:{meters:2,rate:50,loss:10,trim:5,labor:40}}
 const e=run(p,[{type:'costs',costs}])
 expect(estimate(e.getSnapshot()).subtotal).toBe(330)
 expect(estimate(p,{...costs,breakdown:{...costs.breakdown,loss:undefined}}).pending).toBe(1)
 expect(estimate(p,{...costs,validUntil:'2000-01-01'}).subtotal).toBeNull()
})
