import {paletteIntent,localPalette} from '../src/studio/paletteIntent'
import {interiorGrain} from '../vendor/fashioncraft/apparelDxf'
import {matchRepeat} from '../src/studio/repeatTile'
import {locate} from '../src/studio/wearAnchor'
import {earVisibility,fitEarPair} from '../src/studio/earFit'
import {Group} from 'three'
import {recall,preferenceWarnings} from '../src/studio/threadRecall'
import {airActions} from '../src/studio/airActions'
import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {editablePaper,withBack,changeJoint,easeJoin,seamMeasure,outlineOps,matchLength} from '../src/studio/paperTopology'
import {offsetEdges,validateEdges} from '../src/studio/cuttingPlan'
import {gradeSeries,gradeFiles,defaultGrade} from '../src/studio/grading'
import {backSeams} from '../src/contracts'
import {layoutRing} from '../src/contracts/ringSeats'
import {projectQuestion} from '../src/studio/projectQuestions'
import {workshopCommands} from '../src/studio/workshopCommands'
import {findNotes} from '../src/studio/topicRank'
import {safeHistory} from '../src/studio/LocalAssistant'
import type {XY} from '../src/studio/drafting'

function setup(){
 const p=fresh(),t=editablePaper(p),pair=withBack(t,t,true)
 const [a,b]=t.sections![0]
 const edges=[{rear:false,panel:0,node:0,a,b,mm:0}]
 const base={...pair,referenceMm:{width:900,height:900,source:'示例'},marker:{allowance:10,gap:5,roll:1450,edges},grading:defaultGrade}
 return {p,base}
}

it('grades the calibrated span once, preserving joints, fold edges and M05 undo',async()=>{
 const {p,base}=setup()
 const [s,m,l]=gradeSeries(base)
 expect(l.width-m.width).toBeCloseTo(20)
 expect(m.height-s.height).toBeCloseTo(15)
 for(const v of [s,m,l]){
  validateEdges(v.pattern)
  expect(v.pattern.marker!.edges![0].mm).toBe(0)
  expect(v.seams[0].gap).toBeCloseTo(0)
 }
 const files=gradeFiles(base)
 expect(Object.keys(files).filter(k=>k.endsWith('dxf'))).toHaveLength(9)
 const e=new DesignEngine(p)
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations:outlineOps(p,base)})
 const {project}=await unpackProject(await packProject(e.getSnapshot()))
 expect(project.template.grading).toEqual(defaultGrade)
 expect(projectQuestion(project,'zone0','当前放码最大缝长差多少',[])).toContain('横向档差 20')
 const operations=workshopCommands('横向档差23毫米，纵向档差11毫米',project,'zone0')
 expect(e.preview({id:uid(),projectId:p.id,baseRevision:1,operations}).template.grading?.width).toBe(23)
 expect(e.getSnapshot().template.grading).toEqual(defaultGrade)
 e.undo()
 expect(e.getSnapshot().template).toEqual(p.template)
})
it('keeps independent points on both faces and rejects stale mappings',()=>{
 const {base}=setup(),at=base.sections![0][0]
 const pin={at,dx:0,dy:0}
 const graded=gradeSeries(base,{...defaultGrade,points:[pin]})
 for(const {pattern} of graded){
  expect(pattern.sections![0][0]).toEqual(at)
  expect(pattern.backPanels!.sections[0][0]).toEqual(at)
 }
 expect(()=>gradeSeries(base,{...defaultGrade,points:[pin,pin]})).toThrow()
 base.marker.edges[0].node=2
 expect(()=>gradeSeries(base)).toThrow(/裁片边/)
})
it('keeps a fold and local grade attached through a drag and an edge subdivision',()=>{
 const {base}=setup()
 const at=base.sections![0][0]
 const t={...base,grading:{...defaultGrade,points:[{at,dx:0,dy:0}]}}
 const moved=changeJoint(t,false,[0,0],{move:[at[0]+.006,at[1]]})
 expect(moved.grading!.points.some(p=>p.at[0]===at[0]+.006)).toBe(true)
 const split=changeJoint(moved,false,[0,0],'insert')
 validateEdges(split)
 expect(split.marker?.edges?.map(e=>e.mm)).toEqual([0,0])
 expect(gradeSeries(split)).toHaveLength(3)
 expect(base.marker.edges).toHaveLength(1)
})
it('offsets a fold and three different hems with either winding',()=>{
 const path:XY[]=[[0,0],[50,0],[50,30],[0,30]]
 for(const poly of [offsetEdges(path,[0,5,10,15]),offsetEdges(path.slice().reverse(),[10,5,0,15])]){
  for(const k of [0,1]){
   const xs=poly.map(p=>p[k])
   expect([Math.min(...xs),Math.max(...xs)]).toEqual(k?[0,40]:[-15,55])
  }
 }
})
it('matches one eased seam endpoint without changing the opposite piece',()=>{
 const {base}=setup(),{front,back}=backSeams(base)![2]
 const moved=easeJoin(changeJoint(base,false,front,'release'),front,back,false)
 const [i,j]=front,[x,y]=moved.sections![i][j]
 const adjusted=changeJoint(moved,false,front,{move:[x,y+.045]})
 const result=matchLength(adjusted,false,front,true)
 const size=seamMeasure(result,front,back)
 expect(size.first).toBeCloseTo(size.second)
 expect(result.backPanels!.sections).toEqual(adjusted.backPanels!.sections)
})
it('updates staggered rows atomically and round trips individual settings',async()=>{
 const p=fresh(),item=object('brooch','戒指','front0',8)
 p.parts.push(item)
 const e=new DesignEngine(p)
 const operations=workshopCommands('戒圈带宽6毫米，配石3排，配石直径1.3毫米，每侧配石4颗',p,item.id)
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations})
 const ring=e.getSnapshot().parts.at(-1)!
 const set={...ring.ringSet!,stoneColors:{'2R2':'#a52454'}}
 const edit=(width:number)=>e.execute({id:uid(),projectId:p.id,baseRevision:1,operations:[{type:'edit',target:item.id,patch:{ringSet:set,band:{...ring.band!,width}}}]})
 expect(()=>edit(1)).toThrow()
 edit(6)
 const {project}=await unpackProject(await packProject(e.getSnapshot()))
 const {seats,issue}=layoutRing(project.parts.at(-1)!)
 expect(issue).toBe('')
 expect(seats).toHaveLength(25)
 expect(seats.filter(s=>s.color==='#a52454')).toHaveLength(1)
 expect(projectQuestion(project,item.id,'当前配石有几排，最近间距多少',[])).toContain('3 排 · 配石 24 颗')
})
it('omits individual stones by stable ID, moves a neighbor and refuses cross-row collisions',()=>{
 const p=fresh(),item=object('brooch','戒指','front0',8)
 p.parts.push(item)
 const e=new DesignEngine(p)
 const commands=(text:string)=>{
  const project=e.getSnapshot()
  return {id:uid(),projectId:p.id,baseRevision:project.revision,operations:workshopCommands(text,project,item.id)}
 }
 e.execute(commands('戒圈带宽6毫米，配石3排，配石直径1.3毫米，每侧配石4颗'))
 e.execute(commands('镶位1L3留空，镶位2R2大小80%，镶位2R2沿圈0.1毫米，镶位2R2跨排0.1毫米，镶位2R2#745051'))
 expect(preferenceWarnings(p,e.getSnapshot(),'只做单排，不要主石')).toHaveLength(2)
 const {seats,slots}=layoutRing(e.getSnapshot().parts.at(-1)!)
 expect(slots).toHaveLength(25)
 expect(seats).toHaveLength(24)
 expect(seats.find(s=>s.i===12)?.color).toBe('#745051')
 expect(seats.find(s=>s.i===12)?.shift).toBeCloseTo(.1)
 expect(seats.find(s=>s.i===-3)).toBeUndefined()
 expect(()=>e.execute(commands('镶位2R2沿圈-2毫米'))).toThrow()
 expect(()=>e.execute(commands('镶位1R7留空'))).toThrow()
 e.execute(commands('镶位1L3恢复'))
 expect(layoutRing(e.getSnapshot().parts.at(-1)!).seats).toHaveLength(25)
})
it.each(['front','back'])('closes a free paper cut on %s in one reversible edit',side=>{
 const {p,base}=setup()
 p.template=base
 const e=new DesignEngine(p),act=airActions()
 const frame=(i:number)=>act([{x:.56+.06*Math.cos(i*Math.PI/12),y:.5+.07*Math.sin(i*Math.PI/12),pinch:1,scissors:true,gap:1,spread:false,angle:0}],i*30,p,side)
 for(let i=0;i<23;i++)expect(frame(i).kind).toBe('loop')
 const event=frame(23)
 if(event.kind!=='edit')throw Error(JSON.stringify(event))
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations:event.ops})
 const t=e.getSnapshot().template
 expect(t.sections!.length-base.sections!.length).toBe(side==='front'?1:0)
 expect(t.backPanels!.sections.length-base.backPanels!.sections.length).toBe(side==='back'?1:0)
 expect(gradeSeries(t)).toHaveLength(3)
 validateEdges(t)
 e.undo()
 expect(e.getSnapshot().template).toEqual(base)
})
it('resolves explicit screen colors in part order and skips ambiguous constraints',()=>{
 const labels=['衣身','双袖','领口']
 expect(paletteIntent('领口黄铜色，衣身墨绿，双袖象牙白',labels)).toEqual(['#174737','#fff7df','#bd9955'])
 expect(paletteIntent('不要黑色、米白和雾蓝',labels)).toBeUndefined()
 expect(localPalette('#334455、雾蓝和铜色',labels).colors).toEqual(['#334455','#87a4b5','#b87345'])
})
it('recalls local confirmations without treating suggestions as history',()=>{
 const history=['改成鲜红','建议改成红宝石','主石蓝宝石','已应用 · 主石蓝宝石','配石白钻','已应用 · 配石白钻']
 const answer=recall(history,'回顾改稿记录 主石')
 expect(answer).toContain('第 2 轮')
 expect(answer).not.toMatch(/红宝石|配石/)
 expect(safeHistory(['回顾改稿记录',answer])).toEqual([])
})
it('chooses an interior grain on a concave panel',()=>{
 const [x,a,b]=interiorGrain([[0,0],[100,0],[100,100],[70,100],[70,20],[30,20],[30,100],[0,100]])!
 expect(x<30||x>=70).toBe(true)
 expect([a,b]).toEqual([20,80])
})
it('preserves discrete print colors and exact repeats along both axes',()=>{
 const n=32,size=24,data=new Uint8ClampedArray(n*n*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)data.set([(x%size)*8,(y%size)*8,0,255],(y*n+x)*4)
 const out=matchRepeat(data,n,8)
 for(let y=0;y<size;y++)expect(out.slice(y*size*4,(y+1)*size*4)).toEqual(data.slice(y*n*4,(y*n+size)*4))
 const contrast=matchRepeat(data.map(v=>v>90?255:0),n,10)
 expect(contrast.every(v=>v===0||v===255)).toBe(true)
 expect(()=>matchRepeat(data,n,17)).toThrow()
})
it('estimates the far ear using the rolled ear line and holds visibility across small jitters',()=>{
 const marks=Array.from({length:9},()=>({x:.5,y:.5,z:0}))
 marks[7].x=.65;marks[8].x=.35;marks[0].x=.64
 const yaw=locate('耳侧',[marks],600,600,0,false)!.earYaw
 const show=earVisibility()
 expect(show(yaw)).toBe(1)
 expect(show(.34)).toBe(1)
 const g=new Group(),l=new Group(),r=new Group()
 l.position.x=-.22;r.position.x=.22;g.add(l,r)
 fitEarPair(g,true,0,1,0,show(.32))
 expect([l.visible,r.visible]).toEqual([true,false])
 fitEarPair(g,true,0,1,0,show(.22))
 expect([l.visible,r.visible]).toEqual([true,true])
 expect(show(-.55)).toBe(-1)
})
it('ranks related notes and keeps private retrieval pairs out of model history',()=>{
 const note='密镶戒圈参考图'
 expect(findNotes('密镶戒圈',[note,'戒圈轮廓','衣片尺寸'])[0]).toBe(note)
 expect(safeHistory(['问题','解答','第1篇笔记','待核验 · 用户笔记 '+note])).toEqual(['问题','解答'])
})
