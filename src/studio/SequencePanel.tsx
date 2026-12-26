import {useState,useRef,useEffect} from 'react'
import {originalHem,type HemCut} from './meshHem'
import {garmentFrames,garmentPreview} from './garmentSequence'

export function SequencePanel({disabled,commit}:{disabled:boolean,commit:(files:File[],cut:HemCut)=>Promise<void>}){
 const [frames,list]=useState<File[]>([]),[at,seek]=useState(0),[angle,turn]=useState(0)
 const [cut,shape]=useState(originalHem)
 const [playing,play]=useState(false),[error,warn]=useState('')
 const [ready,paint]=useState<{file:File,angle:number,cut:HemCut}>()
 const zoom=useRef<number|undefined>(undefined),view=useRef<HTMLCanvasElement>(null)
 const file=frames[at],shown=file&&ready?.file===file&&ready.angle===angle&&ready.cut===cut
 useEffect(()=>{
  if(!file)return
  let active=true
  const job=setTimeout(async()=>{
   try{
    const source=await file.text()
    if(!active||!view.current)return
    const c=view.current,result=garmentPreview(source,angle*Math.PI/180,c.width,zoom.current,cut)
    c.getContext('2d')!.putImageData(new ImageData(result.pixels,c.width,c.height),0,0)
    zoom.current=result.zoom
    paint({file,angle,cut});warn('')
   }catch(e){if(active){warn((e as Error).message);play(false);paint(undefined)}}
  },playing?0:45)
  return ()=>{active=false;clearTimeout(job)}
 },[file,angle,playing,cut])
 useEffect(()=>{
  if(!playing||!shown||disabled)return
  const job=setTimeout(()=>seek(i=>(i+1)%frames.length),110)
  return ()=>clearTimeout(job)
 },[playing,shown,disabled,frames.length])
 return <details onToggle={e=>{if(!e.currentTarget.open)play(false)}}>
 <summary>动态衣片 · OBJ 序列</summary>
 <p>按编号读取 0000_garment.obj 等衣片。忽略人体文件。居中慢放可检查衣摆和褶皱，选定帧会作为独立实体导入，原序列留在本机。</p>
 <input type="file" multiple accept=".obj" aria-label="选择衣片序列" disabled={disabled} onChange={e=>{
  const files=Array.from(e.target.files??[]);e.target.value=''
  if(!files.length)return
  list([]);seek(0);shape(originalHem);play(false);paint(undefined);warn('');zoom.current=undefined
  try{list(garmentFrames(files))}catch(e){warn((e as Error).message)}
 }}/>
 {error&&<p role="alert">{error}</p>}
 {file&&<>
 <canvas ref={view} aria-label="衣片逐帧预览" width={320} height={320} style={{width:'100%',maxWidth:320,background:'#192934',opacity:shown?1:.4}}/>
 <p>{file.name} · {at+1} / {frames.length}</p>
 <label>逐帧<input type="range" aria-label="衣片帧" min={0} max={frames.length-1} value={at} onChange={e=>{play(false);seek(+e.target.value)}}/></label>
 <label>转角 {angle}°<input type="range" aria-label="衣片转角" min={-180} max={180} value={angle} onChange={e=>turn(+e.target.value)}/></label>
 <button onClick={()=>shape({...originalHem,front:32,normalize:cut.normalize})}>前短后长</button>
 <button onClick={()=>shape({...originalHem,left:38,right:4,normalize:cut.normalize})}>斜裁</button>
 <button onClick={()=>shape(originalHem)}>原衣摆</button>
 {([['left','左侧裁短'],['right','右侧裁短'],['front','前摆再短']] as const).map(([k,label])=>
 <label key={k}>{label} {cut[k]}%<input type="range" aria-label={label} value={cut[k]} min={0} max={45} onChange={e=>shape({...cut,[k]:+e.target.value})}/></label>)}
 <label><input type="checkbox" checked={cut.normalize} onChange={e=>shape({...cut,normalize:e.target.checked})}/>按原模型居中并归一到 ±1</label>
 <p>Y 轴向上，正 Z 为前。裁口开放，导入时保留原顶点色和 UV。无色使用雾蓝。归一后丢失实物尺寸。</p>
 <button disabled={disabled||frames.length===1} onClick={()=>play(!playing)}>{playing?'暂停衣片':'循环慢放'}</button>
 <button disabled={disabled||!shown||playing} onClick={()=>void commit([file],cut)}>导入这帧</button>
 </>}
 </details>
}
