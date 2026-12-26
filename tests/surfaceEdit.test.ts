import {it,expect} from 'vitest'
import type {Mesh,MeshPhysicalMaterial} from 'three'
import {readProject} from '../src/contracts'
import {fresh,object,uid,type Part} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {toSelvedge} from '../src/studio/selvedgePaper'
import {photoWeave} from '../src/studio/photoWeave'
import {layerMatrix,safeRadius,shapeLayer,toLocal} from '../src/studio/photoLayer'
import {libraryJewel,shadePixels,layerFinish} from '../src/studio/JewelryLibrary'
import {material} from '../src/studio/MaterialFactory'
import {presetFor} from '../src/studio/atelierFabrics'

function garment(){
 const p=fresh()
 p.template.traced=true;p.template.photoFit='upper'
 p.template.sections=[[[0,0],[.75,0],[.75,1],[0,1]],[[.5,0],[1,0],[1,1],[.5,1]]]
 const layer={image:'source',x:0,y:0,w:1,h:1}
 const original={id:'source',sha256:'0'.repeat(64),source:'photo.png',usage:'personal' as const}
 p.assets=[original,{...original,id:'front',photoLayers:[{...layer,weave:'silk-charmeuse',name:'衣身'},{...layer,weave:'raw-indigo-denim',name:'袖片'}]}]
 p.textile={assetId:'front',repeat:1,strength:.2}
 return p
}
const base={roughness:.75,sheen:.35,weave:100,twill:false}
it('keeps the top swatch on overlaps, mirrors once and restores global sheen on unassigned layers',()=>{
 const p=garment(),samples=()=>new Uint8Array(16).fill(209)
 const data=samples(),rear=samples()
 expect(photoWeave(p,false,4,1,data,base)).toBe(true)
 expect(photoWeave(p,true,4,1,rear,base)).toBe(true)
 expect(data[1]).toBe(Math.round(.28*255))
 expect(data[1]).toBeLessThan(data[9])
 expect(data[0]).toBeGreaterThan(data[8])
 expect(data[3]).toBe(255);expect(data[11]).toBe(0)
 for(let i=0;i<4;i++)expect(rear.slice(i*4,i*4+4)).toEqual(data.slice((3-i)*4,(4-i)*4))
 delete p.assets[1].photoLayers![1].weave
 const inherited=samples()
 photoWeave(p,false,4,1,inherited,base)
 expect(inherited[9]).toBe(Math.round(209*.75))
 p.template.sections!.pop()
 expect(photoWeave(p,false,4,1,inherited,base)).toBe(false)
})
it('sends each visual preset and label to SELVEDGE without source photos',()=>{
 const doc=toSelvedge(garment())
 expect(doc.fabrics[0].density).toBe(90)
 expect(doc.fabrics[1].roughness).toBe(presetFor('raw-indigo-denim')!.roughness)
 expect(doc.patterns[1].name).toBe('袖片')
 expect(JSON.stringify(doc)).not.toContain('photo.png')
})
it('shrinks only the current stroke before a nearby layer, including a mirrored cuff',()=>{
 const layer={x:0,y:0,w:1,h:1,mirror:true,cuff:{joint:300,end:680,length:125,swing:0}}
 const neighbours=new Uint8ClampedArray(960*960)
 neighbours.fill(255,450*960+510,450*960+550)
 expect(safeRadius(layer,[480,480],[480,450],.12,neighbours)).toBeCloseTo(27/960)
 expect(safeRadius(layer,[480,480],[512,450],.12,neighbours)).toBe(0)
 expect(safeRadius(layer,[480,480],[200,450],.12,neighbours)).toBe(.12)
})
it('preserves independent editable pulls under mirroring, rotation and cuff expansion',()=>{
 const l={x:16,y:20,w:1.3,h:.9,angle:31,mirror:true,cuff:{joint:300,end:680,length:125,swing:0}}
 const pivot:[number,number]=[480,480]
 const [a,b,c,d,e,f]=layerMatrix(l,pivot)
 const map=(x:number,y:number):[number,number]=>[a*x+c*y+e,b*x+d*y+f]
 const start=map(420,450),end=map(441,465)
 const shaping=shapeLayer(l,pivot,start,end,.13)
 const local=toLocal({...l,shaping},pivot,end)
 expect(local[0]).toBeCloseTo(420,1)
 expect(local[1]).toBeCloseTo(420,1)
 expect(toLocal(l,pivot,end)[0]).toBeCloseTo(441)
 expect(()=>shapeLayer({...l,shaping:Array(24).fill(shaping[0])},pivot,start,end,.13)).toThrow(/24/)
})
it('rejects invalid local pulls and unknown swatches on project import',()=>{
 const p=garment(),layer=p.assets[1].photoLayers![0]
 layer.shaping=[[.4,.3,.01,.01,.12]]
 readProject(p)
 layer.shaping=[[.4,.3,.2,.1,.04]]
 expect(()=>readProject(p)).toThrow()
 delete layer.shaping
 Object.assign(layer,{weave:'unknown'})
 expect(()=>readProject(p)).toThrow()
})
it('preserves original OBJ group colors, exports settings, and enforces undo and lock',async()=>{
 const p=fresh(),a:Part={...object('brooch','戒指','front0',4),catalogModel:{key:'ring3',colors:['#d2a870']}}
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const edit={id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'edit' as const,target:a.id,patch:{catalogModel:{...a.catalogModel!,finishes:['磨砂金属' as const,null,'珍珠' as const]}}}]}
 engine.execute(edit)
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 const item=project.parts.at(-1)!
 expect(layerFinish(item,2)).toBe('珍珠')
 const group=libraryJewel(item,material)
 const surface=(i:number)=>(group.children[i] as Mesh).material as MeshPhysicalMaterial
 expect(surface(0).roughness).toBeCloseTo(.49)
 expect(surface(0).color.getHexString()).toBe('d2a870')
 expect(surface(2).iridescence).toBeGreaterThan(.7)
 expect(surface(3).transmission).toBeGreaterThan(0)
 const original=shadePixels(a)
 expect(shadePixels(item).some((x,i)=>x!==original[i])).toBe(true)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.catalogModel).toEqual(a.catalogModel)
 a.locked=true
 expect(()=>new DesignEngine(p).execute(edit)).toThrow(/锁定/)
})
