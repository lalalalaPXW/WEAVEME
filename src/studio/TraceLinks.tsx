import {useState} from 'react'
import type {Part} from '../modules/garments'
import {PinView} from './Jewel'
import {tracePhoto} from './ChainFit'

export type Propose=(patch:Pick<Part,'label'|'chain'|'color'>)=>{part:Part,confirm:()=>boolean}

export function TraceLinks({input,disabled,urls,propose}:{input:Part,disabled:boolean,urls:Record<string,string>,propose:Propose}){
 const [preview,stage]=useState<ReturnType<Propose>>()
 const [label,wear]=useState(input.label==='脚链'?'脚链':'手链')
 const [count,change]=useState(input.label==='脚链'?36:28)
 const [note,say]=useState(''),[busy,wait]=useState(false)
 async function trace(){
  wait(true);say('');stage(undefined)
  try{
   const {points,color}=await tracePhoto(urls[input.sourceAsset!])
   stage(propose({label,color,chain:{points,count,style:'椭圆',wire:1,charm:null}}))
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 return <details className="pieceSwatch"><summary>从照片提取链路</summary>
 <fieldset disabled={disabled||busy} style={{minWidth:0,padding:0,border:0}}>
 <p>适合正上方拍摄、平铺成环的饰品。轮廓和参考色取自照片，节数由你指定。</p>
 <label>链型<select aria-label="拟合链型" value={label} onChange={e=>{stage(undefined);wear(e.target.value)}}><option>手链</option><option>脚链</option></select></label>
 <label>节数 {count}<input aria-label="拟合节数" type="range" min="16" max="80" step="2" value={count} onChange={e=>{stage(undefined);change(+e.target.value)}}/></label>
 <button onClick={()=>void trace()}>预演独立链节</button>
 {preview&&<>
 <div className="proofSurface"><PinView pin={preview.part} urls={urls}/></div>
 <p>新建 {label} · {count} 节 · 16 个可拖动节点。原照和附加部件保留在隐藏层。</p>
 <button className="primary" onClick={()=>{if(!preview.confirm())stage(undefined)}}>确认生成可编辑链条</button>
 <button onClick={()=>stage(undefined)}>取消预演</button></>}
 {note&&<p role="status">{note}</p>}
 </fieldset></details>
}
