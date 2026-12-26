import {expect,it} from 'vitest'
import {fresh,pattern,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {garmentMesh,onForm} from '../src/modules/surface'
import {workshopCommands,metalChanges} from '../src/studio/workshopCommands'
import {resizeByCommand,sizeChanges} from '../src/studio/sizeCommands'
import {bandGeometry,bandVolume,defaultBand} from '../src/studio/RingBand'
import {sectionAt,bandScale,layoutRing} from '../src/contracts/ringSeats'
import {shankStyle} from '../src/studio/contour'
import {assemble} from '../src/studio/MaterialFactory'
import {fitEarPair} from '../src/studio/earFit'
import {packProject,unpackProject} from '../src/modules/project-delivery'

it('closes each sleeve cap against corresponding armhole stations and the body side seams',()=>{
 for(const cut of [0,1,3,4,5,6,7,10,11]){
  const p={...fresh(),template:pattern(cut)}
  const {points}=garmentMesh(p,true),half=points.length/2
  const xyz=(i:number)=>[points[i].x,points[i].y,points[i].z]
  for(const edge of [0,64]){
   for(let j=31;j<=45;j++){
    const a=xyz(j*65+edge),b=xyz(half+j*65+64-edge)
    expect(Math.hypot(...a.map((v,i)=>v-b[i]))).toBeLessThan(1e-8)
   }
   for(const offset of [0,half])for(let j=0;j<=26;j++){
    const i=offset+46*65+(edge?29*27:0)+j
    expect(xyz(i)).toEqual(xyz(offset+(5+j)*65+edge))
   }
  }
 }
})
it('keeps the same seam joins on a resized shirt, mannequin and flat view',()=>{
 const p=fresh(),t=p.template
 const first=resizeByCommand(t,['袖长缩短10%'])
 expect(sizeChanges(t,resizeByCommand(first,['腰宽收窄5%'])).join()).toContain('袖长 -10%')
 p.template=resizeByCommand(t,['袖长缩短10%','袖口宽收窄8%','腰宽加宽5%'])
 expect(sizeChanges(t,p.template).join()).toContain('袖口宽 -8%')
 expect(sizeChanges(t,p.template).join()).toContain('袖长 -10%')
 expect(p.template.regions[1].outline).toEqual(p.template.regions[5].outline)
 expect(p.template.regions[1].outline[4]).toEqual(p.template.regions[0].outline.at(-1))
 for(const {points} of [garmentMesh(p,true,true),onForm(p,'收腰'),onForm(p,'宽肩')]){
  for(let i=0;i<=26;i++){
   const a=points[(5+i)*65],b=points[46*65+i]
   expect([b.x,b.y,b.z]).toEqual([a.x,a.y,a.z])
  }
 }
 expect(()=>resizeByCommand(pattern(2),['袖长加长10%'])).toThrow()
 expect(()=>resizeByCommand(t,['袖长加长40%'])).toThrow()
})
it('preserves the bore and varies the outside radius, width, z and estimated mass',()=>{
 const b={...defaultBand,profile:'flat' as const,contour:shankStyle('扭带')}
 b.contour[0]={wall:170,breadth:140,shift:1.5}
 const geo=bandGeometry(b,true),pos=geo.attributes.position
 const stride=pos.count/161
 for(let i=0;i<=160;i++){
  const s=sectionAt(b,(80-i)*Math.PI/80)
  const r=Array.from({length:stride},(_,j)=>Math.hypot(pos.getX(i*stride+j),pos.getY(i*stride+j)))
  expect(Math.min(...r)).toBeCloseTo(b.diameter/2,5)
  expect(Math.max(...r)).toBeCloseTo(b.diameter/2+s.wall,5)
  expect(pos.getZ(i*stride)).toBeCloseTo(s.shift-s.width/2,5)
 }
 expect(bandVolume(b)).toBeGreaterThan(bandVolume({...b,contour:undefined}))
 geo.dispose()
})
it('uses one reversible revision for mixed shank, seat, drop and sleeve commands',async()=>{
 const p=fresh(),r=object('brooch','戒指','front0',5),e=object('brooch','耳坠','front0',6)
 p.parts.push(r,e)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('袖长缩短10%，@戒指 戒身扭带，戒身第1点偏移2毫米，主石公主方，@耳坠 耳坠流线，耳坠第2点前后8，耳线闭合',p,r.id)
 const batch={id:uid(),baseRevision:0,projectId:p.id,operations}
 const preview=engine.preview(batch)
 expect(engine.getSnapshot().revision).toBe(0)
 const ring=preview.parts.at(-2)!,drop=preview.parts.at(-1)!
 expect(drop.earPath?.nodes[1][2]).toBe(8)
 expect(metalChanges(e,drop).join()).toContain('闭合')
 const group=assemble(ring)
 for(const s of layoutRing(ring).seats){
  const holder=group.getObjectByName('band-seat-'+s.i)!
  expect(holder.position.z).toBeCloseTo(s.shift*bandScale(ring.band!))
  expect(holder.getObjectByName('seat-neck')).toBeDefined()
 }
 const pair=assemble(drop)
 fitEarPair(pair,true,.8)
 expect(pair.children.filter(c=>c.name==='ear-wire').map(c=>c.position.x)).toEqual([-.22,.22])
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect(saved.revision).toBe(1)
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)?.earPath).toBeUndefined()
 expect(()=>workshopCommands('戒身第13点带宽100%',p,r.id)).toThrow()
 expect(()=>workshopCommands('耳线闭合',p,r.id)).toThrow()
})
