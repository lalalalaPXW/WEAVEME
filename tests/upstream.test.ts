import {it,expect} from 'vitest'
import * as T from 'three'
import {createProject} from '../vendor/selvedge/project.js'
import {fromSelvedge,toSelvedge} from '../src/studio/selvedgePaper'
import {fresh,object,pattern,uid} from '../src/modules/garments'
import {readProject,type Project} from '../src/contracts'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {clothLibrary} from '../src/studio/atelierFabrics'
import {drapeSolver} from '../src/modules/surface'
import {catalogKeys,libraryJewel,frontEarring} from '../src/studio/JewelryLibrary'
import {material} from '../src/studio/MaterialFactory'
import {layerMatrix,resizeLayer,shiftStitch} from '../src/studio/photoLayer'
import {clothAnchor} from '../src/studio/clothAnchor'
import {fingerFit} from '../src/studio/fingerFit'
import {track,orbitGesture} from '../src/studio/gestures'

for(const kind of ['dress','skirt','drape'] as const)it('reads native SELVEDGE '+kind+' with curves and seam correspondence',()=>{
 const doc=createProject(kind),template=fromSelvedge(doc)
 expect(template.sections).toHaveLength(doc.patterns.length)
 expect(template.stitches!.length).toBeGreaterThanOrEqual(doc.seams.length)
 expect(template.referenceMm).toBeNull()
 readProject({...fresh(),template})
})
it('sends only paper and swatches from all built-in cuts and pairs both sides',()=>{
 for(let i=0;i<12;i++){
  const p=fresh();p.template=pattern(i)
  const doc=toSelvedge(p)
  expect(JSON.stringify(doc)).not.toContain(p.id)
  const template=fromSelvedge(doc)
  expect(template.stitches).toHaveLength(doc.seams.length)
  readProject({...p,template})
 }
})
it('retains the editable native draft within a single undoable archived template',async()=>{
 const p=fresh(),engine=new DesignEngine(p),doc=createProject('skirt')
 doc.patterns[0].allowance=2.75
 doc.patterns[0].nodes[0].c!.y=-2.25
 doc.patterns[0].pins[0]={uv:{x:2,y:4},target:[0,1.2,.3]}
 doc.fabrics[0].density=220
 const template=fromSelvedge(doc)
 engine.execute({id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'template',template}]})
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(JSON.parse(project.template.assembly!.selvedge!)).toEqual(doc)
 expect(project.revision).toBe(1)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
 expect(engine.canUndo).toBe(false)
})
it('blocks altered native drafts and unsupported parameters before restore',()=>{
 const doc=createProject(),template=fromSelvedge(doc)
 for(const source of ['{',JSON.stringify({...doc,assets:[]}),JSON.stringify({...doc,name:'<img>'}),JSON.stringify({...doc,seams:[{...doc.seams[0],enabled:false,a:{pattern:'front',edge:95}}]})]){
  template.assembly!.selvedge=source
  expect(()=>readProject({...fresh(),template})).toThrow()
 }
 doc.fabrics[0].warp=42
 expect(()=>fromSelvedge(doc)).toThrow()
})
it('uses only known Atelier fabrics, changes XPBD response and honors locks',()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const ops=(atelier:NonNullable<Project['costs']>['atelier'])=>({id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'costs' as const,costs:{atelier,count:1,fabric:'待确认' as const,process:'待确认' as const,printing:0,pin:0,setup:0,shirt:0}}]})
 for(const f of clothLibrary)expect(engine.preview(ops(f.id as 'silk-charmeuse')).costs?.atelier).toBe(f.id)
 expect(engine.canUndo).toBe(false)
 p.parts[0].locked=true
 expect(()=>new DesignEngine(p).preview(ops('raw-indigo-denim'))).toThrow(/锁定/)
 const samples=[0,3].map(i=>{
  const sim=drapeSolver(p.template,false,clothLibrary[i])
  sim.advance(.05,'中厚',.3,true)
  return sim.position
 })
 expect(samples[0].every(Number.isFinite)).toBe(true)
 expect(samples[0].some((x,j)=>Math.abs(x-samples[1][j])>.0001)).toBe(true)
})
it('reads all OBJ layers and persists catalog choices and colors in one undo step',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const parts=catalogKeys.map((key,i)=>{
  const part={...object('brooch',key==='earing'?'耳坠':key==='pendalt'?'吊坠':'戒指','front0',i+4),catalogModel:{key,colors:['#015abc']}}
  const group=libraryJewel(part,material)
  expect(group.children.length).toBeGreaterThanOrEqual(3)
  if(key==='earing')frontEarring(group)
  for(const mesh of group.children as T.Mesh[]){
   const pos=mesh.geometry.attributes.position
   expect(pos.array.every(Number.isFinite)).toBe(true)
   const idx=mesh.geometry.index!
   expect(idx.count).toBeGreaterThan(1000)
   expect(idx.array.every(n=>n<pos.count&&(key!=='earing'||pos.getX(n)<.19))).toBe(true)
  }
  return part
 })
 engine.execute({id:uid(),baseRevision:0,projectId:p.id,operations:parts.map(part=>({type:'add',part}))})
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(project.parts.slice(4)).toEqual(parts)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(p.parts)
})
it('drags only one local stitch through a mirrored, extended sleeve',()=>{
 const path={points:[[5,10],[10,14]] as [number,number][],weight:2,color:'#eeeeee'}
 const layer={x:0,y:0,w:2,h:1,mirror:true,cuff:{joint:20,end:100,length:125,swing:0},stitches:[path,path]}
 const shifted=shiftStitch(layer,[0,0],1,[40,20],[50,45])!
 expect(shifted[0]).toBe(path)
 expect(shifted[1].points).toEqual([[0,30],[5,34]])
 expect(path.points[0]).toEqual([5,10])
})
it('rotates and mirrors around visible bounds without moving the pivot',()=>{
 const l=resizeLayer({x:7,y:-24,w:1,h:1,angle:90,mirror:true},[80,320],1.7,.4)
 const [a,b,c,d,e,f]=layerMatrix(l,[80,320])
 expect(80*a+320*c+e).toBeCloseTo(87)
 expect(80*b+320*d+f).toBeCloseTo(296)
 expect(a*d-b*c).toBeLessThan(0)
})
it('pins a rigid jewel at an interpolated UV point and follows its surface normal',()=>{
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,-1,0],3))
 geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1],2));geo.setIndex([0,2,1])
 const mount=clothAnchor(geo,[.3,.25])!,node=new T.Group()
 expect(mount(node,0,.01)).toBe(true)
 expect(node.position.toArray()).toEqual([.3,-.25,.01])
 geo.attributes.position.setZ(1,1);mount(node,0,0)
 expect(node.position.z).toBeCloseTo(.3)
 expect(node.getWorldDirection(new T.Vector3()).x).toBeCloseTo(-Math.SQRT1_2)
 expect(clothAnchor(geo,[.9,.9])).toBeUndefined()
})
it('matches the index segment to a visible wrist and rejects missing or remote hands',()=>{
 const wrist={x:.45,y:.5,z:-.2,visibility:.8}
 const hand=Array.from({length:21},()=>({...wrist,z:0}))
 hand[5].y=.46;hand[6].y=.41;hand[17].x=.51
 const fit=fingerFit([hand],wrist,800,600,230)!
 expect(fit.center.z).toBeCloseTo(160);expect(fit.normal.z).toBeCloseTo(1)
 expect(fingerFit([hand],{...wrist,x:.1},800,600,230)).toBeUndefined()
 expect(fingerFit([],{...wrist,visibility:0},800,600,230)).toBeUndefined()
})
it('requires a new pinch after loss and cancels orbit momentum on loss',()=>{
 const h={x:.2,y:.5,pinch:.15,gap:.6,spread:false,angle:0,scissors:false}
 const t=track()
 t(h,50,'移动');t(h,80,'移动');t(undefined,90,'移动')
 for(const time of [100,130,170])expect(t(h,time,'移动').type).toBe('指向')
 expect(t({...h,pinch:.8},200,'移动').type).toBe('指向')
 expect(t(h,240,'移动').type).toBe('预演')
 const orbit=orbitGesture(),view={yaw:0,zoom:1,pitch:0}
 orbit([h],view,50);orbit([{...h,x:.4}],view,80)
 const yaw=view.yaw;orbit([],view,100);expect(view.yaw).toBe(yaw)
})
