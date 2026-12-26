import {useEffect,useRef,useState} from 'react'
import studio from '../../vendor/selvedge/standalone.html?raw'
import {fromSelvedge,toSelvedge,validatedPaper} from './selvedgePaper'
import type {Batch,Project} from '../contracts'

// Opaque-origin iframe: no parent DOM, storage, camera or network access.
// Keep the upstream file unchanged. Only the explicit snapshot action crosses out.
const bridge=`<script>
addEventListener('message',async e=>{
 if(e.source!==parent||!e.data?.draft&&!['read','save','step','simulate','svg'].includes(e.data))return
 const app=window.selvedge
 if(!app||app.busy){parent.postMessage({busy:true},'*');return}
 if(e.data?.draft){
  const before=app.project
  app.running=false;app.updatePlay()
  app.project=e.data.draft;app.selected=app.project.patterns[0].id;app.selectedSeam=null
  try{
   await app.rebuild()
   app.history.push(before,app.project,'WEAVEME')
   parent.postMessage({loaded:true},'*')
  }catch{
   app.project=before;app.selected=before.patterns[0].id
   parent.postMessage({failed:true},'*')
   await app.rebuild()
  }
  app.renderUI();app.editor.fit()
 }else if(e.data==='read'){
  app.running=false;app.updatePlay()
  parent.postMessage({paper:app.project},'*')
 }else if(e.data==='svg')await app.exportFile('svg')
 else await app.action(e.data)
})
</script>`
const embedded=studio.replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">`)
 // WGSL requires explicit precedence between multiplication and XOR.
 .replace('u32(c.x)*73856093u ^ u32(c.y)*19349663u ^ u32(c.z)*83492791u','(u32(c.x)*73856093u) ^ (u32(c.y)*19349663u) ^ (u32(c.z)*83492791u)')
 .replace('function localStore(write,value){','function localStore(write,value){return Promise.resolve(null);')
 .replaceAll('All edits saved locally','Session only').replaceAll('Saving locally…','Session only')
 .replaceAll('Project saved','Download requested').replace('</body>',bridge+'</body>')

export function Selvedge({p,apply,close}:{p:Project,apply:(ops:Batch['operations'])=>boolean,close:()=>void}){
 const frame=useRef<HTMLIFrameElement>(null)
 const revision=useRef(p.revision)
 const [candidate,preview]=useState<Project['template']>(),[hint,note]=useState('')
 const source=p.template.assembly?.selvedge
 const waiting=useRef<''|'read'|'restore'|'current'>('')
 useEffect(()=>{
  function receive(e:MessageEvent){
   if(!waiting.current||!frame.current||e.source!==frame.current.contentWindow)return
   const action=waiting.current
   waiting.current=''
   if(e.data?.loaded&&action==='restore')return note('已恢复上次带回的原稿。工作台后续改动未合入。')
   if(e.data?.loaded)return note('已载入轮廓和色样，按相对比例排片。未传照片，尺寸和摆位为估算。')
   if(e.data?.failed)return note('上游建网未成功，请简化裁片边界。')
   if(!e.data?.paper)return note('编辑器正在准备，请稍后重试。')
   try{preview(fromSelvedge(e.data.paper));note('')}
   catch(error){note((error as Error).message)}
  }
  window.addEventListener('message',receive)
  return ()=>window.removeEventListener('message',receive)
 },[])
 function send(cmd:string){
  waiting.current=cmd==='read'?'read':''
  if(waiting.current){note('读取纸样中…');preview(undefined)}
  frame.current?.contentWindow?.postMessage(cmd,'*')
 }
 function load(restore:boolean){
  try{
   const draft=restore&&source?validatedPaper(JSON.parse(source)):toSelvedge(p)
   waiting.current=restore?'restore':'current'
   note('正在建立裁片网格…')
   frame.current?.contentWindow?.postMessage({draft},'*')
  }catch(e){note((e as Error).message)}
 }
 return <div className="selvedge">
 <div className="row">
 <button onClick={()=>load(false)}>载入当前轮廓</button>
 {source&&<button title="恢复上次带回的曲线和缝份，不含后续工作台改动" onClick={()=>load(true)}>恢复上次原生稿</button>}
 <button onClick={()=>send('simulate')}>运行 / 暂停</button><button onClick={()=>send('step')}>单步模拟</button>
 <button onClick={()=>send('save')}>下载原生 .selvedge</button>
 <button onClick={()=>send('svg')} title="导出仿真编辑器当前纸样，尺寸和缝份需复核">下载缝份 SVG</button>
 <small role="status">{hint||'关闭会丢弃未带回的编辑。SVG 尺寸待复核。'}</small>
 <button className="primary" onClick={()=>send('read')}>预览带回织我</button>
 </div>
 <iframe ref={frame} title="SELVEDGE Studio" sandbox="allow-scripts allow-downloads" referrerPolicy="no-referrer" srcDoc={embedded}/>
 {candidate&&<div className="paperConfirm">
 <svg viewBox="0 0 300 300" aria-label="SELVEDGE 纸样预演">{candidate.sections!.map((r,i)=><polygon key={i} fill={candidate.panelFabric?.[i]?.color} stroke="#282828" points={r.map(([x,y])=>x*300+','+y*300).join(' ')}/>)}</svg>
 <p>{candidate.sections!.length} 片 · {candidate.stitches!.length} 对缝段 · 颜色随片带回</p>
 <p>将替换原版型、裁线和整件织纹。工作台使用离散轮廓和近似排片，尺寸待确认。工程保留本次原生稿，可恢复曲线、缝份与面料参数。后续工作台改动不会同步到原稿，模拟瞬时状态不保存。</p>
 {hint&&<p role="alert">{hint}</p>}
 <button onClick={()=>{preview(undefined);note('')}}>继续编辑</button>
 <button className="primary" onClick={()=>{
  if(revision.current!==p.revision)return note('工程已变化，请保存原生文件，再重新打开裁片仿真。')
  if(apply([{type:'template',template:candidate},{type:'edit',target:'zone0',patch:{seams:[]}},{type:'textile',textile:null,assets:[]}]))close()
  else note('未应用，请检查锁定、图层越界或修订冲突。')
 }}>确认替换并返回</button></div>}
 </div>
}
