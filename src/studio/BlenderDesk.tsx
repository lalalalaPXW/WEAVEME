import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import * as T from 'three'
import {guest,staticSite} from '../guest'
import type {Project} from '../contracts'
import type {Part} from '../modules/garments'
import {assemble} from './MaterialFactory'
import {loadClothMaps} from './SwatchMaps'
import {loadRelief} from './PhotoRelief'
import {deform} from './Solid'
import {dress} from './ClothMesh'
import {Canvas} from './Canvas'
import {texture} from './Orbit'
import {renderScene,snapshotGLB,type SceneSettings,type Lighting} from './sceneSnapshot'
import {download} from './media'
import './blenderDesk.css'

type Source={object:T.Object3D,rotation:T.Quaternion}
type Props={bake?:(file:File)=>Promise<void>,p?:Project,part?:Part,urls:Record<string,string>,source?:()=>Source,binary?:boolean,disabled?:boolean,label?:string,requested?:boolean}
type Result=Awaited<ReturnType<typeof renderScene>>&{url:string,raw:ArrayBuffer,signature:string}
function release(scene:T.Object3D){
 scene.traverse(o=>{
  if(o instanceof T.Mesh){
   o.geometry.dispose()
   for(const m of [o.material].flat()){
    m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.specularColorMap?.dispose();m.dispose()
   }
  }
 })
}

function Session({p,part,urls,base,bake,binary,requested,close}:Props&{close:()=>void,base?:Source}){
 const name=part?.label??(binary?'实体':'成衣')
 const kind=binary?'model':part?'jewel':'cloth'
 const start:SceneSettings={kind,light:part?'carbon':'ivory',transparent:false,size:600,angle:0,exposure:0,bevel:false,thickness:false}
 const [settings,adjust]=useState(start)
 const ring=part?.label==='戒指'&&!base
 const [yaw,turn]=useState(ring?-26:0),[pitch,tilt]=useState(ring?48:0)
 const [stage,notify]=useState(''),[error,warn]=useState('')
 const [result,show]=useState<Result>()
 const root=useRef<HTMLDivElement>(null)
 const request=useRef<AbortController|null>(null)
 const signature=JSON.stringify([settings,yaw,pitch])
 const previous=!!result&&result.signature!==signature
 const busy=!!stage
 function update(values:Partial<SceneSettings>){adjust({...settings,...values})}
 useEffect(()=>{
  const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close()}}
  window.addEventListener('keydown',esc,true)
  return ()=>window.removeEventListener('keydown',esc,true)
 },[close])
 useEffect(()=>()=>{request.current?.abort()},[])
 useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url)},[result])
 async function capture(exportOnly=false){
  if(request.current)return
  const job=new AbortController()
  request.current=job
  const {signal}=job
  warn('');notify('正在读取当前几何和材质…')
  try{
   const q=new T.Quaternion().setFromEuler(new T.Euler(pitch*Math.PI/180,yaw*Math.PI/180,0,'YXZ'))
   let raw:ArrayBuffer
   if(base)raw=await snapshotGLB(base.object,q.multiply(base.rotation))
   else{
    if(part)await loadRelief([part],urls)
    else if(p)await Promise.all([loadClothMaps(p,urls),loadRelief(p.parts,urls)])
    if(signal.aborted)return
    const images=part?[]:await Promise.all(Array.from(root.current!.querySelectorAll('svg')).map(el=>texture(el,true,true)))
    if(signal.aborted)return
    const mesh=part?assemble(part):dress(p!,images)
    try{
     const strokes=part?part.strokes:p?.template.strokes
     if(strokes?.length)deform(mesh,strokes)
     raw=await snapshotGLB(mesh,q)
    }finally{release(mesh)}
   }
   if(signal.aborted)return
   if(staticSite||exportOnly){
    download(new Blob([raw],{type:'model/gltf-binary'}),name+'-Blender.glb')
    return
   }
   notify('Blender 正在本机渲染 '+settings.size+' px…')
   const next=await renderScene(raw,settings,signal)
   if(!signal.aborted)show({...next,url:URL.createObjectURL(next.image),raw,signature})
  }catch(e){
   if(!signal.aborted)warn(e instanceof TypeError?'请启动「启动织我工作室.cmd」，检查 7834 端口的本机服务。':e instanceof DOMException?'本次渲染超时或已中断。':(e as Error).message)
  }finally{if(request.current===job){request.current=null;notify('')}}
 }
 async function importResult(){
  if(!result?.baked||!bake||busy||previous)return
  notify('正在写入独立实体…')
  try{
   await bake(new File([result.baked],name+'-Blender.glb',{type:'model/gltf-binary'}))
   close()
  }catch(e){warn(e instanceof Error?e.message:'不能写入实体，请导出后重试。')}
  finally{notify('')}
 }
 const run=useRef(capture)
 useEffect(()=>{if(requested&&!staticSite)void run.current()},[requested])
 const r=result?.report
 return <div className="sceneShade"><div role="dialog" aria-modal="true" aria-label="Blender 工作台" className="sceneDesk">
  <div hidden ref={root}>{!base&&p&&!part&&['front','back'].map(side=><Canvas key={side} p={{...p,parts:p.parts.filter(t=>t.kind!=='brooch')}} side={side} urls={urls} clean selected="" select={()=>{}} move={()=>{}} zoom={100}/>)}</div>
  <div className="sceneHeader"><b>BLENDER　 /　 {name}</b><small>{base?'取景方向 · 自动居中':'当前可编辑稿'} · 仅本机</small><button onClick={close}>返回设计　×</button></div>
  <div className="sceneBody">
   <div className={'scenePicture '+(result?'check':'')}>
    {result?<img src={result.url} alt="当前作品的 Blender 渲染"/>:staticSite?<div><b>导出到 Blender</b><p>保留当前模型、材质与贴图。下载后在 Blender 中选择「文件 → 导入 → glTF 2.0」。</p><p>如需 Cycles 渲染和 .blend 文件，请在本机启动 Blender 服务并导入工程。</p></div>:<div><b>当前作品 · Cycles</b><p>{base?'沿用打开面板时的视角。':'从现有几何生成三维场景。'}保留可见部件和内嵌贴图。</p></div>}
    {(busy||previous||error)&&<span role="status">{error||stage||'参数已改，画面是上一次渲染。'}</span>}
   </div>
   <div className="sceneControls">
    <fieldset disabled={busy}>
     <legend>{staticSite?'模型朝向':'布光与构图'}</legend>
     {!staticSite&&<div>{([['ivory','暖白'],['pearl','冷白'],['carbon','深灰']] as const).map(([k,n])=><button key={k} aria-pressed={settings.light===k} onClick={()=>update({light:k as Lighting})}>{n}</button>)}</div>}
     <div>{([['初始',0,0],['斜侧',-35,20],['背面',180,0],...(part?[['看镶面',-14,68] as const]:[])] as const).map(([title,y,x])=>
      <button key={title} aria-pressed={yaw===y&&pitch===x} onClick={()=>{turn(y);tilt(x)}}>{title}</button>)}</div>
     {([['旋转',yaw,turn,-180,180],['俯仰',pitch,tilt,-90,90],['光位',settings.angle,(n:number)=>update({angle:n}),-180,180],['曝光',settings.exposure,(n:number)=>update({exposure:n}),-2,2]] as const).filter((_,i)=>!staticSite||i<2).map(([title,value,fn,min,max])=>
      <label className="sceneSlider" key={title}>{title}<input type="range" aria-label={title} min={min} max={max} step={max===2?.1:1} value={value} onChange={e=>fn(+e.target.value)}/><span>{value}{max===2?'':'°'}</span></label>)}
     {!staticSite&&<><div><label><input type="checkbox" checked={settings.transparent} onChange={e=>update({transparent:e.target.checked})}/>透明底</label>
     {kind!=='model'&&<><label>{kind==='cloth'?'经纬微纹':'金属拉丝'} · {settings.surfaceDetail??0}%
      <input aria-label="微纹强度" type="range" min="0" max="100" value={settings.surfaceDetail??0} onChange={e=>update({surfaceDetail:+e.target.value})}/></label>
      {!!settings.surfaceDetail&&<small>细节保存在 .blend 材质节点与渲染图中。GLB 保留原贴图。</small>}</>}
     {kind==='cloth'&&<label><input type="checkbox" checked={!!settings.refine} onChange={e=>update({refine:e.target.checked})}/>细分衣身与叠片</label>}
     {kind==='cloth'&&<label><input type="checkbox" checked={settings.thickness} onChange={e=>update({thickness:e.target.checked})}/>开放衣边加厚</label>}
     {part&&<label><input type="checkbox" checked={settings.bevel} onChange={e=>update({bevel:e.target.checked})}/>金属微倒角</label>}</div>
     <div>{[600,1000,1600].map(size=><button key={size} aria-pressed={settings.size===size} onClick={()=>update({size})}>{size} px</button>)}</div></>}
    </fieldset>
    <button className="primary" disabled={busy} onClick={()=>void capture()}>{staticSite?'下载 Blender 场景 GLB':result?'重新渲染':'渲染当前作品'}</button>
    {!staticSite&&<button disabled={busy} onClick={()=>void capture(true)}>下载 Blender 场景 GLB</button>}
    {busy&&<button onClick={()=>{request.current?.abort();warn('已停止接收，本机渲染可能仍在运行。')}}>停止等待</button>}
    {result&&r&&<div className="sceneReport">
     <b>Blender {r.version}　·　{r.meshes} 个网格</b>
     <p>{r.vertices.toLocaleString()} 顶点 · {r.triangles.toLocaleString()} 三角面<br/>{r.materials} 材质 · {r.packed} 内嵌图像{r.bevels>0&&<> · {r.bevels} 组焊接与倒角</>}{r.shells>0&&<> · {r.shells} 个实体化修改器</>}{!!r.detailed&&<> · {r.detailed} 组微纹材质</>}{!!r.refined&&<> · {r.refined} 处曲面细分</>}</p>
     <details><summary>查看网格边界</summary><p>单面邻接边 {r.boundary}，多于两个邻面的边 {r.shared}。按导入网格统计，包含 UV 拆点和开放衣边，不代表实物缺陷或铸造检验。</p><button onClick={()=>download(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}),name+'-网格统计.json')}>保存网格统计</button></details>
     <div><button onClick={()=>download(result.image,name+'-Cycles.png')}>保存 PNG</button><button onClick={()=>download(result.blend,name+'-工作台.blend')}>保存 .blend</button><button onClick={()=>download(new Blob([result.raw]),name+'-快照.glb')}>保存 GLB</button></div>
     {result.baked?<><div>
      <button onClick={()=>download(result.baked!,name+'-Blender.glb')}>保存修改后 GLB</button>
      {bake&&<button disabled={busy||previous} onClick={()=>void importResult()}>写入立体 · 替换外部实体</button>}
     </div><small>修改后 GLB 已应用修改器。写入会替换当前工程中的独立实体，可撤销，保留原裁片和首饰结构。</small></>:(r.shells>0||r.bevels>0||!!r.refined)&&<small>未能生成符合导入限制的修改后 GLB，可下载 .blend 编辑。</small>}
    </div>}
    {!staticSite&&<small>网格只交给本机服务，可能含面料、图案和首饰贴图。光照、材质和视角采用 Blender 近似。细分只作用于符合网格限制的衣身与叠片，可能改变边缘弧度。加厚与倒角按相对尺寸预演，可能发生穿插。下载的是上一次渲染的结果，修改器不写回原稿。</small>}
   </div>
  </div>
 </div></div>
}
export function BlenderDesk(props:Props){
 const [open,toggle]=useState(!!props.requested)
 const [base,freeze]=useState<Source>()
 if(guest)return null
 return <><button className="sceneOpen" disabled={props.disabled} onClick={()=>{freeze(props.source?.());toggle(true)}}>{staticSite?'导出到 Blender':props.label??'Blender 渲染'}</button>
 {open&&createPortal(<Session {...props} base={base} close={()=>{toggle(false);freeze(undefined)}}/>,document.body)}</>
}

