import {it,expect} from 'vitest'
import {newLayer,body} from '../src/studio/drapeDraft'
import {projectSchema} from '../src/contracts'
import {DesignEngine,independent,followEdges} from '../src/modules/design-engine'
import {petalPanels} from '../src/studio/petalPanels'
import {cutSource} from '../src/studio/edgeTrim'
import {fresh} from '../src/modules/garments'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {shapeLayers,layerRequest} from '../src/studio/layerCommands'
import type {Drape,Project} from '../src/contracts'

const edge=newLayer('叠片','front',[[.2,.3,1],[.4,.3,1],[.8,.3,1],[.8,.7,1],[.2,.7,1]])
const options={count:4,length:.1,stagger:.3,inward:false,style:'花瓣' as const}
const petals=petalPanels(edge,0,2,false,options)
const project={...fresh(),drapes:[edge,...petals]}
const shift=(l:Drape,dx:number):Drape=>({...l,nodes:l.nodes.map(([x,y,w])=>[x+dx,y,w])})
const op=(p:Project,layers:Drape[])=>({id:'move',projectId:p.id,baseRevision:p.revision,operations:[{type:'drapes' as const,layers}]})
it('moves every attached petal with the source after reload, including hand-edited tips and reordered rows',async()=>{
 const custom=structuredClone(petals)
 custom[0].nodes[6][1]+=.01
 custom[0].color='#123456'
 const {project:p}=await unpackProject(await packProject({...project,drapes:[...custom,edge]}))
 const engine=new DesignEngine(p)
 const action=op(p,[...custom,shift(edge,.03)])
 const moved=engine.preview(action)
 for(const [i,l] of custom.entries()){
  const out=moved.drapes![i]
  expect(out.color).toBe(l.color)
  for(const [j,[x,y]] of l.nodes.entries()){
   expect(out.nodes[j][0]).toBeCloseTo(x+.03,9)
   expect(out.nodes[j][1]).toBeCloseTo(y,9)
  }
 }
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(action,0)
 expect(engine.getSnapshot().revision).toBe(1)
 engine.undo();expect(engine.getSnapshot().drapes).toEqual(p.drapes)
})
it('reflows back-panel attachments on template-only edits and protects against unsafe transforms',()=>{
 const template=body([[.2,.3],[.4,.3],[.8,.3],[.8,.7],[.2,.7]])
 const guide=cutSource(template,'back',0,'#222222')
 const before=petalPanels(guide,2,0,true,options)
 const p={...fresh(),template,drapes:before}
 const engine=new DesignEngine(p)
 const next=body([[.22,.3],[.42,.3],[.82,.3],[.82,.7],[.22,.7]])
 const out=engine.preview({projectId:p.id,id:'edit',baseRevision:0,operations:[{type:'template',template:next}]})
 expect(out.drapes![0].nodes[0][0]).toBeCloseTo(before[0].nodes[0][0]-.02,9)
 const flat=new DesignEngine(project)
 expect(()=>flat.execute(op(project,[{...edge,nodes:edge.nodes.map(([x,y,w])=>[x,y-.26,w])},...petals]),0)).toThrow()
 expect(flat.getSnapshot().revision).toBe(0)
})
it('handles precise follow-up commands and unpins a single flap without losing its shape',()=>{
 const q='把正面第1层向右平移3%，下移2%'
 expect(layerRequest(q)).toBe(true)
 const detached=shapeLayers(project,'正面第2层解除跟随')
 const result=shapeLayers({...project,drapes:detached.layers},q)
 expect(result.layers[1].nodes).toEqual(petals[0].nodes)
 expect(result.layers[2].nodes[0][0]).toBeCloseTo(.38,8)
 expect(result.layers[2].nodes[0][1]).toBeCloseTo(.32,8)
})

it('reattaches legacy contours only with an exact and unambiguous match',()=>{
 const old={...project,drapes:project.drapes.map(independent)}
 const q='沿正面第1层从第1点到第3点接回4片'
 const next=shapeLayers(old,q)
 expect(next.layers).toEqual(project.drapes)
 expect(old.drapes.every(l=>!l.follow)).toBe(true)
 const duplicate={...old.drapes[1],id:'another'}
 expect(()=>shapeLayers({...old,drapes:[...old.drapes,duplicate]},q)).toThrow(/唯一/)
 expect(()=>shapeLayers(old,q.replace('4片','3片'))).toThrow(/唯一/)
})
it('rejects cycles, missing sources and changed topology, and keeps hand-drawn free nodes during rotation',()=>{
 const draft=structuredClone(project)
 draft.drapes[1].follow!.source={layer:draft.drapes[1].id}
 expect(projectSchema.safeParse(draft).success).toBe(false)
 expect(()=>followEdges(draft.drapes,draft.template)).toThrow(/循环/)
 expect(()=>followEdges(petals,project.template)).toThrow(/找不到/)
 expect(()=>followEdges([{...edge,nodes:edge.nodes.slice(1)},...petals],project.template)).toThrow(/点数/)
 const turned:Drape={...edge,nodes:edge.nodes.map(([x,y,w])=>[1-y,x,w])}
 const out=followEdges([turned,...petals],project.template)
 out[1].nodes.forEach(([x,y],i)=>{
  expect(x).toBeCloseTo(1-petals[0].nodes[i][1],9)
  expect(y).toBeCloseTo(petals[0].nodes[i][0],9)
 })
 expect(followEdges(out,project.template)).toEqual(out)
})

it('replays hand-drawn contours through the instruction parser and retains the exact ordered profile',()=>{
 const q='沿正面第1层从第1点到第3点加4片自绘叠片，垂长10%，错落30%，轮廓(100,28)(75,90)(54,56)(31,100)(0,30)'
 const made=shapeLayers({...fresh(),drapes:[edge]},q)
 const built=petalPanels(edge,0,2,false,{...options,style:'自绘',profile:[[1,.28],[.75,.9],[.54,.56],[.31,1],[0,.3]]})
 expect(made.layers.slice(1).map(l=>l.nodes)).toEqual(built.map(l=>l.nodes))
 expect(made.layers[2].follow?.pins).toBe(3)
 for(const text of ['(100,20)(120,90)','(20,40)(90,70)(20,70)(90,40)','(50,0)','(20,40)碎片','(12,30)'.repeat(33)])
  expect(()=>shapeLayers({...fresh(),drapes:[edge]},q.split('轮廓')[0]+'轮廓'+text)).toThrow()
})
