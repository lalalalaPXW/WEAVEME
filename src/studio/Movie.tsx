import {useEffect,useRef,useState,type RefObject} from 'react'
import {portraitStream} from '../../vendor/bridges/portrait'
import {download} from './media'

// Record only the composited canvas. Never request a new camera or microphone track.
export function Movie({canvas,name,recording}:{canvas:RefObject<HTMLCanvasElement|null>,name:string,recording?:RefObject<boolean>}){
 const [label,set]=useState(''),current=useRef<MediaRecorder|null>(null)
 const [format,frame]=useState('original'),release=useRef<()=>void>(()=>{})
 useEffect(()=>()=>{release.current();if(recording)recording.current=false;const r=current.current;if(r){r.onstop=null;if(r.state!=='inactive')r.stop();r.stream.getTracks().forEach(t=>t.stop())}},[recording])
 function start(){
  if(current.current){if(current.current.state==='recording')current.current.stop();return}
  if(!canvas.current)return
  let stream:MediaStream|undefined
  try{
   const type=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
   if(!type)throw Error()
   if(format==='original')stream=canvas.current.captureStream(30)
   else{
    const output=portraitStream(canvas.current,+format)
    stream=output.stream;release.current=output.stop
   }
   const r=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6500000})
   const chunks:Blob[]=[]
   let failed=false
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onerror=()=>{failed=true}
   r.onstop=()=>{
    if(recording)recording.current=false
    release.current();clearTimeout(timer);r.stream.getTracks().forEach(t=>t.stop());current.current=null
    if(failed||!chunks.length){set('录制失败');return}
    download(new Blob(chunks,{type:r.mimeType}),name+'-设计沟通草稿.webm')
    set('')
   }
   r.start(500)
   if(recording)recording.current=true
   current.current=r;set('停止并保存')
   const timer=setTimeout(()=>{if(r.state==='recording')r.stop()},30000)
  }catch{release.current();stream?.getTracks().forEach(t=>t.stop());set('设备不支持录制')}
 }
 return <>{name!=='展示'&&<select style={{maxWidth:'100%'}} aria-label="录像构图" disabled={label==='停止并保存'} value={format} onChange={e=>frame(e.target.value)}>
 <option value="original">录像 · 原画幅</option><option value=".5">竖屏 · 居中裁切</option><option value=".25">竖屏 · 偏左裁切</option><option value=".75">竖屏 · 偏右裁切</option></select>}
 <button onClick={start} title="最长 30 秒，无声音。关闭窗口会放弃录制。">{label||'录制'+name+'视频'}</button></>
}
