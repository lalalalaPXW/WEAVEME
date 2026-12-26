import {crossContacts,offsetChain,chainMonitor,spaceChains,chainGroup} from '../src/studio/chainContact'
import {railEditRequest,workshopCommands} from '../src/studio/workshopCommands'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {it,expect} from 'vitest'
import {CatmullRomCurve3,Vector3} from 'three'
import {clothContacts} from '../src/modules/surface'
import {railRig} from '../src/studio/railMotion'
import {gapSquared} from '../src/studio/linkMotion'
import {newRail,layout,pattern,oval,type Rail} from '../src/studio/rails'
import {earPlacement} from '../src/studio/outfitEars'
import {railDraft} from '../src/studio/railAgent'
import {fresh} from '../src/modules/garments'

it('keeps a loose vertex out of the middle of a pinned triangle',()=>{
 const pos=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.05,0,0,0,.003])
 const solve=clothContacts(pos,new Float32Array([0,0,0,1]),[0,1,2],[])
 expect(solve()).toBe(1)
 expect(pos[11]).toBeCloseTo(.012)
})
const settings={id:'ears',size:100,spread:100,drop:12}
function landmarks(){
 const p=Array.from({length:33},()=>({x:.5,y:.24,z:0,visibility:.9}))
 p[7].x=.60;p[8].x=.40;p[11].x=.71;p[12].x=.29
 p[11].y=p[12].y=.46
 return p
}
it('keeps the near ear when a turn drops confidence on only the far landmark',()=>{
 const p=landmarks()
 p[0].x=.593;p[7].visibility=.01
 expect(earPlacement(p,500,800,settings)?.anchors.map(a=>a.side)).toEqual([-1])
})
const prompt='设计一对银色水滴环双链耳坠，右侧加两条逐节摆动垂链，节间弯角16度，无流苏'
it('places two separate pendants on the same bridge from one instruction',()=>{
 const free=railDraft(fresh(),prompt).part.rails!.filter(r=>r.bendLimit)
 expect(free.length).toBe(2)
 expect(free[0].at).toBeLessThan(free[1].at)
 expect(free[0].parent).toBe(free[1].parent)
 expect(free.every(r=>r.bendLimit===16&&r.side==='右侧')).toBe(true)
})
function strands(){
 const bar=newRail('曲线')
 bar.nodes=[[-18,0,0],[18,0,0]]
 const rows:Rail[]=[bar]
 for(const at of [.38,.62])rows.push({...newRail('垂链',rows,0),at})
 rows[1].swingLimit=55
 return rows
}
it('does not swing a moving chain through a stationary chain',()=>{
 const items=layout(strands()),rig=railRig(items)
 const [left,right]=items.slice(1).map(item=>{
  const {instances,rx,ry,radius}=pattern(item)
  const local=new CatmullRomCurve3(oval(rx,ry),true).getSpacedPoints(36)
  return {radius,links:instances.map(({center,q})=>local.map(v=>v.clone().applyQuaternion(q).add(center)))}
 })
 const p=new Vector3(),q=new Vector3(),z=new Vector3(0,0,1)
 let angle=0,min=Infinity
 for(let t=0;t<40;t++){
  const s=rig.step(1/60,-.8)[1]
  angle=Math.max(angle,s.angle)
  for(const l of left.links){
   const apply=(a:Vector3,b:Vector3)=>{a.copy(b).applyAxisAngle(z,s.turn);a.x+=s.dx;a.y+=s.dy}
   for(let i=1;i<l.length;i++){
    apply(p,l[i-1]);apply(q,l[i])
    for(const r of right.links)if(Math.abs(r[0].y-p.y)<6)
     for(let j=1;j<r.length;j++)min=Math.min(min,gapSquared(p,q,r[j-1],r[j]))
   }
  }
 }
 expect(angle).toBeGreaterThan(.1)
 expect(Math.sqrt(min)).toBeGreaterThanOrEqual(left.radius+right.radius-1e-7)
})

it('moves just the colliding chain, treats both ears independently and undoes the batch',async()=>{
 const p=fresh(),{part}=railDraft(p,prompt),rows=part.rails!
 expect(crossContacts(rows,'耳坠')).toEqual([])
 const original=structuredClone(rows)
 const project={...p,parts:[...p.parts,part]}
 const engine=new DesignEngine(project)
 const q='路径9挂接29%，路径9错开挂点'
 const ops=workshopCommands(q,project,part.id)
 engine.execute({id:'adjust',projectId:p.id,baseRevision:0,operations:ops},0)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 const result=saved.parts.at(-1)!.rails!
 expect(saved.revision).toBe(1)
 expect(engine.getSnapshot().parts.at(-1)!.rails!.slice(0,-1)).toEqual(rows.slice(0,-1))
 // The file format normalizes negative zero in generated trigonometric coordinates.
 expect(result.slice(0,-1)).toEqual(JSON.parse(JSON.stringify(rows.slice(0,-1))))
 expect(result[8].at).not.toBe(.29)
 expect(crossContacts(result,'耳坠')).toHaveLength(0)
 expect(rows).toEqual(original)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(project.parts)
 expect(()=>offsetChain(rows,'耳坠',1)).toThrow(/末端/)
})
it('allows free motion on the opposite ear and restores rigid children and flexible links together',()=>{
 const rows=strands()
 rows[1].bendLimit=24;rows[2].side='右侧'
 const child={...newRail('素环',rows,2),side:'右侧' as const}
 rows.push(child)
 rows[2].swingLimit=15
 const rig=railRig(layout(rows,'耳坠'))
 const monitor=chainMonitor(rig.poses)
 const moving=rig.poses.find(s=>s.item.side===1&&s.item.i===1)!
 const mirror=rig.poses.find(s=>s.item.side===-1&&s.item.i===1)!
 const parent=rig.poses.find(s=>s.item.i===2)!,ring=rig.poses.find(s=>s.item.i===3)!
 let diff=0
 for(let i=0;i<90;i++){
  rig.step(1/60,-.95,.7)
  expect(monitor.hits(true)).toHaveLength(0)
  expect([ring.dx,ring.dy,ring.turn]).toEqual([parent.dx,parent.dy,parent.turn])
  diff=Math.max(diff,Math.abs(moving.angle-mirror.angle))
 }
 expect(rig.blocked).toBeGreaterThan(0)
 expect(diff).toBeGreaterThan(.02)
 rig.step(0)
 expect(rig.blocked).toBe(0)
 expect(rig.poses.every(s=>!s.dx&&!s.dy&&!s.turn&&!s.speed)).toBe(true)
 expect(moving.flex!.links.every(s=>!s.dx&&!s.dy&&!s.turn&&!s.speed)).toBe(true)
})
it('preserves the original side across a thin surface, including reversed winding',()=>{
 const pos=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.05,0,0,0,-.017])
 const prev=pos.slice()
 prev[11]=.005
 const solve=clothContacts(pos,new Float32Array([0,0,0,1]),[2,1,0],[],prev)
 expect(solve()).toBe(1)
 expect(pos[11]).toBeCloseTo(.012,6)
})
it('distributes force by barycentric weight, preserves pins and skips sewn neighbors',()=>{
 const pos=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.04,0,0,0,.003])
 const inv=new Float32Array([1,1,1,0])
 expect(clothContacts(pos,inv,[0,1,2],[[0,3]])()).toBe(0)
 expect(clothContacts(pos,inv,[0,1,2],[])()).toBe(1)
 expect(pos[2]).toBeCloseTo(pos[5],6)
 expect(pos[8]).toBeCloseTo(2*pos[2],6)
 expect(pos[11]).toBeCloseTo(.003,6)
 expect(pos[11]-(pos[2]+pos[5]+2*pos[8])/4).toBeCloseTo(.012,6)
})
it('rejects hidden, implausible and misidentified ear anchors without swapping sides',()=>{
 const p=landmarks(),ref=earPlacement(p,500,800,settings)!.reference
 p[7].visibility=0
 const pose=earPlacement(p,500,800,settings,ref)!
 expect(pose.width).toBeCloseTo(100)
 expect(pose.anchors[0].x).toBeCloseTo(200)
 p[8].x=.65
 expect(earPlacement(p,500,800,settings,ref)).toBeUndefined()
 p[8].x=.4;p[8].visibility=.15
 expect(earPlacement(p,500,800,settings,ref)).toBeUndefined()
})

it('evenly distributes independent drops without changing the opposite ear or their path shapes',()=>{
 const rows=strands()
 rows[1].side=rows[2].side='右侧'
 rows.push({...rows[1],at:.36},{...rows[2],side:'左侧'})
 const before=structuredClone(rows)
 expect(chainGroup(rows,1)).toEqual([3,1,2])
 const out=spaceChains(rows,'耳坠',1,15,85)
 expect(out.map(v=>v.at)).toEqual([rows[0].at,.5,.85,.15,.62])
 expect(out.map(v=>v.nodes)).toEqual(rows.map(v=>v.nodes))
 expect(crossContacts(out,'耳坠')).toEqual([])
 expect(()=>spaceChains(rows,'耳坠',1,50,51)).toThrow(/干涉/)
 expect(()=>spaceChains(rows,'耳坠',1,50,45)).toThrow(/递增/)
 expect(()=>spaceChains(rows,'耳坠',4,10,90)).toThrow(/两条/)
 expect(rows).toEqual(before)
})
it('routes numbered rail edits from the default conversation without treating questions as commands',()=>{
 for(const q of ['路径 8 同桥均排 18%至82%','路径9挂接29%，路径9错开挂点','路径3节间弯角18度'])expect(railEditRequest(q)).toBe(true)
 for(const q of ['路径8同桥均排会干涉吗','路径8挂接在哪里？','路径8节间弯角是多少','路径8怎么改','第8层错开挂点'])expect(railEditRequest(q)).toBe(false)
})
it('spaces the shared bridge by voice in one reversible M05 edit',()=>{
 const p=fresh(),{part}=railDraft(p,prompt)
 const project={...p,parts:[...p.parts,part]},engine=new DesignEngine(project)
 const operations=workshopCommands('路径8同桥均排18%至82%',project,part.id)
 engine.execute({id:'even',projectId:p.id,baseRevision:0,operations},0)
 const next=engine.getSnapshot().parts.at(-1)!.rails!
 expect(next.slice(7).map(r=>r.at)).toEqual([.18,.82])
 expect(next.slice(0,7)).toEqual(part.rails!.slice(0,7))
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(project.parts)
})

it('drafts three distinct right-hand drops from one sentence and keeps the other ear intact',()=>{
 const p=fresh(),q=prompt.replace('两条','三条')
 for(const input of [q,q.replace('逐节摆动','').replace('，节间弯角16度',''),q.replace('三条','3条12节')]){
  const {part}=railDraft(p,input)
  const rows=part.rails!
  expect(rows.slice(7).map(r=>[r.parent,r.side,r.at,r.count])).toEqual([.18,.5,.82].map(at=>[6,'右侧',at,input.includes('12节')?12:10]))
  expect(crossContacts(rows,part.label)).toEqual([])
  expect(rows.slice(0,7)).toEqual(railDraft(p,prompt).part.rails!.slice(0,7))
 }
 expect(()=>railDraft(p,prompt.replace('加两条','不要三条'))).toThrow(/保留/)
 expect(()=>railDraft(p,prompt.replace('两条','四条'))).toThrow(/数量/)
})
it('accepts everyday spacing requests and rejects mismatched or ambiguous groups',()=>{
 const p=fresh(),{part}=railDraft(p,prompt)
 const project={...p,parts:[part]}
 const command=(q:string)=>workshopCommands(q,project,part.id)
 for(const sentence of ['帮我把右侧的两条垂链均匀排开。','把这两个吊坠从18%到82%等距排开','把右边两个吊坠均匀排开，范围从18％到82％']){
  expect(railEditRequest(sentence)).toBe(true)
  expect(command(sentence)).toEqual(command('路径8同桥均排18%至82%'))
 }
 expect(command('把右侧的垂链从20%到80%均匀排开')).toEqual(command('路径8同桥均排20%至80%'))
 for(const q of ['不要把两个吊坠均匀排开','怎么把两个吊坠均匀排开','把两个吊坠均匀排开好吗','把三个吊坠均匀排开再删一个'])expect(railEditRequest(q)).toBe(false)
 expect(()=>command('把左侧两个吊坠均匀排开')).toThrow(/匹配/)
 expect(()=>command('把三个吊坠均匀排开')).toThrow(/匹配/)
 expect(()=>command('把两个吊坠从50%到51%均匀排开')).toThrow(/干涉/)
 const both=railDraft(p,prompt.replace('右侧','不对称，左右两侧')).part
 expect(()=>workshopCommands('把两个吊坠均匀排开',{...p,parts:[both]},both.id)).toThrow(/多组/)
 expect(()=>workshopCommands('把右边两个吊坠均匀排开',{...p,parts:[both]},both.id)).not.toThrow()
})
