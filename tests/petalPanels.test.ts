import {it,expect} from 'vitest'
import {newLayer} from '../src/studio/drapeDraft'
import {petalExample,petalPanels,type Flaps} from '../src/studio/petalPanels'
import {drapeSchema} from '../src/contracts'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {layerRequest,shapeLayers} from '../src/studio/layerCommands'
import {construct,draftInstructions} from '../src/studio/garmentWork'
import {planGarment} from '../src/studio/garmentAgent'
import {lookExample,splitLook} from '../src/studio/railAgent'
import {packProject,unpackProject} from '../src/modules/project-delivery'

const edge=newLayer('叠片','front',[[.2,.3,1],[.4,.3,1],[.8,.3,1],[.8,.7,1],[.2,.7,1]],{seed:10,fabric:'粗花呢'})
const defaults:Flaps={count:4,length:.1,stagger:.3,inward:false,style:'花瓣'}
it('subdivides the selected edge by true distance, keeps original corners and allows reversing the selection',()=>{
 const layers=petalPanels(edge,0,2,false,defaults)
 expect(layers).toHaveLength(4)
 expect(layers[1].nodes[0][0]).toBeCloseTo(.35)
 expect(layers[1].nodes[1]).toEqual([.4,.3,1])
 expect(new Set(layers.map(l=>l.id))).toHaveLength(4)
 expect(layers.every(l=>l.fabric===edge.fabric&&l.nodes.every(n=>n[1]<=.30001))).toBe(true)
 const mirrored=petalPanels({...edge,side:'back'},2,0,true,{...defaults,inward:true,style:'尖羽'})
 expect(mirrored.every(l=>l.side==='back'&&l.nodes.every(n=>n[1]>=.29999))).toBe(true)
})
it('rejects incomplete placements and preserves the original if the limit is exceeded',()=>{
 expect(()=>petalPanels(edge,0,0,false,{...defaults,count:1})).toThrow()
 expect(()=>petalPanels(edge,0,2,false,{...defaults,length:.32})).toThrow()
 const p={...fresh(),drapes:Array.from({length:19},(_,i)=>({...edge,id:'layer'+i}))}
 expect(()=>shapeLayers(p,'沿正面第1层从第1点到第3点加4片尖羽叠片')).toThrow('还能加')
 expect(p.drapes).toHaveLength(19)
})
it('drafts five individually editable silk-like petals over a coat and restores them on reload',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const q=splitLook(lookExample)!.garment+'；'+petalExample
 const {description,steps}=draftInstructions(q)
 expect(layerRequest(petalExample)).toBe(true)
 expect(steps).toEqual([petalExample])
 const plan=planGarment(description)
 const {ops,ids}=construct(p,plan,steps)
 const draft={id:'petals',projectId:p.id,baseRevision:0,operations:ops}
 const preview=engine.preview(draft)
 expect(ids).toHaveLength(5)
 expect(engine.getSnapshot().revision).toBe(0)
 const panels=preview.drapes!.filter(l=>ids.includes(l.id))
 expect(panels).toHaveLength(5)
 expect(panels.every(l=>l.color==='#efe5d0'&&drapeSchema.safeParse(l).success)).toBe(true)
 engine.execute(draft,0)
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(project.drapes).toEqual(preview.drapes)
 engine.undo()
 expect(engine.getSnapshot().drapes).toEqual(p.drapes)
})
