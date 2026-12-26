import {expect,it} from 'vitest'
import {Box3,Mesh,Vector3} from 'three'
import {gemCut,reshapeWaist,validWaist,startingCut} from '../src/contracts/gemCut'
import {stone,recut,stoneCenter} from '../src/studio/goldsmith'
import {brilliant} from '../src/studio/Facets'
import {catalogPlanes,gemPlanes} from '../src/studio/GemOptics'
import {object,fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {orderScope,csvText,mountRows,crownCaption} from '../src/studio/jewelOrder'
import {originForm,groupCounts,type GroupForm} from '../src/contracts/groupForm'
import {catalogKeys,catalogLayers,libraryJewel,shadePixels} from '../src/studio/JewelryLibrary'
import {material,assemble} from '../src/studio/MaterialFactory'
import {estimate} from '../src/studio/Costs'
import {assemblyStl} from '../src/studio/AssemblyStl'

it('fits the two original OBJ crowns without replacing vertices',()=>{
 for(const key of ['ring3','ring4'] as const){
  const root=libraryJewel({color:'#ccbb99',catalogModel:{key}},material)
  const geo=(root.children[3] as Mesh).geometry
  const planes=catalogPlanes(geo)
  expect(geo.attributes.position.count).toBe(930)
  expect(planes).toHaveLength(81)
  const v=new Vector3()
  let outside=-Infinity
  for(let i=0;i<geo.attributes.position.count;i++){
   v.fromBufferAttribute(geo.attributes.position,i)
   for(const p of planes)outside=Math.max(outside,v.x*p.x+v.y*p.y+v.z*p.z-p.w)
  }
  expect(outside).toBeCloseTo(0,7)
 }
})

it('moves each source model group about its own pivot, preserving unrelated groups and 2D fallback',()=>{
 for(const key of catalogKeys){
  const layers=catalogLayers(key)
  expect(layers.length).toEqual(groupCounts[key])
  const a={color:'#ccbb99',catalogModel:{key}}
  const before=libraryJewel(a,material)
  const forms=layers.map((_,i)=>i===0?{...originForm,hidden:true}:i===1?{...originForm,x:5,width:75,spin:25}:null)
  const b={...a,catalogModel:{key,forms}},after=libraryJewel(b,material)
  expect(after.children.length).toBe(layers.length-1)
  const anchor=(mesh:typeof before.children[number])=>new Box3().setFromObject(mesh).getCenter(new Vector3())
  expect(anchor(after.children[0]).x-anchor(before.children[1]).x).toBeCloseTo(.05,4)
  expect(anchor(after.children[1])).toEqual(anchor(before.children[2]))
  const original=shadePixels(a),edited=shadePixels(b)
  expect(edited.some(v=>v>0)).toBe(true)
  expect(edited.some((v,i)=>v!==original[i])).toBe(true)
 }
})
it('applies multiple group edits once and validates group count, removal and archive restore',async()=>{
 const p=fresh(),a=object('brooch','戒指','front0',5)
 a.catalogModel={key:'ring3'}
 p.parts.push(a)
 const e=new DesignEngine(p)
 const change=(forms:(GroupForm|null)[],id:string)=>e.execute({id,projectId:p.id,baseRevision:0,operations:[{target:a.id,type:'edit',patch:{catalogModel:{key:'ring3',forms}}}]})
 const hide={...originForm,hidden:true}
 expect(()=>change([hide],'short')).toThrow()
 expect(()=>change([hide,hide,hide,hide],'blank')).toThrow()
 expect(e.getSnapshot().revision).toEqual(0)
 change([null,null,hide,{...originForm,x:4,spin:-20}],'ok')
 const saved=e.getSnapshot()
 expect(saved.revision).toEqual(1)
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 e.undo();expect(e.getSnapshot().parts).toEqual(p.parts)
 e.redo();expect(e.getSnapshot().parts).toEqual(saved.parts)
})
const custom={radii:[121,100,75,98,119,100,93,100],table:44,crown:26,pavilion:72}
const m={cut:'水滴' as const,custom,spin:37,claws:6 as const,metal:'#ffe288'}
it('reprojects custom cuts in both original rings and omits a removed crown from the brief',()=>{
 for(const key of ['ring3','ring4'] as const){
  const a=object('brooch','戒指','front0',2)
  a.catalogModel={key,recut:{cut:'圆形',size:100,spin:17}}
  const pixels=shadePixels(a)
  a.catalogModel.recut!.custom=custom
  expect(shadePixels(a).some((v,i)=>v!==pixels[i])).toBe(true)
  expect(crownCaption(a)).toContain('冠高 26%')
  a.catalogModel.forms=[null,null,null,{...originForm,hidden:true}]
  expect(crownCaption(a)).toBe('')
  expect(libraryJewel(a,material).children).toHaveLength(3)
 }
})
const gem=stone(m,14,-10,8,'#cc0044',5)
it('keeps each draggable girdle convex, including paired edits at the stops',()=>{
 let r=startingCut.radii
 for(let i=0;i<64;i++){
  const index=(i*3)%8,paired=i%3===0
  const next=reshapeWaist(r,index,i%2?300:-3,paired)
  expect(validWaist(next)).toBe(true)
  if(paired&&r!==next)expect(next[index]).toBe(next[(index+4)%8])
  r=next
 }
 expect(gemCut.safeParse({...custom,radii:[45,135,45,135,45,135,45,135]}).success).toBe(false)
 expect(gemCut.parse(custom)).toEqual(custom)
})
it('keeps an asymmetric cut centred through changes in radius, spin and shape',()=>{
 const next=recut(gem,{...m,spin:-38},13)
 const [x,y]=stoneCenter(next)
 expect(x).toBeCloseTo(14);expect(y).toBeCloseTo(-10)
 const reset=recut(next,{...m,custom:undefined},10)
 expect(stoneCenter(reset)[0]).toBeCloseTo(14)
 expect(stoneCenter(reset)[1]).toBeCloseTo(-10)
})
it('builds new table, crown, pavilion and finite optical planes without changing the seat',()=>{
 const g=brilliant(1,'水滴',custom),p=g.attributes.position
 expect(p.getX(0)).toBeCloseTo(1.21*.44)
 expect(p.getZ(0)).toBeCloseTo(.26)
 expect(p.getZ(80)).toBeCloseTo(-.72)
 const planes=gemPlanes(g)
 expect(planes).toHaveLength(81)
 expect(planes.every(v=>v.toArray().every(Number.isFinite)&&Math.hypot(v.x,v.y,v.z)>.98)).toBe(true)
 const a={...object('brooch','自制首饰','front0',7),pieces:[gem]}
 const root=assemble(a),base=root.getObjectByName(gem.id)!
 expect(base.children.filter(n=>n.name.startsWith('JewelCraft-prong-'))).toHaveLength(6)
 expect(base.children[0]).toBeInstanceOf(Mesh)
 expect(new Box3().setFromObject(root).getSize(new Vector3()).length()).toBeGreaterThan(.1)
 expect(assemblyStl(a,18).size[0]).toBeCloseTo(18)
 g.dispose()
})
it('stores custom faceting through project delivery and rejects malformed edits atomically',async()=>{
 const p=fresh(),a=object('brooch','自制首饰','front0',5)
 a.visible=false;p.parts.push(a)
 const e=new DesignEngine(p)
 const batch={id:'cut',baseRevision:0,projectId:p.id,operations:[{type:'edit' as const,target:a.id,patch:{pieces:[gem]}}]}
 e.execute(batch)
 const saved=e.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 e.undo();expect(e.getSnapshot().parts).toEqual(p.parts)
 e.redo();expect(e.getSnapshot().parts).toEqual(saved.parts)
 const bad=structuredClone(batch)
 bad.operations[0].patch.pieces[0].mount!.custom!.crown=1000
 expect(()=>e.execute({...bad,id:'invalid',baseRevision:3})).toThrow()
 expect(e.getSnapshot().revision).toBe(3)
})
it('isolates the order and does not expose the garment supplier or a whole-set quote',()=>{
 const p=fresh(),a=object('brooch','自制首饰','front0',5),b=object('brooch','手链','front0',6)
 p.costs={count:30,shirt:12,pin:800,printing:0,setup:900,quoteSource:'private',process:'待确认',fabric:'待确认'}
 a.visible=false;a.pieces=[gem];p.parts.push(a,b)
 expect(orderScope(p).parts).toEqual([b])
 const {parts,pricing}=orderScope(p,a.id)
 expect(parts).toEqual([a])
 expect(p.parts.at(-2)?.visible).toBe(false)
 const quote=estimate(pricing).items.find(i=>i.key==='pin')!
 expect(quote.price).toBeNull()
 expect(quote.source).toBeUndefined()
 expect(quote.qty).toBe(1)
 expect(estimate(p).items.find(i=>i.key==='pin')!.price).toBe(800)
 expect(mountRows(parts)[0]).toContain('44%')
 expect(mountRows(parts)[0]).toContain('6 爪')
 expect(orderScope(p,'missing').parts).toEqual([])
 expect(csvText([['=FORMULA','+abc','-13.5','a,b']])).toContain("\"'=FORMULA\",\"'+abc\",\"-13.5\",\"a,b\"")
 expect(crownCaption({...b,catalogModel:{key:'ring4',recut:{size:95,spin:24,cut:'菱形'}}})).toContain('95%')
})
