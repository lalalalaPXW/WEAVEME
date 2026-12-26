import {useState,useEffect,useRef,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import type {Part} from '../modules/garments'
import {drillPlan} from '../contracts/drill'
import {roundBand,type Station} from '../contracts/ringSeats'
import {type Drop,type Node,type Band,dropStyle,wirePath,shankStyle,shanks,drops} from './contour'
import {Workbench} from './Workbench'
import {Jewel} from './Jewel'
import {defaultBand} from './RingBand'
import './contour.css'

const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
const tenth=(v:number)=>Math.round(v*10)/10
function local(e:PointerEvent<SVGSVGElement>){
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
 return {x:tenth(p.x),y:tenth(p.y)}
}
function slider(name:string,v:number,min:number,max:number,step:number,change:(n:number)=>void,suffix=''){
 return <label>{name} · {v}{suffix}<input type="range" aria-label={name} value={v} min={min} max={max} step={step} onChange={e=>change(+e.target.value)}/></label>
}
export function ContourBench({a,urls,save,close}:{a:Part,urls:Record<string,string>,save:(patch:Partial<Part>)=>boolean,close:()=>void}){
 const ring=a.label==='戒指',title=ring?'自由戒身':'自由耳坠'
 const dialog=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 const active=useRef<number|null>(null),trail=useRef<Node[]>([])
 const [band,setBand]=useState<Band>(a.band??defaultBand),[drop,setDrop]=useState<Drop>(a.earPath??dropStyle('素环'))
 const [index,select]=useState(0),[sync,pair]=useState(true),[draw,pen]=useState(false)
 const [error,warn]=useState('')
 useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[])
 const parts=band.contour??roundBand(),node=parts[index],pt=drop.nodes[index]
 const patch=ring?{band,widthMm:null}:{earPath:drop,widthMm:null}
 const draft={...a,...patch}
 const issue=ring&&a.ringSet?drillPlan(draft).warning:''
 function station(i:number,delta:Partial<Station>){
  setBand({...band,contour:parts.map((v,j)=>j===i||sync&&j===(12-i)%12?{...v,...delta}:v)})
 }
 function move(i:number,p:Node){
  setDrop({...drop,nodes:drop.nodes.map((n,j)=>i===j?p:n)})
 }
 function drag(e:PointerEvent<SVGSVGElement>){
  const i=active.current
  if(i===null||!e.currentTarget.hasPointerCapture(e.pointerId))return
  const {x,y}=local(e)
  if(ring){
   const angle=i*Math.PI/6
   station(i,{wall:clamp(Math.round((x*Math.sin(angle)-y*Math.cos(angle)-23)*10),55,250)})
  }else{
   const next:Node=[clamp(x,-17,17),clamp(y,2,64),draw?0:drop.nodes[i][2]]
   if(!draw)return move(i,next)
   const path=trail.current,last=path.at(-1)
   if(last&&Math.hypot(last[0]-next[0],last[1]-next[1])<2)return
   if(path.length>=720)return
   path.push(next)
   if(path.length>=2){
    const n=Math.min(24,path.length)
    setDrop({...drop,nodes:Array.from({length:n},(_,j)=>path[Math.round(j*(path.length-1)/(n-1))])})
   }
  }
 }
 function start(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary||active.current!==null)return
  const n=(e.target as SVGElement).dataset.handle
  if(!draw&&n===undefined)return
  active.current=draw?0:Number(n)
  select(active.current);e.currentTarget.setPointerCapture(e.pointerId)
  if(draw){trail.current=[];drag(e)}
 }
 const vertices=parts.map((v,i)=>{
  const angle=i*Math.PI/6,r=23+v.wall/10
  return [r*Math.sin(angle),-r*Math.cos(angle)]
 })
 function handle(x:number,y:number,i:number){
  return <circle key={i} data-handle={i} cx={x} cy={y} r={ring?2.75:1.9} fill={i===index?'#185852':'white'} stroke="#185852" strokeWidth=".45"/>
 }
 return createPortal(<dialog ref={dialog} className="gemBench radialBench contourBench" aria-label={title} onCancel={close}>
 <header><h2>{title}</h2><button onClick={close}>取消　×</button></header>
 <div className="lap">
 <section><h3>整件预览</h3>
 <div className="proofSurface"><Workbench tools part={draft} svg={svg} urls={urls}/>
 <svg ref={svg} width="100%" height="100%" viewBox="-52 -52 104 104"><Jewel a={draft}/></svg></div>
 <p>{ring?'内孔保持圆形，外壁可逐段改变。转到侧面检查带宽、起伏和镶位。':'从耳针向下画线，末端可选挂宝石。转到侧面检查前后弯曲。'}</p>
 </section>
 <section><h3>{ring?'戒身外轮廓':'右耳线条'}</h3>
 <div className="cutStarts">{(ring?shanks:drops).map(name=><button key={name} onClick={()=>{
  select(0);pen(false)
  if(ring)setBand({...band,contour:shankStyle(name)})
  else setDrop(dropStyle(name))
 }}>{name}</button>)}</div>
 <svg aria-label={title+'控制点'} viewBox={ring?'-54 -54 108 108':'-30 -6 60 78'} onPointerDown={start} onPointerMove={drag}
 onLostPointerCapture={()=>{active.current=null;if(draw&&trail.current.length>=2)pen(false)}}>
 {ring?<><polygon points={vertices.map(p=>p.join(',')).join(' ')} fill={a.color} fillOpacity=".55" stroke={a.color}/>
 <circle r="23" fill="#f7f6f3"/>{vertices.map(([x,y],i)=><line key={i} x1={x} y1={y} x2={x*23/Math.hypot(x,y)} y2={y*23/Math.hypot(x,y)} stroke="white" strokeWidth=".5"/>)}
 {vertices.map(([x,y],i)=>handle(x,y,i))}</>:<>
 <path d="M0 0V67" stroke="#cfcac6" strokeDasharray="1 1" strokeWidth=".3"/>
 <path d={wirePath(drop)} fill="none" stroke={a.color} strokeWidth={drop.wire*2} strokeLinecap="round"/>
 <circle r="2.1" fill={a.color}/>{drop.nodes.map(([x,y],i)=>handle(x,y,i))}</>}
 </svg>
 {ring?<label><input type="checkbox" checked={sync} onChange={e=>pair(e.target.checked)}/> 同步左右节点</label>:
 <div className="cutStarts"><button className={draw?'sel':''} aria-pressed={draw} onClick={()=>pen(!draw)}>{draw?'退出手绘':'手绘整条耳线'}</button>
 <button disabled={drop.nodes.length>=24||draw} onClick={()=>{
  const next=drop.nodes.slice(),prev=next[index-1]??[0,0,0]
  next.splice(index,0,pt.map((v,i)=>Math.max(i===1?2:-17,tenth((prev[i]+v)/2))) as Node)
  setDrop({...drop,nodes:next})
 }}>插入前点</button>
 <button disabled={drop.nodes.length<=2||draw} onClick={()=>{setDrop({...drop,nodes:drop.nodes.filter((_,i)=>i!==index)});select(Math.max(0,index-1))}}>删除点</button></div>}
 <small>{ring?'拖动白点控制壁厚。图中放大了厚度变化，比例见整件预览。':draw?'在画板上按住绘制，放开后替换当前线条。':'可拖动白点，也可用右侧滑杆微调。'}</small>
 </section>
 <section><h3>节点 {index+1} / {ring?12:drop.nodes.length}</h3>
 <div className="cutStarts">{(ring?parts:drop.nodes).map((_,i)=><button key={i} aria-label={'选择节点 '+(i+1)} aria-pressed={index===i} onClick={()=>select(i)}>{i+1}</button>)}</div>
 {ring?<>
 {slider('局部壁厚',node.wall,55,250,1,wall=>station(index,{wall}),'%')}
 {slider('局部带宽',node.breadth,55,200,1,breadth=>station(index,{breadth}),'%')}
 {slider('轴向偏移',node.shift,-4,4,.1,shift=>station(index,{shift}),' mm')}
 <p>此处壁厚 {(node.wall*band.thickness/100).toFixed(2)} mm，带宽 {(node.breadth*band.width/100).toFixed(2)} mm。镶位随外壁和偏移调整。制作前需复核干涉和壁厚。</p>
 <button onClick={()=>setBand({...band,contour:undefined})}>恢复圆戒身</button>
 </>:<>
 {(['横向位置','垂直位置','前后弯曲'] as const).map((name,i)=><div key={i}>{slider(name,pt[i],[-17,2,-12][i],[17,64,12][i],.1,v=>move(index,pt.map((n,j)=>i===j?v:n) as Node))}</div>)}
 {slider('耳线半径',drop.wire,.6,3,.05,wire=>setDrop({...drop,wire}))}
 <label><input type="checkbox" checked={drop.post!==false} onChange={e=>setDrop({...drop,post:e.target.checked})}/> 顶部圆珠</label>
 {slider('坠石半径',drop.stone,0,14,.5,stone=>setDrop({...drop,stone}))}
 <label><input type="checkbox" checked={drop.closed} onChange={e=>setDrop({...drop,closed:e.target.checked})}/> 闭合成环</label>
 <label><input type="checkbox" checked={drop.mirror} onChange={e=>setDrop({...drop,mirror:e.target.checked})}/> 左右镜像</label>
 <small>耳线尺寸为画板相对值。坠石半径设为 0 可只保留金属线。</small>
 </>}
 </section></div>
 <footer><span role="status">{issue||error||'应用后可一次撤销，旧的实测外宽将清空。'}</span>
 <button className="primary" disabled={!!issue} onClick={()=>{if(save(patch))close();else warn('请检查锁定状态和工程修订。')}}>应用{title}</button></footer>
 </dialog>,document.body)
}
