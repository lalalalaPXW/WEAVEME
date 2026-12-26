import {gemPlanes} from '../src/studio/GemOptics'
import {brilliant} from '../src/studio/Facets'
import {it,expect} from 'vitest'
import {chainOf,linkLayout,makeLinks} from '../src/studio/LinkPath'
import {fresh,object} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {MeshPhysicalMaterial} from 'three'

it('generates independent interleaved links along a custom spline',()=>{
 const chain=chainOf({label:'项链'})!
 const {links,charm}=linkLayout(chain,false)
 expect(links.length).toBe(chain.count)
 expect(charm?.x).toBeCloseTo(0)
 expect(charm?.y).toBeCloseTo(-29)
 expect(links[1].tilt-links[0].tilt).toBeCloseTo(Math.PI/2)
 const distances=links.slice(1).map(({x,y},i)=>Math.hypot(x-links[i].x,y-links[i].y))
 expect(Math.max(...distances)/Math.min(...distances)).toBeLessThan(1.05)
 const dual=makeLinks({...chain,style:'双环'},false,1,new MeshPhysicalMaterial())
 expect(dual.group.children).toHaveLength(2*chain.count)
})
it('commits link changes atomically, validates anchors and honours locks',()=>{
 const p=fresh()
 const part=object('brooch','手链','front0',5)
 p.parts.push(part)
 const e=new DesignEngine(p)
 const chain=chainOf(part)!
 const cmd={id:'wire',baseRevision:p.revision,projectId:p.id,operations:[{type:'edit' as const,target:part.id,patch:{chain}}]}
 e.preview(cmd)
 e.execute(cmd,p.revision)
 expect(e.getSnapshot().parts.at(-1)!.chain).toEqual(chain)
 e.undo()
 expect(e.getSnapshot().parts.at(-1)!.chain).toBeUndefined()
 const rev=e.getSnapshot().revision
 expect(()=>e.preview({...cmd,baseRevision:rev,operations:[{type:'lock',target:part.id,locked:true},...cmd.operations]})).toThrow(/锁定/)
 chain.points[0]=chain.points[1]
 expect(()=>e.preview({...cmd,baseRevision:rev})).toThrow(/节点/)
})

it('bounds all three cut profiles inside the optical hull even after nonuniform sizing',()=>{
 for(const shape of ['圆形','水滴','菱形'] as const){
  const geo=brilliant(.125,shape).scale(.8,1.2,.93).translate(-.12,.23,.09)
  const planes=gemPlanes(geo)
  const pos=geo.attributes.position
  expect(planes).toHaveLength(81)
  for(const {x,y,z,w} of planes){
   expect(Math.hypot(x,y,z)).toBeCloseTo(1)
   const dots=Array.from({length:pos.count},(_,i)=>x*pos.getX(i)+y*pos.getY(i)+z*pos.getZ(i))
   expect(Math.max(...dots)).toBeCloseTo(w)
  }
 }
})
