import {it,expect} from 'vitest'
import {Mesh} from 'three'
import {projectSchema} from '../src/contracts'
import {object,fresh,uid,accessories} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {assemble} from '../src/studio/MaterialFactory'
import {layout,pattern,newRail,removeRail,type Rail} from '../src/studio/rails'
import {chainOf} from '../src/studio/LinkPath'
import {fitEarPair} from '../src/studio/earFit'
import {metalChanges,workshopCommands} from '../src/studio/workshopCommands'

it('replaces all ten stock bodies, including gems and default chains, with just the user geometry',()=>{
 for(const label of accessories){
  const a={...object('brooch',label,'front0',5),rails:[newRail('素环')]}
  expect(chainOf(a)).toBeUndefined()
  const g=assemble(a)
  expect(g.children.map(o=>o.name)).toEqual(label.startsWith('耳')?['rail-0-圆线','rail-0-圆线']:['rail-0-圆线'])
 }
})
it('attaches branches by length on nonplanar curves and reversibly fits asymmetric ears',()=>{
 const rows=[newRail('素环')]
 rows.push({...newRail('垂链',rows,0),side:'左侧',at:.37})
 rows.push({...newRail('扁带',rows,1),side:'左侧',angle:67})
 rows[0].nodes[4][2]=10
 const [hoop,chain,tip,right]=layout(rows,'耳坠')
 expect(right.i).toBe(0)
 expect(chain.path.getPointAt(0).distanceTo(hoop.path.getPointAt(.37))).toBeLessThan(.001)
 expect(tip.path.getPointAt(0).distanceTo(chain.path.getPointAt(1))).toBeLessThan(.001)
 const {instances}=pattern(chain)
 expect(instances).toHaveLength(10)
 const g=assemble({...object('brooch','耳坠','front0',5),rails:rows})
 expect(g.children.filter(c=>c.name.endsWith('链条'))).toHaveLength(10)
 expect(g.children.filter(c=>c.userData.earAnchor>0)).toHaveLength(1)
 for(const o of g.children)expect((o as Mesh).geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
 fitEarPair(g,true,.3,2)
 const before=g.children.map(o=>o.position.clone())
 fitEarPair(g,true,.3,2)
 expect(g.children.map(o=>o.position)).toEqual(before)
 expect(removeRail(rows,1)[1].parent).toBe(-1)
})
it('rejects loops, overlapping nodes, dangling side links and incompatible stock geometry',()=>{
 const p=fresh(),a={...object('brooch','耳坠','front0',5),rails:[newRail('垂链')]}
 p.parts.push(a)
 expect(projectSchema.safeParse(p).success).toBe(true)
 const row=a.rails[0]
 for(const patch of [{parent:0},{parent:3},{nodes:[row.nodes[0],row.nodes[0]]},{closed:true,count:3},{scale:20}]){
  a.rails=[{...row,...patch}]
  expect(projectSchema.safeParse(p).success).toBe(false)
 }
 a.rails=[{...row,side:'左侧'},{...row,parent:0,side:'右侧'}]
 expect(projectSchema.safeParse(p).success).toBe(false)
 a.rails=[row];Object.assign(a,{chain:chainOf({label:'手链'})})
 expect(projectSchema.safeParse(p).success).toBe(false)
})
it('previews mixed path commands in one atomic revision and preserves the editable project',async()=>{
 const p=fresh(),a={...object('brooch','手镯','front0',5),rails:[newRail('开口弧')]}
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('路径1改成扁带，路径1加垂链，路径2节数18，路径2挂接76%，路径2旋转30度',p,a.id)
 const batch={projectId:p.id,id:uid(),baseRevision:0,operations}
 const preview=engine.preview(batch).parts.at(-1)!
 expect(preview.rails?.[1]).toMatchObject({at:.76,angle:30,count:18,parent:0})
 expect(metalChanges(a,preview).join()).toContain('链条 × 18')
 expect(engine.getSnapshot().revision).toBe(0)
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect(saved.revision).toBe(1)
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)?.rails).toEqual(a.rails)
 expect(()=>workshopCommands('路径1加素环，路径2挂接101%',p,a.id)).toThrow()
})
it('pins both ends of a split arm after editing the parent, and varies thickness by node',()=>{
 const parent={...newRail('素环'),tilt:18,pitch:-24,widths:[1.8,1,1,1,1,1,1,1,1,1,1,1]},arm={...newRail('曲线',[parent],0),at:.2,endAt:.64,widths:[.25,2,.45,1]}
 parent.nodes[6][2]=12
 const [base,branch]=layout([parent,arm],'戒指')
 expect(base.path.getPointAt(.2).distanceTo(branch.path.getPoint(0))).toBeLessThan(.001)
 expect(base.path.getPointAt(.64).distanceTo(branch.path.getPoint(1))).toBeLessThan(.001)
 const a={...object('brooch','戒指','front0',5),rails:[parent,arm]}
 const model=assemble(a)
 const normals=(model.getObjectByName('rail-0-圆线') as Mesh).geometry.getAttribute('normal')
 for(const i of [0,3,8,16])for(const axis of ['getX','getY','getZ'] as const)expect(normals[axis](i)).toBeCloseTo(normals[axis](normals.count-17+i),7)
 const geom=(model.getObjectByName('rail-1-圆线') as Mesh).geometry
 const pos=geom.getAttribute('position')
 const diameter=(i:number)=>Math.hypot(pos.getX(i)-pos.getX(i+8),pos.getY(i)-pos.getY(i+8),pos.getZ(i)-pos.getZ(i+8))
 expect(diameter(0)/diameter(pos.count-17)).toBeCloseTo(.25)
 expect(removeRail(a.rails,0)[0].endAt).toBeUndefined()
 const p=fresh();p.parts.push(a)
 expect(projectSchema.safeParse(p).success).toBe(true)
 arm.widths.pop()
 expect(projectSchema.safeParse(p).success).toBe(false)
})
it('allows a manually drawn open two-node path, closed chains and beads',()=>{
 const r:Rail={...newRail('曲线'),nodes:[[-42,0,0],[42,0,0]]}
 const group=assemble({...object('brooch','项链','front0',5),rails:[r,newRail('串珠'),{...newRail('素环'),mode:'链条'}]})
 expect(group.children.filter(c=>c.name.endsWith('串珠'))).toHaveLength(26)
 expect(group.children.filter(c=>c.name.endsWith('链条'))).toHaveLength(26)
})
