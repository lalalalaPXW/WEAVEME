import {relief,recolor} from '../src/studio/Fibre'
import {brilliant,petal} from '../src/studio/Facets'
import {expect,it} from 'vitest'
import {material,solid} from '../src/studio/MaterialFactory'
import {rectify} from '../src/studio/Textile'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {allowed} from '../src/studio/Delivery'
it('makes optical properties distinct and closed solids nonempty',()=>{
 expect(material('翡翠','#338844').attenuationDistance).toBeLessThan(1)
 expect(material('宝石','#338844').dispersion).toBeGreaterThan(0)
 expect(material('拉丝金','#338844').anisotropy).toBeGreaterThan(.8)
 for(const profile of ['直边','圆弧','融合','镶口','扫线'] as const){
  const geo=solid({id:'abc',profile,gloss:60,shadow:50,material:'金属',points:[[-25,-25],[25,-25],[25,25],[-25,25]],color:'#123456'})
  expect(geo.attributes.position.count).toBeGreaterThan(10)
  expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true)
 }
})
it('rectifies all four corners',()=>{
 const corners:[number,number][]=[[.1,.2],[.9,0],[.8,.85],[.25,1]]
 const f=rectify(corners)
 for(const [i,[x,y]] of [[0,0],[1,0],[1,1],[0,1]].entries())f(x,y).forEach((v,j)=>expect(v).toBeCloseTo(corners[i][j]))
})
it('blocks derived images with unconfirmed sources and applies fabric atomically',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const a={id:'source',source:'a',usage:'unknown' as const,sha256:'0'.repeat(64)}
 e.execute({id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'textile',assets:[a,{...a,id:'tile',usage:'commercial',parent:a.id}],textile:{assetId:'tile',repeat:5,strength:.4}}]})
 expect(allowed(e.getSnapshot(),'tile')).toBe(false)
 e.undo();expect(e.getSnapshot().assets).toHaveLength(0)
 e.redo();expect(e.getSnapshot().textile?.repeat).toBe(5)
})

it.each(['圆形','菱形','水滴'] as const)('closes every edge of the %s stone with opposite winding',cut=>{
 const geo=brilliant(1,cut),idx=geo.getIndex()!.array
 const count=new Map<string,number>()
 for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
  const a=idx[i+k],b=idx[i+(k+1)%3]
  count.set(a+','+b,(count.get(a+','+b)??0)+1)
 }
 for(const [edge,n] of count){
  expect(n).toBe(1)
  expect(count.get(edge.split(',').reverse().join(','))).toBe(1)
 }
})

it('uses smooth outward normals across the rolled petal rim',()=>{
 const geo=petal(1),normal=geo.attributes.normal
 expect(normal.getZ(24*48+12)).toBeGreaterThan(.75)
 expect(normal.getZ(24*48+36)).toBeLessThan(-.75)
 expect(normal.array.every(Number.isFinite)).toBe(true)
})

it('keeps flat cloth neutral and estimates periodic gradients for all color channels',()=>{
 const data=new Uint8ClampedArray(4*4*4).fill(128)
 const image={data,width:4,height:4} as ImageData
 const flat=relief(image,.7)
 expect(Array.from(flat.normal.slice(0,4))).toEqual([128,128,255,255])
 data[12]=255
 const changed=relief(image,.7)
 expect(changed.normal[0]).toBeGreaterThan(128)
 expect(changed.roughness[12]).toBeLessThan(flat.roughness[12])
 expect(changed.height[12]).toBeGreaterThan(128)
 expect(relief(image,0).normal[0]).toBe(128)
})

it('retains cloth light ordering and excludes skin and lower body',()=>{
 const data=new Uint8ClampedArray(400).fill(110),mask=new Uint8Array(100).fill(4)
 mask[22]=2;data.fill(160,132,135)
 recolor({width:10,height:10,data} as ImageData,mask,10,10,'#cc2244',.7)
 expect(data[88]).toBe(110);expect(data[320]).toBe(110)
 expect(data[132]).toBeGreaterThan(data[176]);expect(data[176]).toBeGreaterThan(data[177])
})

it('cuts a recessed inscription into a solid',()=>{
 const geom=solid({id:'test',material:'金属',color:'#cf9961',profile:'直边',points:[[-35,-20],[35,-20],[35,20],[-35,20]],inscription:'WE',gloss:80,shadow:40})
 expect(geom.attributes.color.array.some(x=>x<.5)).toBe(true)
 expect(geom.attributes.position.array.every(Number.isFinite)).toBe(true)
})
