import {useCallback,useEffect,useRef,useState,type PointerEvent} from 'react'
import type {Batch,Project} from '../contracts'
import {DesignEngine} from '../modules/design-engine'
import {uid} from '../modules/garments'
import {planGarment} from './garmentAgent'
import {makePaper,planPaper} from './paperAgent'
import {skirtLayout,editSkirt,initialSkirt,skirtProfile,smoothHem,minimumHem,type Layout,type Face,type SkirtDraft} from './skirtEdit'
import './skirtPanel.css'

type Template=Project['template']
type Starter={project:Project,ops:Batch['operations']}
export function SkirtTool({p,disabled,preview,apply}:{
 p:Project,disabled:boolean,preview:(p?:Project)=>void,apply:(ops:Batch['operations'])=>boolean
}){
 const [start,begin]=useState<Starter>(),[error,warn]=useState('')
 const base=start?.project??p,layout=skirtLayout(base.template)
 const display=useCallback((template?:Template)=>preview(template?{...base,template}:undefined),[preview,base])
 function prepare(q:string){
  try{
   const {ops}=makePaper(p,planPaper(q,planGarment(q)))
   const project=new DesignEngine(p).preview({id:uid(),projectId:p.id,baseRevision:p.revision,operations:ops})
   if(!skirtLayout(project.template))throw Error('未能提取裙摆')
   warn('');begin({project,ops})
  }catch(e){warn((e as Error).message)}
 }
 if(!layout)return <details className="skirtEdit">
  <summary>自由裙摆与开衩</summary>
  <p>试画一条新裙子。可先手绘和预览，应用后会替换当前衣身、分色和叠搭。原工程可撤销恢复。</p>
  <div className="skirtRow">
   <button disabled={disabled} onClick={()=>prepare('深蓝缎面方领短袖连衣裙，前短后长，收腰大摆')}>试画连衣裙</button>
   <button disabled={disabled} onClick={()=>prepare('酒红色缎面圆摆半裙，长款大摆')}>试画半裙</button>
  </div>
  {error&&<p role="alert">{error}</p>}
 </details>
 return <SkirtPanel t={base.template} layout={layout} disabled={disabled} preview={display}
  cancel={start?()=>begin(undefined):undefined} commit={template=>apply(start?
   start.ops.map(op=>op.type==='template'?{type:'template',template}:op):[{type:'template',template}])}/>
}
type Props={cancel?:()=>void,t:Template,layout:Layout,disabled:boolean,preview:(t?:Template)=>void,commit:(t:Template)=>boolean}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))

function SkirtPanel({t,layout,disabled,preview,commit,cancel}:Props){
 const [edit,set]=useState(()=>initialSkirt(layout)),[past,remember]=useState<SkirtDraft[]>([])
 const [face,side]=useState<Face>('front'),[at,pick]=useState(4),[error,warn]=useState('')
 const [open,expand]=useState(!!cancel)
 const stroke=useRef<{id:number,start:SkirtDraft,last:number,y:number}|undefined>(undefined)
 const panel=layout[face],ys=edit[face]
 const top=panel.top+.003,range=1-top,percent=(v:number)=>Math.round((1-v)*100/range)
 const initial=initialSkirt(layout)
 const dirty=!!cancel||edit.left!==initial.left||edit.right!==initial.right||
  (['front','back'] as const).some(f=>edit[f].some((v,i)=>v!==initial[f][i]))
 useEffect(()=>{
  if(!open||!dirty||disabled){preview();return}
  const id=setTimeout(()=>{
   try{preview(editSkirt(t,edit));warn('')}
   catch(e){warn((e as Error).message);preview()}
  },135)
  return ()=>clearTimeout(id)
 },[t,edit,preview,dirty,open,disabled])
 useEffect(()=>()=>preview(),[preview])
 function change(next:SkirtDraft){
  remember(a=>[...a.slice(-19),edit]);set(next);warn('')
 }
 function move(e:PointerEvent<SVGSVGElement>){
  const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  const i=clamp(Math.round((x-16)/36),1,7)
  const value=top+range*clamp((y-14)/148,.02,1)
  const prev=stroke.current
  if(prev&&prev.id!==e.pointerId)return
  const last=prev?.last??i
  set(current=>{
   const points=current[face].slice()
   for(let k=Math.min(last,i);k<=Math.max(last,i);k++)
    points[k]=Math.max(minimumHem(panel,k/8),!prev||last===i?value:prev.y+(value-prev.y)*(k-last)/(i-last))
   return {...current,[face]:points}
  })
  pick(i);warn('')
  stroke.current={id:e.pointerId,start:prev?.start??edit,last:i,y:value}
 }
 function line(knots:number[],frame:Layout['front']){
  const base=frame.top+.003
  return smoothHem(knots,frame).map((v,i)=>(16+12*i)+','+(14+148*(v-base)/(1-base))).join(' ')
 }
 const other=face==='front'?'back':'front'
 const curve=line(ys,panel)
 return <details className="skirtEdit" open={open} onToggle={e=>expand(e.currentTarget.open)}>
 <summary>自由裙摆与开衩</summary>
 <fieldset disabled={disabled}>
 {cancel&&<p>新款预览 · 应用后替换原衣身、分色和叠搭。</p>}
 <div className="skirtRow">{(['front','back'] as const).map(f=>
  <button type="button" aria-pressed={face===f} key={f} onClick={()=>side(f)}>{f==='front'?'前片':'后片'}</button>)}
 <button disabled={!past.length} onClick={()=>{set(past.at(-1)!);remember(past.slice(0,-1));warn('')}}>退一步</button>
 </div>
 <p>横向画出裙摆，或上下拖动白点。两侧固定，靠近侧缝处自动限高。虚线为另一面。</p>
 <svg viewBox="0 0 320 178" aria-label="手绘裙摆" style={{touchAction:disabled?'auto':'none'}}
  onPointerDown={e=>{
   if(disabled||stroke.current||e.button!==0)return
   e.currentTarget.setPointerCapture(e.pointerId);move(e)
  }}
  onPointerMove={e=>{if(stroke.current?.id===e.pointerId)move(e)}}
  onPointerUp={e=>{
   if(stroke.current?.id!==e.pointerId)return
   const {start}=stroke.current
   remember(a=>[...a.slice(-19),start]);stroke.current=undefined
  }}
  onLostPointerCapture={e=>{if(stroke.current?.id===e.pointerId){set(stroke.current.start);stroke.current=undefined}}}>
  <rect width="320" height="178" rx="9" fill="#f3f6f4"/>
  {[14,51,88,125,162].map(y=><path key={y} d={'M16 '+y+'h288'} stroke="#ccd7d5" strokeDasharray="2 3"/>)}
  <polygon points={'16,14 304,14 '+curve.split(' ').reverse().join(' ')} fill="#23796c" opacity=".16"/>
  <polyline points={line(edit[other],layout[other])} fill="none" stroke="#87765d" strokeWidth="1.6" strokeDasharray="5 4"/>
  <polyline points={curve} fill="none" stroke="#11675a" strokeWidth="2.5"/>
  {ys.map((v,i)=><circle key={i} cx={16+i*36} cy={14+148*(v-top)/range} r={i===at?6:4.5} fill={i===at?'#edab54':i===0||i===8?'#11675a':'white'} stroke="#11675a" strokeWidth="1.8"/>)}
 </svg>
 <div className="skirtRow">{(['波浪摆','双尖摆','偏锋摆','平摆'] as const).map(k=>
  <button type="button" key={k} onClick={()=>change({...edit,[face]:skirtProfile(panel,k)})}>{k}</button>)}</div>
 <label>第 {at} 点提起 {percent(ys[at])}%
 <input type="range" min={0} max={98} aria-label="裙摆选点高度" value={percent(ys[at])}
 onChange={e=>{const next=ys.slice();next[at]=Math.max(minimumHem(panel,at/8),1-range*+e.target.value/100);change({...edit,[face]:next})}}/></label>
 {([['left','左侧开衩'],['right','右侧开衩']] as const).map(([key,label])=>
  <label key={key}>{label} {Math.round(100*edit[key])}%
   <input type="range" min={0} max={90} value={Math.round(100*edit[key])} aria-label={label}
    onChange={e=>change({...edit,[key]:+e.target.value/100})}/></label>)}
 <p>开衩从摆角向上，按臀线以下侧缝计。{dirty?'正在试改，应用前不写入工程。':'前后片分别可改，开衩两面联动。'}</p>
 {error&&<p role="alert">{error}</p>}
 <div className="skirtRow skirtActions">
  {cancel?<button onClick={()=>{preview();cancel()}}>放弃试画</button>:<button disabled={!dirty} onClick={()=>{set(initial);remember([]);warn('');preview()}}>还原原稿</button>}
  <button className="primary" disabled={!dirty||!!error} onClick={()=>{
   try{if(commit(editSkirt(t,edit)))preview()}catch(e){warn((e as Error).message)}
  }}>应用裙摆与开衩</button>
 </div>
 </fieldset></details>
}
