import {it,expect} from 'vitest'
import {Vector3,Mesh} from 'three'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {layoutRing,solitaire,ringTable,bandScale} from '../src/contracts/ringSeats'
import {cutStarts} from '../src/contracts/gemCut'
import {defaultBand} from '../src/studio/RingBand'
import {assemble} from '../src/studio/MaterialFactory'
import {workshopCommands} from '../src/studio/workshopCommands'
import {styleBook,designColors,styleCommand} from '../src/studio/savedStyles'
import {dyeGroups} from '../src/studio/dyeGroups'
import {airActions} from '../src/studio/airActions'
import {clothTransfer} from '../src/studio/clothTransfer'
import {registerMask,reuseCloth} from '../src/studio/matte'

it('preserves a custom cut through resizing, palette reuse and archive round trip',async()=>{
 const p=fresh(),a={...object('brooch','戒指','front0',5),band:defaultBand,ringSet:solitaire}
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const run=(s:string)=>{
  const snapshot=engine.getSnapshot()
  const operations=workshopCommands(s,snapshot,a.id)
  engine.execute({operations,id:uid(),projectId:p.id,baseRevision:snapshot.revision})
  return engine.getSnapshot().parts.at(-1)!
 }
 const custom=run('主石公主方，主石红宝石，六爪')
 expect(custom.ringSet?.custom).toEqual(cutStarts.公主方)
 expect(layoutRing(custom).seats[1].angle).toBeLessThan(layoutRing(a).seats[1].angle)
 const palette=designColors(custom,p)
 const b=run(styleCommand(custom,palette,1))
 expect(b.color).toEqual(palette[1])
 expect(b.jewel?.accent).toEqual(palette[2])
 expect(b.ringSet?.custom).toEqual(cutStarts.公主方)
 const resized=run('戒圈内径18毫米')
 expect(resized.ringSet?.custom).toEqual(cutStarts.公主方)
 expect(ringTable([resized])[0][2]).toContain('亭深 95%')
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project
 expect(saved.parts.at(-1)?.ringSet).toEqual(resized.ringSet)
 expect(run('主石水滴').ringSet?.custom).toBeUndefined()
 expect(styleBook.safeParse([{name:'注入',colors:['not a color']}]).success).toBe(false)
})
it('places the pavilion above the outer shank and moves the claws with a custom waist',()=>{
 const a={...object('brooch','戒指','front0',5),band:defaultBand,ringSet:{...solitaire,custom:{...cutStarts.马眼,pavilion:108}}}
 const group=assemble(a),holder=group.getObjectByName('band-seat-0')!
 group.updateMatrixWorld(true)
 const stone=holder.getObjectByName('faceted-stone') as Mesh
 const pos=stone.geometry.attributes.position
 const tip=new Vector3().fromBufferAttribute(pos,pos.count-1).applyMatrix4(stone.matrixWorld)
 expect(tip.y).toBeGreaterThan(layoutRing(a).R*bandScale(a.band))
 const x=holder.getObjectByName('JewelCraft-prong-1')!.position.x
 expect(holder.getObjectByName('JewelCraft-prong-2')!.position.y).toBeGreaterThan(x)
})
it('matches disconnected dye groups using source pixels without cascades or alpha loss',()=>{
 const src=Uint8ClampedArray.of(255,0,0,172,0,0,255,255,255,0,0,255,10,80,32,70,0,0,0,0)
 const output=src.slice()
 const groups=[{from:'#ff0000',to:'#0000ff',radius:40},{from:'#0000ff',to:'#00ff00',radius:40}]
 dyeGroups(src,output,groups)
 expect([...output]).toEqual([0,0,255,172,0,255,0,255,0,0,255,255,10,80,32,70,0,0,0,0])
 dyeGroups(src,output,[])
 expect(output).toEqual(src)
})
const raster=()=>({data:new Uint8ClampedArray(40000),width:100,height:100} as ImageData)
const pose=Array.from({length:25},(_,i)=>({x:i%2?.75:.25,y:i>22?.91:.28,visibility:1,z:0}))
it('only bridges a segmentation gap for an unchanged source and steady joints',()=>{
 const ref=raster(),current=raster()
 const frame={labels:new Uint8Array(10000),width:100,height:100,pose,time:50,reference:ref}
 expect(registerMask(frame,pose,710)).toBeUndefined()
 expect(registerMask(frame,pose,710,current)?.time).toBe(50)
 expect(registerMask(frame,pose,930,current)).toBeUndefined()
 const still=structuredClone(pose);still[11].z+=.23
 expect(registerMask(frame,still,710,current)?.labels).toBe(frame.labels)
 const next=structuredClone(pose);next[16].x+=.07
 expect(registerMask(frame,next,710,current)).toBeUndefined()
 current.data.fill(255,14000,18000)
 expect(registerMask(frame,pose,710,current)).toBeUndefined()
})
it('limits holding to a steady camera, unchanged settings and the original mask deadline',()=>{
 const video=raster(),next=raster()
 const frame={at:800,maskTime:200,key:'rose',video}
 expect(reuseCloth(frame,950,'rose',next)).toBe(true)
 expect(reuseCloth(frame,950,'blue',next)).toBe(false)
 expect(reuseCloth({...frame,maskTime:10},950,'rose',next)).toBe(false)
 expect(reuseCloth({...frame,maskTime:700},1080,'rose',next)).toBe(false)
 next.data.fill(255,8800,9900)
 expect(reuseCloth(frame,920,'rose',next)).toBe(false)
})
it('transfers pigments only to connected segmented clothing, preserving light and motif',()=>{
 const cam=raster(),paint=raster(),out=raster(),labels=new Uint8Array(10000)
 for(let y=20;y<80;y++)for(let x=15;x<85;x++){
  const i=y*100+x
  labels[i]=x===78?2:4
  cam.data.set([110,110,110,255],i*4)
  if(x>23&&x<76)paint.data.set([200,35,85,255],i*4)
 }
 cam.data.set([35,35,35,255],4*4519)
 paint.data.set([11,65,209,255],4*4550)
 const fit=clothTransfer()
 expect(fit({labels,width:100,height:100},paint,cam,pose,out,.8)).toBe(true)
 expect(out.data[4519*4]).toBeLessThan(out.data[4520*4])
 expect(out.data[4519*4+3]).toBe(255)
 expect(out.data[4550*4+2]).toBe(209)
 for(const i of [4578,4580,9020,1000])expect(out.data[i*4+3]).toBe(0)
})
it('preserves a recent explicit aim when pinching just outside a small object, without jumping',()=>{
 const act=airActions(),p=fresh()
 p.parts.push({...object('brooch','胸针','front0',5),anchorXY:[.5,.5],sizeXY:[.06,.06]})
 const go=(x:number,pinch:number,time:number)=>act([{x,y:.5,pinch,angle:0,gap:0,scissors:false,spread:false,pointing:pinch>.7}],time,p,'front')
 go(.5,.8,10)
 expect(go(.56,.18,120)).toMatchObject({kind:'edit',final:false,ops:[{patch:{anchorXY:[.5,.5]}}]})
 go(.58,.18,170);go(.60,.18,200)
 const done=go(.62,.82,230)
 if(done.kind!=='edit'||done.ops[0].type!=='edit')throw Error('no edit')
 expect(done.ops[0].patch.anchorXY?.[0]).toBeCloseTo(.54)
 go(.5,.8,300)
 expect(go(.56,.18,600).kind).toBe('pan')
})
