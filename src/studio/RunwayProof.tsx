import {workstation} from '../guest'
import {useEffect,useRef,useState} from 'react'
import type {GarmentPlan} from './garmentAgent'
import {download} from './media'
import {guest,staticSite} from '../guest'

export function RunwayProof({plan}:{plan:GarmentPlan}){
 const [url,display]=useState(''),[state,notify]=useState('Blender 正在本机另建模并渲染…')
 const [saving,save]=useState(false),[error,fail]=useState('')
 const exporter=useRef<AbortController|null>(null)
 useEffect(()=>()=>exporter.current?.abort(),[])
 async function exportStudy(hd=false){
  if(exporter.current)return
  const path=hd?'atelier-hd':'atelier-blend'
  const job=new AbortController()
  exporter.current=job;save(true);fail('')
  try{
   const res=await workstation(path,{method:'POST',body:JSON.stringify(plan),credentials:'omit',redirect:'error',
    headers:{'Content-Type':'application/json','X-Weaveme-Local':path},signal:AbortSignal.any([job.signal,AbortSignal.timeout(105000)])})
   if(!res.ok||res.headers.get('Content-Type')!==(hd?'image/png':'application/octet-stream'))throw Error()
   const file=await res.blob()
   if(!job.signal.aborted)download(file,'织我-'+plan.shape+(hd?'-高清.png':'.blend'))
  }catch{if(!job.signal.aborted)fail('导出未成功，请检查本机服务后重试。')}
  finally{exporter.current=null;save(false)}
 }
 const [open,zoom]=useState(false)
 useEffect(()=>{
  if(guest||staticSite)return
  const job=new AbortController()
  let link=''
  workstation('atelier',{method:'POST',body:JSON.stringify(plan),credentials:'omit',redirect:'error',
   headers:{'Content-Type':'application/json','X-Weaveme-Local':'atelier'},signal:AbortSignal.any([job.signal,AbortSignal.timeout(105000)])})
   .then(async response=>{
    if(!response.ok||response.headers.get('Content-Type')!=='image/png')throw Error()
    const blob=await response.blob()
    if(!job.signal.aborted){link=URL.createObjectURL(blob);display(link)}
   }).catch(()=>{if(!job.signal.aborted)notify('本机 Blender 未就绪，仍可查看工程预览。')})
  return ()=>{job.abort();if(link)URL.revokeObjectURL(link)}
 },[plan])
 if(guest||staticSite)return null
 return <div className={'runwayProof'+(open?' expanded':'')}>
  {url?<><button className="runwayImage" aria-label={open?'缩小效果图':'放大效果图'} onClick={()=>zoom(!open)}><img src={url} alt="Blender 立裁概念图"/></button>
   <div><strong>Blender · 立裁概念图</strong><p>按同一方案另建模。与可编辑稿的褶位和垂坠会有差别。</p>
   <a href={url} download="织我-立裁概念.png">保存效果图</a>　<button disabled={saving} onClick={()=>void exportStudy(true)}>保存高清图</button> <button disabled={saving} onClick={()=>void exportStudy()}>{saving?'生成中…':'下载 Blender 工程'}</button>
   {error&&<p role="alert">{error}</p>}</div></>:<small role="status">{state}</small>}
 </div>
}
