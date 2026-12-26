import {expect,it} from 'vitest'
import {fresh,pattern,uid,object} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {cameraScale,garmentMesh,panelLayout} from '../src/modules/surface'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {projectSchema} from '../src/contracts'
import {paperReport} from '../src/studio/patternReport'
import {transformPanel,removeStation,seamAt,sewEdge,editablePaper,addPanel,removePanel,insertStation,relocate,divide,bendEdge,outlineOps} from '../src/studio/paperTopology'
import {layout,newRail,arrayBranch} from '../src/studio/rails'
import {localDesignAnswer,references} from '../src/studio/designAnswers'
import {workshopCommands} from '../src/studio/workshopCommands'
import {fabricMargin} from '../src/studio/atelierWeave'
import {railSweep,sweptOutline} from '../src/studio/railSweep'
import {assemble} from '../src/studio/MaterialFactory'
import type {Mesh,MeshPhysicalMaterial} from 'three'

it('keeps sleeve and wrap seam indexes valid after a free split, recut and linked curve edit',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 let t=editablePaper(p)
 t=insertStation(t,[0,5]).next
 t=insertStation(t,[0,8]).next
 t=divide(t,0,9,6,[[.4,.53],[.62,.67]])
 expect(t.bindings).toHaveLength(3)
 expect(t.panelRoles).toEqual(['body','sleeve','sleeve','body'])
 t=insertStation(t,t.bindings![1][0]).next
 expect(t.bindings).toHaveLength(4)
 t=bendEdge(t,t.bindings![1][0],[.51,.58])
 expect(t.bindings).toHaveLength(11)
 const [a,b]=t.bindings![3]
 t=relocate(t,a,[.535,.61])
 expect(t.sections![b[0]][(b[1]+1)%t.sections![b[0]].length]).toEqual([.535,.61])
 const batch={projectId:p.id,id:uid(),baseRevision:0,operations:outlineOps(p,t)}
 const preview=engine.preview(batch)
 expect(engine.getSnapshot().revision).toBe(0)
 expect(panelLayout(t).joins).toHaveLength(13)
 expect(paperReport(t).seamRows.length).toBeGreaterThan(13)
 const mesh=garmentMesh(preview)
 expect(mesh.points.every(v=>Number.isFinite(v.x+v.y+v.z))).toBe(true)
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect(saved.revision).toBe(1)
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('handles implicit mirrored sleeve seams, parallel contours, removing pieces and invalid moves',()=>{
 for(let i=0;i<12;i++){
  const p={...fresh(),template:pattern(i)}
  const t=editablePaper(p)
  if(t.sections!.length===3){
   const more=insertStation(t,[0,4],.3).next
   expect(more.stitches?.length).toBe(3)
   expect(projectSchema.parse({...p,template:more})).toBeDefined()
   const less=removePanel(more,1)
   expect(projectSchema.parse({...p,template:less})).toBeDefined()
  }
  const plus=addPanel(t,[[.03,.03],[.1,.04],[.03,.11]])
  expect(projectSchema.parse({...p,template:plus})).toBeDefined()
  expect(()=>relocate(t,[0,1],t.sections![0][0])).toThrow()
  expect(()=>divide(t,0,1,1,[])).toThrow()
 }
})
it('sweeps multiple profiles and joins closed turns without duplicated seam vertices',()=>{
 const row={...newRail('素环'),profile:Array(16).fill(.6),endProfile:Array(16).fill(1.5),turns:3}
 const item=layout([row],'戒指')[0],geo=railSweep(item),pos=geo.attributes.position
 expect(pos.count).toBe(144*16)
 expect(geo.attributes.normal.array.every(Number.isFinite)).toBe(true)
 const diameter=(i:number)=>Math.hypot(pos.getX(i)-pos.getX(i+8),pos.getY(i)-pos.getY(i+8),pos.getZ(i)-pos.getZ(i+8))
 expect(diameter(16*72)/diameter(0)).toBeCloseTo(2.5)
 const edges=new Map<string,number>()
 const ids=geo.index!.array
 for(let i=0;i<ids.length;i++){
  const j=i%3===2?i-2:i+1,key=[ids[i],ids[j]].sort().join()
  edges.set(key,(edges.get(key)??0)+1)
 }
 expect([...edges.values()].every(n=>n===2)).toBe(true)
})
it('uses custom link motifs and repeat colours in the real scene and rejects invalid imports',()=>{
 const row={...newRail('垂链'),motif:[.8,...Array(15).fill(1)],repeatColors:['#248457','#abcdef']}
 const p=fresh(),a={...object('brooch','手链','front0',5),rails:[row]}
 p.parts.push(a)
 const g=assemble(a),color=(i:number)=>((g.children[i] as Mesh).material as MeshPhysicalMaterial).color.getHexString()
 expect([0,1,2,3].map(color)).toEqual(['ceb48c','248457','abcdef','ceb48c'])
 expect(projectSchema.safeParse(p).success).toBe(true)
 row.motif.pop()
 expect(projectSchema.safeParse(p).success).toBe(false)
})

it('detaches and repairs the actual sleeve seam and a front-back edge',()=>{
 const p=fresh(),t=editablePaper(p)
 const [a,b]=t.stitches![0]
 expect(seamAt(t,a)).toEqual(b)
 const open=sewEdge(t,a)
 expect(seamAt(open,b)).toBeUndefined()
 const restored=sewEdge(open,a,b)
 expect(seamAt(restored,b)).toEqual(a)
 const edge=restored.wrapEdges![0]
 expect(seamAt(sewEdge(sewEdge(restored,edge),edge,'rear'),edge)).toBe('rear')
 expect(projectSchema.safeParse({...p,template:restored}).success).toBe(true)
 expect(()=>sewEdge(t,a,b)).toThrow()
})
it('transforms a panel around a pinned node and restores edge indexes after simplification',()=>{
 const p=fresh(),t=editablePaper(p),pivot=t.sections![0][0]
 const res=transformPanel(t,0,pivot,[98,95,0,0,0])
 expect(res.sections![0][0]).toEqual(pivot)
 expect(res.sections![0][5]).not.toEqual(t.sections![0][5])
 const {next,point}=insertStation(t,[0,5])
 const simple=removeStation(next,point)
 expect(simple.sections).toEqual(t.sections)
 expect(simple.wrapEdges).toEqual(t.wrapEdges)
 expect(simple.stitches).toEqual(t.stitches)
 expect(()=>removeStation(t,[0,0])).toThrow()
})
it('arrays attached branches by arc length while keeping child links independent',()=>{
 const a=newRail('素环'),b=newRail('垂链',[a],0),c=newRail('素环',[a,b],1)
 const rows=arrayBranch([a,b,c],1,4,1,true)
 expect(rows.map(v=>v.parent)).toEqual([-1,0,1,0,3,0,5,0,7])
 expect(rows.filter(v=>v.parent===0).map(v=>v.at)).toEqual([.5,.75,0,.25])
 rows[4].nodes[0][0]=40
 expect(c.nodes[0][0]).not.toBe(40)
 expect(()=>arrayBranch(rows,1,5,1,true)).toThrow()
})
it('uses project evidence, preserves topic and previews custom cross sections atomically',()=>{
 const p=fresh(),a={...object('brooch','手镯','front0',3),rails:[newRail('素环'),newRail('垂链')]}
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('路径1扭转3圈，路径1截面第2点135%，路径2循环色#234567#abcdef',p,a.id)
 const next=engine.preview({id:uid(),baseRevision:p.revision,projectId:p.id,operations})
 const rows=next.parts.at(-1)!.rails!
 expect(rows[0].profile?.[1]).toBe(1.35)
 expect(rows[1].repeatColors).toEqual(['#234567','#abcdef'])
 expect(sweptOutline(layout(rows)[0])).not.toMatch(/NaN|Infinity/)
 expect(a.rails[0].profile).toBeUndefined()
 expect(localDesignAnswer(next,a.id,'当前结构',[])).toContain('扭转 3 圈')
 expect(localDesignAnswer(next,a.id,'当前结构多少钱',[])).toBe('')
 expect(references('那怎么修改',['扭转','回复'])[0][0]).toContain('截面')
 expect(()=>workshopCommands('路径1扭转5圈',p,a.id)).toThrow()
})
it('keeps alpha and image bytes intact while padding fabric edges and handles sparse panels',()=>{
 const a=Uint8Array.of(1,2,3,128,0,0,0,0,8,8,8,0)
 expect([...fabricMargin(a,3,1)]).toEqual([1,2,3,128,1,2,3,0,8,8,8,0])
 expect(a[4]).toBe(0)
 const p=[{x:0,y:0,z:0},{x:0,y:1,z:0}]
 expect(cameraScale(p,p.map(v=>({...v,y:v.y*300})))).toBe(300)
})
