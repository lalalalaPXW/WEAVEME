import {it,expect} from 'vitest'
import {fresh} from '../src/modules/garments'
import {projectSchema} from '../src/contracts'
import {hingeBlock} from '../src/contracts/hinge'
import {railExample,railDraft} from '../src/studio/railAgent'
import {railRig} from '../src/studio/railMotion'
import {linkReport,restoreLinks} from '../src/studio/railConnections'
import {earOptions,earPlacement} from '../src/studio/outfitEars'
import {workshopCommands} from '../src/studio/workshopCommands'
import {layout,issue} from '../src/studio/rails'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {DesignEngine} from '../src/modules/design-engine'
import {newLayer,body} from '../src/studio/drapeDraft'
import {drapeSolver,bindDetails} from '../src/modules/surface'

function setup(){
 const p=fresh(),{part}=railDraft(p,railExample+'，珍珠垂饰摆动35度')
 const rows=part.rails!
 return {project:{...p,parts:[...p.parts,part]},part,rows}
}
it('limits an articulated subtree and keeps the same metal contact during swing, stop and reset',()=>{
 const {rows}=setup()
 expect(rows[7].swingLimit).toBe(35)
 const rig=railRig(layout(rows,'耳坠'))
 const joint=rig.poses.find(s=>s.item.i===7)!,end=rig.poses.find(s=>s.item.i===8)!
 expect(joint.item.side).toBe(1)
 const {x,y}=joint.pivot
 for(let j=0;j<150;j++){
  rig.step(1/60,.48,Math.sin(j/9))
  const {dx,dy,turn}=joint
  expect(Math.abs(turn)).toBeLessThanOrEqual(35*Math.PI/180+1e-9)
  expect(Math.cos(turn)*x-Math.sin(turn)*y+dx).toBeCloseTo(x,7)
  expect(Math.sin(turn)*x+Math.cos(turn)*y+dy).toBeCloseTo(y,7)
  expect(end.turn).toBe(turn)
  expect(end.dx).toBeCloseTo(dx,7)
  expect(end.dy).toBeCloseTo(dy,7)
 }
 expect(Math.abs(joint.turn)).toBeGreaterThan(.03)
 expect(rig.poses.filter(s=>s.item.side===-1).every(s=>s.turn===0)).toBe(true)
 expect(rig.step(0).every(s=>s.turn===0&&s.dx===0&&s.dy===0)).toBe(true)
})
it('blocks detached roots, two anchors, a cross-boundary child and invalid saved limits',()=>{
 const {rows,project,part}=setup()
 expect(hingeBlock(rows,0)).toMatch(/上级/)
 expect(hingeBlock(rows,1)).toMatch(/跨接/)
 expect(hingeBlock(rows,3)).toMatch(/双端/)
 expect(hingeBlock(rows,7)).toBe('')
 expect(()=>workshopCommands('路径2摆动30度',project,part.id)).toThrow(/跨接/)
 expect(()=>workshopCommands('路径8摆动65度',project,part.id)).toThrow()
 rows[1].swingLimit=34
 expect(issue(rows)).toMatch(/跨接/)
 expect(projectSchema.safeParse(project).success).toBe(false)
})
it('repairs missing chain connectors, edits a pivot, and preserves the draft through a single atomic commit',async()=>{
 const {rows,project,part}=setup()
 delete rows[1].joinRadius;delete rows[6].joinRadius
 expect(linkReport(rows,'耳坠').missing).toEqual([1,6])
 expect(restoreLinks(rows)[1].joinRadius).toBe(.45)
 const ops=workshopCommands('检查并补齐连接杆，路径8摆动上限42度',project,part.id)
 const engine=new DesignEngine(project),batch={id:'j',baseRevision:0,projectId:project.id,operations:ops}
 engine.preview(batch);expect(engine.getSnapshot().revision).toBe(0)
 engine.execute(batch,0)
 const revived=(await unpackProject(await packProject(engine.getSnapshot()))).project
 const end=revived.parts.at(-1)!.rails!
 expect(end[7].swingLimit).toBe(42)
 expect(linkReport(end,'耳坠').missing).toEqual([])
 expect(restoreLinks(end)).toEqual(end)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(project.parts)
})
it('tracks each ear independently, gates the far side, and drops invalid poses',()=>{
 const {project,part}=setup()
 expect(earOptions(project.parts).map(p=>p.id)).toContain(part.id)
 const p=Array.from({length:33},()=>({x:.5,y:.24,z:0,visibility:.9}))
 p[7].x=.60;p[8].x=.40;p[11].x=.71;p[12].x=.29
 p[11].y=p[12].y=.46
 const settings={id:part.id,size:100,spread:100,drop:12}
 const pose=earPlacement(p,500,800,settings)!
 expect(pose.anchors.map(a=>a.x)).toEqual([200,300])
 expect(pose.anchors[0].y).toBeCloseTo(204)
 p[0].x=.593
 expect(earPlacement(p,500,800,settings)!.anchors.map(a=>a.side)).toEqual([-1])
 p[8].visibility=.01
 expect(earPlacement(p,500,800,settings)).toBeUndefined()
})
it.each(['front','back'] as const)('maintains layer order across a thin raised strip on %s',side=>{
 const net=drapeSolver(body([[.2,.2],[.8,.2],[.8,.8],[.2,.8]])).net
 const panel=newLayer('叠片',side,[[.3,.32,1],[.68,.32,1],[.68,.69,1],[.3,.69,1]],{seed:2,lift:.001})
 const strip=newLayer('褶带',side,[[.22,.47,1],[.8,.52,1]],{seed:5,lift:.055,size:.015})
 const sign=side==='front'?1:-1
 const layers=bindDetails([strip,panel],net)
 const solo=bindDetails([{...strip,visible:false},panel],net)[0]
 const top=layers[1]
 expect(top.binds.every((b,i)=>b.z*sign>=solo.binds[i].z*sign-1e-6)).toBe(true)
 expect(top.binds.some((b,i)=>sign*(b.z-solo.binds[i].z)>.012)).toBe(true)
 expect(top.binds[0].z).toBeCloseTo(solo.binds[0].z,6)
})


it('lets rolled cuffs fall along the outward normal while keeping each tassel rigid',()=>{
 const solver=drapeSolver(body([[.2,.2],[.8,.2],[.8,.8],[.2,.8]]))
 const fringe=newLayer('流苏','front',[[.33,.5,1],[.61,.5,1]],{seed:32,angle:0,size:.16,variation:0,density:8})
 const [{mesh,motion}]=bindDetails([fringe],solver.net)
 const out=new Float32Array(mesh.vertices.length*3)
 const normal=solver.position.map((_,i)=>i%3===1?-1:0)
 const p=solver.position.slice()
 for(let i=0;i<p.length;i+=3){p[i+2]=p[i+1];p[i+1]=0}
 motion(out,p,normal)
 const a=mesh.tufts![0].first*3,b=a+60,first=out.slice()
 const length=()=>Math.hypot(out[b]-out[a],out[b+1]-out[a+1],out[b+2]-out[a+2])
 const original=length()
 for(let i=0;i<130;i++)motion(out,p,normal,1/60)
 expect(out[b+1]-out[a+1]).toBeLessThan(-original*.9)
 expect(length()).toBeCloseTo(original,5)
 motion(out,p,normal)
 expect(out).toEqual(first)
})
