import {useState,type Ref} from 'react'
import {inspectMeshes,inspectionNotes,type Inspection} from './jewelInspection'
import {Box3,Mesh,Vector3,type Group} from 'three'
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js'
import type {Part} from '../modules/garments'
import {assemble} from './MaterialFactory'
import {loadRelief} from './PhotoRelief'
import {bandScale} from './RingBand'
import {deform} from './Solid'
import {download} from './media'

// Export the design in its neutral frame, independent of the viewport.
// A ring's band and all its attachments share the same modelling scale.
function withAssembly<T>(a:Part,width:number|undefined,read:(group:Group,meshes:number,triangles:number,size:number[])=>T){
 if(!a.band&&(!width||!Number.isFinite(width)||width<=0||width>9999.99))throw Error('请指定整件目标总宽')
 const group=assemble(a)
 try{
  if(a.strokes?.length)deform(group,a.strokes)
  let triangles=0,meshes=0
  group.traverse(o=>{
   if(!(o instanceof Mesh))return
   const g=o.geometry
   triangles+=(g.index?.count??g.attributes.position.count)/3
   if(!g.attributes.position.array.every(Number.isFinite))throw Error('网格坐标异常')
   meshes++
  })
  if(!triangles||!Number.isInteger(triangles)||triangles>1500000)throw Error('网格为空或过于复杂，请减少链节或部件')
  const bounds=()=>new Box3().setFromObject(group,true).getSize(new Vector3())
  const extent=bounds().x
  if(!(extent>0))throw Error('模型没有有效宽度')
  group.scale.setScalar(a.band?1/bandScale(a.band):width!/extent)
  group.updateMatrixWorld(true)
  const size=bounds().toArray()
  return read(group,meshes,triangles,size)
 }finally{
  group.traverse(o=>{
   if(!(o instanceof Mesh))return
   o.geometry.dispose()
   for(const mat of [o.material].flat()){
    mat.map?.dispose();mat.bumpMap?.dispose();mat.roughnessMap?.dispose();mat.dispose()
   }
  })
 }
}

export function assemblyStl(a:Part,width?:number){
 return withAssembly(a,width,(group,meshes,triangles,size)=>({
  stl:new STLExporter().parse(group,{binary:true}),meshes,triangles,size
 }))
}

export function inspectAssembly(a:Part,width?:number){
 return withAssembly(a,width,(group,_,__,size)=>({...inspectMeshes(group),size}))
}

export function AssemblyStl({panel,a,urls}:{panel:Ref<HTMLDetailsElement>,a:Part,urls:Record<string,string>}){
 const [width,set]=useState(String(a.widthMm?.value??'')),[message,say]=useState(''),[busy,wait]=useState(false)
 const [target,setTarget]=useState(''),[report,setReport]=useState<Inspection&{size:number[]}>()
 const valid=!target||(+target>0&&Number.isFinite(+target))
 const disabled=busy||(!a.band&&!(+width>0&&+width<=9999.99))
 const summaryRows=valid&&target?3:2
 const notes=report?['外形尺寸 '+report.size.map(n=>n.toFixed(3)).join(' × ')+' mm',
  ...(valid&&target?['自定最小壁厚 '+target+' mm']:[]),...inspectionNotes(report,valid?+target:undefined)]:[]
 async function check(){
  wait(true);say('正在检查已应用的网格…');setReport(undefined)
  try{
   await loadRelief([a],urls)
   await new Promise(resolve=>setTimeout(resolve,30))
   setReport(inspectAssembly(a,Number(width)));say('')
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 async function save(){
  wait(true);say('')
  try{
   await loadRelief([a],urls)
   const {stl,meshes,size}=assemblyStl(a,Number(width))
   download(new Blob([new Uint8Array(stl.buffer)]),'首饰整件-毫米-沟通稿.stl')
   say(meshes+' 个网格 · '+size.map(n=>n.toFixed(2)).join(' × ')+' mm')
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 return <details ref={panel}><summary>整件首饰 · STL</summary>
 {a.band?<p>使用已应用的戒圈毫米比例。塑形后实际内径需复核。</p>:
 <label>本次导出目标总宽 mm<input type="number" min=".01" max="9999.99" step=".01" disabled={busy} value={width} onChange={e=>{set(e.target.value);say('');setReport(undefined)}}/></label>}
 <p>包括已应用的塑形、镶爪及附加件。按毫米读取。各网格可能相交或未闭合，不含颜色、纹理与工艺公差，打印前请检查。</p>
 <label>自定最小壁厚 mm<input type="number" step="any" min="0" placeholder="选填，仅自绘空心截面" value={target} onChange={e=>setTarget(e.target.value)}/></label>
 {!valid&&<small>请输入正数或留空</small>}
 <button disabled={disabled||!valid} onClick={()=>void check()}>检查相交与壁厚</button>
 {report&&<div aria-live="polite">
  {notes.slice(0,summaryRows).map(s=><p key={s}>{s}</p>)}
  <div style={{maxHeight:190,overflow:'auto'}}>{notes.slice(summaryRows,-1).map(s=><p key={s}>{s}</p>)}</div>
  <small>{notes.at(-1)}</small>
  <button disabled={!valid} onClick={()=>download(new Blob([notes.join('\n')],{type:'text/plain;charset=utf-8'}),'首饰几何检查.txt')}>下载几何检查报告</button>
 </div>}
 <button disabled={disabled} onClick={()=>void save()}>导出整件 STL 沟通稿</button>
 <small role="status">{message}</small></details>
}
