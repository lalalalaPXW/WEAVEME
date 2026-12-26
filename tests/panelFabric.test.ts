import {it,expect} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {weavePanels,baffleField} from '../src/studio/PanelWeave'
import {estimate} from '../src/studio/Costs'
import {cutSurface} from '../src/studio/cutSurface'
import {drapeSolver} from '../src/modules/surface'

it('retains the assigned grain after cutting and flags unknown prices',()=>{
 const p=fresh()
 p.template.panelFabric=[{kind:'牛仔斜纹',angle:45,surcharge:12},null,null]
 const baseline=estimate(p)
 const t=cutSurface(p.template,0,[[.32,.6],[.68,.6]],false)
 expect(t.panelFabric).toHaveLength(4)
 expect(t.panelFabric?.[3]).toMatchObject({kind:'牛仔斜纹',angle:45})
 expect(estimate({...p,template:t})).toMatchObject({pending:baseline.pending+1,subtotal:12})
 const engine=new DesignEngine(p)
 const command={id:uid(),projectId:p.id,baseRevision:p.revision,operations:[{type:'template' as const,template:t}]}
 engine.preview(command)
 expect(engine.getSnapshot().template.panelFabric).toHaveLength(3)
 engine.execute(command,p.revision)
 expect(engine.getSnapshot().template.panelFabric).toHaveLength(4)
 engine.undo()
 expect(engine.getSnapshot().template.panelFabric).toHaveLength(3)
})
it('assigns the same sleeve on both faces and changes its flex response',()=>{
 const p=fresh(),t=p.template
 const original=drapeSolver(t,true)
 t.panelFabric=[null,{kind:'缎面',angle:40},null]
 const m=drapeSolver(t,true)
 const w=128
 function maps(rear:boolean){
  const n=new Uint8Array(w*w*4).fill(128),r=n.slice()
  weavePanels(t,rear,w,w,n,r)
  return r
 }
 const a=maps(false),b=maps(true)
 let count=0
 for(let i=0;i<w*w;i++){
  if(a[4*i]===128)continue
  count++
  const j=i-(i%w)+w-1-i%w
  expect(b[4*j]).toBe(a[4*i])
 }
 expect(count).toBeGreaterThan(100)
 expect(count).toBeLessThan(w*w/4)
 for(const sim of [original,m]){
  sim.reset()
  for(let i=0;i<5;i++)sim.advance(1/60,'中厚',0,false,false)
  expect(sim.position.every(Number.isFinite)).toBe(true)
 }
 expect(m.position.some((v,i)=>Math.abs(v-original.position[i])>1e-6)).toBe(true)
})

it('raises quilted channels between stitch lines and closes at cut edges',()=>{
 const t=fresh().template
 t.sections=[[[.1,0],[.65,0],[.65,1],[.1,1]]]
 t.panelFabric=[{kind:'绗缝尼龙',angle:0}]
 const uv={count:4,getX:(i:number)=>[.1,.35,.35,.9][i],getY:(i:number)=>(i===2?94:47)/1024}
 const height=baffleField(t,uv,()=>false)!
 expect(height[0]).toBeCloseTo(0)
 expect(height[1]).toBeCloseTo(.015)
 expect(height[2]).toBeCloseTo(0)
 expect(height[3]).toBeCloseTo(0)
})
