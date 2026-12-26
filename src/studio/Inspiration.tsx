import {useRef,useState} from 'react'
import {decode} from './media'
import type {Project} from '../contracts'
type Swatches=NonNullable<Project['series']>[number]['colors']
export function Inspiration({colors,change}:{colors:Swatches,change:(c?:Swatches)=>void}){
 const image=useRef<HTMLCanvasElement>(null)
 const [index,pick]=useState(0),[error,say]=useState('')
 async function upload(f:File){
  const url=URL.createObjectURL(f)
  try{
   if(f.size>12*1024*1024)throw Error()
   const im=await decode(url)
   const c=image.current!
   const k=Math.min(1,700/Math.max(im.width,im.height))
   c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k))
   c.getContext('2d')!.drawImage(im,0,0,c.width,c.height);c.hidden=false;say('')
  }catch{say('图片无法读取，请改用 12 MiB 以内的照片。')}finally{URL.revokeObjectURL(url)}
 }
 return <details><summary>灵感板 · 从照片为四个部位取色</summary>
 <p>选择部位，再点击照片取色。原图仅在本次窗口显示。保存后工程保留色号、款式选择与手填来源。</p>
 <input aria-label="灵感照片" type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/>
 <div>{['衣身','右袖','左袖','领口'].map((t,i)=><button className={i===index?'sel':''} key={t} onClick={()=>pick(i)}>{t} {colors[i]}</button>)}<button onClick={()=>change()}>恢复画布配色</button></div>
 <canvas hidden ref={image} style={{maxHeight:290,maxWidth:'100%',cursor:'crosshair'}} onClick={e=>{
  const c=e.currentTarget,r=c.getBoundingClientRect()
  const [red,g,b,a]=c.getContext('2d')!.getImageData(Math.floor((e.clientX-r.left)*c.width/r.width),Math.floor((e.clientY-r.top)*c.height/r.height),1,1).data
  if(!a)return say('请在非透明处取色。')
  const next:Swatches=[...colors]
  next[index]='#'+[red,g,b].map(n=>n.toString(16).padStart(2,'0')).join('')
  change(next);say('')
 }}/><small>{error}</small></details>
}
