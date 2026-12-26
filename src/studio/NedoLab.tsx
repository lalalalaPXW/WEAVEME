import {useEffect,useRef,useState} from 'react'
import type {Project} from '../contracts'
import {clothLibrary,presetFor} from './atelierFabrics'
import {simulateNedo,trialObj,type Trial} from './nedo'
import {download} from './media'

function display(canvas:HTMLCanvasElement,data:Trial,key:'gpu'|'cpu'|'base',degrees:number){
 const points=data[key]??data.cpu,rad=degrees*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
 const ctx=canvas.getContext('2d')!,tri=data.faces
 const rotate=(v:Float32Array)=>Array.from({length:v.length/4},(_,i)=>{
  const [x,y,z]=v.subarray(4*i,4*i+3)
  return [x*c+z*s,-y,z*c-x*s]
 })
 const p=rotate(points),box=rotate(data.base)
 const x=box.map(a=>a[0]),y=box.map(a=>a[1])
 const scale=Math.min(520/Math.max(.01,Math.max(...x)-Math.min(...x)),554/Math.max(.01,Math.max(...y)-Math.min(...y)))
 ctx.fillStyle='#e9efea';ctx.fillRect(0,0,600,640)
 ctx.save();ctx.translate(300,314);ctx.scale(scale,scale);ctx.translate(-(Math.max(...x)+Math.min(...x))/2,-(Math.max(...y)+Math.min(...y))/2)
 const sorted=Array.from({length:tri.length/3},(_,i)=>[p[tri[3*i]],p[tri[3*i+1]],p[tri[3*i+2]]])
 const z=([a,b,c]:number[][])=>a[2]+b[2]+c[2]
 ctx.lineWidth=.65/scale;ctx.strokeStyle='#114f513f'
 for(const [a,b,c] of sorted.sort((a,b)=>z(a)-z(b))){
  const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i])
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
  const light=Math.abs((-.3*n[0]-.43*n[1]+.8*n[2])/(Math.hypot(...n)||1))
  ctx.fillStyle='hsl(170,26%,'+(30+45*light)+'%)'
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.fill();ctx.stroke()
 }
 ctx.restore()
 const distances=[]
 for(let i=0;i<data.seams.length;i+=2){
  const a=p[data.seams[i]],b=p[data.seams[i+1]]
  distances.push(Math.hypot(...a.map((v,j)=>v-b[j])))
 }
 return distances.length?'平均缝点距离 '+(1000*distances.reduce((a,b)=>a+b,0)/distances.length).toFixed(2)+' mm':'未设配缝'
}
export function NedoLab({p}:{p:Project}){
 const [form,select]=useState('A'),[fabric,use]=useState(presetFor(p.costs?.atelier)?.id??clothLibrary[1].id)
 const [steps,tune]=useState(12),[key,show]=useState<'base'|'gpu'|'cpu'>('base')
 const [data,set]=useState<Trial>(),[angle,rotate]=useState(0),[msg,say]=useState(''),[busy,wait]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),request=useRef<AbortController|null>(null),stats=useRef<HTMLParagraphElement>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 useEffect(()=>{if(data&&canvas.current&&stats.current)stats.current.textContent=display(canvas.current,data,key,angle)},[data,key,angle])
 async function run(){
  const {signal}=request.current=new AbortController()
  wait(true);say('准备同一份三角网格…');set(undefined)
  try{
   const result=await simulateNedo(p,fabric,form,steps,signal,n=>say('NeDO · '+n+' / '+steps))
   if(!signal.aborted){set(result);show(result.gpu?'gpu':'cpu');say(result.model)}
  }catch(e){if(!signal.aborted)say((e as Error).message)}
  finally{if(!signal.aborted)wait(false)}
 }
 return <details className="nedoLab">
 <summary>布料对照 · Atelier3D / NeDO</summary>
 <p>两个求解器从同一份已配缝网格开始。只比较布面，装饰留在原稿。未标定时按估算尺寸显示。</p>
 <fieldset disabled={busy} onChange={()=>{set(undefined);say('')}} style={{border:0,padding:0}}>
 <label>对照面料<select value={fabric} onChange={e=>use(e.target.value)}>{clothLibrary.map(f=><option value={f.id} key={f.id}>{f.label}</option>)}</select></label>
 <label>NeDO 碰撞体<select value={form} onChange={e=>select(e.target.value)}><option>A</option><option>B</option><option value="off">关闭</option></select></label>
 <label>步数<select value={steps} onChange={e=>tune(+e.target.value)}>{[3,12,30,60].map(n=><option key={n}>{n}</option>)}</select></label>
 <button onClick={run}>运行同版对照</button></fieldset>
 {busy&&<button onClick={()=>{request.current?.abort();wait(false);say('已取消')}}>停止对照</button>}
 <p role="status">{msg}</p>
 {data&&<>
 <div>{(['base','cpu','gpu'] as const).map((k,i)=><button key={k} aria-pressed={key===k} disabled={!data[k]} onClick={()=>show(k)}>{['起始','XPBD','NeDO'][i]}</button>)}</div>
 <canvas aria-label="布料对照结果" style={{width:'100%',borderRadius:12}} ref={canvas} width={600} height={640}/>
 <label>旋转对照<input type="range" min={-180} max={180} value={angle} onChange={e=>rotate(+e.target.value)}/></label>
 <p>{data.faces.length/3} 面 · {data.seams.length/2} 对缝点</p><p ref={stats}/>
 <button onClick={()=>download(new Blob([trialObj(data[key]!,data.faces)],{type:'text/plain'}),'织我-'+key+'.obj')}>导出此帧 OBJ</button>
 </>}
 </details>
}
