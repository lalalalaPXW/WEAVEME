export type Stroke={frame:number,add:boolean,diameter:number,path:[number,number][]}
export function paintMask(ctx:CanvasRenderingContext2D,frame:number,strokes:Stroke[]){
 ctx.save()
 ctx.lineCap='round';ctx.lineJoin='round'
 for(const stroke of strokes){
  if(stroke.frame!==frame||!stroke.path.length)continue
  ctx.strokeStyle=ctx.fillStyle=stroke.add?'white':'black'
  ctx.lineWidth=stroke.diameter
  ctx.beginPath()
  const [x,y]=stroke.path[0]
  if(stroke.path.length===1){
   ctx.arc(x,y,stroke.diameter/2,0,2*Math.PI);ctx.fill()
  }else{
   ctx.moveTo(x,y)
   for(const p of stroke.path.slice(1))ctx.lineTo(...p)
   ctx.stroke()
  }
 }
 ctx.restore()
}
// Source time, never inference latency. Ignore duplicate callbacks and
// brief losses of pose without clearing frames from the same sampling run.
export function acceptSample(last:number|undefined,time:number,fitted:boolean){
 return fitted&&Number.isFinite(time)&&time>=0&&(last===undefined||time-last>=.04-1e-6)
}
export function frameDelay(frames:{time:number}[],index:number){
 const d=frames[index+1]?frames[index+1].time-frames[index].time:frames[index].time-(frames[index-1]?.time??frames[index].time-.125)
 return Number.isFinite(d)?Math.min(1000,Math.max(40,Math.round(1000*d))):125
}
// Silent, canvas-only recording. Use exactly the same composite as the PNG exporter.
export async function recordClip(frames:{time:number}[],render:(i:number)=>HTMLCanvasElement,signal:AbortSignal){
 if(!globalThis.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('此浏览器没有视频编码，请导出逐帧文件')
 const type=['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
 if(!type)throw Error('不支持 WebM，请改用逐帧导出')
 const first=render(0)
 const out=document.createElement('canvas')
 out.width=first.width;out.height=first.height
 const ctx=out.getContext('2d')!
 ctx.drawImage(first,0,0)
 const stream=out.captureStream(25)
 let recorder:MediaRecorder|undefined
 try{
  recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4000000})
  const chunks:Blob[]=[]
  let failed=false
  const done=new Promise<void>(resolve=>{
   recorder!.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   recorder!.onstop=()=>resolve()
   recorder!.onerror=()=>{failed=true;resolve()}
  })
  recorder.start()
  let tick=performance.now()
  for(let i=0;i<frames.length;i++){
   signal.throwIfAborted()
   if(failed||document.hidden)throw Error('录制被中断，请保持窗口在前台重试')
   ctx.drawImage(i?render(i):first,0,0)
   tick+=frameDelay(frames,i)
   await new Promise(r=>setTimeout(r,Math.max(42,tick-performance.now())))
  }
  recorder.stop()
  await done
  signal.throwIfAborted()
  if(failed||!chunks.length)throw Error('没有录到画面，请改用逐帧导出')
  return new Blob(chunks,{type:'video/webm'})
 }finally{
  if(recorder&&recorder.state!=='inactive')recorder.stop()
  stream.getTracks().forEach(t=>t.stop())
 }
}
