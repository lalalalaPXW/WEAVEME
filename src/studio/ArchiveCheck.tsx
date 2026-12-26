import {useState} from 'react'
import type {Project} from '../contracts'
import {unpackProject} from '../modules/project-delivery'

type Contents=Awaited<ReturnType<typeof unpackProject>>
export function AssetList({p}:{p:Project}){
 const pending=p.assets.filter(a=>a.usage!=='commercial').length
 return <details><summary>素材清单 · {p.assets.length} 项，{pending} 项未声明商业使用</summary>
 <small>工程包含原图、分片和派生文件。使用范围来自工程声明，未核验授权凭证。</small>
 <ol style={{maxHeight:220,overflow:'auto'}}>{p.assets.map(a=><li style={{overflowWrap:'anywhere',padding:4}} key={a.id}>
 <b>{a.source}</b>　{a.usage==='personal'?'个人使用':a.usage==='commercial'?'声明商业使用':'用途未确认'}　{a.parent?'派生素材':'源文件'}
 </li>)}</ol></details>
}
export function ArchiveCheck({open}:{open:(data:Contents)=>void}){
 const [report,show]=useState<Contents>(),[msg,tell]=useState(''),[busy,wait]=useState(false)
 const p=report?.project
 async function read(file:File){
  wait(true);show(undefined)
  try{
   if(file.size>33*1024**2)throw Error('工程压缩包超过 33 MiB')
   const data=await unpackProject(new Uint8Array(await file.arrayBuffer()))
   show(data)
   tell('工程结构、文件清单和素材摘要通过检查。')
  }catch(e){tell('检查失败，未打开工程。'+(e instanceof Error?e.message.slice(0,180):''))}
  finally{wait(false)}
 }
 return <>
 <label>选择 .weaveme 工程　<input aria-label="待检查工程" type="file" accept=".weaveme" disabled={busy} onChange={e=>{
  const f=e.target.files?.[0];e.target.value='';if(f)void read(f)
 }}/></label>
 <p role="status">{busy?'仅在当前浏览器中检查…':msg||'只检查文件，不切换当前工程。摘要只能核对文件内容，不能证明来源。'}</p>
 {p&&report&&<><h3>{p.name||'未命名工程'} · 修订 {p.revision}</h3>
 <p>{p.parts.length} 个图层　{p.parts.filter(t=>t.locked).length} 个锁定　{p.series?.length??0} 套配色　{p.template.sections?.length??0} 个自定义裁片</p>
 <AssetList p={p}/>
 <button className="primary" onClick={()=>open(report)}>作为独立副本打开</button></>}
 </>
}
