import {tracePiece} from './Extract'
import {useEffect,useRef,useState} from 'react'
import {decode} from './media'
export function Cutout({src,apply,jewel}:{jewel:(p:ReturnType<typeof tracePiece>)=>void,src:string,apply:(f:File)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const [source,setSource]=useState<ImageData>(),[tolerance,set]=useState(0)
 const [bg,color]=useState([255,255,255]),[tool,choose]=useState('取背景')
 const [radius,brush]=useState(20),[rotation,rotate]=useState(0)
 const [msg,tell]=useState('点击背景取样，再调整容差。')
 const mask=useRef<HTMLCanvasElement>(document.createElement('canvas'))
 const drag=useRef(false)
 useEffect(()=>{
  let mounted=true
  decode(src).then(img=>{
   if(!mounted)return
   const el=canvas.current!,k=Math.min(1,1600/Math.max(img.width,img.height))
   mask.current.width=el.width=Math.max(1,Math.round(img.width*k))
   mask.current.height=el.height=Math.max(1,Math.round(img.height*k))
   const ctx=el.getContext('2d')!
   ctx.drawImage(img,0,0,el.width,el.height)
   const data=ctx.getImageData(0,0,el.width,el.height)
   color([...data.data.slice(0,3)]);setSource(data)
  }).catch(()=>tell('图片解码失败，请更换图片'))
  return()=>{mounted=false}
 },[src])
 useEffect(()=>{
  if(!source)return
  const ctx=canvas.current!.getContext('2d')!,pixels=new ImageData(source.width,source.height)
  pixels.data.set(source.data)
  if(tolerance)for(let n=0;n<pixels.data.length;n+=4){
    const d=pixels.data,dist=Math.sqrt((d[n]-bg[0])**2+(d[n+1]-bg[1])**2+(d[n+2]-bg[2])**2)
    d[n+3]*=Math.max(0,Math.min(1,(dist-tolerance+12)/12))
  }
  ctx.putImageData(pixels,0,0)
  ctx.save();ctx.globalCompositeOperation='destination-out';ctx.drawImage(mask.current,0,0);ctx.restore()
 },[source,bg,tolerance])
 function point(e:React.PointerEvent<HTMLCanvasElement>){
  if(!source)return
  const el=e.currentTarget,box=el.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)*el.width/box.width),y=Math.floor((e.clientY-box.top)*el.height/box.height)
  if(x<0||x>=el.width||y<0||y>=el.height)return
  if(tool==='取背景'){
   const p=(y*el.width+x)*4;color([...source.data.slice(p,p+3)]);if(!tolerance)set(28);return
  }
  for(const c of [el,mask.current]){
   const ctx=c.getContext('2d')!
   ctx.save();ctx.globalCompositeOperation=c===el?'destination-out':'source-over'
   ctx.beginPath();ctx.arc(x,y,radius*el.width/box.width,0,Math.PI*2);ctx.fill();ctx.restore()
  }
 }
 function save(asJewel=false){
  const el=canvas.current!,w=el.width,h=el.height
  const d=el.getContext('2d')!.getImageData(0,0,w,h).data
  let l=w,r=-1,t=h,b=-1
  for(let j=0;j<w*h;j++)if(d[j*4+3]>10){
   const x=j%w,y=Math.floor(j/w)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  if(r<0){tell('没有可见图案，请重置蒙版');return}
  const out=document.createElement('canvas'),a=r-l+1,c=b-t+1
  out.width=rotation%180?c:a;out.height=rotation%180?a:c
  const g=out.getContext('2d')!;g.translate(out.width/2,out.height/2);g.rotate(rotation*Math.PI/180);g.drawImage(el,l,t,a,c,-a/2,-c/2,a,c)
  if(asJewel){
   try{jewel(tracePiece(out))}catch(e){tell(e instanceof Error?e.message:'提取失败')}
   return
  }
  out.toBlob(blob=>{if(blob)apply(new File([blob],'透明印花.png',{type:'image/png'}))})
 }
 return <><p>{msg}　原图保留，输出自动裁去透明边缘。</p>
 <div className="mask"><canvas ref={canvas} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=true;point(e)}} onPointerMove={e=>{if(drag.current&&tool==='擦除')point(e)}} onLostPointerCapture={()=>drag.current=false}/></div>
 <div className="row">{['取背景','擦除'].map(v=><button className={v===tool?'sel':''} key={v} onClick={()=>choose(v)}>{v}</button>)}
 <button onClick={()=>{mask.current.width=mask.current.width;set(0);color([...bg]);rotate(0);tell('已重置')}}>重置</button>
 <button onClick={()=>rotate((rotation+90)%360)}>输出旋转 {rotation}°</button><button className="primary" disabled={!source} onClick={()=>save(true)}>提取首饰外轮廓</button><button disabled={!source} onClick={()=>save()}>另存为印花</button></div>
 <label>{tool==='取背景'?'背景容差 '+tolerance:'画笔半径 '+radius}<input type="range" min="0" max={tool==='取背景'?240:85} value={tool==='取背景'?tolerance:radius} onChange={e=>tool==='取背景'?set(+e.target.value):brush(+e.target.value)}/></label></>
}
