import {inferenceHost,inference} from '../guest'
import {useEffect,useRef,useState} from 'react'

type Prompt=[number,number,0|1]
type Props={source:HTMLCanvasElement,part?:boolean,done:(mask?:Uint8ClampedArray)=>void}
const size=960

async function segment(source:HTMLCanvasElement,points:Prompt[],signal:AbortSignal){
 const res=await inference('segment',{method:'POST',signal,
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'segment'},
  body:JSON.stringify({image:source.toDataURL(),points,alternatives:true,user_consent_upload:true})})
 if(!res.ok)throw Error(res.status===409?'本机正在处理其他任务，请稍后重试。':res.status===503?'本机未安装分割模型。':'未得到可用轮廓，请调整取点或使用手动去底。')
 const bitmap=await createImageBitmap(await res.blob())
 try{
  if(![size,2*size,3*size].includes(bitmap.width)||bitmap.height!==size)throw Error('选区尺寸与原图不一致。')
  const c=document.createElement('canvas')
  c.width=c.height=size
  const g=c.getContext('2d')!
  return Array.from({length:bitmap.width/size},(_,index)=>{
   g.drawImage(bitmap,index*size,0,size,size,0,0,size,size)
   const pixels=g.getImageData(0,0,size,size).data
   return Uint8ClampedArray.from({length:size*size},(_,i)=>pixels[i*4])
  })
 }finally{bitmap.close()}
}

export function SegmentPhoto({source,part,done}:Props){
 const [points,set]=useState<Prompt[]>([]),[include,pick]=useState<0|1>(1)
 const [accept,agree]=useState(false),[busy,wait]=useState(false),[error,say]=useState('')
 const [masks,show]=useState<Uint8ClampedArray[]>([]),[active,select]=useState(0)
 const mask=masks[active]
 const canvas=useRef<HTMLCanvasElement>(null),pending=useRef<AbortController|null>(null)
 useEffect(()=>()=>pending.current?.abort(),[])
 useEffect(()=>{
  const g=canvas.current!.getContext('2d')!
  g.clearRect(0,0,size,size)
  g.drawImage(source,0,0)
  if(mask){
   const image=g.getImageData(0,0,size,size)
   mask.forEach((v,i)=>image.data[i*4+3]=Math.min(image.data[i*4+3],48+v*.82))
   g.putImageData(image,0,0)
  }
  for(const [x,y,k] of points){
   g.beginPath();g.arc(x,y,12,0,Math.PI*2);g.fillStyle=k?'#036344':'#b33417';g.fill()
   g.lineWidth=3;g.strokeStyle='white';g.stroke()
   g.beginPath();g.moveTo(x-6,y);g.lineTo(x+6,y)
   if(k){g.moveTo(x,y-6);g.lineTo(x,y+6)}
   g.stroke()
  }
 },[source,points,mask])
 function change(next:Prompt[]){set(next);show([]);select(0);say('');agree(false)}
 async function request(){
  if(!accept||busy)return
  const ctrl=pending.current=new AbortController()
  const timeout=setTimeout(()=>ctrl.abort(),110000)
  wait(true);say('');agree(false)
  try{
   const next=await segment(source,points,ctrl.signal)
   ctrl.signal.throwIfAborted()
   select(0);show(next)
  }catch(e){
   say(ctrl.signal.aborted?'分割已停止。':e instanceof TypeError?'请用「启动织我工作室」开启本机服务，或返回手动去底。':(e as Error).message)
  }finally{clearTimeout(timeout);wait(false)}
 }
 return <>
 <canvas ref={canvas} aria-label="标记拍摄主体" width={size} height={size} style={{touchAction:'none',cursor:'crosshair',background:'#eeeae4'}} onPointerDown={e=>{
  if(busy||e.button!==0||points.length>=24)return
  const r=e.currentTarget.getBoundingClientRect()
  const clip=(n:number)=>Math.min(size-1,Math.max(0,Math.floor(n*size)))
  change([...points,[clip((e.clientX-r.left)/r.width),clip((e.clientY-r.top)/r.height),include]])
 }}/>
 <div className="samControls">
 <strong>{part?'拆出当前片中的部件':'点选主体'} · SAM 2.1</strong>
 <p>先点衣服或饰品内部，再标记要去掉的背景、手指或孔洞。最多 24 点。</p>
 <fieldset disabled={busy}>
 <button className={include?'sel':''} onClick={()=>pick(1)}>＋ 保留</button>
 <button className={!include?'sel':''} onClick={()=>pick(0)}>− 排除</button>
 <button disabled={!points.length} onClick={()=>change(points.slice(0,-1))}>撤回一点</button>
 <button disabled={!points.length} onClick={()=>change([])}>清空</button>
 <p>已选 {points.length} 点。模型在{inferenceHost}运行，照片包含取景框内所有内容。</p>
 <label><input type="checkbox" checked={accept} onChange={e=>agree(e.target.checked)}/>我有权使用此图，同意本次发往{inferenceHost}进行分割</label>
 <button className="primary" disabled={!accept||!points.some(p=>p[2])} onClick={()=>void request()}>预览主体选区</button>
 {masks.length>1&&<div><p>同一次分割返回多个轮廓，切换检查袖口、镂空或细链。</p>
 {masks.map((_,i)=><button key={i} aria-pressed={i===active} className={i===active?'sel':''} onClick={()=>select(i)}>轮廓 {i+1}</button>)}</div>}
 {mask&&<><p>{part?'亮区拆为独立部件，暗区留在当前片。保留原位置、染色和走线。':'淡色区域将被移除。采用后会重置分片和走线，可退一步。'}</p><button className="primary" onClick={()=>done(mask)}>{part?'拆出选区':'采用选区'}</button></>}
 </fieldset>
 <p role="status">{busy?'正在分割，请稍候…':error}</p>
 <button onClick={()=>{pending.current?.abort();done()}}>返回手动编辑</button>
 </div></>
}
