import {expect,it} from 'vitest'
import {drapeSchema,projectSchema,type Drape} from '../src/contracts'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {transformLayer,startDraft,drapeOps,sampleDrape,newLayer} from '../src/studio/drapeDraft'
import {bindDrapes,drapeGeometry,follow,garmentMesh,onForm,paintDrape,strandPath,yarnField} from '../src/modules/surface'

const tassel=()=>newLayer('流苏','front',[[.27,.7,.3],[.44,.76,.8],[.65,.72,1.6]],{seed:42,density:22})
it('keeps pre-layer projects unchanged, checks the entire edit, replays it once and round trips editable knots',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 expect(drapeOps(p,startDraft(p))).toEqual([])
 expect((await unpackProject(await packProject(p))).project).toEqual(p)
 const d=sampleDrape(true),batch={id:uid(),baseRevision:0,projectId:p.id,operations:drapeOps(p,d)}
 const preview=engine.preview(batch)
 expect(preview.drapes).toEqual(d.layers)
 expect(engine.getSnapshot()).toEqual(p)
 expect(engine.execute(batch).revision).toBe(1)
 expect(engine.execute(batch).revision).toBe(1)
 expect(()=>engine.execute({...batch,id:uid()})).toThrow(/版本冲突/)
 const saved=engine.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot()).toEqual({...p,revision:2})
 engine.redo()
 expect(engine.getSnapshot()).toEqual({...saved,revision:3})
})
it('rejects partial edits on fabric locks, even if unlocked in the same batch',()=>{
 const p=fresh();p.parts[0].locked=true
 const e=new DesignEngine(p)
 expect(()=>e.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[
  {type:'lock',target:'zone0',locked:false},{type:'drapes',layers:[tassel()]}
 ]})).toThrow(/锁定/)
 expect(e.getSnapshot()).toEqual(p)
 expect(e.canUndo).toBe(false)
})
it('rejects duplicate ids, excess work, bad knots, degenerate and crossing panels',()=>{
 const l=tassel(),p=fresh()
 expect(projectSchema.safeParse({...p,drapes:[l,l]}).success).toBe(false)
 expect(projectSchema.safeParse({...p,drapes:Array.from({length:21},tassel)}).success).toBe(false)
 for(const change of [{size:0},{lift:1},{density:100000},{color:'blue'},{side:'left'},{nodes:[[0,0,1],[0,0,2]]},
  {nodes:[[0,0,0],[.7,.6,1]]},{nodes:[[0,0,1],[2,.7,1]]},{kind:'叠片',nodes:[[0,0,1],[1,1,1],[0,1,1],[1,0,1]]},
  {kind:'叠片',nodes:[[0,0,1],[.01,.01,1],[.02,.02,1]]}])
  expect(drapeSchema.safeParse({...l,...change}).success).toBe(false)
})
it('transforms reusable motifs without erasing per-node widths or clipping invalid placements',()=>{
 const l=tassel()
 const small={...l,...transformLayer(l,.9,15)}
 const restored=transformLayer(small,1/.9,-15)
 expect(restored.nodes.map(v=>v[2])).toEqual(l.nodes.map(v=>v[2]))
 expect(restored.size).toBeCloseTo(l.size)
 expect(Math.hypot(restored.nodes[0][0]-restored.nodes[1][0],restored.nodes[0][1]-restored.nodes[1][1])).toBeCloseTo(Math.hypot(.17,.06))
 expect(()=>transformLayer(l,4,15)).toThrow(/画板/)
})
it('preserves local width, hangs past the hem, and reproduces the same fibres from the saved seed',()=>{
 const l=tassel(),curve=strandPath(l.nodes)
 expect(curve.at(0)[2]).toBeCloseTo(.3)
 expect(curve.at(1)[2]).toBeCloseTo(1.6)
 const a=drapeGeometry(l),b=drapeGeometry(structuredClone(l))
 expect(a.vertices.length).toBe(b.vertices.length)
 expect(a.vertices.at(-1)).toEqual(b.vertices.at(-1))
 expect(a.vertices.at(-1)).not.toEqual(drapeGeometry({...l,seed:13}).vertices.at(-1))
 expect(a.vertices.some(v=>v.y>.89)).toBe(true)
 expect(a.indices.every(i=>i>=0&&i<a.vertices.length)).toBe(true)
})
it('binds opposite faces to their outside, ignores hidden work and limits stacked relief',()=>{
 const p=fresh(),l=tassel()
 p.drapes=[l,{...l,id:uid(),visible:false},{...l,id:uid(),side:'back'},...Array.from({length:6},tassel)]
 const mesh=garmentMesh(p),attached=bindDrapes(p.drapes,mesh)
 expect(attached).toHaveLength(8)
 const front=attached[0],rear=attached.at(-1)!
 expect(follow(front.binds[0],mesh.points).x).toBeCloseTo(-.23,2)
 expect(follow(rear.binds[0],mesh.points).x).toBeCloseTo(.23,2)
 expect(rear.binds.every(q=>q.z<0)).toBe(true)
 expect(attached.slice(0,-1).every(a=>a.binds.every(b=>b.z>0&&b.z<.078))).toBe(true)
 const moved=mesh.points.map(v=>({...v,x:v.x+4,y:v.y-3}))
 expect(follow(front.binds[0],moved).x-follow(front.binds[0],mesh.points).x).toBeCloseTo(4)
})
it('generates different viable silhouettes, keeps open contours and clears the centre of the stand',()=>{
 for(const coat of [true,false]){
  const d=sampleDrape(coat),p=fresh()
  p.template=d.template;p.drapes=d.layers
  expect(projectSchema.safeParse(p).success).toBe(true)
  const mesh=onForm(p,'平直')
  const centre=mesh.points.filter(v=>Math.abs(v.x)<.07&&v.y>-.185&&v.y<-.13&&v.light===.95)
  expect(centre.length).toBeGreaterThan(10)
  expect(centre.every(v=>Math.abs(v.z)>.09)).toBe(true)
  expect(mesh.points.every(v=>[v.x,v.y,v.z].every(Number.isFinite))).toBe(true)
 }
})
it('uses the same cut opening and depth in the software path, with optional yarn finish',()=>{
 const target={width:100,height:100,data:new Uint8ClampedArray(40000)} as ImageData
 const depth=new Float32Array(10000).fill(-Infinity)
 const nodes:Drape['nodes']=[[.1,.1,1],[.9,.1,1],[.9,.9,1],[.5,.5,1],[.1,.9,1]]
 const mesh=drapeGeometry(newLayer('叠片','front',nodes,{fabric:'粗花呢'}))
 const positions=mesh.vertices.map(q=>({x:q.x*100,y:q.y*100,z:q.z}))
 paintDrape(mesh,target,depth,positions)
 expect(target.data[4*3050+3]).toBe(255)
 expect(target.data[4*7050+3]).toBe(0)
 const copy=target.data.slice()
 paintDrape({...mesh,fabric:'牛仔斜纹'},target,depth,positions.map(v=>({...v,z:-1})))
 expect(target.data.every((n,i)=>n===copy[i])).toBe(true)
 expect(yarnField('粗花呢').some((v,i)=>v!==yarnField('缎面')[i])).toBe(true)
})

