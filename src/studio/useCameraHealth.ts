import {useEffect,useState,type RefObject} from 'react'

// Monitor the actual stream, independently of the tracker and GL overlay.
// A dark or frozen camera may have a live track and never emit an error.
export function useCameraHealth(video:RefObject<HTMLVideoElement|null>,active:boolean){
 const [warning,warn]=useState('')
 useEffect(()=>{
  if(!active){warn('');return}
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!
  ctx.canvas.width=24;ctx.canvas.height=18
  let last=-1,dim=0,stale=0,source:HTMLVideoElement['srcObject']=null
  const id=setInterval(()=>{
   const v=video.current
   if(!v||v.srcObject!==source){
    source=v?.srcObject??null;last=-1;dim=stale=0;warn('');return
   }
   if(!source)return
   if(v.readyState<2||v.currentTime===last){
    if(++stale>=5)warn('相机未送出新画面，请重启相机或切换镜头。')
    return
   }
   stale=0;last=v.currentTime
   try{
    ctx.drawImage(v,0,0,24,18)
    const d=ctx.getImageData(0,0,24,18).data
    let lit=0
    for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>42)lit++
    dim=lit<5?dim+1:0
    warn(dim>=4?'画面持续全黑，请打开隐私挡板、补光或切换镜头。':'')
   }catch{warn('无法检查视频帧，请重启相机。')}
  },650)
  return ()=>clearInterval(id)
 },[active,video])
 return warning
}
