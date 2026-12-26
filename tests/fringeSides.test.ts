import {it,expect} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {buildGarment,planGarment,type GarmentPlan} from '../src/studio/garmentAgent'
import {restylePlan} from '../src/studio/refitPlan'
import {railDraft} from '../src/studio/railAgent'
import {construct,draftInstructions} from '../src/studio/garmentWork'
import type {Project} from '../src/contracts'

function locations(p:Project){
 return p.drapes!.filter(l=>l.kind==='流苏').map(l=>{
  const [x,y]=l.nodes[1]
  return (x<.5?'左':'右')+(y<.25?'肩':y>.55?'摆':'袖')
 }).sort()
}
function preview(v:GarmentPlan){
 const p=fresh()
 return new DesignEngine(p).preview({id:uid(),projectId:p.id,baseRevision:0,operations:buildGarment(p,v)})
}
it.each(['偏左','偏右','居中'] as const)('pins shoulder and cuff trims to drawing sides through a %s cut and reopens',async direction=>{
 const p=fresh(),engine=new DesignEngine(p)
 const q='设计一件雾灰色不对称裹身长大衣，象牙白绒领，左肩和右袖口垂下鼠尾草绿长卷穗，下摆不要流苏；缝合肩袖和侧缝'
 const {description,steps}=draftInstructions(q)
 const v={...planGarment(description),direction}
 expect(v).toMatchObject({trim:'流苏',sites:['肩','袖'],cuffSide:'右',shoulderSide:'左',fringeStyle:'卷穗'})
 const {ops}=construct(p,v,steps)
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:ops}
 expect(locations(engine.preview(batch))).toEqual(['右袖','左肩'])
 engine.execute(batch)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(saved.template.couture).toEqual(v)
 expect(saved.template.wrapEdges!.length).toBeGreaterThan(0)
 expect(saved.revision).toBe(1)
 const next=restylePlan(saved,{...v,volume:'大摆'},true)
 expect(next.restored).toBe(true)
 expect(locations(new DesignEngine(saved).preview({...batch,id:uid(),baseRevision:1,operations:next.ops}))).toEqual(locations(saved))
 engine.undo();expect(engine.getSnapshot().template).toEqual(p.template)
})
it('supports both shoulders, individual omissions and the existing two-cuff default',()=>{
 const base=planGarment('裹身长衣，袖口加流苏')
 expect(locations(preview(base))).toEqual(['右袖','左袖'])
 const all=planGarment('裹身长衣，双肩和双袖口做流苏')
 expect(locations(preview(all))).toEqual(['右肩','右袖','左肩','左袖'])
 const one=planGarment('去掉左袖口流苏，右肩不要穗子',undefined,all)
 expect(locations(preview(one))).toEqual(['右袖','左肩'])
 expect(locations(preview(planGarment('不要穗子',undefined,one)))).toEqual([])
 expect(locations(preview(all))).toHaveLength(4)
})
it('keeps asymmetry independent of trim sides and does not confuse a collar omission with fringe removal',()=>{
 const base=planGarment('裹身长衣偏左，右肩加流苏')
 expect(base.direction).toBe('偏左')
 expect(locations(preview(base))).toEqual(['右肩'])
 const coat=planGarment('无领长大衣带流苏')
 expect(coat).toMatchObject({lapel:'净边',trim:'流苏',sites:['袖','腰']})
 expect(preview(coat).drapes!.filter(l=>l.kind==='流苏')).toHaveLength(3)
 const next=planGarment('无领长大衣，左袖口卷穗，右肩不要流苏')
 expect(next.direction).toBe('偏左')
 expect(locations(preview(next))).toEqual(['左袖'])
})

it('rejects jewellery tassels even when the last word of the omission is a positive style alias',()=>{
 const p=fresh()
 const a=railDraft(p,'设计双链耳坠，不要错落流苏').part.rails!
 const b=railDraft(p,'设计双链耳坠，无流苏').part.rails!
 expect(a).toEqual(b)
})
