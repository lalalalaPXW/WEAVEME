import {paperDxf,paperReport} from '../src/studio/patternReport'
import {photoEdges} from '../src/studio/drafting'
import {cutSurface} from '../src/studio/cutSurface'
import {it,expect} from 'vitest'
import {importPattern,exportPattern} from '../src/studio/patternExchange'
import {fresh,pattern} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {panelNet,drapeSolver,garmentMesh,fitPose,dynamics} from '../src/modules/surface'
import shirt from '../src/studio/shirt_mean.json'
import hood from '../src/studio/hoody_mean.json'
import dress from '../src/studio/dress_pencil.json'

for(const [name,raw] of Object.entries({shirt,hood,dress}))it('imports GarmentCode '+name+' and preserves all sampled seam references',()=>{
 const t=importPattern(raw),p=fresh(),e=new DesignEngine(p)
 const cmd={id:'load',baseRevision:p.revision,projectId:p.id,operations:[{type:'template' as const,template:t}]}
 e.preview(cmd)
 expect(t.referenceMm).toBeNull()
 expect(t.sections).toHaveLength(Object.keys(raw.pattern.panels).length)
 expect(t.stitches!.length).toBeGreaterThanOrEqual(raw.pattern.stitches.length)
 expect(()=>exportPattern(t)).toThrow()
 const width=t.assembly!.suggestedMm!
 t.referenceMm={width,height:width,source:'test'}
 const back=importPattern(exportPattern(t))
 expect(back.stitches).toEqual(t.stitches)
 expect(back.assembly!.suggestedMm).toBeCloseTo(width)
 const sim=drapeSolver(t),{position:x,net}=sim
 for(let i=0;i<45;i++)sim.advance(1/60,'中厚',0,true)
 expect(x.every(Number.isFinite)).toBe(true)
 const gap=net.seams.map(([a,b])=>Math.hypot(...x.slice(3*a,3*a+3).map((v,d)=>v-x[3*b+d])))
 expect(gap.reduce((a,b)=>a+b,0)/gap.length).toBeLessThan(.003)
})
it('refuses corrupt exchanges',()=>{
 const bad=structuredClone(shirt)
 bad.pattern.stitches.push(bad.pattern.stitches[0])
 expect(()=>importPattern(bad)).toThrow(/重复/)
 expect(()=>importPattern({pattern:{}})).toThrow()
})
it('keeps the neck and hem open and flips rear winding',()=>{
 const t=pattern(0),n=panelNet(t,true)
 expect(n.uv.length).toBe(2*n.front)
 expect(n.tri.slice(n.frontIndices,n.frontIndices+3)).toEqual([n.tri[0],n.tri[2],n.tri[1]].map(i=>i+n.front))
 for(const edge of [1,2,6])expect(n.closed.has(n.edges[0][edge][1])).toBe(false)
 expect(n.closed.has(n.edges[0][5][1])).toBe(true)
 const sim=drapeSolver(t,true)
 for(let i=0;i<24;i++)sim.advance(1/60,'轻薄',.2,true)
 expect(sim.position.every(Number.isFinite)).toBe(true)
 expect(sim.position[2+n.edges[0][6][4]*3]).toBeGreaterThan(sim.position[2+(n.front+n.edges[0][6][4])*3])
})

it('uses the assembled mesh for the orbit and camera, keeps the board flat and isolates the cached mesh',()=>{
 const p=fresh()
 p.template=importPattern(shirt)
 const {points,faces}=garmentMesh(p)
 expect(points.every(v=>v.wear)).toBe(true)
 expect(garmentMesh(p,false,true).points.some(v=>v.wear)).toBe(false)
 points[0].x=10
 expect(garmentMesh(p).points[0].x).toBeLessThan(1)
 expect(faces.every(f=>f.slice(0,3).every(k=>points[k].wear!.rear===!!f[3]))).toBe(true)
 const pose=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:1}))
 for(const [i,x,y] of [[11,.65,.24],[12,.35,.24],[13,.68,.4],[14,.32,.4],[15,.67,.56],[16,.33,.56],[23,.62,.53],[24,.38,.53]])Object.assign(pose[i],{x,y})
 const project=fitPose(pose,800,1000,p.template.id)!
 const out={x:0,y:0,z:0}
 const ys=points.slice(1).map(v=>{project(v,out);return out.y})
 expect(Math.min(...ys)).toBeGreaterThan(120)
 expect(Math.max(...ys)).toBeLessThan(850)
})

it('cuts a wrapped shirt across side seams, retains both sleeves and undoes the entire path',()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const t=cutSurface(p.template,0,[[.32,.6],[.5,.55],[.68,.6]],true)
 expect(t.sections).toHaveLength(4)
 expect(t.wrapEdges).toHaveLength(12)
 expect(t.stitches).toHaveLength(4)
 const b={id:'slice',baseRevision:p.revision,projectId:p.id,operations:[{type:'template' as const,template:t}]}
 engine.preview(b)
 expect(engine.getSnapshot().template.sections).toBeUndefined()
 engine.execute(b,p.revision)
 const sim=drapeSolver(t,true)
 sim.advance(.03,'轻薄',.1,true)
 expect(sim.position.every(Number.isFinite)).toBe(true)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
 engine.redo()
 expect(engine.getSnapshot().template.sections).toHaveLength(4)
 expect(()=>cutSurface(p.template,0,[[.32,.24],[.53,.26],[.67,.24]],false)).toThrow(/接缝/)
})
it('rejects duplicate or nonexistent front to rear joins',()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const t=cutSurface(p.template,0,[[.32,.6],[.68,.6]],false)
 for(const edge of [t.wrapEdges![0],[0,92] as [number,number]]){
  const b={id:'invalid',baseRevision:p.revision,projectId:p.id,operations:[{type:'template' as const,template:{...t,wrapEdges:[...t.wrapEdges!,edge]}}]}
  expect(()=>engine.preview(b)).toThrow(/前后缝边/)
 }
})

it('keeps waist and hems open for a lower photo silhouette',()=>{
 const t=pattern(0)
 t.traced=true;t.photoFit='lower'
 t.sections=[[[.3,.1],[.7,.1],[.88,.92],[.12,.92]]]
 expect(photoEdges(t)).toEqual([[0,1],[0,3]])
})

it('welds UV seams again after posing sleeves and applying camera collisions',()=>{
 const p=fresh();p.template=importPattern(shirt)
 const {points,faces}=garmentMesh(p),run=dynamics(points,faces)
 const targets=points.map(v=>({x:v.x*500+(v.wear!.sleeve?16:0),y:v.y*500,z:v.z*500}))
 run(targets,10,[],500)
 const joined=points.findIndex((v,i)=>v.wear!.seam!==undefined&&i!==v.wear!.seam)
 expect(joined).toBeGreaterThanOrEqual(0)
 expect(targets[joined]).toEqual(targets[points[joined].wear!.seam!])
})

it('lets the photo contour resist lateral collapse without pinning the cloth under a drag',()=>{
 const t=pattern(0)
 t.traced=true;t.photoFit='upper'
 t.sections=[[[.15,.24],[.41,.09],[.58,.09],[.88,.22],[.8,.92],[.2,.92]]]
 t.wrapEdges=photoEdges(t)
 const sim=drapeSolver(t,true)
 const k=sim.net.edges[0][4][4]
 sim.hold(k,.22,-.04,.19)
 sim.advance(1/20,'中厚',0,true,true,1)
 expect(sim.position[k*3+2]).toBeCloseTo(.19)
 sim.release()
 for(let i=0;i<30;i++)sim.advance(1/40,'中厚',0,true,true,1)
 expect(Math.abs(sim.position[3*k]-(sim.net.uv[k][0]-.5))).toBeLessThan(.08)
})

it('requires explicit calibration for DXF and reports all seam lengths with units',()=>{
 const t=importPattern(dress)
 expect(()=>paperDxf(t)).toThrow(/尺寸/)
 const report=paperReport(t)
 expect(report.seamRows.length).toBe(t.stitches!.length+1)
 expect(report.seamRows[0][3]).toContain('相对值')
 expect(report.seamRows.some(r=>r[0]==='片内缝合')).toBe(true)
 t.referenceMm={width:1000,height:1000,source:'test'}
 const dxf=paperDxf(t)
 expect(dxf.match(/LWPOLYLINE/g)).toHaveLength(6)
 expect(dxf).toContain('$INSUNITS\r\n70\r\n4')
 expect(dxf).not.toMatch(/NaN|Infinity/)
 expect(paperReport(t).seamRows[0][3]).toContain('mm')
})
