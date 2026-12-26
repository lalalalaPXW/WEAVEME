import {crossContacts,offsetChain,canOffset,chainGroup,spaceChains,defaultSpan} from './chainContact'
import {wireContacts,fitWire} from './linkMotion'
import {useMemo,useEffect,useRef,useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import {accessories,type Part} from '../modules/garments'
import {arrayBranch,earType,newRail,removeRail,starts,issue,layout,type Point,type Rail} from './rails'
import {attachFreeEnd,liftBranches,mirrorBranch,reverseRail} from './railConnections'
import {hingeBlock} from '../contracts/hinge'
import {BridgeBench} from './BridgeBench'
import {ProfileTool} from './ProfileTool'
import {Workbench} from './Workbench'
import {Jewel} from './Jewel'
import {ringOpening,planes,projectPoint,unproject,bounds,reflectRail,sculptNodes,simplifyStroke,type Plane} from './railEdit'
import {GaussianPanel} from './GaussianPanel'
import './rails.css'

type Props={item:Part,editing:boolean,urls:Record<string,string>,close:()=>void,apply:(label:string,rows:Rail[])=>boolean}
export function RailBench({item,editing,urls,close,apply}:Props){
 const modal=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 const pickRail=useRef<((x:number,y:number)=>number|undefined)|null>(null)
 const tap=useRef<{id:number,x:number,y:number}|null>(null)
 const [label,name]=useState(editing?item.label!:'耳坠')
 const [rows,replace]=useState<Rail[]>(editing?item.rails!:[])
 const [index,choose]=useState(0),[point,pick]=useState(0),[pen,draw]=useState(!rows.length)
 const [copies,count]=useState(3),[span,distribute]=useState(100),[radial,rotate]=useState(false)
 const [from,setFrom]=useState(defaultSpan.from),[to,setTo]=useState(defaultSpan.to)
 const [plane,look]=useState<Plane>('正视'),[range,spread]=useState(0)
 const [slot,select]=useState(-1),slide=useRef<number|null>(null)
 const dragSource=useRef<Rail|null>(null)
 const [guide,trace]=useState('')
 const [playing,play]=useState(false)
 const [removal,review]=useState(false)
 const [error,warn]=useState('')
 const drag=useRef<number|null>(null),trail=useRef<Point[]>([])
 type Snapshot={rows:Rail[],label:string,index:number,point:number}
 const [past,remember]=useState<Snapshot[]>([]),[future,redo]=useState<Snapshot[]>([])
 const dragging=useRef(false),pressed=useRef(false)
 const snapshot={rows,label,index,point}
 function set(next:Rail[]){
  if(!dragging.current)remember([...past,snapshot].slice(-50))
  dragging.current=pressed.current
  review(false);redo([]);replace(next)
 }
 function restore(back:boolean){
  const stack=back?past:future,prev=stack.at(-1)
  if(!prev)return
  remember(back?past.slice(0,-1):[...past,snapshot])
  redo(back?[...future,snapshot]:future.slice(0,-1))
  replace(prev.rows);name(prev.label);focus(prev.index);pick(prev.point);draw(!prev.rows.length)
  dragging.current=false
 }
 const r=rows[index],fault=issue(rows),ears=earType(label)
 const color=editing?item.color:'#ceb48c'
 const [dark,shade]=useState(()=>{
  const value=parseInt(color.slice(1),16)
  return (value>>16)*.21+((value>>8)&255)*.72+(value&255)*.07>150
 })
 const [detail,zoom]=useState(false)
 const box=useMemo(()=>{
  if(!detail||fault)return '-52 -52 104 104'
  const item=layout(rows,label).reverse().find(v=>v.i===index)
  if(!item)return '-52 -52 104 104'
  const center=item.path.getPointAt(.5)
  return [center.x-22,-center.y-22,44,44].join(' ')
 },[detail,rows,label,index,fault])
 const draft=editing?{...item,rails:rows}:{kind:'brooch',label,color,rails:rows} as Part
 useEffect(()=>{const el=modal.current!;el.showModal();return ()=>el.close()},[])
 function focus(i:number){review(false);select(-1);choose(i);pick(0);draw(false);warn('')}
 function append(row:Rail){
  set([...rows,row]);focus(rows.length)
 }
 function patch(change:Partial<Rail>){
  if(change.closed&&!r.closed&&r.loft?.some(s=>s.at===50)){warn('请先将 50% 处的放样截面移开，闭环的中点留给半程截面');return}
  const next=rows.slice()
  next[index]={...r,...change}
  if(next[index].closed||next[index].endAt!==undefined||change.parent===-1)delete next[index].pinEnd
  if(change.side&&change.side!=='双侧'){
   const branch=new Set([index])
   next.forEach((a,i)=>{if(branch.has(a.parent)||a.endParent!==undefined&&branch.has(a.endParent)){branch.add(i);next[i]={...a,side:change.side!}}})
  }
  set(next);warn('')
 }
 function change(i:number,p:Point){patch({nodes:sculptNodes(dragSource.current??r,i,p,range)})}
 function mirror(complete:boolean){
  try{patch(reflectRail(r,plane,complete));draw(false)}catch(e){warn((e as Error).message)}
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(!e.currentTarget.hasPointerCapture(e.pointerId))return
  const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  if(slide.current!==null&&r.loft&&path){
   const k=slide.current,original=r.loft[k].at
   let at=original,best=Infinity
   for(let t=1;t<100;t++){
    if(r.closed&&t===50||r.loft.some((s,i)=>i!==k&&s.at===t))continue
    const v=path.getPointAt(t/100),[u,w]=projectPoint([v.x,-v.y,v.z],plane)
    const d=(u-x)**2+(w-y)**2+.002*(original-t)**2
    if(d<best){best=d;at=t}
   }
   if(at!==original)patch({loft:r.loft.map((s,i)=>i===k?{...s,at}:s)})
   return
  }
  if(drag.current===null)return
  const limit=(v:number)=>Math.max(-50,Math.min(50,Math.round(v*2)/2))
  const pt=unproject(limit(x),limit(y),plane,pen?undefined:r.nodes[drag.current])
  if(!pen){change(drag.current,pt);return}
  const samples=trail.current,last=samples.at(-1)
  if(last&&Math.hypot(last[0]-pt[0],last[1]-pt[1],last[2]-pt[2])<3||samples.length>=640)return
  samples.push(pt)
  if(samples.length<2)return
  const nodes=simplifyStroke(samples)
  if(r)patch({nodes,closed:false,widths:undefined,smoothness:undefined,nurbs:undefined})
  else set([{...newRail('曲线'),nodes}])
 }
 function start(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary||drag.current!==null)return
  const station=(e.target as SVGElement).dataset.station
  if(!pen&&station!==undefined){
   select(+station);slide.current=+station
   e.currentTarget.setPointerCapture(e.pointerId);return
  }
  const n=(e.target as SVGElement).dataset.node
  if(!pen&&n===undefined)return
  dragSource.current=r
  drag.current=pen?0:Number(n)
  pick(drag.current);e.currentTarget.setPointerCapture(e.pointerId)
  if(pen){trail.current=[];move(e)}
 }
 function slider(title:string,v:number,min:number,max:number,step:number,act:(v:number)=>void,suffix=''){
  return <label>{title} · {+v.toFixed(2)}{suffix}<input type="range" aria-label={title} value={v} min={min} max={max} step={step} onChange={e=>act(+e.target.value)}/></label>
 }
 const p=r?.nodes[point],path=r&&!fault?layout([{...r,parent:-1,endAt:undefined,endParent:undefined,angle:0,tilt:0,pitch:0,side:'双侧',scale:1}])[0].curve:null
 const opening=r&&ringOpening(r)
 const block=r?hingeBlock(rows,index):''
 const interference=useMemo(()=>fault?0:wireContacts(rows,label,index),[fault,rows,label,index])
 const conflicts=useMemo(()=>fault?[]:crossContacts(rows,label),[fault,rows,label])
 const group=chainGroup(rows,index)
 const swinging=rows.some(v=>v.swingLimit)
 const parent=rows[r?.parent]
 const terminal=r?.endParent!==undefined?rows[r.endParent]:parent
 const children=rows.flatMap((v,i)=>v.parent===index||v.endParent===index?[i+1]:[])
 function remove(lift:boolean){
  try{
   set(lift?liftBranches(rows,index):removeRail(rows,index))
   focus(0);if(rows.length===1)draw(true)
  }catch(e){warn((e as Error).message)}
 }
 return createPortal(<dialog ref={modal} onPointerDownCapture={()=>{pressed.current=true;dragging.current=false}}
 onPointerUpCapture={()=>{pressed.current=false;dragging.current=false}}
 onPointerCancel={()=>{pressed.current=false;dragging.current=false}} onKeyDownCapture={e=>{
  dragging.current=false
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopPropagation();restore(!e.shiftKey)}
 }} onCancel={close} aria-label="自由结构" className="gemBench radialBench railBench">
 <header><h2>自由结构　{editing?label:<select aria-label="首饰类别" value={label} onChange={e=>{
  name(e.target.value)
  set(earType(e.target.value)?rows:rows.map(a=>({...a,side:'双侧'})))
 }}>{accessories.map(s=><option key={s}>{s}</option>)}</select>}</h2><button onClick={close}>取消　×</button></header>
 <div className="lap">
 <section><div className="cutStarts"><h3>整件预览</h3>
 <button disabled={!past.length} onClick={()=>restore(true)}>撤回一步</button>
 <button disabled={!future.length} onClick={()=>restore(false)}>恢复一步</button>
 <button aria-pressed={dark} onClick={()=>shade(!dark)}>深色底</button>
 {!fault&&<button className="focusWire" aria-pressed={detail} onClick={()=>zoom(!detail)}>{detail?'查看整件':'放大选段'}</button>}</div>
 <div className="proofSurface" data-dark={dark} onPointerDownCapture={e=>{
  tap.current=e.isPrimary&&e.button===0&&(e.target as Element).closest('svg')===svg.current?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
 }} onPointerUpCapture={e=>{
  const start=tap.current;tap.current=null
  if(!start||e.pointerId!==start.id||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return
  if(modal.current?.querySelector('[data-drawing="true"]')){warn('请先完成截面绘制');return}
  const fallback=e.currentTarget.querySelector('canvas')?.dataset.ready!=='1'
  const node=(e.target as Element).closest('[data-rail]')
  const id=fallback&&node?Number(node.getAttribute('data-rail')):pickRail.current?.(e.clientX,e.clientY)
  if(id!==undefined&&rows[id])focus(id)
 }}>{!fault?<><Workbench swing={swinging&&playing} pickRail={pickRail} tools part={draft} svg={svg} urls={urls}/>
 <svg ref={svg} width="100%" height="100%" viewBox={box}><Jewel a={draft}/></svg></>:<div className="railEmpty">{fault}</div>}</div>
 <p>点预览中的部件切换路径。{ears?'左右按画板方向显示。':'类别用于试戴定位。'}</p>
 {r&&<label className="railPicker">当前路径<select aria-label="切换路径" value={index} onChange={e=>focus(Number(e.target.value))}>
 {rows.map((row,i)=><option key={i} value={i}>{i+1} · {row.mode}{row.parent>=0?' ↳ '+(row.parent+1):''}{row.endParent!==undefined?' ⇢ '+(row.endParent+1):''}{row.side!=='双侧'?' '+row.side:''}</option>)}
 </select></label>}
 {!!conflicts.length&&<div className="hingeControl">
 <small>跨链干涉 · {conflicts.map(v=>(v.side<0?'左':v.side>0?'右':'')+'路径 '+(v.first+1)+' 与 '+(v.second+1)).join('、')}。请选中冲突的末端垂链调整挂点。</small>
 {canOffset(rows,index)&&conflicts.some(v=>v.first===index||v.second===index)&&<button onClick={()=>{
  try{patch({at:offsetChain(rows,label,index)});warn('')}catch(e){warn((e as Error).message)}
 }}>错开冲突挂点</button>}
 </div>}
 {parent&&<div className="hingeControl">
 <label title={block}><input type="checkbox" disabled={!!block&&!r.swingLimit} checked={!!r.swingLimit} onChange={e=>{
  patch(e.target.checked?{swingLimit:32}:{swingLimit:undefined,bendLimit:undefined});play(e.target.checked)
 }}/> 单支点摆动</label>
 {block&&<small>{block}</small>}
 {r.mode==='链条'&&!r.closed&&<label><input type="checkbox" disabled={!!(children.length||block)&&!r.bendLimit} checked={!!r.bendLimit} onChange={e=>{
  patch(e.target.checked?{swingLimit:r.swingLimit??32,bendLimit:16}:{bendLimit:undefined});play(e.target.checked)
 }}/> 逐节摆动</label>}
 {!!interference&&<><small>静态线材有 {interference} 处干涉，暂停逐节运动。请收细线材或改形。</small>
 <button onClick={()=>{try{patch({radius:fitWire(rows,label,index)})}catch(e){warn((e as Error).message)}}}>收细至无干涉</button></>}
 {r.bendLimit&&rows.length<12&&<button onClick={()=>{
  try{
   const next=[...rows,{...r}]
   next[rows.length].at=offsetChain(next,label,rows.length)
   set(next);focus(rows.length)
  }catch(e){warn((e as Error).message)}
 }}>复制垂链并错开挂点</button>}
 {!fault&&group.length>1&&<details>
 <summary>同桥均排 · {group.length} 条垂链</summary>
 <small>按当前顺序沿上级曲线等距挂接。只移动同侧末端链，保留链形和摆幅。</small>
 {slider('均排起点',from,0,99,1,setFrom,'%')}
 {slider('均排终点',to,1,100,1,setTo,'%')}
 <button onClick={()=>{
  try{set(spaceChains(rows,label,index,from,to));warn('')}catch(e){warn((e as Error).message)}
 }}>均匀排列垂链</button>
 <small>{group.map(i=>'路径 '+(i+1)+' · '+Number((rows[i].at*100).toFixed(2))+'%').join('　')}</small>
 </details>}
 {r.bendLimit&&slider('节间弯角',r.bendLimit,2,35,1,bendLimit=>patch({bendLimit}),'°')}
 {r.swingLimit&&slider('摆动上限',r.swingLimit,5,60,1,swingLimit=>patch({swingLimit}),'°')}
 </div>}
 {swinging&&<><button aria-pressed={playing} onClick={()=>play(!playing)}>{playing?'停止摆动并复位':'预演摆动'}</button>
 <small>{rows.some(v=>v.bendLimit)?'末端垂链逐节摆动。同侧链条接触时回退相关分支，保留挂点。':'支点随上级转动。开放的末端垂链可启用逐节摆动。'}</small></>}
 {rows.length>0&&!fault&&<BridgeBench key={rows.length} rows={rows} label={label} add={append} replace={set} warn={warn}/>}
 <div className="cutStarts railList">{rows.map((row,i)=><button key={i} aria-pressed={index===i} onClick={()=>focus(i)}>{i+1} · {row.mode}{row.parent>=0?' ↳ '+(row.parent+1):''}{row.endParent!==undefined?' ⇢ '+(row.endParent+1):''}{row.side!=='双侧'?' '+row.side:''}</button>)}</div>
 </section>
 <section><h3>手绘或添加路径　{rows.length} / 12</h3>
 <GaussianPanel trace={url=>{trace(url);look('正视')}}/>
 {guide&&<><small>底图仅本次描线可见，工程保存路径。</small><button onClick={()=>trace('')}>移除描线底图</button></>}
 <div className="cutStarts">{starts.map(s=><button key={s} disabled={rows.length>=12} onClick={()=>append(newRail(s,rows,r?index:-1))}>＋ {s}</button>)}</div>
 <div className="cutStarts">{planes.map(v=><button key={v} aria-pressed={plane===v} onClick={()=>look(v)}>{v}</button>)}
 <small>{plane==='正视'?'横 X · 纵 Y':plane==='侧视'?'深 Z · 纵 Y':'横 X · 深 Z'}</small></div>
 <svg aria-label="路径画板" viewBox="-55 -55 110 110" onPointerDown={start} onPointerMove={move}
 onLostPointerCapture={()=>{slide.current=null;drag.current=null;dragSource.current=null;if(pen&&trail.current.length>=2)draw(false)}}>
 {plane!=='正视'&&<rect x={plane==='侧视'?-25:-50} y={plane==='侧视'?-50:-25} width={plane==='侧视'?50:100} height={plane==='侧视'?100:50} fill="#e8efec"/>}
 {guide&&plane==='正视'&&<image x="-50" y="-50" width={100} height={100} href={guide} opacity={.58} pointerEvents="none"/>}
 <path d="M-50 0H50 M0 -50V50" stroke="#d6d2cd" strokeDasharray="2 2" strokeWidth=".5"/>
 {r?.nurbs&&<polyline points={r.nodes.map(v=>projectPoint(v,plane).join(',')).join(' ')} fill="none" stroke="#688881" strokeDasharray="1 1" strokeWidth=".4"/>}
 {path&&<path d={path.getPoints(144).map(({x,y,z},i)=>(i?'L':'M')+projectPoint([x,-y,z],plane).join(' ')).join(' ')} stroke={r.color??color} fill="none" strokeWidth="2"/>}
 {r?.nodes.map((node,i)=><circle key={i} data-node={i} cx={projectPoint(node,plane)[0]} cy={projectPoint(node,plane)[1]} r="2.2" fill={i===point?'#175853':'white'} stroke="#175853" strokeWidth=".5"/>)}
 {path&&!pen&&slot>=0&&(r.mode==='圆线'||r.mode==='扁带')&&r.loft?.map(({at},i)=>{
  const {x,y,z}=path.getPointAt(at/100),[u,v]=projectPoint([x,-y,z],plane)
  return <g key={i} transform={'translate('+u+' '+v+')'}>
   <circle data-station={i} r="4.2" stroke="white" strokeWidth=".6" fill={i===slot?'#9e4514':'#155552'}/>
   <text fontSize="4.6" textAnchor="middle" y="1.5" fill="white" pointerEvents="none">{i+1}</text>
  </g>
 })}
 {!r&&<text textAnchor="middle" y="-6" fill="#756e68" fontSize="5">按住绘制第一条线</text>}
 </svg>
 {!pen&&!!r?.loft?.length&&(r.mode==='圆线'||r.mode==='扁带')&&<div className="cutStarts">
 <button aria-pressed={slot>=0} onClick={()=>select(slot>=0?-1:0)}>{slot>=0?'返回节点编辑':'拖动放样截面'}</button>
 {slot>=0&&r.loft[slot]&&<small>沿线拖动编号 · 截面 {slot+1} 在 {r.loft[slot].at}%</small>}</div>}
 <div className="cutStarts"><button aria-pressed={pen} disabled={!r} onClick={()=>draw(!pen)}>{pen?'手绘中':'重画当前线'}</button>
 <button disabled={rows.length>=12||!r} onClick={()=>{append(newRail('曲线',rows,index));draw(true)}}>新画分支</button>
 {p&&<><button disabled={r.nodes.length>=32} onClick={()=>{
  const next=r.nodes.slice(),other=next[point+1]??next[r.closed?0:point-1],at=point===next.length-1&&!r.closed?point:point+1
  next.splice(at,0,p.map((v,i)=>(v+other[i])/2) as Point);const widths=r.widths?.slice();widths?.splice(at,0,r.widths![point]);const smoothness=r.smoothness?.slice();smoothness?.splice(at,0,r.smoothness![point]);const nurbs=r.nurbs?.slice();nurbs?.splice(at,0,r.nurbs![point]);patch({nodes:next,widths,smoothness,nurbs});pick(at)
 }}>插点</button>
 <button disabled={r.nodes.length<=(r.closed?3:2)} onClick={()=>{patch({nurbs:r.nurbs?.filter((_,j)=>j!==point),smoothness:r.smoothness?.filter((_,j)=>j!==point),widths:r.widths?.filter((_,j)=>j!==point),nodes:r.nodes.filter((_,j)=>j!==point)});pick(0)}}>删点</button></>}</div>
 {p&&<>
 <div className="cutStarts"><button onClick={()=>mirror(false)}>沿中线翻转</button>
 <button disabled={r.closed||r.endAt!==undefined} onClick={()=>mirror(true)}>镜像补全闭环</button>
 <label>节点 <select aria-label="选择路径节点" value={point} onChange={e=>pick(+e.target.value)}>
 {r.nodes.map((_,i)=><option key={i} value={i}>{i+1} / {r.nodes.length}</option>)}</select></label></div>
 <div className="railCoords">{['X','Y','Z'].map((v,k)=><label key={v}>{v}
 <input type="number" aria-label={'节点坐标 '+v} key={point+'-'+p[k]} defaultValue={+p[k].toFixed(4)} min={-bounds[k]} max={bounds[k]} step="any"
 onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
 onBlur={e=>{
  const el=e.currentTarget
  if(el.value===el.defaultValue)return
  if(!el.value||!el.validity.valid){el.value=el.defaultValue;warn(v+' 范围为 ±'+bounds[k]);return}
  const next:Point=[...p];next[k]=el.valueAsNumber;change(point,next)
 }}/></label>)}</div>
 <label><input type="checkbox" checked={!!r.nurbs} onChange={e=>patch({nurbs:e.target.checked?r.nodes.map(()=>1):undefined})}/>NURBS 控制线</label>
 {r.nurbs?<>{slider('控制点权重',r.nurbs[point],.1,10,.1,v=>patch({nurbs:r.nurbs!.map((w,i)=>i===point?v:w)}))}
 <small>权重越大，曲线越靠近该点。闭合时保持挂接点位置，关闭可恢复原曲线。</small>
 <button onClick={()=>patch({nurbs:r.nodes.map(()=>1)})}>重置全部权重</button></>:<>
 {slider('节点圆滑度',(r.smoothness?.[point]??1)*100,0,100,1,v=>patch({smoothness:r.nodes.map((_,i)=>i===point?v/100:r.smoothness?.[i]??1)}),'%')}
 <div className="cutStarts"><button onClick={()=>patch({smoothness:r.nodes.map(()=>0)})}>整条折线</button>
 <button onClick={()=>patch({smoothness:undefined})}>整条圆滑</button></div></>}
 {slider('联动两侧节点数',range,0,8,1,spread)}
 </>}
 {p&&slider('节点 '+(point+1)+' 前后',p[2],-25,25,.5,z=>change(point,[p[0],p[1],z]))}
 {p&&(r.mode==='圆线'||r.mode==='扁带')&&slider('节点 '+(point+1)+' 宽度',(r.widths?.[point]??1)*100,25,200,1,v=>patch({widths:r.nodes.map((_,j)=>j===point?v/100:r.widths?.[j]??1)}),'%')}
 <small>切换视图拖点，保留第三轴坐标。画半边后沿画板竖中线补全。调整联动范围可带动邻点。坐标为挂接前的相对值。</small>
 </section>
 <section><h3>{r?'路径 '+(index+1)+' · 外形与连接':'路径属性'}</h3>
 {!r?<p>画一条线，随时切换成圆线、扁带、链条或串珠。也可以先加一个素环，再从环上任意位置接出分支。</p>:<>
 <div className="cutStarts">{(['圆线','扁带','链条','串珠'] as const).map(mode=><button key={mode} aria-pressed={r.mode===mode} onClick={()=>patch({mode,count:r.closed&&mode==='链条'?r.count+r.count%2:r.count})}>{mode}</button>)}</div>
 <ProfileTool key={index} r={r} patch={patch} slot={slot} select={select}/>
 <div className="railRow"><select aria-label="路径材质" value={r.finish} onChange={e=>patch({finish:e.target.value as Rail['finish']})}>
 {['金属','拉丝金','珐琅','珍珠','面料','翡翠'].map(s=><option key={s}>{s}</option>)}</select>
 <input type="color" aria-label="路径颜色" value={r.color??color} onChange={e=>patch({color:e.target.value})}/>
 <button disabled={!r.color} onClick={()=>patch({color:undefined})}>随主色</button></div>
 <div className="railRow">
 <label><input type="checkbox" disabled={r.nodes.length<3} checked={r.closed} onChange={e=>patch({closed:e.target.checked,endAt:undefined,endParent:undefined,count:e.target.checked&&r.mode==='链条'?r.count+r.count%2:r.count})}/> 闭合</label>
 {ears&&<select aria-label="显示侧" value={r.side} onChange={e=>patch({side:e.target.value as Rail['side']})}>
 {['双侧','左侧','右侧'].map(s=><option key={s} disabled={[parent,terminal].some(v=>v&&v.side!=='双侧'&&s!==v.side)}>{s}</option>)}</select>}</div>
 {opening&&<>
 {slider('环口角度',opening.degrees,0,180,1,value=>patch(opening.open(value)),'°')}
 <small>0° 闭合。按节点极角调整开口，保留各点半径、深度和截面。</small>
 </>}
 {index>0&&<label>挂接　<select aria-label="挂接路径" value={r.parent} onChange={e=>{
  const parent=+e.target.value,base=rows[parent];patch({parent,bendLimit:parent<0?undefined:r.bendLimit,swingLimit:parent<0?undefined:r.swingLimit,endAt:undefined,endParent:undefined,at:base?.closed ? .5 : 1,side:base&&base.side!=='双侧'?base.side:r.side})
 }}><option value={-1}>独立放置</option>{rows.slice(0,index).map((a,j)=><option key={j} value={j}>路径 {j+1} · {a.mode}</option>)}</select></label>}
 {parent&&(parent.mode==='链条'||r.mode==='链条'||terminal?.mode==='链条')&&<>
 <label><input type="checkbox" checked={!!r.joinRadius} onChange={e=>patch({joinRadius:e.target.checked?.45:undefined})}/> 连接到链节线材</label>
 {r.joinRadius&&slider('连接杆半径',r.joinRadius,.1,2,.05,joinRadius=>patch({joinRadius}))}
 <small>连接杆随链节和挂点移动。开启单支点摆动可预演整个分支。</small>
 </>}
 {parent&&slider('挂接位置',r.at*100,0,100,1,n=>patch({at:n/100}),'%')}
 {parent&&!r.closed&&r.endAt===undefined&&<div className="paperTools">
 <button onClick={()=>patch({pinEnd:r.pinEnd?undefined:true})}>换端挂接</button><small>当前挂在{r.pinEnd?'终点':'起点'}</small></div>}
 {parent&&!r.closed&&<label><input type="checkbox" checked={r.endAt!==undefined} onChange={e=>patch(e.target.checked?attachFreeEnd(r,r.parent,r.at>=.5?r.at-.35:r.at+.35):{endParent:undefined,endAt:undefined})}/> {r.pinEnd?'起点':'末端'}也接回上级路径</label>}
 {parent&&r.endAt!==undefined&&index>1&&<>
 <label>末端挂接　<select aria-label="末端挂接路径" value={r.endParent??r.parent} onChange={e=>{
  const id=Number(e.target.value)
  patch({endParent:id===r.parent?undefined:id,joinRadius:rows[id].mode==='链条'?r.joinRadius??.45:r.joinRadius})
 }}>{rows.slice(0,index).map((a,j)=><option key={j} disabled={a.side!=='双侧'&&a.side!==r.side} value={j}>路径 {j+1} · {a.mode}</option>)}</select></label>
 <small>可跨两条路径搭桥。两端按各自路径的弧长跟随，倒转时交换挂点。</small>
 </>}
 {parent&&r.endAt!==undefined&&slider('末端挂接位置',r.endAt*100,0,100,1,n=>patch({endAt:n/100}),'%')}
 {slider('部件比例',r.scale*100,10,150,1,n=>patch({scale:n/100}),'%')}
 {slider('旋转角度',r.angle,-180,180,1,angle=>patch({angle}),'°')}
 <details><summary>立体转向</summary>
 {slider('左右翻转',r.tilt??0,-180,180,1,tilt=>patch({tilt}),'°')}
 {slider('前后倾斜',r.pitch??0,-180,180,1,pitch=>patch({pitch}),'°')}
 </details>
 {slider(r.mode==='链条'?'链线粗细':r.mode==='串珠'?'珠半径':r.mode==='扁带'?'带半宽':'线半径',r.radius,.4,6,r.mode==='链条'?.01:.1,radius=>patch({radius}))}
 {(r.mode==='链条'||r.mode==='串珠')&&slider(r.mode==='串珠'?'珠数':'链节数',r.count,2,64,r.closed&&r.mode==='链条'?2:1,count=>patch({count}))}
 {r.mode==='链条'&&slider('链节宽长比',r.aspect,.3,1,.01,aspect=>patch({aspect}))}
 <div className="cutStarts">
 {parent&&<details style={{width:'100%'}}><summary>沿上级路径阵列</summary>
 {slider('总组数',copies,2,11,1,count)}
 {slider('分布范围',span,-100,100,1,distribute,'%')}
 <label><input type="checkbox" checked={radial} onChange={e=>rotate(e.target.checked)}/> 随分布角度旋转</label>
 <p>从当前挂点开始，连同子路径复制。闭环铺满一圈时自动避开起点。</p>
 <button onClick={()=>{try{set(arrayBranch(rows,index,copies,span/100,radial));warn('')}catch(e){warn((e as Error).message)}}}>生成可编辑分支</button></details>}
 <button disabled={rows.length>=12} onClick={()=>append({...r,angle:r.angle>160?r.angle-20:r.angle+20})}>复制路径</button>

 <button disabled={rows.length>=12} onClick={()=>{
  try{set(mirrorBranch(rows,index,plane));focus(rows.length)}catch(e){warn((e as Error).message)}
 }}>镜像复制分支</button>
 <button onClick={()=>{set(reverseRail(rows,index));focus(index)}}>倒转起点</button>
 <button onClick={()=>children.length?review(true):remove(false)}>移除路径</button></div>
 <small>镜像按当前视图翻转，挂点移到上级弧长的对称位置。倒转只改变绘制方向，保留原挂点。要改挂另一头，请用「换端挂接」。</small>
 {removal&&<div role="alert"><p>路径 {children.join('、')} 挂在此处。移除起点上级会解除两端，移除末端上级只松开末端。也可按原比例转挂到上一级。位置会变化，可撤回。</p>
 <button onClick={()=>review(false)}>取消移除</button>
 {parent&&<button onClick={()=>remove(true)}>转挂到路径 {r.parent+1} 并移除</button>}
 <button onClick={()=>remove(false)}>解除挂接并移除</button></div>}
 </>}
 </section></div>
 <footer><span role="status">{fault||error||'预览自动适配画板，尺寸为相对值。应用后可一次撤销。'}</span>
 <button className="primary" disabled={!!fault||removal} onClick={()=>{const drawing=modal.current?.querySelector<HTMLDetailsElement>('details[data-drawing="true"]')
 if(drawing){drawing.open=true;drawing.scrollIntoView({block:'center'});warn('请先闭合截面轮廓或取消绘制');return}
 if(apply(label,rows))close();else warn('未应用，请检查工程或锁定状态')}}>应用自由结构</button></footer>
 </dialog>,document.body)
}
