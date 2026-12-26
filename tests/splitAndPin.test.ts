import {expect,it} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {projectSchema} from '../src/contracts'
import {collar,divide,editablePaper,neckDepthEdit,outlineOps,withBack} from '../src/studio/paperTopology'
import {layout,newRail,issue,removeRail} from '../src/studio/rails'
import {reverseRail,connectors} from '../src/studio/railConnections'
import {hingePivot} from '../src/studio/railMotion'
import {workshopCommands} from '../src/studio/workshopCommands'
import {linkRig} from '../src/studio/linkMotion'

function split(){
 return divide(collar(editablePaper(fresh()),'圆领',.169),0,9,22,[[.5,.46]])
}
it('resizes a neckline cut down the middle and preserves joined shoulders and independent back in one edit',async()=>{
 const p=fresh(),engine=new DesignEngine(p),t=split()
 expect(new Set(t.finishes!.trim.map(e=>e[0])).size).toBe(2)
 t.finishes!.trim.reverse()
 const front=neckDepthEdit(t,.227),rear=neckDepthEdit(t,.115)
 for(const [i,side] of [front,rear].entries()){
  const bottom=side.sections!.flat().filter(([x,y])=>x===.5&&y<.3)
  expect(bottom).toHaveLength(2)
  bottom.forEach(([,y])=>expect(y).toBeCloseTo(i?.115:.227,8))
  expect(side.finishes).toEqual(t.finishes)
  expect(side.sections!.slice(1,3)).toEqual(t.sections!.slice(1,3))
  expect(side.bindings).toEqual(t.bindings)
 }
 const combined=withBack(front,rear,true)
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:outlineOps(p,combined)}
 expect(engine.preview(batch).parts).toEqual(p.parts)
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(batch)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(saved.revision).toBe(1)
 expect(saved.template).toEqual(combined)
 engine.undo();expect(engine.getSnapshot().template).toEqual(p.template)
 engine.redo();expect(engine.getSnapshot().template).toEqual(combined)
})
it('rejects broken trim, unrelated coincident edges and non-finite depth',()=>{
 const t=split()
 expect(()=>neckDepthEdit({...t,bindings:[]},.22)).toThrow()
 expect(()=>neckDepthEdit(t,NaN)).toThrow()
 t.finishes!.trim.splice(3,1)
 expect(()=>neckDepthEdit(t,.22)).toThrow()
})

it.each([0,1])('keeps the piercing, weighted drop, swivel and nested child in place when reversing strand %i',async index=>{
 const a=newRail('曲线'),b={...newRail('曲线',[a],0),angle:26,at:.43,nurbs:[1,2,1,.5]}
 const rows=[a,b,{...newRail('开口弧',[a,b],1),at:.62}]
 const next=reverseRail(rows,index),before=layout(rows,'耳坠'),after=layout(next,'耳坠')
 expect(issue(next)).toBe('')
 before.forEach((item,i)=>{
  for(const u of [0,.25,.6,1]){
   const original=item.path.getPointAt(u)
   expect(original.distanceTo(after[i].path.getPointAt(item.i===index?1-u:u))).toBeLessThan(.0001)
  }
  if(item.i===1)expect(hingePivot(before,item).distanceTo(hingePivot(after,after[i]))).toBeLessThan(.0001)
 })
 expect(reverseRail(next,index)[index]).toEqual(rows[index])
 const p=fresh(),part={...object('brooch','耳坠','front0',5),rails:rows}
 p.parts.push(part)
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'edit',target:part.id,patch:{rails:next}}]})
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(saved.parts.at(-1)?.rails).toEqual(next)
 engine.undo();expect(engine.getSnapshot().parts.at(-1)?.rails).toEqual(rows)
 engine.redo();expect(engine.getSnapshot().parts.at(-1)?.rails).toEqual(next)
})
it('keeps the physical link and connector fixed through reversal and 100 frames of flexion',()=>{
 const a=newRail('垂链'),b={...newRail('垂链',[a],0),at:.5,swingLimit:25,bendLimit:16,radius:.6}
 const rows=[a,b],next=reverseRail(reverseRail(rows,0),1)
 const before=layout(rows),after=layout(next)
 const joint=connectors(before,before[1])[0],flipped=connectors(after,after[1])[0]
 expect(joint.from.distanceTo(flipped.from)).toBeLessThan(.0001)
 expect(joint.to.distanceTo(flipped.to)).toBeLessThan(.0001)
 const one=linkRig(before[1])!,two=linkRig(after[1])!
 expect(one.initial+two.initial).toBe(0)
 let motion=0
 for(let t=0;t<100;t++){
  for(const rig of [one,two])rig.step(1/60,.15,Math.cos(t/10)*.5)
  expect(two.links.at(-1)!.turn).toBe(0)
  motion=Math.max(motion,Math.abs(two.links[0].turn))
  one.links.forEach((v,i)=>expect(v.position.distanceTo(two.links.at(-1-i)!.position)).toBeLessThan(.0001))
 }
 expect(motion).toBeGreaterThan(.02)
})
it('previews an in-place reverse, an explicit end swap and a bridge without mutating the original draft',()=>{
 const p=fresh(),a=newRail('素环'),b={...newRail('曲线',[a],0),at:.28}
 const part={...object('brooch','耳坠','front0',5),rails:[a,b]}
 p.parts.push(part)
 const engine=new DesignEngine(p)
 const preview=(q:string)=>engine.preview({id:uid(),projectId:p.id,baseRevision:0,operations:workshopCommands(q,p,part.id)}).parts.at(-1)!.rails!
 expect(preview('路径2原位倒转')[1]).toEqual(reverseRail([a,b],1)[1])
 expect(preview('路径2换端挂接')[1]).toEqual({...b,pinEnd:true})
 const next=preview('路径2原位倒转，路径2末端挂到路径1的72%')
 expect(next[1]).toMatchObject({parent:0,at:.72,endAt:.28})
 expect(next[1].pinEnd).toBeUndefined()
 expect(()=>preview('路径2原位倒转，路径1换端挂接')).toThrow()
 expect(engine.getSnapshot()).toEqual(p)
 expect(b.nodes[0]).toEqual([-29,-30,0])
})

it('clears the terminal attachment on detach and refuses conflicting closed or two-ended saves',()=>{
 const a=newRail('素环'),b=newRail('曲线',[a],0)
 const next=reverseRail([a,b],1)
 expect(removeRail(next,0)[0].pinEnd).toBeUndefined()
 const p=fresh()
 for(const change of [{closed:true},{endAt:.85}]){
  const rails=[a,{...next[1],...change}]
  expect(issue(rails)).toBeTruthy()
  expect(projectSchema.safeParse({...p,parts:[...p.parts,{...object('brooch','耳坠','front0',5),rails}]}).success).toBe(false)
 }
})
