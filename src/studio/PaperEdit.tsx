import {useMemo,useState,useRef,type PointerEvent} from 'react'
import {neckDepthEdit,movePaperJoint,matchLength,type Handles,reshapeCurve,savedCurve,allowEase,easeJoin,seamMeasure,withBack,collar,transformPanel,seamAt,sewEdge,editablePaper,addPanel,removePanel,divide,changeJoint,insertStation,outlineOps} from './paperTopology'
import {backSeams,paperSide,type Batch,type Project} from '../contracts'
import {type Edge,type XY} from './drafting'
import {dart,inlay,ellipse} from './panelInlay'
import {GradePanel} from './GradePanel'
import {CuttingPreview} from './CuttingPreview'
import {Canvas} from './Canvas'
import {PanelMaterial} from './PanelMaterial'
import './paperEdit.css'

type T=Project['template']
type Props={p:Project,urls:Record<string,string>,preview:(ops:Batch['operations'])=>Project,apply:(ops:Batch['operations'])=>boolean}
const round=(n:number)=>Math.round(n*1000)/1000
const clamp=(n:number)=>Math.min(1,Math.max(0,round(n)))
function xy(e:PointerEvent<SVGSVGElement>):XY{
 const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
 return [clamp(v.x),clamp(v.y)]
}
function PanelTransform({apply}:{apply:(values:number[],atNode:boolean)=>void}){
 const [values,set]=useState([100,100,0,0,0]),[atNode,pivot]=useState(false)
 return <details><summary>整片缩放、旋转与移位</summary>
 <label><input type="checkbox" checked={atNode} onChange={e=>pivot(e.target.checked)}/> 以所选节点为中心</label>
 <div className="paperTools">{['片宽','片长','旋转','横移','纵移'].map((s,i)=><label key={s}>{s} {values[i]}{i===2?'°':'%'}
 <input type="range" aria-label={s} min={i<2?20:i===2?-180:-90} max={i<2?200:i===2?180:90} step={i<3?1:.1} value={values[i]} onChange={e=>set(values.map((v,j)=>j===i?+e.target.value:v))}/></label>)}</div>
 <p>移动按画板百分比计算，共用边的邻片将随动。</p>
 <button onClick={()=>apply(values,atNode)}>变换此片</button></details>
}
export function PaperEdit(props:Props){
 let t:T
 try{t=editablePaper(props.p)}catch(e){return <p>{(e as Error).message}</p>}
 return <Draft {...props} initial={t}/>
}
function Draft({p,initial,urls,preview,apply}:Props&{initial:T}){
 const standard=!p.template.traced&&!['cut8','cut9'].includes(p.template.id)
 const [depth,neckDepth]=useState(16.9)
 const [shallow,setShallow]=useState(standard)
 const [history,save]=useState(()=>{
  if(standard)try{return [collar(initial,'圆领',.169)]}catch{return [initial]}
  return [initial]
 }),[cursor,seek]=useState(0)
 const [index,select]=useState(0),[j,focus]=useState(0),[message,tell]=useState('')
 const [mode,tool]=useState('调节点'),[trail,draw]=useState<XY[]>([])
 const [handles,shape]=useState<Handles>(),[retouch,reuse]=useState(false)
 const grip=useRef<number|null>(null)
 const [temp,ghost]=useState<XY[][]>(),[view,show]=useState(false)
 const [mouth,width]=useState(16),[center,position]=useState(50)
 const inset=mode==='内轮廓'||mode==='椭圆'
 const loop=mode==='椭圆'&&trail.length===2?ellipse(trail[0],trail[1]):trail
 const drag=useRef<Edge|null>(null)
 const [rear,chooseRear]=useState(false)
 const projectPattern=history[cursor],split=!!projectPattern.backPanels,back=split&&rear
 function pairedNeck(t:T){
  if(!shallow||t.backPanels||!t.finishes?.trim.length)return t
  try{return withBack(t,neckDepthEdit(t,.115),true)}catch{return t}
 }
 const result=pairedNeck(projectPattern)
 const current=useMemo(()=>paperSide(projectPattern,back),[projectPattern,back])
 const rings=temp??current.sections!,r=rings[index],a=r[j],b=r[(j+1)%r.length]
 const active:Edge=[index,j]
 const prior=savedCurve(r,j)
 const tip=retouch?r[(j+8)%r.length]:b
 function curveStart(old:boolean){
  reset(index,j);show(false);tool('贝塞尔曲线');reuse(old)
  shape(old&&prior?prior:[1,2].map(n=>[0,1].map(k=>a[k]+(b[k]-a[k])*n/3) as XY) as Handles)
 }
 const [pending,mark]=useState<{edge:Edge,t:T}>()
 const first=pending?.t===current?pending.edge:undefined
 const mate=seamAt(current,active)
 const [station,notch]=useState<[number,number]>([50,50])
 const [choice,setChoice]=useState(''),[flip,setFlip]=useState(false)
 const links=backSeams(projectPattern)??[]
 const linked=links.find(v=>(back?v.back:v.front).join()===active.join())
 const opposite=paperSide(projectPattern,!back)
 const candidates=split&&!mate?opposite.sections!.flatMap((ring,i)=>ring.flatMap((_,k)=>{
  const key:Edge=[i,k]
  return seamAt(opposite,key)?[]:[key]
 })):[] as Edge[]
 const paired=candidates.find(e=>e.join()===choice)
 const picked=paired?{front:back?paired:active,back:back?active:paired}:linked
 const sizes=picked&&seamMeasure(projectPattern,picked.front,picked.back)
 const caption=([i,k]:Edge)=>'第 '+(i+1)+' 片 · 边 '+(k+1)
 const segment=([i,k]:Edge)=>[rings[i][k],rings[i][(k+1)%rings[i].length]].join(' ')
 const advice=handles?'拖动两个绿色手柄控制两端弧度，点「应用曲线」写入 8 个缝段。':mode==='省道'?'点片内指定省尖。省口位于橙边，两腰会自动缝合。':inset?(mode==='椭圆'?'点出椭圆外框的两个对角。':'沿内部图案依次点出轮廓。')+'剪空或保留独立镶片，自动生成两条拼缝。'+(split?'仅作用于当前面。':'正背同形。'):mode==='分片'?'点片内添加转折，点另一白点完成。两侧共享新缝线。':mode==='画新片'?'在画板依次点出轮廓，再点闭合新片。':mode==='弯曲边'?'点画板指定橙色边的弧度，支持内弯和外弯。':'拖动白点塑形。选中点与下一点之间的橙色边可以插点、弯曲或分片。'
 function reset(i=0,k=0){shape(undefined);reuse(false);grip.current=null;notch([50,50]);setChoice('');setFlip(false);select(i);focus(k);draw([]);tool('调节点');tell('');ghost(undefined);drag.current=null}
 function edit(fn:()=>T,i=index,k=j,replaceBoth=false){
  try{
   const side=fn()
   const next=replaceBoth?side:back?withBack(projectPattern,side):side.backPanels?withBack(side,paperSide(side,true)):side
   preview(outlineOps(p,pairedNeck(next)))
   const steps=[...history.slice(0,cursor+1),next].slice(-50)
   mark(undefined);save(steps);seek(steps.length-1);reset(i,k)
   }catch(e){
   const err=e as Error&{issues?:{message:string}[]}
   tell(err.issues?.[0]?.message??err.message);ghost(undefined)
  }
 }
 function joint(edge:Edge,action:Parameters<typeof changeJoint>[3],point=j){
  edit(()=>changeJoint(projectPattern,back,edge,action),edge[0],point,true)
 }
 function begin(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary||drag.current)return
  const pt=xy(e),target=(e.target as SVGElement).dataset
  tell('')
  if(handles){
   if(target.grip!==undefined){grip.current=+target.grip;e.currentTarget.setPointerCapture(e.pointerId)}
   return
  }
  if(mode==='省道')return edit(()=>dart(current,active,pt,center/100,mouth/100),index,j+2)
  if(inset){
   if(mode==='椭圆'&&trail.length===2)draw([pt])
   else if(trail.length<48)draw([...trail,pt])
   else tell('内轮廓最多 48 点')
   return
  }
  if(mode==='弯曲边')return joint(active,{bend:pt})
  if(mode==='画新片'||mode==='分片'&&target.node===undefined){
   if(trail.length<95)draw([...trail,pt]);return
  }
  if(target.node===undefined){
   if(target.panel!==undefined)reset(+target.panel)
   return
  }
  const n=+target.node
  if(mode==='分片')return edit(()=>divide(current,index,j,n,trail),rings.length,0)
  focus(n);drag.current=[index,n];e.currentTarget.setPointerCapture(e.pointerId)
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(handles&&grip.current!==null&&e.currentTarget.hasPointerCapture(e.pointerId)){
   const pt=xy(e)
   shape(grip.current?[handles[0],pt]:[pt,handles[1]])
   return
  }
  if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return
  const next=structuredClone(current.sections!)
  movePaperJoint(current,next,drag.current,xy(e),projectPattern,back);ghost(next)
 }
 function end(){
  grip.current=null
  const at=drag.current;drag.current=null
  if(at&&temp)joint(at,{move:temp[at[0]][at[1]]})
  ghost(undefined)
 }
 function go(i:number){mark(undefined);seek(i);reset()}
 function switchFace(value:boolean){
  mark(undefined);reset();chooseRear(value)
 }
 const path=mode==='分片'?[a,...trail]:inset&&loop.length>=3?[...loop,loop[0]]:trail
 const selected=current.panelFabric?.[index]
 const ops=outlineOps(p,result),adjust=ops[1]
 const draft={...p,template:result,parts:p.parts.map(v=>adjust?.type==='edit'&&v.id===adjust.target?{...v,...adjust.patch}:v)}
 const lost=p.parts[0].seams?.filter(s=>!draft.parts[0].seams?.some(v=>v.side===s.side))??[]
 const removed=([false,true]).filter(rear=>paperSide(initial,rear).finishes?.trim.length&&!paperSide(projectPattern,rear).finishes?.trim.length)
 const recipe=initial.assembly?.recipe&&!projectPattern.assembly?.recipe||initial.assembly?.selvedge&&!projectPattern.assembly?.selvedge
 const status=[...recipe?['原量体或导入参数关联']:[],...lost.map(s=>(s.side==='back'?'背面':'正面')+'横向分色'),...removed.map(rear=>(rear?'背面':'正面')+'领边或腰头')].join('、')
 const zone=current.finishes?.zones[index]??0
 return <div className="paperEdit">
 <div className="paperColumn">
 {current.panelRoles&&<div className="paperTools">
 {split?<><button disabled={!!trail.length} aria-pressed={!back} onClick={()=>switchFace(false)}>正面衣片</button>
 <button disabled={!!trail.length} aria-pressed={back} onClick={()=>switchFace(true)}>背面衣片</button>
 <button disabled={!!trail.length} onClick={()=>{switchFace(false);edit(()=>({...current,backPanels:undefined,marker:current.marker?.edges?{...current.marker,edges:current.marker.edges.filter(e=>e.rear===back).map(e=>({...e,rear:false}))}:current.marker,regions:current.regions.map((r,i)=>i===4?{...r,outline:current.sections![0].map(([x,y])=>[1-x,y] as XY)}:r)}),0,0,true)}}>用当前面覆盖另一面</button></>:
 <button disabled={!!trail.length} onClick={()=>{chooseRear(false);edit(()=>result.backPanels?result:withBack(current,current,true))}}>正背分开设计</button>}
 </div>}
 <div className="paperTools">{['调节点','弯曲边','分片','画新片','内轮廓','椭圆','省道'].map(m=><button disabled={m==='画新片'&&!!current.assembly} key={m} aria-pressed={mode===m} onClick={()=>{reset(index,j);tool(m);show(false)}}>{m}</button>)}
 <button aria-pressed={!!handles} onClick={()=>curveStart(!!prior)}>贝塞尔曲线</button>
 <button disabled={!!handles} onClick={()=>show(!view)}>{view?'返回画板':'三维预览'}</button></div>
 {view?<div className="paperView"><Canvas key={back?'back':'front'} p={draft} side={back?'back':'front'} urls={urls} lit selected="" zoom={100} select={()=>{}} move={()=>{}}/></div>:
 <svg aria-label="剪裁画板" viewBox="-.02 -.02 1.04 1.04" onPointerDown={begin} onPointerMove={move} onPointerUp={end}
 onPointerCancel={()=>{drag.current=null;ghost(undefined)}} onLostPointerCapture={()=>{grip.current=null;drag.current=null;ghost(undefined)}}>
 {p.textile&&<image href={urls[p.textile.assetId]} width="1" height="1"/>}
 {rings.map((ring,i)=><polygon data-panel={i} key={i} points={ring.join(' ')} fill={current.panelFabric?.[i]?.color??p.parts[current.finishes?.zones[i]??0].color} fillOpacity={p.textile?.22:i===index?.88:.5} stroke={i===index?'#185852':'#82796b'} strokeWidth=".003"/>)}
 {current.finishes?.trim.map(e=><polyline key={e.join()} points={segment(e)} stroke={p.parts[3].color} strokeWidth=".012" strokeLinecap="round" pointerEvents="none"/>)}
 {current.bindings?.map(([[i,k]],l)=><polyline key={l} points={[rings[i][k],rings[i][(k+1)%rings[i].length]].join(' ')} fill="none" stroke="#185852" strokeWidth=".004" strokeDasharray=".006 .006"/>)}
 {current.wrapEdges?.map((e,i)=><polyline key={i} points={segment(e)} stroke={links.some(l=>l.eased&&(back?l.back:l.front).join()===e.join())?'#b44b21':'#856391'} strokeDasharray=".01 .007" strokeWidth=".004" pointerEvents="none"/>)}
 {(first||(mate&&mate!=='rear'))&&<polyline points={segment(first||mate as Edge)} stroke="#137bbd" strokeWidth=".008" pointerEvents="none"/>}
 <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#d5782c" strokeWidth=".008" pointerEvents="none"/>
 {linked?.eased&&<circle cx={a[0]+(b[0]-a[0])*station[+back]/100} cy={a[1]+(b[1]-a[1])*station[+back]/100} r=".012" fill="#c35922" stroke="#fff" strokeWidth=".004" pointerEvents="none"/>}
 {r.map(([x,y],i)=><circle key={i} data-node={i} cx={x} cy={y} r={i===j?.013:.01} fill={i===j?'#185852':'white'} stroke="#185852" strokeWidth=".003"/>)}
 {mode==='省道'&&[center-mouth/2,center+mouth/2].map(u=><circle key={u} cx={a[0]+(b[0]-a[0])*u/100} cy={a[1]+(b[1]-a[1])*u/100} r=".01" stroke="white" strokeWidth=".002" fill="#ae3226" pointerEvents="none"/>)}
 {current.stitches?.map(([x,y],i)=>x[0]===y[0]?<g key={i} pointerEvents="none">{[x,y].map(e=><polyline key={e.join()} points={segment(e)} stroke="#ae3226" strokeDasharray=".007 .005" fill="none" strokeWidth=".004"/>)}</g>:null)}
 {!!path.length&&<g pointerEvents="none"><polyline points={path.join(' ')} stroke="#a64425" fill={inset?'#56788938':'none'} strokeWidth=".004"/>
 {path.map(([x,y],i)=><circle key={i} cx={x} cy={y} r=".008" fill="#a64425"/>)}</g>}
 {handles&&<g>
 <path d={'M'+a+' C'+handles[0]+' '+handles[1]+' '+tip} stroke="#ad4b20" fill="none" strokeWidth=".007"/>
 {handles.map(([x,y],k)=><g key={k}>
 <line x1={(k?tip:a)[0]} y1={(k?tip:a)[1]} x2={x} y2={y} stroke="#185852" strokeDasharray=".009 .006" strokeWidth=".003"/>
 <circle cx={x} cy={y} r=".014" fill="#185852" stroke="white" strokeWidth=".004"/>
 <circle data-grip={k} aria-label={'手柄 '+(k+1)} cx={x} cy={y} r=".029" fill="transparent" style={{cursor:'grab'}}/></g>)}
 </g>}
 </svg>}
 {handles&&<div className="paperTools">
 <button className="primary" onClick={()=>retouch?edit(()=>reshapeCurve(projectPattern,back,active,handles),index,j,true):joint(active,{bend:handles[0],handles})}>应用曲线</button>
 {prior&&<button onClick={()=>curveStart(!retouch)}>{retouch?'只改第一段':'调整整条曲线'}</button>}
 <button onClick={()=>reset(index,j)}>取消曲线</button>
 </div>}
 <p role="status">{message||advice}</p>
 </div><div className="paperColumn">
 <CuttingPreview panel={index} node={j} rear={back} key={'marker-'+cursor} t={projectPattern} apply={next=>edit(()=>next,index,j,true)}/>
 <GradePanel key={'grade-'+cursor} t={projectPattern} at={current.sections![index][j]} rear={back} locate={(i,k,f)=>{chooseRear(f);reset(i,k);show(false)}} apply={next=>edit(()=>next,index,j,true)}/>
 <h3>{split?(back?'背面':'正面'):''}衣片 · {rings.length} / 24</h3>
 <div className="paperTools">{rings.map((_,i)=><button key={i} aria-pressed={i===index} onClick={()=>reset(i)}>第 {i+1} 片</button>)}</div>
 <div className="paperTools">
 {mode==='调节点'&&<details style={{width:'100%'}}><summary>缝合 · {linked?.eased?'正背差量缝':mate==='rear'?'前后片相连':mate?'已接 '+caption(mate):'自由边'}</summary>
 <div className="paperTools">
 {mate?<button onClick={()=>joint(active,'release')}>拆开橙边</button>:<>
 {!current.assembly&&<button onClick={()=>joint(active,'join')}>{split?'缝到另一面重合边':'缝到同形背片'}</button>}
 {first?<button disabled={first.join()===active.join()} onClick={()=>edit(()=>sewEdge(current,active,first))}>缝到蓝边</button>:<button onClick={()=>mark({edge:active,t:current})}>记住橙边</button>}</>}
 {first&&<button onClick={()=>mark(undefined)}>取消配对</button>}
 </div>
 {mate&&(mate!=='rear'||linked?.eased)&&<div className="paperTools">
 <small>按另一条缝的长度调整橙边。确认无需保留吃势后再操作。</small>
 <button onClick={()=>edit(()=>matchLength(projectPattern,back,active),index,j,true)}>固定起点等长</button>
 <button onClick={()=>edit(()=>matchLength(projectPattern,back,active,true),index,j,true)}>固定终点等长</button>
 </div>}
 {split&&!mate&&<label>正背差量缝 · {back?'正面':'背面'}自由边
 <select aria-label="另一面自由边" value={choice} onChange={e=>{setChoice(e.target.value);setFlip(false)}}>
 <option value="">选择另一面的边</option>
 {candidates.map(e=><option key={e.join()} value={e.join()}>{caption(e)}</option>)}
 </select></label>}
 {sizes&&picked&&<div>
 <p>前片 {caption(picked.front)} · {+sizes.first.toFixed(4)} {sizes.unit}<br/>
 背片 {caption(picked.back)} · {+sizes.second.toFixed(4)} {sizes.unit}<br/>
 前减背 {+(sizes.first-sizes.second).toFixed(4)} {sizes.unit} · {((linked?.reverse??sizes.reverse)!==flip)?'反向':'同向'}对位</p>
 {paired&&<div className="paperTools">
 <button onClick={()=>setFlip(!flip)}>交换对位方向</button>
 <button onClick={()=>edit(()=>easeJoin(projectPattern,picked.front,picked.back,sizes.reverse!==flip),index,j,true)}>缝合不同长度</button>
 </div>}
 {linked&&!linked.eased&&<button onClick={()=>edit(()=>{
  return allowEase(projectPattern,linked.front,linked.back,linked.reverse)
 },index,j,true)}>改为差量缝</button>}
 {linked?.eased&&<>
 {['前片','背片'].map((s,i)=><label key={s}>{s}对位 · 从本边起点 {station[i]}%
 <input type="range" aria-label={s+'对位'} min={5} max={95} step={1} value={station[i]} onChange={e=>notch(i?[station[0],+e.target.value]:[+e.target.value,station[1]])}/></label>)}
 <button onClick={()=>joint(active,{notch:[station[0]/100,station[1]/100]},j+1)}>插入成对对位点</button>
 <p>分成两段分别缝合，节点将写入裁片与配对表。</p></>}
 {(paired||linked?.eased)&&<small>可分别调节两面的自由端点。与紫色边共用的点仍联动。差量过大可能变形，需复核吃势。</small>}
 </div>}
 {first?'已记住 '+caption(first)+'，点另一条边的起点再缝合。':'紫色虚线连接正背，蓝色指示配对边。可将两条自由边配对。'}
 </details>}
 <button disabled={!cursor} onClick={()=>go(cursor-1)}>上一步</button>
 <button disabled={cursor===history.length-1} onClick={()=>go(cursor+1)}>下一步</button>
 {mode==='省道'?<>
 <label>省口中心 {center}%<input type="range" aria-label="省口中心" min={mouth/2+2} max={98-mouth/2} value={center} onChange={e=>position(+e.target.value)}/></label>
 <label>省口占橙边 {mouth}%<input type="range" aria-label="省口宽度" min="4" max="60" step="2" value={mouth} onChange={e=>{const n=+e.target.value;width(n);position(Math.min(98-n/2,Math.max(2+n/2,center)))}}/></label>
 </>:inset||mode==='画新片'||mode==='分片'?<>
 {inset&&<>
 <button disabled={loop.length<3} onClick={()=>edit(()=>inlay(current,index,loop,false),index,0)}>剪空内部</button>
 <button disabled={loop.length<3} onClick={()=>edit(()=>inlay(current,index,loop,true),rings.length+1,0)}>独立镶片</button>
 </>}
 <button disabled={!trail.length} onClick={()=>draw(trail.slice(0,-1))}>退一点</button>
 {mode==='画新片'&&<button disabled={trail.length<3} onClick={()=>edit(()=>addPanel(current,trail),rings.length,0)}>闭合新片</button>}</>:<>
 <button onClick={()=>{if(mate==='rear')return joint(active,'insert',j+1);try{const {next,point}=insertStation(current,active);edit(()=>next,index,point[1])}catch(e){tell((e as Error).message)}}}>橙边插点</button>
 <button disabled={r.length<=3} onClick={()=>joint(active,'remove',Math.max(0,j-1))}>删去节点</button>
 <button disabled={!!current.assembly} onClick={()=>edit(()=>addPanel(current,r.map(([x,y])=>[1-x,y]).reverse() as XY[],index),rings.length,0)}>镜像复制整片</button>
 <button disabled={rings.length===1} onClick={()=>edit(()=>removePanel(current,index),0,0)}>剪去整片</button></>}
 </div>
 {current.finishes&&<details><summary>领边与下摆装饰</summary>
 {(['trim','hem'] as const).map(key=>{
  const edges=current.finishes![key],name=key==='trim'?['cut8','cut9'].includes(current.id)?'腰头':'领边':'下摆线'
  const has=edges.some(e=>e.join()===active.join())
  return <div key={key}>
   <button disabled={!has&&(current.finishes!.zones[index]!==0||!!mate||current.finishes![key==='trim'?'hem':'trim'].some(e=>e.join()===active.join()))} onClick={()=>edit(()=>({...current,finishes:{...current.finishes!,[key]:has?edges.filter(e=>e.join()!==active.join()):[...edges,active]}}))}>{has?'此边移除':'此边添加'}{name}</button>
   <button disabled={!edges.length} onClick={()=>edit(()=>({...current,finishes:{...current.finishes!,[key]:[]}}))}>解除整条{name}</button>
  </div>
 })}
 <small>沿分片线相连的领边可一起调深。选择衣身空闲边重新添加，领边和腰头随领口图层配色。解除下摆线会影响依赖它的横向分色。</small>
 </details>}
 {standard&&!split&&<label><input type="checkbox" checked={shallow} onChange={e=>setShallow(e.target.checked)}/> 保留浅后领{shallow&&(result.backPanels?' · 后领底 11.5%':' · 当前领边无法联动，将使用同形背片')}</label>}
 {!!current.finishes?.trim.length&&!['cut8','cut9'].includes(current.id)&&<>
 <label>领底位置 · 画板 {depth}%<input type="range" aria-label="领底位置" min={standard&&!cursor&&!split?"11":"8.5"} max="29" step=".1" value={depth} onChange={e=>neckDepth(+e.target.value)}/></label>
 {standard&&!cursor&&!split?<div className="paperTools">{['圆领','V 领','方领','船形领','平领'].map(s=><button key={s} onClick={()=>edit(()=>collar(initial,s,depth/100),0,1)}>{s}起稿</button>)}</div>:<button onClick={()=>edit(()=>neckDepthEdit(current,depth/100))}>调整当前领深</button>}</>}
 <label>节点　<select aria-label="剪裁节点" value={j} onChange={e=>reset(index,+e.target.value)}>{r.map((_,i)=><option key={i} value={i}>{i+1} / {r.length}</option>)}</select></label>
 <div className="paperTools">{['横向','纵向'].map((name,i)=><label key={name}>{name} {round(a[i]*100)}%
 <input type="range" aria-label={name+'位置'} value={a[i]} min="0" max="1" step=".001" onChange={e=>{
  const pt:XY=[...a];pt[i]=+e.target.value;joint(active,{move:pt})
 }}/></label>)}</div>
 <PanelTransform key={Number(back)+'-'+index+'-'+cursor} apply={(values,atNode)=>edit(()=>{
  const center=[0,1].map(k=>{const axis=r.map(v=>v[k]);return (Math.max(...axis)+Math.min(...axis))/2}) as XY
  return transformPanel(current,index,atNode?a:center,values)
 })}/>
 <details><summary>本片面料与经向</summary>
 <PanelMaterial key={Number(back)+'-'+index+'-'+cursor} index={index} initial={selected} color={p.parts[zone].color} kind={p.costs?.fabric??'纯棉平纹'} disabled={false} submit={v=>edit(()=>{
  const panelFabric=current.panelFabric?.slice()??rings.map(()=>null)
  panelFabric[index]=v
  return {...current,panelFabric}
 })}/></details>
 {status&&<p role="alert">应用将解除{status}。可退回上一步，或在应用后整次撤销。</p>}
 <p>{split?'紫色边联动正背。展开「缝合」改为差量缝，棕红虚线两侧可分别调点。画板以正面方向定位，背面预览左右镜像。':''}{current.finishes?'领边、下摆与袖色跟随裁片，分片面料优先。':''}已配对的边会同步分段，剪去整片会同时解除该片缝线。确认后可整次撤销。</p>
 <button className="primary" disabled={!cursor||!!trail.length||!!handles} onClick={()=>{if(!apply(ops))tell('未应用，请检查图层锁定和裁片边界')}}>{status?'解除上述细节并应用':'应用自由剪裁'}</button>
 </div></div>
}
