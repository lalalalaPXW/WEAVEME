import {useEffect,useRef,useState} from 'react'
import type {Project} from '../contracts'
import {fresh,pattern} from '../modules/garments'
import {unpackProject} from '../modules/project-delivery'
import {guest} from '../guest'
import {earOptions,type EarSettings} from './outfitEars'
import {motionLive,stopped,type Options} from './motionLive'
import {coatChart} from './coatFit'
import {readModel,neutral,type Look,type Tuning} from './motionFit'
import {deform} from './Solid'
import {imhexPattern} from './glbLayout'
import {Canvas} from './Canvas'
import {texture} from './Orbit'
import {loadClothMaps} from './SwatchMaps'
import {loadRelief} from './PhotoRelief'
import {mirrorItem} from './mirrorItem'
import {fittingControl,type SwitchSignal} from './fittingControl'
import {FrozenRoom} from './FrozenRoom'
import {ClipEditor} from './ClipEditor'
import {Movie} from './Movie'
import {dataURL,download} from './media'
import type {Kind} from './TryImage'
import './motion.css'

type Source={p:Project,urls:Record<string,string>,name:string}
type Key=Options['active']
const keys:Key[]=['A','B']
const cuts=[['短袖','#176e68',0],['长袖','#395085',1],['连衣裙','#873f54',6],['长裤','#4e535b',8]] as const
function preset(i:number){
 const [name,color,cut]=cuts[i],p=fresh()
 p.template=pattern(cut)
 p.parts.forEach(part=>part.color=color)
 return {p,name,urls:{}}
}

function Bake({input,ready,fail}:{input:Source,ready:(look:Look)=>void,fail:(text:string)=>void}){
 const root=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  let alive=true
  const {p,urls,name}=input
  const bake=async()=>{
   await Promise.all([loadClothMaps(p,urls),loadRelief(p.parts,urls)])
   if(!root.current||!alive)return
   const images=await Promise.all(Array.from(root.current.querySelectorAll('svg')).map(el=>texture(el,true,true)))
   if(images.length!==2)throw Error()
   if(alive)ready({type:'design',name,project:p,images})
  }
  void bake().catch(()=>{if(alive)fail('未能生成衣片贴图，请选另一款')})
  return ()=>{alive=false}
 },[input])
 return <div ref={root} hidden>{['front','back'].map(s=><Canvas key={s} p={{...input.p,parts:input.p.parts.filter(t=>t.kind!=='brooch')}} side={s} selected="" select={()=>{}} move={()=>{}} urls={input.urls} zoom={100} clean/>)}</div>
}

const coatRanges:[keyof Tuning,string,number,number][]=[
 ['leftArm','左袖长',65,125],['rightArm','右袖长',65,125],['cuffWidth','袖口宽',65,145],
 ['shoulders','肩宽',82,122],['collar','领口抬高',-12,12]
]
const ranges:[keyof Tuning,string,number,number][]=[['width','衣宽',55,165],['length','衣长',55,145],['x','左右',-35,35],['y','上下',-35,35],['yaw','正面角度',-180,180]]
export function MotionRoom({p,urls,binary,sample}:{sample?:true|string,p:Project,urls:Source['urls'],binary?:Uint8Array}){
 const canvas=useRef<HTMLCanvasElement>(null),live=useRef<ReturnType<typeof motionLive>|null>(null)
 const [state,playback]=useState(stopped),[message,notify]=useState('选择照片、视频或镜头开始试衣')
 const [error,fail]=useState(''),[kind,category]=useState<Kind>('upper'),[method,cut]=useState('商品图')
 const [drafts,stage]=useState<Partial<Record<Key,Source>>>(()=>({A:{p,urls,name:'当前设计'},B:preset(2)}))
 const [config,update]=useState<Options>({slots:{A:{tune:neutral},B:{tune:neutral}},active:'A',mode:'single',split:50,edges:true})
 const [pending,wait]=useState<Key>()
 const [shot,freeze]=useState<ReturnType<ReturnType<typeof motionLive>['freeze']>>()
 const capture=state.sampled!==undefined,[limit,setLimit]=useState(12)
 const [clip,openClip]=useState<ReturnType<ReturnType<typeof motionLive>['clip']>>()
 const recording=useRef(false)
 const [control,operate]=useState<'manual'|'cycle'|'gesture'>('manual')
 const [signal,hint]=useState<SwitchSignal>({progress:0})
 const job=useRef<AbortController|null>(null)
 const {active,slots,mode,split}=config,{look,tune,ears}=slots[active]
 const earrings=look?.type==='design'?earOptions(look.project.parts):[]
 function wear(ears?:EarSettings){
  update(c=>({...c,slots:{...c.slots,[active]:{...c.slots[active],ears}}}))
 }
 useEffect(()=>{
  const engine=live.current=motionLive(canvas.current!,notify,playback)
  if(sample&&!guest&&window.studioHasWearSample)void engine.change('sample')
  return ()=>{job.current?.abort();engine.close();live.current=null}
 },[sample])
 useEffect(()=>{live.current?.configure(config)},[config])
 const canSwitch=!!state.source&&!shot&&!clip&&mode==='single'&&!pending&&!drafts.A&&!drafts.B&&!!slots.A.look&&!!slots.B.look
 const hands=state.source==='camera'&&!state.paused
 useEffect(()=>{
  if(!state.source||mode!=='single'||control==='gesture'&&!hands)operate('manual')
 },[state.source,mode,control,hands])
 useEffect(()=>{
  if(!canSwitch||control!=='cycle')return
  const id=window.setTimeout(()=>update(c=>({...c,active:c.active==='A'?'B':'A'})),5000)
  return ()=>window.clearTimeout(id)
 },[control,canSwitch,active,slots])
 useEffect(()=>{
  const engine=live.current
  if(!engine||!hands||!canSwitch||control!=='gesture')return
  const detect=fittingControl()
  engine.observe((pose,now)=>{
   const status=detect(pose,now)
   hint(old=>old.progress===status.progress&&old.hand===status.hand?old:status)
   const target=status.select
   if(target)update(c=>c.active===target?c:{...c,active:target})
  })
  return ()=>{engine.observe();hint({progress:0})}
 },[control,canSwitch,hands])
 function setLook(key:Key,look:Look){
  stage(v=>({...v,[key]:undefined}))
  const id=key==='A'&&look.type==='design'&&earOptions(look.project.parts).find(t=>t.id===sample)?.id
  update(c=>({...c,slots:{...c.slots,[key]:{look,tune:neutral,...(id?{ears:{id,size:100,spread:100,drop:12,hair:true}}:{})}}}))
 }
 function useDesign(input:Source){
  fail('');stage(v=>({...v,[active]:input}))
 }
 function adjust(tune:Tuning){
  update(c=>({...c,slots:{...c.slots,[active]:{...c.slots[active],tune}}}))
 }
 async function load(file?:File){
  const controller=job.current=new AbortController(),signal=controller.signal
  fail('');wait(active)
  try{
   if(file&&file.size>33*1024**2)throw Error('服装文件请控制在 33 MiB 以内')
   const name=file?.name??'当前模型'
   let item:Look
   if(file&&/\.weaveme$/i.test(name)){
    const {project,files}=await unpackProject(new Uint8Array(await file.arrayBuffer()))
    signal.throwIfAborted()
    if(!project.model){
     useDesign({p:project,urls:Object.fromEntries(project.assets.map(a=>[a.id,dataURL(files[a.id])])),name})
     return
    }
    item=await readModel(files[project.model.assetId],kind,name)
    if(item.type==='glb')deform(item.group,project.model.strokes??[])
   }else if(!file||/\.glb$/i.test(name)){
    item=await readModel(file?new Uint8Array(await file.arrayBuffer()):binary!,kind,name)
    if(!file&&p.model&&item.type==='glb')deform(item.group,p.model.strokes??[])
   }else{
    const {project,images}=await mirrorItem(file,kind,method,signal)
    item={type:'design',project,images,name}
   }
   signal.throwIfAborted()
   setLook(active,item)
  }catch(e){if(!signal.aborted)fail(e instanceof Error?e.message:'无法读取这款服装')}
  finally{if(!signal.aborted)wait(undefined)}
 }
 const has=Boolean(state.source),divided=mode==='pair'||mode==='original'
 return <div className="motionRoom">
  {keys.map(k=>drafts[k]&&<Bake key={k} input={drafts[k]!} ready={l=>setLook(k,l)} fail={t=>{stage(v=>({...v,[k]:undefined}));fail(t)}}/>)}
  {clip&&<ClipEditor frames={clip} close={()=>openClip(undefined)}/>}
  {shot&&<FrozenRoom shot={shot} close={()=>freeze(undefined)}/>}
  <div className="motionViewer" hidden={!!shot||!!clip}>
   <div className="motionBar">
    <label className="motionFile">人物照片或视频<input aria-label="人物照片或视频" type="file" accept="video/*,image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void live.current?.change(f)}}/></label>
    {!guest&&window.studioHasWearSample&&<button onClick={()=>live.current?.change('sample')}>试用样片</button>}
    <button onClick={()=>live.current?.change('camera')}>开启镜头</button>
    <button onClick={()=>live.current?.clear()}>清空画面</button>
   </div>
   <div className="motionFrame">
    <canvas ref={canvas} width={1} height={1} aria-label="动态试衣画面"/>
    {!has&&<div className="motionHint"><b>用同一个动作，试两款衣服</b><p>选择单人正面照片或视频，尽量让双肩和腰部入镜。</p>{!guest&&window.studioHasWearSample&&<button onClick={()=>live.current?.change('sample')}>从样片开始 →</button>}</div>}
    {control==='gesture'&&hands&&signal.hand&&<div className="motionDwell">{signal.hand} · {Math.round(100*signal.progress)}%<progress max={1} value={signal.progress}/></div>}
    {has&&divided&&<><span>{mode==='pair'?'A':'原片'}</span><span>{mode==='pair'?'B':active}</span></>}
   </div>
   <div className="motionStatus" role="status">{message}</div>
   {has&&<div className="motionBar">
    {state.source!=='photo'&&<button onClick={()=>live.current?.pause()}>{state.paused?'继续播放':'定格'}</button>}
    {state.source==='file'&&state.duration>0&&<input aria-label="视频时间" type="range" value={state.time} min={0} max={state.duration} step=".01" onChange={e=>live.current?.seek(+e.target.value)}/>}
    {!guest&&state.source==='file'&&<>
     <select aria-label="短片采样帧数" disabled={capture} value={limit} onChange={e=>setLimit(+e.target.value)}>
      <option value="12">12 帧</option><option value="24">24 帧</option></select>
     <button aria-pressed={capture} onClick={()=>{live.current?.collect(!capture,limit);fail('')}}>{capture?'停止收集并清空':'收集 '+limit+' 帧后暂停'}</button>
     {!capture&&<button onClick={()=>{live.current?.collect(true,limit,true);fail('')}}>从片头收集</button>}
     {capture&&<><span role="status">{state.ended?'片段结束 · ':''}已收集 {state.sampled} / {limit} 帧</span>
      <button onClick={()=>{live.current?.collect(true,limit,true);fail('')}}>从头重采</button></>}
     {capture&&<button disabled={(state.sampled??0)<2} onClick={()=>{
      if(recording.current){fail('请先停止录制');return}
      try{openClip(live.current?.clip());fail('')}catch(e){fail((e as Error).message)}
     }}>修正视频遮挡</button>}
    </>}
    {!guest&&<button className="freezeLaunch" disabled={!!pending||!!drafts[active]} onClick={()=>{
     if(recording.current){fail('请先停止录制');return}
     try{freeze(live.current?.freeze());fail('')}catch(e){fail(e instanceof Error?e.message:'请先加载画面')}
    }}>定格精修</button>}
    <button onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,'织我试衣.png')})}>保存画面</button>
    {state.source!=='photo'&&<Movie canvas={canvas} recording={recording} name="试衣"/>}
   </div>}
  </div>
  <div className="motionControls" hidden={!!shot||!!clip}>
   <h3>试穿衣橱</h3>
   <div className="motionCards">{keys.map(k=><button key={k} aria-label={'款式 '+k} aria-pressed={active===k} onClick={()=>update(c=>({...c,active:k}))}><b>{k}</b><span>{drafts[k]||pending===k?'正在准备…':slots[k].look?.name??'待选择'}</span></button>)}</div>
   <div className="motionBar">{(['single','pair','original','layers'] as const).map((m,i)=><button key={m} aria-pressed={mode===m} onClick={()=>update(c=>({...c,mode:m}))}>{['单款','双款对比','原片对比','叠穿'][i]}</button>)}</div>
   {mode==='single'&&has&&<div className="motionLining">
    <label><input type="checkbox" aria-label="自动轮换" checked={control==='cycle'} onChange={e=>operate(e.target.checked?'cycle':'manual')}/>每 5 秒自动轮换</label>
    {hands&&<label><input type="checkbox" checked={control==='gesture'} onChange={e=>operate(e.target.checked?'gesture':'manual')}/>举手换款</label>}
    {control==='gesture'&&hands&&<small>左手选 A，右手选 B。双手入镜，单手举过肩 1.5 秒，放下再换。</small>}
   </div>}
   {mode==='layers'&&<small>先穿 A，再叠加 B。选择上方款式可以独立调整位置。</small>}
   {divided&&<label className="motionRange">分界<input aria-label="对比分界" type="range" min="1" max="99" value={split} onChange={e=>{const split=+e.target.value;update(c=>({...c,split}))}}/>{split}%</label>}
   {has&&<div className="motionLining">
    <label title="只向附近的原衣区域延伸面料，保持领口与手部边界"><input type="checkbox" checked={config.edges} onChange={e=>update({...config,edges:e.target.checked})}/>融合衣缘</label>
    <label>领口内搭 <select aria-label="领口内搭" value={config.insert??'auto'} onChange={e=>update({...config,insert:e.target.value as Options['insert']})}>
     <option value="auto">大衣同色</option><option value="ivory">象牙白针织</option><option value="dark">深色针织</option><option value="off">保留原衣</option></select></label>
    <small>正面试穿时，只在两侧衣襟之间识别出的原衣上添加内搭。</small>
    <label><input type="checkbox" checked={!!config.lining} onChange={e=>update({...config,lining:e.target.checked?'#493143':undefined})}/>原上衣换色</label>
    {config.lining&&<><input aria-label="原上衣颜色" type="color" value={config.lining} onChange={e=>update({...config,lining:e.target.value})}/><small>仅在识别到衣物时生效</small></>}
   </div>}
   {!!earrings.length&&<fieldset className="motionEars">
    <legend>搭配工程里的耳坠 · {active}</legend>
    <select aria-label="同款耳坠" value={ears?.id??''} onChange={e=>wear(e.target.value?{id:e.target.value,size:100,spread:100,drop:12}:undefined)}>
     <option value="">不佩戴</option>
     {earrings.map((p,i)=><option key={p.id} value={p.id}>{i+1} · {p.label} · {p.rails!.length} 条路径</option>)}
    </select>
    {ears&&<>
     {([['size','耳坠大小',50,220],['spread','耳距',70,140],['drop','耳位上下',-12,35]] as const).map(([key,name,min,max])=><label className="motionRange" key={key}>{name}<input aria-label={name} type="range" min={min} max={max} value={ears[key]} onChange={e=>wear({...ears,[key]:+e.target.value})}/>{ears[key]}%</label>)}
     <label><input type="checkbox" checked={!!ears.hair} onChange={e=>wear({...ears,hair:e.target.checked})}/> 头发遮住耳坠</label>
     <small>侧脸保留可见耳位，手挡住时隐藏。头发遮挡需本地分割，长发在耳后时可关闭。叠穿优先采用 B 的耳坠。</small>
    </>}
   </fieldset>}
   <div className="motionHeading">替换款式 {active}</div>
   <fieldset disabled={!!pending||!!drafts[active]}>
    <div className="motionBar"><button onClick={()=>useDesign({p,urls,name:'当前设计'})}>当前设计</button>{cuts.map(([name],i)=><button key={name} onClick={()=>useDesign(preset(i))}>{name}</button>)}</div>
    <div className="motionBar">
     <select aria-label="导入衣物类别" value={kind} onChange={e=>category(e.target.value as Kind)}><option value="upper">上装</option><option value="lower">下装</option><option value="overall">全身</option></select>
     <select aria-label="衣图类型" value={method} onChange={e=>cut(e.target.value)}>{['商品图','透明图','穿搭照'].map(t=><option key={t}>{t}</option>)}</select>
     {binary&&<button onClick={()=>load()}>当前 GLB</button>}
     <label className="motionFile">导入衣服<input aria-label="导入衣服" type="file" accept=".weaveme,.glb,image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/></label>
    </div>
   </fieldset>
   <small>支持 .weaveme、衣物图片和静态 GLB。导入图片或模型前先选上装、下装或全身。</small>
   {error&&<div role="alert">{error}</div>}
   {look?.type==='glb'&&<details><summary>{look.report.parts} 部件 · {look.report.triangles.toLocaleString()} 三角面 · {look.report.images} 贴图</summary>
    <div className="motionBar"><button onClick={()=>download(new Blob([JSON.stringify(look.report,null,2)]),'GLB-结构.json')}>导出结构报告</button><button onClick={()=>download(new Blob([imhexPattern]),'gltf.hexpat')}>保存 ImHex 定义</button></div>
   </details>}
   <div className="motionHeading">调整 {active}<div>{has&&<button onClick={()=>{
    try{const next=live.current?.align();if(next){adjust(next);fail('')}}
    catch(e){fail(e instanceof Error?e.message:'请手动对位')}
   }}>按原衣对齐</button>} <button onClick={()=>adjust(neutral)}>复位</button></div></div>
   {ranges.map(([key,title,min,max])=>key==='yaw'&&look?.type!=='glb'?null:<label className="motionRange" key={key}>{title}<input aria-label={title} type="range" min={min} max={max} value={tune[key]} onChange={e=>adjust({...tune,[key]:+e.target.value})}/>{tune[key]}{key==='yaw'?'°':'%'}</label>)}
   {look?.type==='design'&&coatChart(look.project.template)&&<details>
    <summary>分袖与领肩</summary>
    <small>左右以穿衣人为准。领口按肩宽移动，腰带位置不变。袖长最多到腕外一小段。</small>
    {coatRanges.map(([key,title,min,max])=>{
     const value=tune[key]??(key==='collar'?0:100)
     return <label key={key} className="motionRange">{title}<input aria-label={title} type="range" min={min} max={max} value={value} onChange={e=>adjust({...tune,[key]:+e.target.value})}/>{value}%</label>
    })}
   </details>}
   <small>试穿调整不更改工程。原衣可能露出，预览仅供搭配参考。定格仍占用镜头，清空或关闭即可释放。</small>
  </div>
 </div>
}
