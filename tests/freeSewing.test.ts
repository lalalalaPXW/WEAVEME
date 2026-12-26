import {it,expect} from 'vitest'
import {catalog,draft} from '../src/studio/sewingEngine'
import {pairedDesigns,sewingAssembly,transferable} from '../src/studio/sewingAssembly'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {drapeSolver} from '../src/modules/surface'
const defaults={base:'A34',measurements:{},options:{}}
for(const design of pairedDesigns)it('adapts and sews '+design,()=>{
 const result=draft({...defaults,design})
 const template=sewingAssembly(design,result.pieces,true)
 const p=fresh(),engine=new DesignEngine(p)
 const cmd={id:'fs',baseRevision:p.revision,projectId:p.id,operations:[{type:'template' as const,template}]}
 engine.preview(cmd)
 expect(template.referenceMm).toBeNull()
 expect(template.stitches!.length).toBeGreaterThan(10)
 const sim=drapeSolver(template)
 for(let i=0;i<40;i++)sim.advance(1/60,'中厚',0,true)
 const x=sim.position
 expect(x.every(Number.isFinite)).toBe(true)
 const gap=sim.net.seams.map(([a,b])=>Math.hypot(...x.slice(3*a,3*a+3).map((v,d)=>v-x[3*b+d])))
 expect(gap.reduce((a,b)=>a+b,0)/gap.length).toBeLessThan(.005)
})
it('drafts all 73 designs locally and checks which have usable contours',()=>{
 const names=Object.keys(catalog().designs)
 expect(names).toHaveLength(73)
 let complete=0
 const skipped=[]
 for(const design of names){
  const {svg,pieces}=draft({...defaults,design})
  expect(svg).toContain('<svg')
  expect(svg).not.toContain('data-text="& ')
  const ids=transferable(design,pieces)
  if(ids.length===pieces.length)complete++
  if(!ids.length)skipped.push(design)
  else{
   const t=sewingAssembly(design,ids.map(i=>pieces[i]),false)
   const p=fresh()
   new DesignEngine(p).preview({id:'catalog',baseRevision:p.revision,projectId:p.id,operations:[{type:'template',template:t}]})
  }
 }
 expect(skipped).toEqual([])
 expect(complete).toBeGreaterThanOrEqual(59)
},30000)
it('changes measurements and ease and rejects bad data',()=>{
 const r={...defaults,design:'teagan'}
 const a=draft(r).pieces
 expect(draft({...r,measurements:{chest:1030}}).pieces).not.toEqual(a)
 expect(draft({...r,options:{chestEase:20}}).pieces).not.toEqual(a)
 expect(()=>draft({...r,options:{chestEase:500}})).toThrow()
 expect(()=>draft({...r,measurements:{chest:NaN}})).toThrow()
})
