import {fabricBack} from '../src/studio/BackFabric'
import {DesignEngine} from '../src/modules/design-engine'
import {it,expect} from 'vitest'
import {fitScreenshot,garmentMesh} from '../src/modules/surface'
import {fresh} from '../src/modules/garments'
import {draftTemplate} from '../src/studio/drafting'
import type {Project} from '../src/contracts'

function fixture(kind:Project['template']['photoFit']='upper'){
 const p=fresh()
 p.template=draftTemplate(p.template,[[[.13,.18],[.81,.18],[.81,.89],[.13,.89]]])
 p.template.photoFit=kind
 const pose=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:1}))
 for(const [i,x,y] of [[11,.65,.24],[12,.35,.24],[13,.68,.4],[14,.32,.4],[15,.67,.56],[16,.33,.56],[23,.62,.53],[24,.38,.53],[27,.6,.96],[28,.4,.96]])Object.assign(pose[i],{x,y})
 return {p,pose}
}
it('applies bounded shoulder-relative camera offsets to the whole photo mesh',()=>{
 const {p,pose}=fixture(),points=garmentMesh(p).points
 const project=fitScreenshot(pose,800,1000,p.template)!
 const moved=fitScreenshot(pose,800,1000,p.template,1,1,{x:-.1,y:2})!
 for(const vertex of points){
  const a={x:0,y:0,z:0},b={...a}
  project(vertex,a);moved(vertex,b)
  expect(b.x-a.x).toBeCloseTo(-24);expect(b.y-a.y).toBeCloseTo(84)
  expect(b.z).toBe(a.z)
 }
})
it('normalizes the cropped silhouette and keeps the two seam boundaries coincident',()=>{
 const {p,pose}=fixture()
 const project=fitScreenshot(pose,800,1000,p.template)!
 const mesh=garmentMesh(p)
 const map=(v:(typeof mesh.points)[number])=>{const out={x:0,y:0,z:0};project(v,out);return out}
 const mapped=mesh.points.map(map)
 expect(mapped.every(o=>Object.values(o).every(Number.isFinite))).toBe(true)
 expect(mapped[0].x).toBeLessThan(400)
 expect(mapped[1].x).toBeGreaterThan(400)
 const rear=mesh.faces.find(f=>f[3]===1)!
 const start=Math.min(...mesh.faces.filter(f=>f[3]===1).flatMap(f=>f.slice(0,3)))
 expect(rear).toBeDefined()
 for(let i=0;i<4;i++){
  expect(mapped[i].x).toBeCloseTo(mapped[start+i].x)
  expect(mapped[i].z).toBeCloseTo(mapped[start+i].z)
 }
})
it('uses the ankle hem and requires hips for a lower garment',()=>{
 const {p,pose}=fixture('lower')
 const project=fitScreenshot(pose,800,1000,p.template)!
 const out={x:0,y:0,z:0}
 project(garmentMesh(p).points[2],out)
 expect(out.y).toBeCloseTo(960)
 pose[23].visibility=0
 expect(fitScreenshot(pose,800,1000,p.template)).toBeUndefined()
 p.template.photoFit='upper'
 expect(fitScreenshot(pose,800,1000,p.template)).toBeDefined()
 pose[12].visibility=0
 expect(fitScreenshot(pose,800,1000,p.template)).toBeUndefined()
})

it('keeps both textures in a single design revision and rejects a missing back',()=>{
 const {p}=fixture()
 const engine=new DesignEngine(p)
 const assets=['frontPic','backPic'].map(id=>({id,source:id+'.png',sha256:'0'.repeat(64),usage:'personal' as const}))
 const cmd={id:'pair',baseRevision:p.revision,projectId:p.id,operations:[{type:'textile' as const,assets,textile:{assetId:'frontPic',rearId:'backPic',strength:.32,repeat:1}}]}
 expect(()=>engine.preview({...cmd,operations:[{...cmd.operations[0],assets:assets.slice(0,1)}]})).toThrow(/缺失/)
 engine.preview(cmd)
 expect(engine.getSnapshot().textile).toBeUndefined()
 engine.execute(cmd,p.revision)
 expect(engine.getSnapshot().textile?.rearId).toBe('backPic')
 engine.undo()
 expect(engine.getSnapshot().assets).toHaveLength(0)
 engine.redo()
 expect(engine.getSnapshot().assets).toHaveLength(2)
})

it('tracks the two separated trouser cuffs independently and keeps a skirt continuous',()=>{
 const {p,pose}=fixture('lower')
 const sample={x:.18,y:.4,z:0,u:.68,v:.9,light:1}
 const project=(x:number)=>{
  const pt={x:0,y:0,z:0}
  fitScreenshot(pose,800,1000,p.template)!({...sample,x},pt)
  return pt
 }
 const solid=project(.18)
 Object.assign(pose[27],{x:.78,y:.84})
 Object.assign(pose[28],{x:.18,y:.91})
 Object.assign(pose[25],{x:.71,y:.69})
 Object.assign(pose[26],{x:.31,y:.72})
 expect(project(.18).x).toBeCloseTo(solid.x)
 p.template.sections=[[[.1,.1],[.9,.1],[.9,.9],[.54,.9],[.5,.33],[.46,.9],[.1,.9]]]
 const l=project(.22),r=project(-.22)
 expect(l.x).toBeCloseTo(.78*800,0)
 expect(r.x).toBeCloseTo(.18*800,0)
 expect(l.y).toBeCloseTo(840,0)
 expect(r.y).toBeCloseTo(910,0)
 pose[27].visibility=.1
 expect(project(.22).x).toBeLessThan(l.x)
})
it('does not double-count sleeve caps when widening shoulders',()=>{
 const {p,pose}=fixture()
 p.template.sections=[[[.1,.12],[.9,.12],[.9,.83],[.8,.83],[.8,.28],[.74,.28],[.74,.83],[.26,.83],[.26,.28],[.2,.28],[.2,.83],[.1,.83]]]
 const project=fitScreenshot(pose,800,1000,p.template)!
 const out={x:0,y:0,z:0}
 project({x:.4,y:0,z:0,u:.9,v:.27,light:1},out)
 const span=(pose[11].x-pose[12].x)*800
 expect(out.x-400).toBeGreaterThan(span*.7)
 expect(out.x-400).toBeLessThan(span*.85)
})

it('keeps the outside sleeve continuous where the armpit separates from the body',()=>{
 const {p,pose}=fixture()
 p.template.sections=[[[.1,.12],[.9,.12],[.9,.83],[.8,.83],[.8,.37],[.74,.37],[.74,.83],[.26,.83],[.26,.37],[.2,.37],[.2,.83],[.1,.83]]]
 Object.assign(pose[13],{x:.88,y:.31})
 const project=fitScreenshot(pose,800,1000,p.template)!
 const edge=(t:number)=>{
  const out={x:0,y:0,z:0}
  project({x:.4,y:0,z:0,u:.9,v:.12+.71*t,light:1},out)
  return out
 }
 for(let row=18;row<30;row++){
  const a=edge(row/64-.0001),b=edge(row/64+.0001)
  expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeLessThan(1)
 }
})

it('follows a raised arm where the photo has a separated sleeve',()=>{
 const {p,pose}=fixture()
 p.template.sections=[[[.1,.12],[.9,.12],[.9,.83],[.8,.83],[.8,.28],[.74,.28],[.74,.83],[.26,.83],[.26,.28],[.2,.28],[.2,.83],[.1,.83]]]
 Object.assign(pose[13],{x:.79,y:.25})
 Object.assign(pose[15],{x:.94,y:.17})
 const project=fitScreenshot(pose,800,1000,p.template)!
 const out={x:0,y:0,z:0}
 project({x:.35,y:.33,z:0,u:.85,v:.83,light:1},out)
 expect(out.x).toBeGreaterThan(720)
 expect(out.y).toBeLessThan(210)
})

it('estimates the back without copying the central zipper or mutating front pixels',()=>{
 const image=new Uint8ClampedArray(120*4)
 for(let i=6;i<115;i++)image.set(i===60?[240,240,240,255]:[30,60,110,255],4*i)
 const back=fabricBack(image,120,1)
 expect(back[4*59]).toBe(30)
 expect(image[4*60]).toBe(240)
 for(let i=0;i<120;i++)expect(back[4*i+3]).toBe(image[4*(119-i)+3])
})
