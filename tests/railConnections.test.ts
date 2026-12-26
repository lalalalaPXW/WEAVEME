import {it,expect} from 'vitest'
import {Vector3,type Mesh} from 'three'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {projectSchema} from '../src/contracts'
import {stoneId,layoutRing,sectionAt,solitaire,taperBand} from '../src/contracts/ringSeats'
import {defaultBand} from '../src/studio/RingBand'
import {layout,newRail,issue} from '../src/studio/rails'
import {railSweep} from '../src/studio/railSweep'
import {ringOpening} from '../src/studio/railEdit'
import {assemble} from '../src/studio/MaterialFactory'
import {mirrorBranch,reverseRail,liftBranches,connectors} from '../src/studio/railConnections'

it.each([true,false])('reverses weighted carrier, both anchors and loft by arc length, closed=%s',closed=>{
 const r=newRail(closed?'素环':'曲线')
 r.nurbs=r.nodes.map((_,i)=>1+i*.1)
 r.profile=Array(16).fill(.75);r.endProfile=Array(16).fill(1.2)
 r.loft=[{at:27,gain:1.4,aspect:.8,turn:28,rays:r.profile}]
 const rows=[r,{...newRail('曲线',[r],0),at:.21,endAt:.84}]
 const changed=reverseRail(rows,0)
 expect(changed[0].loft?.[0]).toMatchObject({at:73,turn:-28})
 expect(changed[0].profile).toEqual(closed?r.profile:r.endProfile)
 const a=layout(rows),b=layout(changed)
 for(const u of [0,.12,.37,.5,.8,1])expect(a[0].path.getPointAt(u).distanceTo(b[0].path.getPointAt(1-u))).toBeLessThan(.001)
 for(const u of [0,1])expect(a[1].path.getPointAt(u).distanceTo(b[1].path.getPointAt(u))).toBeLessThan(.001)
 const dual=reverseRail(rows,1)
 expect(dual[1].at).toBe(.84)
 expect(layout(dual)[1].path.getPointAt(0).distanceTo(a[1].path.getPointAt(1))).toBeLessThan(.001)
})
it('mirrors an independent stone-free chain branch with metal bridges and migrates its children in one revision',async()=>{
 const r=newRail('素环'),chain={...newRail('垂链',[r],0),at:.35,side:'左侧' as const}
 const rows=[r,chain,newRail('开口弧',[r,chain],1)]
 const next=mirrorBranch(rows,1,'正视')
 expect(next[4].parent).toBe(3)
 next[3].nodes[1][0]=14
 expect(rows[1].nodes[1][0]).toBe(0)
 expect(next[3].at).toBeCloseTo(.65)
 const items=layout(next,'耳坠')
 expect(items.flatMap(v=>connectors(items,v))).toHaveLength(4)
 const part={...object('brooch','耳坠','front0',5),rails:next,visible:false}
 const g=assemble(part)
 expect(g.children.filter(v=>v.name.startsWith('rail-join-'))).toHaveLength(4)
 expect(g.getObjectByName('faceted-stone')).toBeUndefined()
 const migrated=liftBranches(next,1)
 expect(migrated.map(r=>r.parent)).toEqual([-1,0,0,2])
 expect(issue(migrated)).toBe('')
 const p=fresh();p.parts.push(part)
 const engine=new DesignEngine(p),batch={projectId:p.id,id:uid(),baseRevision:0,operations:[{type:'edit' as const,target:part.id,patch:{rails:migrated}}]}
 engine.preview(batch)
 expect(engine.getSnapshot().revision).toBe(0)
 engine.execute(batch)
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(saved.parts.at(-1)?.rails).toEqual(migrated)
 expect(saved.revision).toBe(1)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)?.rails).toEqual(next)
 const bad=structuredClone(p);bad.parts.at(-1)!.rails![1].joinRadius=-1
 expect(projectSchema.safeParse(bad).success).toBe(false)
})
it('keeps a hollow wall, two annular caps and finite normals when opening and reclosing a hoop',()=>{
 const r=newRail('素环')
 r.section={outer:[[-1,-1],[1,-1],[1,1],[-1,1]],hole:[[-.45,-.45],[.45,-.45],[.45,.45],[-.45,.45]]}
 r.widths=r.nodes.map((_,i)=>i===3?1.45:1)
 for(const d of [36,108,0]){
  Object.assign(r,ringOpening(r)!.open(d))
  expect(ringOpening(r)?.degrees).toBe(d)
  const geo=railSweep(layout([r])[0]),n=geo.attributes.normal
  expect(geo.index!.count).toBe(144*8*6+(d?48:0))
  for(let i=0;i<n.count;i++)expect(new Vector3().fromBufferAttribute(n,i).length()).toBeCloseTo(1,4)
  geo.dispose()
 }
})
it('tapers a linked shank without losing numbered edits or lifting its foot off the local surface',()=>{
 const band=taperBand(taperBand(defaultBand,true,165),false,60)
 const a={...object('brooch','戒指','front0',5),band,ringSet:{...solitaire,stoneEdits:{'1R2':{omit:true},'1L1':{across:.25}}}}
 expect(sectionAt(band,0).width).toBeCloseTo(6.6)
 expect(sectionAt(band,Math.PI).width).toBeCloseTo(2.4)
 const model=assemble(a);model.updateMatrixWorld(true)
 const {seats,issue}=layoutRing(a)
 expect(issue).toBe('')
 expect(seats.map(stoneId)).not.toContain('1R2')
 for(const s of seats){
  const holder=model.getObjectByName('band-seat-'+s.i)!
  expect(holder.position.z).toBeCloseTo(s.shift*holder.position.length()/Math.hypot(s.center,s.shift))
  const foot=holder.getObjectByName('seat-neck') as Mesh
  const pos=foot.geometry.attributes.position
  const min=Math.min(...Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(foot.matrix).z))
  expect(min).toBeLessThan(-(s.center-s.base)*Math.hypot(holder.position.x,holder.position.y)/s.center)
 }
})
