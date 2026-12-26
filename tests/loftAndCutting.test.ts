import {it,expect} from 'vitest'
import {backSeams,projectSchema} from '../src/contracts'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {editablePaper,withBack,changeJoint,outlineOps,savedCurve,reshapeCurve,type Handles} from '../src/studio/paperTopology'
import {offsetPanel,cuttingPlan,cuttingDxf} from '../src/studio/cuttingPlan'
import {layout,newRail,issue} from '../src/studio/rails'
import {profiles,interpolate,addStation} from '../src/studio/loft'
import {railSweep} from '../src/studio/railSweep'
import {workshopCommands,metalChanges,panelChanges} from '../src/studio/workshopCommands'
import {projectQuestion} from '../src/studio/projectQuestions'
import {refineOcclusion} from '../src/studio/liveEdges'
import {trackHands} from '../src/studio/gestures'
import {sheerPixels} from '../src/studio/sheer'

const mm={width:900,height:900,source:'示例'}
const marker={allowance:10,roll:1450,gap:5}
it('refits a paired cubic after serialization without adding more seam points',async()=>{
 const p=fresh(),t=editablePaper(p),pair=withBack(t,t,true)
 const {front,back}=backSeams(pair)![2]
 const [i,j]=front,r=t.sections![i],a=r[j],b=r[(j+1)%r.length]
 const h:Handles=[[.7*a[0]+.3*b[0]+.004,.7*a[1]+.3*b[1]],[.3*a[0]+.7*b[0]-.004,.3*a[1]+.7*b[1]]]
 const bent=changeJoint(pair,false,front,{bend:h[0],handles:h})
 const recovered=savedCurve(JSON.parse(JSON.stringify(bent.sections![i])),j)!
 expect(recovered[0][0]).toBeCloseTo(h[0][0],7)
 h[1][0]+=.008
 const refit=reshapeCurve(bent,false,front,h)
 expect(refit.sections![i]).toHaveLength(r.length+7)
 expect(savedCurve(refit.sections![i],j)![1][0]).toBeCloseTo(h[1][0],7)
 expect(savedCurve(refit.backPanels!.sections[back[0]],back[1])![1][0]).toBeCloseTo(h[1][0],7)
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:outlineOps(p,{...refit,referenceMm:mm,marker})})
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(project.template.marker).toEqual(marker)
 expect(projectQuestion(project,'','当前排料要几米布',[])).toContain('缝份 10 mm')
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('offsets in mm, bounds the roll and emits both net and cutting contours',()=>{
 for(const reversed of [true,false]){
  const rect:[number,number][]=[[0,0],[50,0],[50,30],[0,30]]
  const out=offsetPanel(reversed?rect.reverse():rect,5)
  expect(Math.min(...out.map(p=>p[0]))).toBe(-5)
  expect(Math.max(...out.map(p=>p[1]))).toBe(35)
 }
 const t={...editablePaper(fresh()),referenceMm:mm,marker}
 const plan=cuttingPlan(t)
 expect(plan.rows.length).toBe(1+2*t.sections!.length)
 for(const {list,length} of plan.groups)for(const [i,p] of list.entries()){
  expect(p.x+p.w).toBeLessThanOrEqual(marker.roll+.0001)
  expect(p.y+p.h).toBeLessThanOrEqual(length+.0001)
  for(const q of list.slice(0,i))expect(Math.max(p.x-q.x-q.w,q.x-p.x-p.w,p.y-q.y-q.h,q.y-p.y-p.h)).toBeGreaterThanOrEqual(marker.gap-.0001)
 }
 const dxf=cuttingDxf(plan)
 expect(dxf).toContain('NET_1_')
 expect(dxf).toContain('CUT_1_')
 expect(dxf.match(/LWPOLYLINE/g)).toHaveLength((plan.rows.length-1)*2)
 expect(()=>cuttingPlan({...t,marker:{...marker,roll:50}})).toThrow('布幅')
 expect(cuttingDxf(cuttingPlan({...t,marker:{...marker,allowance:0}}))).not.toContain('CUT_')
})
it('compares a new roll locally, keeps the original unchanged, then applies both settings together',()=>{
 const p=fresh()
 p.template={...editablePaper(p),referenceMm:mm,marker}
 const query=(q:string,history:string[]=[])=>projectQuestion(p,'zone0',q,history)
 const base=query('当前布幅是多少')
 expect(query('那改成150呢',[base])).toContain('单位')
 expect(query('那布幅改成1.5米，缝份改成12毫米呢？',[base])).toContain('试算 · 缝份 12 mm · 布幅 1500 mm')
 expect(query('布幅120厘米，布幅1米')).toContain('一个布幅')
 expect(query('缝份2cm需要几米布')).toContain('缝份 20 mm')
 const engine=new DesignEngine(p)
 const cmd=(s:string)=>workshopCommands(s,p,'zone0')
 expect(()=>cmd('缝份10')).toThrow('单位')
 expect(()=>cmd('布幅10厘米')).toThrow('布幅')
 const b={id:uid(),projectId:p.id,baseRevision:0,operations:cmd('布幅150厘米，缝份12毫米，片间距0毫米')}
 const draft=engine.preview(b)
 expect(panelChanges(p,draft).join()).toContain('估算排料')
 expect(engine.getSnapshot().template.marker).toEqual(marker)
 engine.execute(b)
 expect(engine.getSnapshot().template.marker).toEqual({roll:1500,allowance:12,gap:0})
 engine.undo()
 expect(engine.getSnapshot().template.marker).toEqual(marker)
})
it('edits multiple stations in one local preview and rejects ambiguous profiles',async()=>{
 const p=fresh(),item=object('brooch','手镯','front0',8)
 item.rails=[newRail('开口弧')]
 p.parts.push(item)
 const engine=new DesignEngine(p)
 const ops=workshopCommands('路径1加放样截面，路径1放样1位置28%，路径1放样1大小180%，路径1放样1转角-34度，路径1加放样截面',p,item.id)
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:ops}
 const result=engine.preview(batch),next=result.parts.at(-1)!
 expect(item.rails[0].loft).toBeUndefined()
 expect(metalChanges(item,next).join()).toContain('180%')
 expect(projectQuestion(result,item.id,'当前放样有哪些',[])).toContain('转角 -34°')
 const r=next.rails![0]
 expect(interpolate(profiles(r),28).gain).toBe(1.8)
 const g=railSweep(layout([r])[0])
 expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true)
 const other=railSweep(layout([{...r,loft:r.loft!.map(s=>({...s,turn:0}))}])[0])
 expect(g.getAttribute('position').array.some((x,i)=>Math.abs(x-other.getAttribute('position').array[i])>.001)).toBe(true)
 g.dispose();other.dispose()
 expect(()=>workshopCommands('路径1放样1大小250度',result,item.id)).toThrow('范围')
 expect(()=>workshopCommands('路径1放样2位置28%',result,item.id)).toThrow('错开')
 engine.execute(batch)
 const {project}=await unpackProject(await packProject(engine.getSnapshot()))
 expect(project.parts.at(-1)!.rails![0].loft).toEqual(r.loft)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.rails![0].loft).toBeUndefined()
 project.parts.at(-1)!.rails![0].loft![1].at=28
 expect(projectSchema.safeParse(project).success).toBe(false)
 const loop=newRail('素环')
 loop.loft=addStation(loop)
 expect(loop.loft[0].at).toBe(25)
 loop.loft[0].at=50
 expect(issue([loop])).toContain('半程')
})
it('unmixes yarn from a sampled veil without restoring a hidden pixel',()=>{
 const input=new Uint8ClampedArray([200,160,120,255,110,130,90,200,20,100,60,255,90,100,80,0,0,0,255,255])
 const copy=input.slice()
 const out=sheerPixels(input,[[200,160,120]],20,0,[[20,100,60]])
 expect([...out.slice(4,12)]).toEqual([20,100,60,100,20,100,60,255])
 expect(out[3]).toBe(0)
 expect(out.slice(12)).toEqual(input.slice(12))
 expect(input).toEqual(copy)
 expect([...sheerPixels(input,[[200,160,120]],20,.2,[],[50,70,90]).slice(0,4)]).toEqual([50,70,90,51])
})
it('softens a matte boundary less where the camera has a strong matching edge',()=>{
 const base=new Uint8ClampedArray(7*7*4),rgb=base.slice()
 for(let j=0;j<7;j++)for(let i=0;i<3;i++){
  const k=(7*j+i)*4
  base[k+3]=255
  rgb.fill(240,k,k+3)
 }
 const guided=base.slice(),plain=base.slice()
 refineOcclusion(guided,rgb,7,7)
 refineOcclusion(plain,new Uint8ClampedArray(rgb.length),7,7)
 expect(guided[4*23+3]).toBeGreaterThan(plain[4*23+3])
 expect(guided[4*24+3]).toBeLessThan(plain[4*24+3])
 expect(guided[4*22+3]).toBe(255)
 expect(guided[4*25+3]).toBe(0)
})
it('tracks real samples across detector slot swaps and forgets a missing hand',()=>{
 const sample=(x:number)=>Array.from({length:21},(_,i)=>({x,y:.2+i*.01,z:0}))
 const track=trackHands()
 const feed=(xs:number[],time:number)=>{
  const frames=xs.map(sample)
  return track(frames,frames,1,time).map(h=>h.x)
 }
 expect(feed([.2,.8],0)[0]).toBeCloseTo(.8)
 const [right,left]=feed([.81,.21],20)
 expect(right).toBeGreaterThan(.19)
 expect(right).toBeLessThan(.2)
 expect(left).toBeGreaterThan(.79)
 expect(left).toBeLessThan(.8)
 expect(feed([],40)).toEqual([])
 expect(feed([.24],60)[0]).toBeCloseTo(.76,6)
 expect(feed([.3],420)[0]).toBeCloseTo(.7,6)
})
