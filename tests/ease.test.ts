import {projectQuestion} from '../src/studio/projectQuestions'
import {it,expect} from 'vitest'
import {backSeams,projectSchema} from '../src/contracts'
import {panelNet,garmentMesh} from '../src/modules/surface'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {editablePaper,withBack,changeJoint,easeJoin,seamMeasure,outlineOps} from '../src/studio/paperTopology'
import {paperReport} from '../src/studio/patternReport'

function setup(){
 const p=fresh(),t=editablePaper(p),pair=withBack(t,t,true)
 const link=backSeams(pair)![2]
 const free=changeJoint(pair,false,link.front,'release')
 const {front,back}=link
 const moved=easeJoin(free,front,back,false)
 const [i,j]=front
 const [x,y]=moved.sections![i][j]
 const adjusted=changeJoint(moved,false,front,{move:[x,y+.045]})
 return {p,adjusted,front,back}
}
it('sews different side lengths on a shared sampling grid, persists and exports the actual delta',async()=>{
 const {p,adjusted:t,front,back}=setup()
 const size=seamMeasure(t,front,back)
 expect(Math.abs(size.first-size.second)).toBeGreaterThan(.03)
 expect(paperReport(t).seamRows.some(r=>r[0].includes('正背差量')&&Math.abs(+r[7])>.03)).toBe(true)
 const engine=new DesignEngine(p)
 engine.execute({projectId:p.id,id:uid(),baseRevision:0,operations:outlineOps(p,t)})
 const next=engine.getSnapshot()
 const {project}=await unpackProject(await packProject(next))
 expect(project).toEqual(next)
 expect(projectQuestion(project,'zone0','当前有几对差量缝',[])).toContain('正背差量缝 1 对')
 const net=panelNet(project.template,true)
 const edge=net.edges[front[0]][front[1]]
 for(const i of edge)expect(net.seams.some(([a,b])=>a===i&&b>=net.front)).toBe(true)
 const mesh=garmentMesh(project,true,false)
 expect(mesh.points.every(v=>Number.isFinite(v.x+v.y+v.z))).toBe(true)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('pins unlike notches at prescribed fractions and exports the actual matched coordinates',()=>{
 const {adjusted,front,back}=setup()
 const prior=seamMeasure(adjusted,front,back)
 const split=changeJoint(adjusted,true,back,{notch:[.34,.62]})
 const [a,b]=backSeams(split)!.filter(l=>l.eased)
 const m=seamMeasure(split,a.front,a.back)
 expect(m.first/prior.first).toBeCloseTo(.34)
 expect(m.second/prior.second).toBeCloseTo(.62)
 const net=panelNet(split,true)
 const first=net.edges[b.front[0]][b.front[1]][0]
 expect(net.seams.some(([i,j])=>i===first&&j>=net.front)).toBe(true)
 const table=paperReport(split).alignment
 expect(table).toHaveLength(5)
 expect(table[2].slice(2)).toEqual(table[3].slice(2))
})
it('remaps slots after unrelated splits, splits both lengths proportionally, refuses stale or duplicate pair ids',()=>{
 const {p,adjusted:t,front}=setup()
 const divided=changeJoint(t,false,front,'insert')
 expect(backSeams(divided)!.filter(l=>l.eased)).toHaveLength(2)
 const start=changeJoint(divided,false,[0,0],'insert')
 const links=backSeams(start)!.filter(l=>l.eased)
 expect(links).toHaveLength(2)
 for(const l of links){
  const m=seamMeasure(start,l.front,l.back)
  expect(Math.abs(m.first-m.second)).toBeGreaterThan(.01)
 }
 const free=changeJoint(start,true,links[1].back,'release')
 expect(backSeams(free)!.filter(l=>l.eased)).toHaveLength(1)
 expect(projectSchema.safeParse({...p,template:free}).success).toBe(true)
 const slots=free.backPanels!.eased!
 slots.push(slots[0])
 expect(projectSchema.safeParse({...p,template:free}).success).toBe(false)
 slots[1]=[700,700,false]
 expect(projectSchema.safeParse({...p,template:free}).success).toBe(false)
})
