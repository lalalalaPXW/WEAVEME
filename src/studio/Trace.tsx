import {useRef,useState} from 'react'
import type {Project} from '../contracts'
import {pattern} from '../modules/garments'
import {decode,dataURL} from './media'
type XY=[number,number]
type Usage='personal'|'commercial'
export function Trace({p,url,apply}:{p:Project,url?:string,apply:(template:Project['template'],source?:{file:File,bytes:Uint8Array,usage:Usage})=>void}){
 const editing=p.template.traced&&url
 const [points,set]=useState<XY[]>(editing?p.template.regions[0].outline:[])
 const [src,image]=useState(editing?url:''),[file,select]=useState<File>(),[usage,permit]=useState(''),[error,warn]=useState('')
 const drag=useRef(-1)
 function point(svg:SVGSVGElement,x:number,y:number):XY{
  const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM()!.inverse())
  return [Math.min(.999,Math.max(.001,p.x)),Math.min(.999,Math.max(.001,p.y))]
 }
 async function finish(){
  const t=pattern(0);t.traced=true
  t.regions[0].outline=points
  t.regions[4].outline=points.map(([x,y])=>[1-x,y])
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length]
   if(Math.hypot(a[0]-b[0],a[1]-b[1])<.003){warn('相邻节点太近。');return}
   const cross=(a:XY,b:XY,c:XY)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
   for(let j=i+1;j<points.length;j++){
    if(j===i+1||i===0&&j===points.length-1)continue
    const c=points[j],d=points[(j+1)%points.length]
    if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0&&[0,1].every(k=>Math.max(a[k],b[k])>=Math.min(c[k],d[k])&&Math.min(a[k],b[k])<=Math.max(c[k],d[k]))){warn('轮廓相交，请调整节点。');return}
   }
  }
  if(!file){apply(t);return}
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1536
  const img=await decode(src),k=1536/Math.max(img.width,img.height)
  canvas.getContext('2d')!.drawImage(img,(1536-img.width*k)/2,(1536-img.height*k)/2,img.width*k,img.height*k)
  canvas.toBlob(async b=>{if(b)apply(t,{file,bytes:new Uint8Array(await b.arrayBuffer()),usage:usage as Usage})})
 }
 return <div className="orbit"><svg width="580" height="580" viewBox="0 0 1 1" style={{background:'#eeeae5',touchAction:'none'}}
 onPointerDown={e=>{if(src&&points.length<96)set([...points,point(e.currentTarget,e.clientX,e.clientY)])}}
 onPointerMove={e=>{if(drag.current>=0)set(points.map((v,i)=>i===drag.current?point(e.currentTarget,e.clientX,e.clientY):v))}}
 onLostPointerCapture={()=>drag.current=-1}>
 {src&&<image href={src} width="1" height="1"/>}
 <polygon points={points.map(p=>p.join(',')).join(' ')} stroke="#00cfd8" strokeWidth=".004" fill="#00ffef18"/>
 {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r=".009" fill="white" stroke="black" strokeWidth=".002"
 onPointerDown={e=>{e.stopPropagation();drag.current=i;e.currentTarget.setPointerCapture(e.pointerId)}}
 onContextMenu={e=>{e.preventDefault();set(points.filter((_,j)=>j!==i))}}/>)}</svg>
 <div><h3>原图裁片</h3><input aria-label="整件服装照片" type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
  const f=e.target.files?.[0];if(!f)return
  try{
   if(f.size>12*1024*1024)throw Error()
   const src=dataURL(new Uint8Array(await f.arrayBuffer()));await decode(src)
   select(f);image(src);set([]);permit('');warn('')
  }catch{warn('请使用 12 MiB 以内的有效照片。')}
 }}/>
 <p>用正面平铺照沿实物外缘依次点选，末点自动闭合。拖动白点改裁边，右键移除节点。可回到这里重复修改。</p>
 <p>保留正面照片，背面仅按轮廓估算。替换整件织纹并清除旧分割线。未恢复隐藏结构与实物尺寸。</p>
 <button onClick={()=>set(points.slice(0,-1))}>退一点</button><button onClick={()=>set([])}>重新描边</button>
 {file&&<select aria-label="照片用途" value={usage} onChange={e=>permit(e.target.value)}><option value="">确认素材用途</option><option value="personal">个人授权</option><option value="commercial">商业授权</option></select>}
 <p>{error||points.length+' 个节点'}</p><button className="primary" disabled={points.length<5||!!file&&!usage} onClick={()=>void finish()}>按轮廓生成衣片</button></div></div>
}
