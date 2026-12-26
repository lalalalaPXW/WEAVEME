import {it,expect} from 'vitest'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {projectSchema} from '../src/contracts'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {newRail,layout,issue} from '../src/studio/rails'
import {bridgeRail,linkReport} from '../src/studio/railConnections'
import {splitLook,lookExample,railExample,railDraft,parseRails,railRequest} from '../src/studio/railAgent'
import {frameDelay} from '../src/studio/clipTools'
import {planGarment} from '../src/studio/garmentAgent'
import {construct} from '../src/studio/garmentWork'
import {workshopCommands} from '../src/studio/workshopCommands'

it('plans a connected asymmetric earring, retargets both anchors and commits one revision',async()=>{
 const p=fresh(),engine=new DesignEngine(p),{part}=railDraft(p,railExample)
 const rows=part.rails!
 expect(rows.filter(r=>r.mode==='串珠').map(x=>x.side)).toEqual(['右侧'])
 expect(rows[3].braid?.style).toBe('平编')
 expect(linkReport(rows,'耳坠')).toMatchObject({roots:1,missing:[],rods:8})
 const add={type:'add' as const,part}
 const cmd={id:'j',projectId:p.id,baseRevision:p.revision,operations:[add]}
 const candidate=engine.preview(cmd)
 const edits=workshopCommands('路径4挂到路径2的80%，路径4末端挂到路径3的90%，路径4连接杆半径0.6',candidate,part.id)
 expect(engine.getSnapshot().revision).toBe(0)
 engine.execute({...cmd,operations:[add,...edits]},0)
 const saved=engine.getSnapshot()
 expect(saved.revision).toBe(1)
 const {project}=await unpackProject(await packProject(saved))
 expect(project.parts.at(-1)?.rails?.[3]).toMatchObject({parent:1,endParent:2,at:.8,endAt:.9,joinRadius:.6})
 expect(()=>workshopCommands('路径4末端挂到路径5的80%',candidate,part.id)).toThrow()
})
it('limits agent output to enumerated rail geometry and respects explicit omissions',()=>{
 expect(railRequest(railExample)).toBe(true)
 expect(railRequest('怎么设计一对双链耳饰？')).toBe(false)
 const raw={name:'compose_rails',arguments:{frame:'花瓣',strand:'链条',bridge:'扁带',finish:'金色',shape:'波浪',drop:'珍珠',balance:'左长'}}
 const args=parseRails('<tool_call>'+JSON.stringify(raw)+'</tool_call>')
 expect(()=>parseRails(JSON.stringify({...raw,code:'noop'}))).toThrow()
 const p=fresh()
 for(const label of ['胸针','耳坠','项链']){
  const {part}=railDraft(p,'设计自由结构'+label+'不要流苏，银色菱形',args)
  expect(part.rails?.some(r=>r.mode==='串珠')).toBe(false)
  expect(part.color).toBe('#cad3de')
  projectSchema.parse({...p,parts:[...p.parts,part]})
 }
 expect(()=>railDraft(p,'耳坠 100 节')).toThrow()
})
it('creates a bridge with a real second anchor, reports disconnected chain endpoints and rejects impossible joins',()=>{
 const ring=newRail('素环'),chain={...newRail('垂链',[ring],0),joinRadius:undefined}
 const pair=[ring,chain]
 const link=bridgeRail(pair,0,.25,1,.8,9,'扁带')
 const rows=[...pair,link]
 expect(issue(rows)).toBe('')
 expect(linkReport(rows,'耳坠').missing).toEqual([1])
 for(const side of [-1,1]){
  const [a,b,c]=layout(rows,'耳坠').filter(x=>x.side===side)
  expect(c.path.getPoint(0).distanceTo(a.path.getPointAt(.25))).toBeLessThan(.00001)
  expect(c.path.getPoint(1).distanceTo(b.path.getPointAt(.8))).toBeLessThan(.00001)
 }
 expect(()=>bridgeRail(pair,0,.4,0,.4,8,'链条')).toThrow()
 expect(()=>bridgeRail([{...ring,side:'左侧'},{...ring,side:'右侧'}],0,.5,1,.2,8,'圆线')).toThrow()
})

it('splits an outfit without leaking accessory colors or sides into the garment, then restores both in one undo',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const {garment,jewel}=splitLook(lookExample)!
 const plan=planGarment(garment)
 expect(plan).toMatchObject({base:'#154742',direction:'偏左',lapel:'绒领',fabric:'粗花呢'})
 const {part}=railDraft(p,jewel)
 expect(part.color).toBe('#cad3de')
 const operations=[...construct(p,plan,[]).ops,{type:'add' as const,part}]
 const b={id:'look',projectId:p.id,baseRevision:0,operations}
 const after=engine.preview(b)
 expect(after.drapes!.length).toBeGreaterThan(2)
 expect(engine.getSnapshot()).toEqual(p)
 const edits=workshopCommands('路径4连接杆半径0.65',after,part.id)
 engine.execute({...b,operations:[...operations,...edits]},0)
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(project.parts.at(-1)?.rails?.[3].joinRadius).toBe(.65)
 expect(project.parts[0].color).toBe('#154742')
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(p.parts)
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('requires an explicit accessory request, handles the left side and does not reinterpret questions',()=>{
 expect(splitLook(railExample)).toBeUndefined()
 expect(splitLook(lookExample+'可以吗？')).toBeUndefined()
 expect(splitLook(lookExample.replace('再配','不要配'))).toBeUndefined()
 expect(splitLook('做一件长衣搭配一条腰带')).toBeUndefined()
 const q=splitLook('做一条礼裙并搭配一对双链耳环，左侧珍珠')!
 const {part,changes}=railDraft(fresh(),q.jewel)
 expect(changes[0]).toContain('左长')
 expect(part.rails?.filter(r=>r.mode==='串珠').map(r=>r.side)).toEqual(['左侧'])
})
it('preserves frame intervals, repeats the last duration and bounds invalid timecodes',()=>{
 const frames=[0,.08,.23].map(time=>({time}))
 expect(frames.map((_,i)=>frameDelay(frames,i))).toEqual([80,150,150])
 expect(frameDelay([{time:0}],0)).toBe(125)
 expect(frameDelay([{time:NaN}],0)).toBe(125)
 expect(frameDelay([{time:2},{time:0}],0)).toBe(40)
 expect(frameDelay([{time:0},{time:20}],0)).toBe(1000)
})
