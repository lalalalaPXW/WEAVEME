import {it,expect} from 'vitest'
import {Vector3} from 'three'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {projectSchema} from '../src/contracts'
import {railDraft,flexExample} from '../src/studio/railAgent'
import {gapSquared,linkRig,fitWire,wireContacts} from '../src/studio/linkMotion'
import {layout,issue,newRail} from '../src/studio/rails'
import {railRig} from '../src/studio/railMotion'
import {workshopCommands} from '../src/studio/workshopCommands'
import {packProject,unpackProject} from '../src/modules/project-delivery'

function fixture(){
 const p=fresh(),{part}=railDraft(p,flexExample)
 return {project:{...p,parts:[...p.parts,part]},part,rows:part.rails!}
}
it('computes closest points for crossed, parallel, skew and degenerate segments',()=>{
 const a=new Vector3(-2,0,0),b=new Vector3(2,0,0),c=new Vector3(0,-1,0),d=new Vector3(0,1,0)
 expect(gapSquared(a,b,c,d)).toBeCloseTo(0)
 c.z=d.z=.2
 expect(gapSquared(a,b,c,d)).toBeCloseTo(.04)
 expect(gapSquared(c,d,c.clone().add(a),d.clone().add(a))).toBeCloseTo(4)
 expect(gapSquared(a,b,d,d)).toBeCloseTo(1.04)
})
it('keeps the first link on its connector and every shared pivot coincident under a varying load',()=>{
 const {rows}=fixture()
 const rig=railRig(layout(rows,'耳坠'))
 const moved=rig.poses.filter(q=>q.flex)
 expect(moved).toHaveLength(1)
 const flex=moved[0].flex!
 expect(moved[0].item.side).toBe(1)
 expect(flex.links.length).toBe(10)
 expect(flex.initial).toBe(0)
 let delta=0,gap=0,max=0
 for(let t=0;t<125;t++){
  rig.step(1/60,Math.sin(t/13)*.3,Math.cos(t/18)*.7)
  const links=flex.links
  for(let i=1;i<links.length;i++){
   const current=links[i],prior=links[i-1],{x,y}=current.pivot
   max=Math.max(max,Math.abs(current.angle))
   delta=Math.max(delta,Math.abs(current.turn-links[0].turn))
   const c=Math.cos(current.turn)-Math.cos(prior.turn),s=Math.sin(current.turn)-Math.sin(prior.turn)
   gap=Math.max(gap,Math.hypot(c*x-s*y+current.dx-prior.dx,s*x+c*y+current.dy-prior.dy))
  }
 }
 expect(delta).toBeGreaterThan(.02)
 expect(max).toBeLessThanOrEqual(.00001+16*Math.PI/180)
 expect(gap).toBeLessThan(1e-9)
 expect(flex.links[0].turn).toBe(0)
 rig.step(0)
 expect(flex.links.every(l=>!l.turn&&!l.dx&&!l.dy&&!l.speed)).toBe(true)
})
it('validates terminal chains, atomically saves the bend and turns it off again',async()=>{
 const {project,part,rows}=fixture(),n=rows.length
 const engine=new DesignEngine(project)
 const run=(q:string)=>engine.execute({id:'j'+engine.getSnapshot().revision,projectId:project.id,baseRevision:engine.getSnapshot().revision,operations:workshopCommands(q,engine.getSnapshot(),part.id)},engine.getSnapshot().revision)
 expect(()=>run('路径2逐节摆动18度')).toThrow()
 expect(()=>run('路径'+n+'节间弯角36度')).toThrow()
 expect(issue([...rows,newRail('垂链',rows,n-1)])).toMatch(/下级/)
 expect(engine.getSnapshot().revision).toBe(0)
 run('路径'+n+'节间弯角20度')
 const after=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(after.parts.at(-1)!.rails!.at(-1)?.bendLimit).toBe(20)
 run('路径'+n+'固定连接')
 expect(engine.getSnapshot().parts.at(-1)!.rails!.at(-1)?.bendLimit).toBeUndefined()
 rows[n-1].closed=true
 expect(projectSchema.safeParse(project).success).toBe(false)
})
it('stops new wire intersections for interlocking links and reports initial interference separately',()=>{
 const {rows}=fixture()
 const last=rows.at(-1)!
 last.bendLimit=35
 last.radius=5.9
 last.aspect=.8
 const index=rows.length-1
 expect(wireContacts(rows,'耳坠',index)).toBeGreaterThan(0)
 const before=linkRig(layout(rows,'耳坠').at(-1)!)!
 before.step(.05,.6,1)
 expect(before.links.every(l=>l.turn===0)).toBe(true)
 const radius=fitWire(rows,'耳坠',index)
 expect(last.radius).toBe(5.9)
 expect(radius).toBeLessThan(5.9)
 last.radius=radius
 expect(wireContacts(rows,'耳坠',index)).toBe(0)
 last.radius=5
 const flex=linkRig(layout(rows,'耳坠').at(-1)!)!
 expect(flex.initial).toBe(0)
 for(let i=0;i<150;i++)flex.step(1/60,Math.sin(i*.18)*1.2,Math.cos(i*.2))
 expect(flex.blocked).toBeGreaterThan(0)
 expect(flex.links.every(l=>Number.isFinite(l.turn))).toBe(true)
})
