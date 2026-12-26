import {it,expect} from 'vitest'
import {fresh,pattern,object,uid} from '../src/modules/garments'
import {resizeByCommand} from '../src/studio/sizeCommands'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {paperSplice} from '../src/contracts/panels'
import {projectSchema} from '../src/contracts'
import {neckDepthEdit,divide,insertStation,removePanel,editablePaper,collar,outlineOps,changeJoint,withBack} from '../src/studio/paperTopology'
import {onForm,garmentMesh,fitPose,anatomy,dynamics} from '../src/modules/surface'

function example(n:number){
 const p=fresh()
 p.template=resizeByCommand(pattern(n),['袖长缩短8%','袖口宽收窄5%'])
 p.template.panelFabric=[null,{kind:'牛仔斜纹',angle:38,color:'#1e465d',surcharge:30},null]
 p.parts[2].color='#354658'
 p.parts[3].color='#ac3824'
 p.parts[0].seams=[{side:'front',curve:[.61,.53,.68,.56],color:'#6e8981'},{side:'back',curve:[.58,.63,.52,.6],color:'#405a62'}]
 p.parts.push({...object('print','W →','front0',5),rotationDeg:-12})
 return p
}
it.each([0,5])('preserves trim, panels and print after a hem-only conversion cut%i',async n=>{
 const p=example(n),engine=new DesignEngine(p)
 const t=collar(editablePaper(p),'圆领',.169)
 const next=changeJoint(t,false,[0,t.sections![0].length-2],{move:[.26,.8]})
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:outlineOps(p,next)}
 const preview=engine.preview(batch)
 expect(engine.getSnapshot()).toEqual(p)
 expect(preview.parts).toEqual(p.parts)
 expect(preview.template.sections!.slice(1)).toEqual(p.template.regions.slice(1,3).map(v=>v.outline))
 expect(preview.template.panelFabric?.[1]).toEqual(p.template.panelFabric?.[1])
 engine.execute(batch)
 const saved=engine.getSnapshot()
 expect(saved.revision).toBe(1)
 expect(()=>engine.execute({...batch,id:uid()})).toThrow()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
 engine.redo()
 expect(engine.getSnapshot().template).toEqual(next)
 p.parts[3].locked=true
 expect(()=>new DesignEngine(p).preview(batch)).toThrow(/锁定/)
})
it('retains both fabric maps and a rotated print by ID and byte content',async()=>{
 const p=example(5)
 const files:Record<string,Uint8Array>={}
 for(const id of ['face','reverse','arrow']){
  const bytes=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><title>'+id+'</title><path d="M0 0L8 4L0 8Z"/></svg>')
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),c=>c.toString(16).padStart(2,'0')).join('')
  files[id]=bytes;p.assets.push({id,sha256,source:id+'.svg',usage:'personal'})
 }
 p.textile={assetId:'face',rearId:'reverse',strength:.3,repeat:4}
 p.parts[4].assetId='arrow'
 const t=collar(editablePaper(p),'方领',.19)
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:outlineOps(p,withBack(t,neckDepthEdit(t,.12),true))})
 const saved=await unpackProject(await packProject(engine.getSnapshot(),files))
 expect(saved.project.textile).toEqual(p.textile)
 expect(saved.project.parts).toEqual(p.parts)
 expect(saved.project.assets).toEqual(p.assets)
 for(const [id,bytes] of Object.entries(files))expect(saved.files[id]).toEqual(bytes)
})
it('remaps trim and hem edges through cuts, sleeve insertion and removal without stale references',()=>{
 const p=example(0)
 const base=collar(editablePaper(p),'圆领',.169)
 const deeper=neckDepthEdit(base,.22)
 const t=withBack(deeper,neckDepthEdit(base,.115),true)
 const opened=editablePaper({...p,template:t})
 expect(opened.backPanels!.sections[0][9][1]).toBeCloseTo(.115)
 expect(opened.sections![0][9][1]).toBeCloseTo(.22)
 expect(opened.regions[4].outline).toEqual(t.regions[4].outline)
 const more=changeJoint(opened,true,[0,1],'insert')
 expect(more.backPanels!.finishes!.trim).toHaveLength(17)
 expect(more.finishes!.trim).toHaveLength(16)
 expect(projectSchema.safeParse({...p,template:more}).success).toBe(true)
 const cap=insertStation(deeper,deeper.stitches![1][0],.32)
 const moved=changeJoint(cap.next,false,cap.point,{move:[.806,.245]})
 expect(moved.sections![2]).toContainEqual([.806,.245])
 const split=divide(deeper,0,19,22,[[.5,.46]])
 expect(split.finishes!.zones).toEqual([0,1,2,0])
 expect(split.finishes!.trim.every(e=>e[0]===3)).toBe(true)
 expect(paperSplice(split,p.parts[0].seams![0])).toBeDefined()
 const reduced=removePanel(split,1)
 expect(reduced.finishes!.zones).toEqual([0,2,0])
 expect(reduced.finishes!.trim[0][0]).toBe(2)
 expect(projectSchema.safeParse({...p,template:reduced}).success).toBe(true)
 reduced.finishes!.trim.push([0,94])
 expect(projectSchema.safeParse({...p,template:reduced}).success).toBe(false)
})
it('clears only a colour break beyond the edited hem and preserves the other side',()=>{
 const p=example(0),t=editablePaper(p)
 const next=changeJoint(t,false,[0,7],{move:[.24,.67]})
 const ops=outlineOps(p,next)
 const engine=new DesignEngine(p)
 const proof=engine.preview({id:uid(),projectId:p.id,baseRevision:0,operations:ops})
 expect(proof.parts[0].seams).toEqual([p.parts[0].seams![1]])
 expect(engine.getSnapshot().parts[0].seams).toHaveLength(2)
})
it.each(['平直','收腰','宽肩'] as const)('keeps the lower side seam outside the hip section of the %s stand',shape=>{
 const p=example(0)
 p.template=collar(editablePaper(p),'圆领',.169)
 const {points,faces}=onForm(p,shape)
 const hip=points.filter(v=>v.wear&&v.y>.26&&v.y<.34)
 for(const face of faces)for(let k=0;k<3;k++){
  const a=points[face[k]],b=points[face[(k+1)%3]]
  if(!a.wear||!b.wear)continue
  const y=(a.y+b.y)/2
  if(y>.26&&y<.34)expect(Math.hypot((a.x+b.x)/.432,(a.z+b.z)/.176)).toBeGreaterThan(1)
 }
 expect(hip.length).toBeGreaterThan(20)
 expect(Math.min(...hip.map(v=>Math.hypot(v.x/.216,v.z/.088)))).toBeGreaterThan(1)
})
it('moves the sleeve cap with edited shoulders on both sides and closes pose seams',()=>{
 const p=example(0),t=collar(editablePaper(p),'圆领',.169)
 const next=changeJoint(withBack(t,t,true),false,[0,0],{move:[.205,.14]})
 expect(next.sections![1][0]).toEqual([.205,.14])
 expect(next.backPanels!.sections[1][0]).toEqual([.205,.14])
 const {points,faces}=garmentMesh({...p,template:next},true,false,true)
 const pose=Array.from({length:33},(_,i)=>({x:i%2?.65:.35,y:i>=23?.79:i>=15?.75:i>=13?.55:.3,z:0,visibility:1}))
 const move=dynamics(points,faces)
 const pairs=points.flatMap((v,i)=>v.wear?.seam!==undefined&&i!==v.wear.seam?[[v.wear.seam,i]]:[])
 expect(pairs.length).toBeGreaterThan(100)
 let degenerate=0,reversed=0
 for(const [i,j,k] of faces){
  const [a,b,c]=[points[i],points[j],points[k]]
  const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
  if(area<0)reversed++
  if(Math.abs(area)<1e-10)degenerate++
 }
 console.log({triangles:faces.length,degenerate,reversed})
 expect(degenerate).toBe(0)
 expect(reversed).toBe(0)
 let maxGap=0
 for(const [step,turn] of [0,.22,-.22,0,0,.16].entries()){
  pose[11].z=turn;pose[12].z=-turn
  pose[13].x=[.68,.71,.7,.88,.31,1.05][step];pose[13].y=step===3?.13:.53
  pose[23].visibility=step===5?.1:1
  const fit=fitPose(pose,900,690,p.template.id,1.12)!
  const targets=points.map(v=>{const q={x:0,y:0,z:0};fit(v,q);return q})
  const gap=()=>Math.max(...pairs.map(([i,j])=>Math.hypot(targets[i].x-targets[j].x,targets[i].y-targets[j].y,targets[i].z-targets[j].z)))
  maxGap=Math.max(maxGap,gap())
  move(targets,1000+step*45,anatomy(pose,900,690,p.template.id).collision)
  maxGap=Math.max(maxGap,gap())
 }
 console.log({pairs:pairs.length,maxGap})
 expect(maxGap).toBeLessThan(.0001)
})
