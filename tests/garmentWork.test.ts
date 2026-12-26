import {it,expect} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {construct,applyWork,localWork,workSteps,draftInstructions,tailoringExample} from '../src/studio/garmentWork'
import {planGarment} from '../src/studio/garmentAgent'
import {body} from '../src/studio/drapeDraft'
import {toolOps} from '../src/studio/studioTools'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import type {Batch,Project} from '../src/contracts'

const batch=(p:Project,operations:Batch['operations'])=>({id:uid(),projectId:p.id,baseRevision:p.revision,operations})
function fixture(){
 const p=fresh(),engine=new DesignEngine(p)
 const {description,steps}=draftInstructions(tailoringExample)
 const plan=planGarment(description),work=construct(p,plan,steps)
 return {p,engine,work,plan,steps}
}
it('combines build, shoulders, sides and left cuff in one undoable M05 transaction, including the model-tool path',async()=>{
 const {p,engine,work,plan,steps}=fixture()
 expect(steps).toEqual(['缝合肩袖和侧缝','把左袖口流苏改成香槟金卷穗，加长 25%'])
 expect(work.ids.length).toBe(1)
 const candidate=engine.preview(batch(p,work.ops))
 const [left,right]=candidate.drapes!.filter(l=>l.kind==='流苏')
 expect(left).toMatchObject({color:'#d8bb84',fringeStyle:'卷穗',size:right.size*1.25})
 expect(right).toMatchObject({color:'#819c8b',fringeStyle:'绞穗'})
 expect(candidate.template.wrapEdges).toHaveLength(16)
 const {shape,lapel,fabric,trim,direction,volume,length,base,lining,accent}=plan
 const result=toolOps(p,'build_garment','',tailoringExample,{name:'build_garment',arguments:{shape,lapel,fabric,trim,direction,volume,length,base,lining,accent}})
 expect(engine.preview(batch(p,result.ops)).template.wrapEdges).toEqual(candidate.template.wrapEdges)
 const next=applyWork(p,work.ops,workSteps('密度改为 47；拆开左侧缝；右袖口流苏加长 20%'),work.ids)
 expect(next.ops.filter(o=>o.type==='template')).toHaveLength(1)
 expect(next.ops.filter(o=>o.type==='drapes')).toHaveLength(1)
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(batch(p,next.ops))
 const after=engine.getSnapshot()
 expect(after.template.wrapEdges).toHaveLength(14)
 expect(after.revision).toEqual(p.revision+1)
 expect(after.drapes!.filter(l=>l.kind==='流苏').map(l=>l.density)).toEqual([47,right.density])
 const saved=(await unpackProject(await packProject(after))).project
 expect(saved.template).toEqual(after.template)
 expect(saved.drapes).toEqual(after.drapes)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
 engine.redo()
 expect(engine.getSnapshot().template).toEqual(after.template)
})
it('rejects a failed middle step, negative instructions and locks, without rewriting the project',()=>{
 const {p,engine,work}=fixture()
 expect(()=>applyWork(p,work.ops,workSteps('拆开侧缝；第 90 层改成冰蓝；缝合肩袖'))).toThrow(/第 2 步/)
 expect(()=>applyWork(p,work.ops,['不要拆开侧缝'])).toThrow()
 expect(()=>applyWork(p,work.ops,['缝合领口'])).toThrow()
 expect(localWork('如何缝合前后片？')).toBe(false)
 expect(engine.getSnapshot()).toEqual(p)
 const locked=structuredClone(p);locked.parts[0].locked=true
 expect(()=>new DesignEngine(locked).preview(batch(locked,work.ops))).toThrow(/锁定/)
})
it('preserves existing handwork and permits explicit numbered seams on an unrecognised outline',()=>{
 const p=fresh()
 p.template=body([[.25,.2],[.74,.2],[.7,.53],[.82,.8],[.25,.81]])
 p.template.wrapEdges=[[0,3]]
 expect(()=>applyWork(p,[],['缝合肩袖和侧缝'])).toThrow(/编号/)
 expect(()=>applyWork(p,[],['缝合第 1 到第 5 条边'])).toThrow(/开口/)
 expect(()=>applyWork(p,[],['缝合第 0 条边'])).toThrow(/连续边/)
 const {ops}=applyWork(p,[],workSteps('缝合第 1 到第 2 条边，再拆开第 1 条边'))
 expect(new DesignEngine(p).preview(batch(p,ops)).template.wrapEdges).toEqual([[0,1],[0,3]])
})
it('keeps independent tasks out of the model description, even on replay or an unpunctuated seam request',()=>{
 const {p,plan,steps}=fixture()
 expect(draftInstructions(tailoringExample.replaceAll('；','｜')).steps).toEqual(steps)
 expect(draftInstructions('做一件裹身长衣并缝合肩袖和侧缝').steps).toEqual(['缝合肩袖和侧缝'])
 const next=construct(p,planGarment('改为大摆，衣身改成蓝色',undefined,plan),steps)
 const coat=new DesignEngine(p).preview(batch(p,next.ops))
 expect(coat.template.wrapEdges).toHaveLength(16)
 expect(coat.drapes!.find(l=>l.id===next.ids[0])?.color).toBe('#d8bb84')
 expect(coat.template.couture?.base).toBe('#31598c')
})

import {refitCurrent,restylePlan} from '../src/studio/refitPlan'
import {newLayer} from '../src/studio/drapeDraft'
it('retains different sleeve edits, hand-drawn additions, moved knots, hidden or omitted layers and a partial seam on the saved plan',async()=>{
 const {p,engine,work}=fixture()
 const b=applyWork(p,work.ops,['拆开左侧缝','把右袖口流苏改为冰蓝'])
 const coat=engine.preview(batch(p,b.ops)),layers=coat.drapes!
 layers[1].visible=false
 layers[2].nodes[0][0]+=.002
 layers.splice(4,1)
 layers.unshift(newLayer('绒边','back',[[.38,.36,1],[.52,.52,1]],{seed:3}))
 const before=structuredClone(coat)
 const refit=refitCurrent(coat,'保留原稿细节，改成大摆')
 const candidate=new DesignEngine(coat).preview(batch(coat,refit.ops))
 expect(coat).toEqual(before)
 expect(candidate.template.wrapEdges).toEqual(coat.template.wrapEdges)
 expect(candidate.template.couture?.volume).toBe('大摆')
 expect(candidate.template.sections).not.toEqual(coat.template.sections)
 expect(candidate.drapes!.map(l=>l.id)).toEqual(layers.map(l=>l.id))
 expect(candidate.drapes![0]).toEqual(layers[0])
 expect(candidate.drapes![2].visible).toBe(false)
 expect(candidate.drapes![3].nodes).toEqual(layers[3].nodes)
 expect(candidate.drapes!.filter(l=>l.kind==='流苏')).toEqual(layers.filter(l=>l.kind==='流苏'))
 expect((await unpackProject(await packProject(candidate))).project.drapes).toEqual(candidate.drapes)
 const revised=applyWork(candidate,[],workSteps('保留原稿细节，衣身改成酒红色；缝合侧缝'))
 const count=new DesignEngine(candidate).preview(batch(candidate,revised.ops))
 expect(count.template.wrapEdges).toHaveLength(16)
 expect(count.drapes!.filter(l=>l.kind==='流苏')).toEqual(layers.filter(l=>l.kind==='流苏'))
 expect(count.parts.find(t=>t.id==='zone0')?.color).toBe('#721e37')
})
it('avoids remapping a changed outline or duplicate layer identity, allows deliberate manual rebuilding',()=>{
 const {p,engine,work,plan}=fixture()
 const coat=engine.preview(batch(p,work.ops))
 coat.drapes!.push({...coat.drapes![1],id:uid()})
 expect(()=>refitCurrent(coat,'在原稿上改成大摆')).toThrow(/副本/)
 coat.drapes!.pop()
 coat.template.sections![0][1][1]+=.01
 expect(()=>refitCurrent(coat,'在原稿上改成大摆')).toThrow(/无损/)
 const rebuild=restylePlan(coat,plan,false,'缝合')
 expect(rebuild.restored).toBe(false)
 expect(new DesignEngine(coat).preview(batch(coat,rebuild.ops)).template.wrapEdges).toHaveLength(16)
})
