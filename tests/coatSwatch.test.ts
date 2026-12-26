import {printPlacement} from '../src/studio/printPlacement'
import {expect,it} from 'vitest'
import {buildGarment,planGarment} from '../src/studio/garmentAgent'
import {neutral,projection,type Tuning} from '../src/studio/motionFit'
import {fresh,uid} from '../src/modules/garments'
import {paintDrape,usesBodyCloth} from '../src/modules/surface'
import {DesignEngine} from '../src/modules/design-engine'
import {dress} from '../src/studio/ClothMesh'
import type {Mesh,MeshPhysicalMaterial} from 'three'

const pose=Array.from({length:33},(_,i)=>({x:i%2?.62:.38,y:i<13?.22:i<15?.39:i<25?.55:i<27?.73:.94,z:0,visibility:1}))
function coat(mirror=false){
 const p=fresh()
 const plan=planGarment('墨绿裹身长衣，绒领与流苏')
 plan.direction=mirror?'偏右':'偏左'
 plan.length='长'
 const operations=buildGarment(p,plan)
 return new DesignEngine(p).preview({id:uid(),projectId:p.id,baseRevision:p.revision,operations})
}
function point(t:ReturnType<typeof coat>['template'],[u,v]:number[],adjust:Partial<Tuning>={}){
 const fit=projection(pose,1000,1000,t,{...neutral,...adjust})!
 const out={x:0,y:0,z:0}
 fit({x:u-.5,y:v-.5,z:.01,u,v,light:1},out)
 return out
}
it.each([false,true])('fits each wrist independently on a mirrored cut (%s), preserving the other arm and waist',mirror=>{
 const {template:t}=coat(mirror)
 const ring=t.sections![0]
 const [a,b]=mirror?[ring[23],ring[8]]:[ring[8],ring[23]]
 const change={leftArm:72,rightArm:100}
 const fit=projection(pose,1000,1000,t,{...neutral,...change})!
 expect(fit.armReach?.[0]).toBeCloseTo(1.95*.72)
 expect(fit.armReach?.[1]).toBeCloseTo(1.95)
 expect(point(t,a,change).y).toBeLessThan(point(t,a).y-35)
 expect(point(t,b,change)).toEqual(point(t,b))
 expect(point(t,[.55,.393],{collar:10,shoulders:88,...change})).toEqual(point(t,[.55,.393]))
 expect(point(t,[.55,.12],{collar:10}).y).toBeCloseTo(point(t,[.55,.12]).y-24)
 expect(point(t,[.61,.13],{shoulders:85}).x).toBeLessThan(point(t,[.61,.13]).x)
 expect(point(t,a,{cuffWidth:130}).z).not.toEqual(point(t,a).z)
})
it('uses the original shape for both outer faces, skipping altered or independent panels',()=>{
 const p=coat()
 const layers=p.drapes!
 expect(layers.some(l=>usesBodyCloth(p,l))).toBe(false)
 p.textile={assetId:uid(),strength:.35,repeat:6}
 expect(layers.filter(l=>usesBodyCloth(p,l)).map(l=>l.side)).toEqual(['back','front'])
 layers[1].nodes[4][1]+=.005
 expect(usesBodyCloth(p,layers[1])).toBe(false)
})
const swatch=(red:number,n=32)=>({data:new Uint8ClampedArray(Array.from({length:n*n},()=>[red,12,21,255]).flat()),width:n,height:n} as ImageData)
it('maps the corresponding front and rear color textures onto folded shells without recoloring the trim',()=>{
 const p=coat()
 p.textile={assetId:uid(),strength:.35,repeat:6}
 const group=dress(p,[swatch(85),swatch(200)],true)
 const material=(id:string)=>(group.getObjectByName(id) as Mesh).material as MeshPhysicalMaterial
 for(const l of p.drapes!){
  const mat=material(l.kind+'-'+l.id)
  if(!usesBodyCloth(p,l)){expect(mat.vertexColors).toBe(true);continue}
  const panel=group.children.filter(o=>o.type==='Mesh')[l.side==='front'?0:1] as Mesh
  expect(mat.map).toBe((panel.material as MeshPhysicalMaterial).map)
  expect(mat.map).toBeTruthy()
  expect(mat.vertexColors).toBe(false)
  expect((group.getObjectByName(l.kind+'-'+l.id) as Mesh).geometry.hasAttribute('color')).toBe(false)
 }
})
it('samples material UVs in the software renderer even after the projected triangle moves',()=>{
 const out=swatch(0,12),depth=new Float32Array(144)
 const vertices=[[.05,.05],[.9,.05],[.05,.9]].map(([x,y])=>({x,y,z:.1,r:10,g:240,b:20}))
 const positions=vertices.map(v=>({x:v.x*8+2,y:v.y*8+2,z:.5}))
 paintDrape({vertices,indices:[0,1,2]},out,depth,positions,swatch(200))
 expect(out.data[(3*12+3)*4]).toBeGreaterThan(170)
 expect(out.data[(3*12+3)*4+1]).toBeLessThan(20)
 expect(out.data[0]).toBe(0)
})

it('finds uncovered fabric for a movable motif without crossing a seam or altering the draft',()=>{
 const p=coat(),mask=swatch(0,100)
 const part={...p.parts[0],sizeXY:[.14,.14] as [number,number],anchorXY:[.5,.4] as [number,number]}
 const ring:[number,number][]=[[.18,.1],[.9,.1],[.9,.7],[.18,.7]]
 for(let i=0;i<10000;i++)mask.data[4*i+3]=i%100<25||i%100>=69&&i%100<=82?255:0
 const result=printPlacement(part,[ring],mask)!
 expect(result.sizeXY[0]).toBeCloseTo(.12)
 expect(result.anchorXY[0]).toBeCloseTo(.76)
 expect(result.anchorXY[1]).toBeCloseTo(.4)
 expect(part.anchorXY).toEqual([.5,.4])
 mask.data.fill(0)
 expect(printPlacement(part,[ring],mask)).toBeUndefined()
})
