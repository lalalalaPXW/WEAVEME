import {expect,it} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {projectSchema} from '../src/contracts'
import {newRail,issue,layout,arrayBranch,removeRail,type Rail} from '../src/studio/rails'
import {mirrorBranch,reverseRail,liftBranches,connectors} from '../src/studio/railConnections'

function sample(){
 const base=newRail('素环')
 const first={...newRail('垂链',[base],0),at:.32,angle:-21}
 const second={...first,at:.68,angle:21}
 const bridge={...newRail('曲线',[base,first,second],1),at:.76,endAt:.76,endParent:2,pitch:21}
 return [base,first,second,bridge,newRail('串珠',[base,first,second,bridge],3)]
}
function check(rows:Rail[],id=3){
 expect(issue(rows)).toBe('')
 const items=layout(rows,'耳坠')
 const links=items.filter(v=>v.i===id)
 expect(links).toHaveLength(2)
 for(const child of links){
  const at=(index:number,u:number)=>items.find(v=>v.i===index&&v.side===child.side)!.path.getPointAt(u)
  const {row,path}=child
  expect(path.getPointAt(0).distanceTo(at(row.parent,row.at))).toBeLessThan(.002)
  expect(path.getPointAt(1).distanceTo(at(row.endParent!,row.endAt!))).toBeLessThan(.002)
  expect(connectors(items,child)).toHaveLength(2)
 }
}
it('bridges two independently movable chain guides on each ear, exchanging carriers on reversal',()=>{
 const rows=sample()
 check(rows)
 rows[1].angle=35
 rows[2].pitch=-40
 check(rows)
 for(const i of [1,2,3]){
  const next=reverseRail(rows,i)
  check(next)
  if(i!==3){
   // A chain attached at only one end swaps the suspended end when
   // reversed. Its other children must stay at their own stations.
   expect(next[3].at).toBeCloseTo(i===1?.24:.76)
   expect(next[3].endAt).toBeCloseTo(i===2?.24:.76)
   continue
  }
  const a=layout(rows),b=layout(next)
  for(const u of [0,.3,.7,1]){
   expect(a[3].path.getPointAt(u).distanceTo(b[3].path.getPointAt(1-u))).toBeLessThan(.002)
   expect(a[4].path.getPointAt(u).distanceTo(b[4].path.getPointAt(u))).toBeLessThan(.002)
  }
 }
 expect(reverseRail(rows,3)[3]).toMatchObject({parent:2,endParent:1})
})
it('remaps both endpoints for mirrored descendants, distribution, removal and lift',()=>{
 const rows=sample()
 const both=mirrorBranch(rows,0,'正视')
 expect(both[8]).toMatchObject({parent:6,endParent:7})
 check(both,8)
 const one=mirrorBranch(rows,2,'正视')
 expect(one[6]).toMatchObject({parent:1,endParent:5})
 check(one,6)
 const array=arrayBranch(rows,2,2,.13,false)
 expect(array[6]).toMatchObject({parent:1,endParent:5})
 check(array,6)
 expect(removeRail(rows,2)[2]).toMatchObject({parent:1})
 expect(removeRail(rows,2)[2].endAt).toBeUndefined()
 expect(removeRail(rows,1)[2].endParent).toBeUndefined()
 const lift=liftBranches(rows,2)
 expect(lift[2]).toMatchObject({parent:1,endParent:0})
 expect(connectors(layout(lift),layout(lift)[2])).toHaveLength(1)
 expect(()=>arrayBranch(rows,3,2,.4,false)).toThrow(/超出/)
})
it('rejects missing, cyclic and wrong-side anchors and roundtrips the dual-parent links with one undo',async()=>{
 const p=fresh(),part=object('brooch','耳坠','front0',5)
 part.visible=false;p.parts.push(part)
 const rails=sample(),engine=new DesignEngine(p)
 const b={projectId:p.id,id:uid(),baseRevision:p.revision,operations:[{type:'edit' as const,target:part.id,patch:{rails}}]}
 const preview=engine.preview(b)
 for(const change of [{endParent:4},{endParent:3},{endParent:2,endAt:undefined},{endParent:1}]){
  const invalid=structuredClone(preview)
  const rows=invalid.parts.at(-1)!.rails!
  Object.assign(rows[3],change)
  expect(issue(rows)).toBeTruthy()
  expect(projectSchema.safeParse(invalid).success).toBe(false)
 }
 const invalid=structuredClone(preview)
 invalid.parts.at(-1)!.rails![2].side='左侧'
 expect(projectSchema.safeParse(invalid).success).toBe(false)
 expect(engine.getSnapshot()).toEqual(p)
 engine.execute(b)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 check(saved.parts.at(-1)!.rails!)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.rails).toBeUndefined()
})
