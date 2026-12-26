import {useEffect,useRef,useState} from 'react'
import {briefSchema,type Project} from '../contracts'
import {inference,inferenceHost} from '../guest'
import {download} from './media'
import {fields,readBrief,facts,guidance,briefText,type Brief} from './brief'
import './brief.css'

const prefKey='weaveme:brief:preference'
const preference=()=>{try{return localStorage.getItem(prefKey)?.slice(0,60)??''}catch{return ''}}
export function BriefEditor({p,target,save}:{p:Project,target:string|null,save:(b:Brief|null)=>boolean}){
 const first=p.brief?.target===target?p.brief:undefined
 const [b,set]=useState<Brief>(first??{theme:'',target,revision:p.revision,silhouette:'',material:'',craft:'',details:''})
 const [pref,style]=useState(preference),[msg,note]=useState(''),[busy,wait]=useState(false)
 const job=useRef<AbortController|null>(null)
 const info=facts(p,target),rules=guidance(p,target)
 const parsed=briefSchema.safeParse(b)
 useEffect(()=>()=>job.current?.abort(),[])
 async function generate(){
  const ctrl=job.current=new AbortController()
  wait(true);note('正在起草方案，已有文字将在成功后替换。')
  try{
   const response=await inference('advice',{method:'POST',signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(155000)]),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({tool:'brief',question:[b.theme,pref].filter(Boolean).join('，'),project:info.slice(0,1200),reference:rules,history:'',user_consent_upload:true})})
   if(!response.ok)throw Error()
   const result=readBrief((await response.json()).text)
   if(!ctrl.signal.aborted){set({...b,...result,revision:p.revision});note('草稿已生成。请逐项修订后写入工程。')}
  }catch{if(!ctrl.signal.aborted)note('未收到完整设计建议，已保留原稿。可手填或重试。')}
  finally{if(job.current===ctrl)wait(false)}
 }
 return <details className="briefEditor"><summary>小梭 · 结构化设计方案</summary>
 <p>{info}</p>
 <fieldset disabled={busy}>
 <label>设计主题<input aria-label="设计主题" maxLength={120} value={b.theme} placeholder={target?'海浪形银戒，配蓝色主石':'轻盈通勤，撞色领口'} onChange={e=>set({...b,theme:e.target.value})}/></label>
 <label>风格偏好<input maxLength={60} value={pref} onChange={e=>style(e.target.value)}/></label>
 <button onClick={()=>{try{if(pref.trim())localStorage.setItem(prefKey,pref.trim());else localStorage.removeItem(prefKey);note(pref.trim()?'已在此浏览器记住偏好。':'已清除偏好。')}catch{note('浏览器未允许保存偏好。')}}}>{pref.trim()?'本机记住偏好':'清除本机偏好'}</button>
 <small>点生成会将主题、偏好、上述款式与配色及下方规则发给{inferenceHost} Qwen3，不发送照片。</small>
 <button className="primary" disabled={!b.theme.trim()} onClick={()=>void generate()}>生成四项设计建议</button>
 {(Object.keys(fields) as (keyof typeof fields)[]).map(k=><label key={k}>{fields[k]}<textarea rows={2} aria-label={fields[k]} maxLength={k==='details'?180:140} value={b[k]} onChange={e=>set({...b,[k]:e.target.value})}/></label>)}
 <small>复核规则 · {rules}</small>
 {p.brief&&<small>每份工程保留一份已确认方案。写入将替换旧方案，可撤销。</small>}
 <button className="primary" disabled={!parsed.success} onClick={()=>{if(parsed.success&&save(parsed.data))note('方案已写入，可在制作包中查看。')}}>写入工程</button>
 <button disabled={!parsed.success} onClick={()=>download(new Blob([briefText(p,target,b).join('\n')],{type:'text/plain;charset=utf-8'}),'设计方案-沟通稿.txt')}>下载方案草稿</button>
 {first&&<button onClick={()=>{if(save(null))note('已从工程移除方案。')}}>移除已存方案</button>}
 </fieldset>
 {busy&&<button onClick={()=>{job.current?.abort();wait(false);note('已取消。')}}>取消起草</button>}
 <p role="status">{msg}</p></details>
}
