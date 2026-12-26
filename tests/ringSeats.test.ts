import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {unpackProject,packProject} from '../src/modules/project-delivery'
import {layoutRing,ringTable,ringZoom,bandScale,solitaire} from '../src/contracts/ringSeats'
import {assemble} from '../src/studio/MaterialFactory'
import {assemblyStl} from '../src/studio/AssemblyStl'
import {defaultBand} from '../src/studio/RingBand'
import {metalChanges,workshopCommands} from '../src/studio/workshopCommands'
import {prongOffset,defaultProng} from '../vendor/jewelcraft/jewelry'
import {profiles,outline} from '../vendor/lilivy/ring'

it.each(profiles)('aligns every seat normal, girdle and paired stone on %s',profile=>{
 const a={...object('brooch','戒指','front0',5),band:{...defaultBand,profile},ringSet:solitaire,prongs:6 as const}
 const group=assemble(a)
 const {seats,R,issue}=layoutRing(a)
 expect(issue).toBe('')
 expect(seats).toHaveLength(9)
 expect(R).toBeCloseTo(Math.max(...outline(a.band).flat().map(t=>t[0])))
 for(const s of seats){
  expect(s.outer).toBeCloseTo(prongOffset(s.r,s.r,defaultProng)+s.r*defaultProng.diameter/200*(1+defaultProng.taper/100))
  const holder=group.getObjectByName('band-seat-'+s.i)!
  const ray=new Vector3(0,0,1).applyQuaternion(holder.quaternion)
  expect(ray.dot(holder.position.clone().normalize())).toBeCloseTo(1)
  expect(holder.position.length()/bandScale(a.band)).toBeCloseTo(s.center)
  expect(holder.children.filter(c=>c.name.includes('JewelCraft-prong-'))).toHaveLength(s.i===0?6:4)
  expect(holder.position.x).toBeCloseTo(-group.getObjectByName('band-seat-'+(-s.i))!.position.x)
 }
 const larger=layoutRing({...a,band:{...a.band,diameter:20}})
 expect(larger.seats[2].angle).toBeLessThan(seats[2].angle)
 expect(larger.seats[0].r).toBe(seats[0].r)
 expect(ringZoom(a)).toBeLessThan(1)
})
it('groups guest edits, exports design millimetres and preserves the original on rejection',async()=>{
 const p=fresh(),a=object('brooch','戒指','front0',5)
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('戒圈内径18毫米，主石直径5毫米，每侧配石3颗',p,a.id)
 expect(operations.length).toBe(1)
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations}
 const next=engine.preview(batch).parts.at(-1)!
 expect(metalChanges(a,next).join()).toContain('每侧 3 颗')
 expect(ringTable([next])).toHaveLength(7)
 expect(assemblyStl(next).size[0]).toBeCloseTo(21.2,1)
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 expect(()=>engine.execute({id:uid(),projectId:p.id,baseRevision:1,operations:[{type:'edit',target:a.id,patch:{band:{...defaultBand,width:1}}}]})).toThrow()
 expect(engine.getSnapshot().revision).toBe(1)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)?.ringSet).toBeUndefined()
})
it('rejects an oversized layout, invalid units and unsupported targets',()=>{
 const p=fresh(),a=object('brooch','戒指','front0',5)
 p.parts.push(a)
 for(const cmd of ['每侧配石11颗','主石直径4颗','每侧配石2.5颗','主石直径3毫米，戒圈内径11毫米']){
  expect(()=>workshopCommands(cmd,p,a.id)).toThrow()
 }
 expect(()=>workshopCommands('每侧配石4颗',p,p.parts[0].id)).toThrow()
 expect(layoutRing({band:{...defaultBand,diameter:12},ringSet:{...solitaire,side:3.4,pairs:10}}).issue).toContain('相遇')
})
