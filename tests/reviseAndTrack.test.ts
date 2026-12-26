import {it,expect} from 'vitest'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {clothContacts} from '../src/modules/surface'
import {applyWork,construct,localWork,workSteps} from '../src/studio/garmentWork'
import {newLayer} from '../src/studio/drapeDraft'
import {planGarment} from '../src/studio/garmentAgent'
import {restylePlan} from '../src/studio/refitPlan'
import {earPlacement,earTracking} from '../src/studio/outfitEars'
import type {Batch,Project} from '../src/contracts'

function batch(p:Project,operations:Batch['operations']){
 return {id:uid(),projectId:p.id,baseRevision:p.revision,operations}
}
function coat(){
 const p=fresh(),engine=new DesignEngine(p)
 const plan=planGarment('裹身长衣偏右，左袖口和右肩加卷穗')
 const work=construct(p,plan,['缝合肩袖和侧缝','拆开左侧缝','左袖口流苏改成酒红色，加长25%'])
 const g=engine.preview(batch(p,work.ops))
 const drawn=newLayer('叠片','front',[[.37,.45,1],[.58,.38,1],[.46,.69,1]],{seed:3})
 g.drapes!.splice(3,0,drawn)
 return {g,plan,drawn}
}
const trim=(g:Project)=>g.drapes!.filter(l=>l.kind==='流苏')
it('retains hand drawings and side-specific changes when a second cuff is added and removed',async()=>{
 const {g,plan,drawn}=coat(),engine=new DesignEngine(g)
 const [left,shoulder]=trim(g)
 const both=restylePlan(g,{...plan,cuffSide:'双'},true)
 expect(both.restored).toBe(true)
 const op=batch(g,both.ops)
 const next=engine.preview(op)
 expect(next.drapes![3]).toEqual(drawn)
 expect(next.drapes!.slice(0,g.drapes!.length)).toEqual(g.drapes)
 expect(next.template.wrapEdges).toEqual(g.template.wrapEdges)
 expect(trim(next)).toHaveLength(3)
 expect(trim(next).find(l=>l.id===left.id)).toMatchObject({nodes:left.nodes,color:'#721e37',size:left.size})
 expect(trim(next).find(l=>l.id===shoulder.id)?.nodes).toEqual(shoulder.nodes)
 expect(trim(next).find(l=>l.id!==left.id&&l.id!==shoulder.id)?.color).toBe(plan.lining)
 expect(engine.getSnapshot()).toEqual(g)
 engine.execute(op)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 const one=restylePlan(saved,plan,true)
 expect(new DesignEngine(saved).preview(batch(saved,one.ops)).drapes).toEqual(g.drapes)
 engine.undo()
 expect(engine.getSnapshot().drapes).toEqual(g.drapes)
})
it('keeps the left cuff colour on the drawing left after a mirrored wrap',()=>{
 const {g,plan}=coat()
 const both={...plan,cuffSide:'双' as const}
 const p=fresh()
 const work=construct(p,both,['左袖口流苏改成冰蓝'])
 const original=new DesignEngine(p).preview(batch(p,work.ops))
 const reversed=restylePlan(original,{...both,direction:'偏左'},true)
 const edited=new DesignEngine(original).preview(batch(original,reversed.ops))
 expect(trim(edited).find(l=>l.color==='#a5c6d6')!.nodes[1][0]).toBeLessThan(.5)
 expect(trim(g)).toHaveLength(2)
})
it('adds stations on the current design, then edits the new fringe and commits just once',()=>{
 const {g,drawn}=coat(),engine=new DesignEngine(g)
 const q='给原稿加右袖口流苏'
 expect(localWork(q)).toBe(true)
 const add=applyWork(g,[],workSteps(q))
 const edit=applyWork(g,add.ops,workSteps('右袖口流苏改成冰蓝，加长20%；给原稿加左肩流苏'),add.ids)
 const result=engine.preview(batch(g,edit.ops))
 expect(trim(result)).toHaveLength(4)
 expect(trim(result).filter(l=>l.color==='#a5c6d6')).toHaveLength(1)
 expect(trim(result).filter(l=>l.color==='#721e37')).toHaveLength(1)
 expect(result.drapes![3]).toEqual(drawn)
 expect(result.template.wrapEdges).toHaveLength(14)
 expect(result.template.couture).toMatchObject({shoulderSide:'双',cuffSide:'双'})
 expect(()=>applyWork(g,edit.ops,['给原稿加右袖口流苏'])).toThrow()
 expect(engine.getSnapshot()).toEqual(g)
 engine.execute(batch(g,edit.ops))
 expect(engine.getSnapshot().revision).toBe(g.revision+1)
})

it('changes collars and removes the sash without flattening custom layers or swapping cuffs',()=>{
 const {g,plan,drawn}=coat()
 const engine=new DesignEngine(g)
 const next=restylePlan(g,{...plan,lapel:'绒领',sash:false},true)
 expect(next.restored).toBe(true)
 const neo=engine.preview(batch(g,next.ops))
 expect(neo.drapes).toContainEqual(drawn)
 expect(neo.drapes!.filter(l=>l.kind==='绒边')).toHaveLength(3)
 expect(trim(neo)).toEqual(trim(g))
 expect(neo.template.wrapEdges).toEqual(g.template.wrapEdges)
 expect(trim(neo).map(l=>[l.id,l.color,l.nodes])).toEqual(trim(g).map(l=>[l.id,l.color,l.nodes]))
 const oldIds=neo.drapes!.filter(l=>l.kind==='绒边').map(l=>l.id)
 expect(localWork('把原稿的领型改成荷叶边；给原稿加腰带')).toBe(true)
 const change=applyWork(neo,[],workSteps('把原稿的领型改成荷叶边；给原稿加腰带'))
 const final=new DesignEngine(neo).preview(batch(neo,change.ops))
 expect(final.template.couture).toMatchObject({lapel:'荷叶边',sash:true})
 expect(oldIds.every(id=>final.drapes!.some(l=>l.kind==='褶带'&&l.id===id))).toBe(true)
 expect(final.drapes).toHaveLength(g.drapes!.length)
 expect(final.drapes!.at(-1)?.kind).toBe('流苏')
 expect(final.drapes).toContainEqual(drawn)
 expect(trim(final)).toEqual(trim(g))
})
it('supports clean neckline and reintroduces only missing components on a saved plan',()=>{
 const {g,plan,drawn}=coat()
 const bare=restylePlan(g,{...plan,lapel:'净边',sash:false},true)
 expect(bare.restored).toBe(true)
 expect(bare.notes.join('')).toContain('移除 3 层领饰')
 expect(bare.notes.join('')).toContain('移除 4 层腰带')
 const neo=new DesignEngine(g).preview(batch(g,bare.ops))
 const restore=restylePlan(neo,plan,true)
 const final=new DesignEngine(neo).preview(batch(neo,restore.ops))
 expect(final.drapes).toContainEqual(drawn)
 expect(final.drapes!.map(l=>l.kind)).toEqual(g.drapes!.map(l=>l.kind))
 expect(trim(final)).toEqual(trim(g))
})
it('keeps repeated textures distinct after reload, including a hand copy and a deleted shoulder',async()=>{
 const {g,plan}=coat(),both={...plan,cuffSide:'双' as const}
 const next=new DesignEngine(g).preview(batch(g,restylePlan(g,both,true).ops))
 const [left,shoulder,right]=trim(next)
 const copy={...structuredClone(left),id:uid(),color:'#324532'}
 right.seed=left.seed
 next.drapes=next.drapes!.filter(l=>l.id!==shoulder.id).concat(copy)
 const saved=(await unpackProject(await packProject(next))).project
 const refit=restylePlan(saved,{...both,sash:false},true)
 const revised=new DesignEngine(saved).preview(batch(saved,refit.ops))
 expect(trim(revised)).toEqual([left,right,copy])
 expect(revised.template.coutureLayers).toContain(null)
 expect(revised.template.coutureLayers).not.toContain(copy.id)
})
it('does not invent skirt fringe when removing the only fringed sash',()=>{
 const p=fresh(),plan=planGarment('裹身长衣，腰间垂下长流苏')
 expect(plan.sites).toEqual(['腰'])
 const coat=new DesignEngine(p).preview(batch(p,construct(p,plan,[]).ops))
 const result=applyWork(coat,[],['原稿去掉腰带'])
 const saved=new DesignEngine(coat).preview(batch(coat,result.ops))
 expect(trim(saved)).toHaveLength(0)
 expect(saved.template.couture).toMatchObject({trim:'无',sash:false})
})
it('preserves a manual base recolour when only adding fringe',()=>{
 const {g,plan}=coat(),engine=new DesignEngine(g)
 const custom=engine.preview(batch(g,[{type:'edit',target:'zone0',patch:{color:'#554466'}}]))
 const both=restylePlan(custom,{...plan,cuffSide:'双'},true)
 const saved=new DesignEngine(custom).preview(batch(custom,both.ops))
 expect(saved.parts.find(a=>a.id==='zone0')).toMatchObject({color:'#554466'})
})
it('does not interpret a negative trim request as an addition or remove the other sleeve',()=>{
 const base=planGarment('长大衣，双袖口和腰间做流苏')
 const next=planGarment('去掉腰间流苏',undefined,base)
 expect(next.sites).toEqual(['袖'])
 expect(planGarment('去掉裙摆流苏',undefined,base).sites).toEqual(base.sites)
})
it.each([[.05,-.07,0,0],[.02,-.02,-.065,.065],[.08,-.06,0,.03]])('stops fast or oblique through-face crossings from %s to %s',(oldZ,newZ,oldX,newX)=>{
 const pos=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.05,0,newX,0,newZ])
 const prev=pos.slice();prev[11]=oldZ;prev[9]=oldX
 expect(clothContacts(pos,new Float32Array([0,0,0,1]),[0,1,2],[],prev)()).toBe(1)
 expect(pos[11]).toBeCloseTo(.012,6)
 expect(pos[9]).toBeCloseTo(newX,6)
})
it('stops a moving face at the correct side of a pin, while allowing a near miss beyond its rim',()=>{
 const pos=new Float32Array([-.05,-.04,.06,.05,-.04,.06,0,.04,.06,0,0,0,.11,0,-.06])
 const prev=pos.slice();prev[2]=prev[5]=prev[8]=-.04;prev[14]=.06
 const solver=clothContacts(pos,new Float32Array([1,1,1,0,1]),[0,1,2],[],prev)
 expect(solver()).toBe(1)
 expect(pos[11]).toBe(0)
 expect((pos[2]+pos[5]+2*pos[8])/4).toBeCloseTo(-.012,6)
 expect(pos[14]).toBeCloseTo(-.06,6)
})
it('does not push a fast point whose path crossed the plane outside the triangle',()=>{
 const pos=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.05,0,0,0,-.02])
 const prev=pos.slice();prev[9]=.16;prev[11]=.02
 expect(clothContacts(pos,new Float32Array([0,0,0,1]),[0,1,2],[],prev)()).toBe(0)
})
it('retains calibration on short occlusion without drawing phantom earrings and clears it on seek',()=>{
 const points=Array.from({length:33},()=>({x:.5,y:.24,z:0,visibility:.9}))
 points[7].x=.60;points[8].x=.40;points[11].x=.71;points[12].x=.29
 points[11].y=points[12].y=.46
 const settings={id:'ears',size:100,spread:100,drop:12}
 const track=earTracking()
 const frame=(ms:number)=>track(points,500,800,settings,ms)
 expect(frame(1000)?.width).toBeCloseTo(100)
 points[7].visibility=points[8].visibility=.1
 expect(frame(1040)).toBeUndefined()
 points[8].visibility=.9
 expect(frame(1080)?.width).toBeCloseTo(100)
 expect(frame(1080)?.anchors).toHaveLength(1)
 expect(frame(1800)?.width).toBeCloseTo(94.5)
 points[7].visibility=.9
 expect(frame(1840)?.width).toBeCloseTo(100)
 points[7].visibility=.1
 expect(frame(10)?.width).toBeCloseTo(94.5)
})

it('rejects a swapped pair of ear landmarks after the face turns back into view',()=>{
 const points=Array.from({length:33},()=>({x:.5,y:.24,z:0,visibility:.9}))
 points[7].x=.60;points[8].x=.40;points[11].x=.71;points[12].x=.29
 points[11].y=points[12].y=.46
 const settings={id:'ears',size:100,spread:100,drop:12}
 const ref=earPlacement(points,500,800,settings)!.reference
 points[7].x=.40;points[8].x=.60
 expect(earPlacement(points,500,800,settings,ref)).toBeUndefined()
 expect(earPlacement(points,500,800,settings)?.anchors).toHaveLength(2)
})
