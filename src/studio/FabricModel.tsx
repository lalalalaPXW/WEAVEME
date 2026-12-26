import {workstation} from '../guest'
import {useEffect,useRef,useState} from 'react'
import {dataURL,decode,download} from './media'

type Props={
 sample:()=>HTMLCanvasElement,repeat:number,allowed:boolean,place:(file:File)=>void
 apply:(file:File,bytes:Uint8Array)=>void
}
type Result={file:File,source:string,image:HTMLImageElement}
function canvas(){
 const c=document.createElement('canvas')
 c.width=c.height=256
 return c.getContext('2d')!
}

export function FabricModel({sample,repeat,allowed,apply,place}:Props){
 const [task,choose]=useState<'texture'|'print'>('texture')
 const [seed,change]=useState('42'),[ground,dye]=useState('#253e40')
 const [result,show]=useState<Result>(),[busy,wait]=useState(false),[status,say]=useState('')
 const pending=useRef<AbortController|null>(null)
 useEffect(()=>()=>pending.current?.abort(),[])
 const motif=task==='print'
 function reset(){
  pending.current?.abort()
  pending.current=null
  show(undefined);say('');wait(false)
 }
 const valid=/^\d{1,10}$/.test(seed)&&Number(seed)<2**31
 async function run(){
  if(!allowed||pending.current||!valid)return
  const controller=pending.current=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),245000)
  wait(true);show(undefined);say('本机正在处理布样，取消后会丢弃本次结果。')
  try{
   const input=canvas()
   input.imageSmoothingQuality='high'
   input.drawImage(sample(),0,0,256,256)
   const source=input.canvas.toDataURL()
   const response=await workstation('fabric',{
    method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
    headers:{'Content-Type':'application/json','X-Weaveme-Local':'fabric'},
    body:JSON.stringify({user_consent_upload:true,task,seed:Number(seed),tile:source})
   })
   if(!response.ok){
    const messages:Record<number,string>={409:'本机模型正忙，稍后再试。',422:'请选有清晰花纹的区域，并检查本机显存。',503:'本机缺少所选权重或试衣运行环境。可继续使用上方手动平铺。',504:'处理超时，请稍后重试。'}
    throw Error(messages[response.status]??'本次处理失败，请重新选取布样。')
   }
   const blob=await response.blob()
   if(blob.type!=='image/png'||blob.size>512*1024)throw Error('返回的布样格式有误。')
   const image=await decode(dataURL(new Uint8Array(await blob.arrayBuffer())))
   if(image.width!==256||image.height!==256)throw Error('返回的布样尺寸有误。')
   if(pending.current!==controller)return
   const file=new File([blob],(motif?'透明印花':'循环织纹')+'-'+seed+'.png',{type:'image/png'})
   show({file,image,source});say('左侧是取样，右侧是模型结果。调节平铺次数预览接缝。')
  }catch(error){
   if(pending.current===controller)say(controller.signal.aborted?'本机处理超时。':error instanceof TypeError?'请先启动本机 AI 服务。':(error as Error).message)
  }finally{
   clearTimeout(timeout)
   if(pending.current===controller){pending.current=null;wait(false)}
  }
 }
 function commit(item:Result){
  if(!allowed)return
  const output=canvas()
  if(motif){output.fillStyle=ground;output.fillRect(0,0,256,256)}
  output.drawImage(item.image,0,0)
  const bytes=atob(output.canvas.toDataURL().split(',')[1])
  apply(item.file,Uint8Array.from(bytes,c=>c.charCodeAt(0)))
 }
 return <details><summary>本机 AI · 织纹与透明印花</summary>
  <p>只把四角内的校正布样缩至 256 × 256，交给本机 FabricDiffusion。保留原图，请先选个人使用。印花建议使用深底、单个完整图案。</p>
  <div className="row">
   <select aria-label="布样模型" value={task} onChange={e=>{reset();choose(e.target.value==='texture'?'texture':'print')}}>
    <option value="texture">循环织纹</option><option value="print">透明印花</option>
   </select>
   <label>种子 <input aria-label="布样种子" style={{width:110}} type="number" min="0" max="2147483647" value={seed} onChange={e=>{reset();change(e.target.value)}}/></label>
   {busy?<button onClick={reset}>取消等待</button>:<button disabled={!allowed||!valid} onClick={()=>void run()}>在本机处理布样</button>}
  </div>
  <p role="status">{valid?status:'种子需为 0 至 2147483647 的整数。'}</p>
  {result&&<>
   <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8,maxWidth:520}}>
    <img style={{width:'100%'}} alt="校正布样" src={result.source}/>
    <img style={{width:'100%',background:motif?ground:undefined}} alt="模型布样" src={result.image.src}/>
   </div>
   {motif&&<label>印花底色 <input type="color" value={ground} onChange={e=>dye(e.target.value)}/></label>}
   <div aria-label="模型平铺预览" style={{height:140,marginBlock:8,backgroundColor:ground,backgroundImage:'url('+result.image.src+')',backgroundSize:Math.max(32,600/repeat)+'px'}}/>
   <div className="row"><button onClick={()=>download(result.file,result.file.name)}>{motif?'保存透明印花':'保存循环织纹'}</button>
    {motif&&<button disabled={!allowed} onClick={()=>place(result.file)}>作为独立印花添加</button>}
    <button disabled={!allowed} className="primary" onClick={()=>commit(result)}>将模型布样应用到衣服</button></div>
   <small>整件换料会保存模型原件与平铺图。更换取样区域或种子会清空这份预览。</small>
  </>}
 </details>
}
