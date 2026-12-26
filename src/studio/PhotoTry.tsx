import {guest,staticSite,inferenceHost} from '../guest'
import {GarmentSketch} from './GarmentSketch'
import {KolorsDesign} from './KolorsDesign'
import {SegmentPhoto} from './SegmentPhoto'
import {fabricCanvas} from './BackFabric'
import {TryMaskEditor} from './TryMaskEditor'
import {useEffect,useRef,useState} from 'react'
import type {Project} from '../contracts'
import type {Transfer} from './PhotoStudio'
import {surface,cutProduct,registerBack,detectPerson,fitImage,readImage,type Product,type Person,type Adjust,type Kind,type TryShot} from './TryImage'
import {download} from './media'
import {fitPack,maskedReturn} from './fitExchange'
import {diffuse,fitStyles,fitLabels,fitModels,tryMask,type FitStyle} from './TryDiffusion'
import {ClothPoints} from './ClothPoints'
import './photoTry.css'

const generating='生成中，请保留窗口…'
const initial={width:100,length:100,x:0,y:0}
const methods=['商品图','穿搭照','透明图']
const kinds={upper:'上装',lower:'下装',overall:'连衣裙'}
const labels={width:'宽松度',length:'衣长',x:'水平',y:'上下'}
const message=(e:unknown)=>e instanceof Error?e.message:'图片处理失败'
function GenerationTime(){
 const [seconds,tick]=useState(0)
 useEffect(()=>{
  const start=performance.now()
  const timer=window.setInterval(()=>tick(Math.floor((performance.now()-start)/1000)),1000)
  return ()=>clearInterval(timer)
 },[])
 return <>正在生成试穿照 · 已等 {seconds} 秒，请保留窗口</>
}
function png(c:HTMLCanvasElement){
 return new Promise<Blob>((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('无法导出 PNG'))))
}

export function PhotoTry({p,current,commit,snapshot}:{snapshot?:TryShot,p:Project,current?:string,commit:(v:Transfer)=>Promise<void>}){
 const [layout,chooseFrame]=useState<'original'|'pad'|'stretch'>('original')
 const [canGenerate,enableGeneration]=useState(!guest&&!staticSite)
 useEffect(()=>{
  if(!guest||staticSite)return
  const request=new AbortController()
  fetch('./ai/features',{signal:request.signal,credentials:'omit',cache:'no-store'})
   .then(r=>r.json()).then(v=>{if(!request.signal.aborted)enableGeneration(v.tryOn===true)}).catch(()=>{})
  return ()=>request.abort()
 },[])
 const [person,setPerson]=useState<Person>(),[product,setProduct]=useState<Product>()
 const [drawing,sketch]=useState(false)
 const [uncut,keepOriginal]=useState<Product>()
 const [source,setSource]=useState<HTMLCanvasElement>(),[crop,setCrop]=useState<HTMLCanvasElement>()
 const [segmenting,segment]=useState<HTMLCanvasElement>()
 const [editing,editMask]=useState(false),[custom,setMask]=useState<HTMLCanvasElement>()
 const [fillBack,fill]=useState(true)
 const [rear,setRear]=useState<HTMLCanvasElement>()
 const rearInput=useRef<HTMLInputElement>(null)
 function backPhoto(file?:File){
  if(!product||!file)return
  void run('正在匹配衣物背照…',async signal=>{
   const back=await cutProduct(await readImage(file),method,signal,false)
   setRear(registerBack(product,back))
   if(person)turn(180)
  })
 }
 const [method,setMethod]=useState(methods[0]),[kind,setKind]=useState<Kind>('upper')
 const [adj,adjust]=useState<Adjust>(initial),[split,compare]=useState(0)
 const [permission,allow]=useState(false)
 const [style,choose]=useState<FitStyle>('natural')
 const [continueFit,setContinueFit]=useState(false)
 const [results,saveResults]=useState<Partial<Record<FitStyle,HTMLImageElement>>>({})
 const base=style==='magic'&&continueFit?results.ootd?.src:undefined
 const [returns,keepReturns]=useState<{name:string,image:HTMLImageElement}[]>([])
 const [selectedReturn,selectReturn]=useState<{style:FitStyle,index:number}>()
 const active=selectedReturn?.style===style?selectedReturn.index:-1
 const ai=returns[active]?.image??results[style]
 const [baseline,selectBaseline]=useState<string>()
 const [beforeMask,rememberMaskVersion]=useState<{image:HTMLImageElement,name:string}>()
 const alternatives=[
  ...beforeMask?[{id:'before',name:'修改前 · '+beforeMask.name,image:beforeMask.image}]:[],
  ...fitStyles(kind).flatMap(k=>results[k]?[{id:k,name:fitLabels[k],image:results[k]}]:[]),
  ...returns.map((item,i)=>({...item,id:'file-'+i}))
 ].filter(item=>item.image!==ai)
 const reference=alternatives.find(item=>item.id===baseline)?.image
 function showAI(image?:HTMLImageElement){
  selectBaseline(undefined);selectReturn(undefined)
  if(!image){rememberMaskVersion(undefined);keepReturns([]);setContinueFit(false)}
  saveResults(previous=>image?{...previous,[style]:image}:{})
 }
 function applyMask(m:HTMLCanvasElement){
  setMask(m);editMask(false);allow(false);compare(0);selectBaseline(undefined)
  if(ai)rememberMaskVersion({image:ai,name:returns[active]?.name??fitLabels[style]})
  keepReturns([]);selectReturn(undefined);setContinueFit(false)
  saveResults({})
 }
 const [busy,wait]=useState(''),[note,say]=useState(''),[mode,report]=useState('')
 const [projectionVersion,refreshProjection]=useState(0),[box,select]=useState<number[]>()
 const left=useRef<HTMLInputElement>(null),right=useRef<HTMLInputElement>(null)
 const canvas=useRef<HTMLCanvasElement>(null),preview=useRef<HTMLCanvasElement>(null)
 const draft=useRef<HTMLCanvasElement|undefined>(undefined),op=useRef<AbortController|undefined>(undefined),engine=useRef<Awaited<ReturnType<typeof fitImage>>|undefined>(undefined)
 const [angle,turn]=useState<number>()
 const drag=useRef<{x:number,y:number,start?:number,adj:Adjust}|null>(null)
 const [originalProjection,viewProjection]=useState(false)
 const generated=originalProjection?undefined:ai
 const imported=ai?.dataset.origin==='import'
 const orbit=angle!==undefined
 const [selected,pick]=useState(0)
 const [panel,setPanel]=useState(0)
 useEffect(()=>{if(person&&product)setPanel(1)},[person,product])
 useEffect(()=>{
  if(snapshot)void run('正在定位肩、髋和手臂…',async signal=>{
   let poseError:unknown
   try{
    const person=await detectPerson(snapshot.photo)
    if(!signal.aborted)setPerson(person)
   }catch(error){poseError=error}
   signal.throwIfAborted()
   if(snapshot.garment){
    const image=await readImage(new File([snapshot.garment],'镜前款式.png',{type:'image/png'}))
    signal.throwIfAborted()
    setSource(image);setKind(snapshot.kind);pick(1)
    await isolate(image,'透明图',signal)
   }
   if(poseError)throw poseError
  })
  return ()=>{op.current?.abort();op.current=undefined}
 },[snapshot])
 async function run(title:string,task:(signal:AbortSignal)=>Promise<void>){
  if(op.current||editing)return
  const request=op.current=new AbortController()
  wait(title);say('')
  try{await task(request.signal)}catch(e){if(!request.signal.aborted)say(message(e))}
  finally{if(op.current===request){op.current=undefined;wait('')}}
 }
 function reset(){setMask(undefined);turn(undefined);showAI(undefined);allow(false);compare(0);adjust(initial)}
 async function isolate(image:HTMLCanvasElement,method:string,signal:AbortSignal){
  choose(method==='穿搭照'?'detail':'natural');setRear(undefined);keepOriginal(undefined);setProduct(undefined);setCrop(image);setMethod(method);reset()
  const item=await cutProduct(image,method,signal)
  setProduct(item)
 }
 function load(file:File|undefined,index:number,style=method){
  if(!file)return
  void run(index?'正在定位肩、髋和手臂…':'正在分离衣物并估计深度…',async signal=>{
   const image=await readImage(file)
   if(index){setPerson(undefined);reset();setPerson(await detectPerson(image))}
   else{setSource(image);pick(1);await isolate(image,style,signal)}
  })
 }
 useEffect(()=>{
  function paste(e:ClipboardEvent){
   const file=e.clipboardData?.files[0]
   if(file&&!segmenting&&!drawing){e.preventDefault();load(file,selected)}
  }
  window.addEventListener('paste',paste)
  return ()=>window.removeEventListener('paste',paste)
 })
 useEffect(()=>{
  const dst=preview.current!
  if(!crop)return
  dst.width=crop.width;dst.height=crop.height
  dst.getContext('2d')!.drawImage(crop,0,0)
 },[crop])
 useEffect(()=>{
  let active=true
  report('');draft.current=undefined
  if(product&&person)void fitImage(p,product,person,kind,rear,fillBack).then(e=>{
   if(!active){e.dispose();return}
   // React may batch a reset and a synchronous rebuild into one update.
   // Trigger a fresh frame even if the previous engine was already ready.
   engine.current=e;refreshProjection(version=>version+1)
  }).catch(e=>{if(active)say(message(e))})
  return ()=>{active=false;engine.current?.dispose();engine.current=undefined}
 },[product,person,kind,p,rear,fillBack])
 useEffect(()=>{
  const active=engine.current
  if(!active)return
  const frame=requestAnimationFrame(()=>{
   if(engine.current!==active)return
   try{
    const {layer,physical}=active.render(canvas.current!,adj,angle)
    draft.current=layer;report(physical?'三维投影':'软件投影')
   }catch(e){draft.current=undefined;report('');say(message(e))}
  })
  return ()=>cancelAnimationFrame(frame)
 },[adj,projectionVersion,angle])
 function edit(image:HTMLCanvasElement,m=method){void run('正在重新提取衣物…',s=>isolate(image,m,s))}
 function generate(){
  if(!permission||!person||!product||!draft.current||orbit)return
  const layer=draft.current
  void run(generating,async signal=>{
   try{
    const result=await diffuse(person,product,layer,kind,style,AbortSignal.any([signal,AbortSignal.timeout(style==='idm'?750000:360000)]),custom,base)
    if(!signal.aborted){viewProjection(false);showAI(result);compare(0)}
   }catch(e){
    if(e instanceof TypeError)throw Error('未连接本机推理服务。请使用「启动织我工作室.cmd」打开。')
    throw e
   }
  })
 }
 function save(){
  if(!product||!crop)return
  void run('提交衣物…',async signal=>{
   const bytes=new Uint8Array(await (await png(product.image)).arrayBuffer())
   const file=new File([await png(crop)],'商品截图.png',{type:'image/png'})
   signal.throwIfAborted()
   const back=rear??(fillBack?fabricCanvas(product.image):undefined)
   const rearBytes=back?new Uint8Array(await (await png(back)).arrayBuffer()):undefined
   signal.throwIfAborted()
   await commit({file,rearBytes,estimatedBack:!rear&&fillBack||undefined,jewel:false,usage:'personal',photoFit:kind,photoDepth:product.depth,rings:[product.points],line:[],bytes,layers:[{x:0,y:0,w:1,h:1,bytes}]})
  })
 }
 const point=(e:React.PointerEvent)=>{
  const b=e.currentTarget.getBoundingClientRect()
  return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(v=>Math.max(0,Math.min(1,v)))
 }
 const photo=person?.photo
 return <>
 {segmenting&&<div className="orbit"><SegmentPhoto source={segmenting} done={mask=>{
   segment(undefined)
   if(!mask)return
   const g=segmenting.getContext('2d')!,pixels=g.getImageData(0,0,960,960)
   mask.forEach((a,i)=>pixels.data[4*i+3]=Math.min(a,pixels.data[4*i+3]))
   g.putImageData(pixels,0,0)
   void run('正在处理选区与相对深度…',async signal=>{
    const item=await cutProduct(segmenting,'透明图',signal)
    signal.throwIfAborted()
    reset();setRear(undefined);keepOriginal(undefined);setProduct(item);choose('detail')
    say('已按点选范围提取。再次分割或还原会重新计算试穿。')
   })
 }}/></div>}
 <div className="photoTry" data-panel={panel} style={{display:segmenting?'none':undefined}}>
 {editing&&person&&draft.current&&<TryMaskEditor person={person} layer={draft.current} existing={custom} kind={kind} style={style} cancel={()=>editMask(false)} startWithPatch={!!ai} done={applyMask}/>}
 <nav className="fitTabs" aria-label="试穿步骤">
 {['选图','调整',canGenerate?'生成与导出':'导出'].map((title,i)=><button key={i} className={i===panel?'selected':''} aria-pressed={i===panel} onClick={()=>setPanel(i)}>{title}</button>)}
 </nav>
 <aside className="fitSources">
 {[left,right].map((ref,i)=><div key={i} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0],i)}}>
 <input type="file" hidden aria-label={i?'真人照片':'商品截图'} ref={ref} accept="image/jpeg,image/png,image/webp" onChange={e=>{load(e.target.files?.[0],i);e.target.value=''}}/>
 <button className={selected===i?'selected':''} disabled={!!busy} onFocus={()=>pick(i)} onClick={()=>ref.current?.click()}>{i?'02　真人照片':'01　商品截图'}　＋</button>
 </div>)}
 <small>拖入或 Ctrl + V 粘贴到选中项。请使用有权使用的照片。</small>
 {current&&<button disabled={!!busy} onClick={()=>void fetch(current).then(r=>r.blob()).then(b=>load(new File([b],'衣片.png'),0,'透明图'))}>使用工作台照片衣片</button>}
 {!guest&&<button disabled={!!busy||editing} onClick={()=>sketch(true)}>手绘衣物 · 斜襟长衣</button>}
 {drawing&&<GarmentSketch source={product?.image} kind={kind} close={()=>sketch(false)} done={async (image,cut)=>{
  if(op.current)throw Error('请等待当前任务完成。')
  const request=op.current=new AbortController()
  try{
   const copy=surface()
   copy.drawImage(image,0,0)
   const item=await cutProduct(copy.canvas,'透明图',request.signal)
   request.signal.throwIfAborted()
   reset();setRear(undefined);keepOriginal(undefined);choose('detail');setKind(cut);setMethod('透明图')
   setSource(copy.canvas);setCrop(copy.canvas);setProduct(item);pick(1);viewProjection(false)
   say('已载入手绘衣物，可继续改款或送入设计台。')
  }finally{if(op.current===request)op.current=undefined}
 }}/>}
 <div className="fitMethods">{methods.map(m=><button key={m} disabled={!!busy} className={method===m?'selected':''} onClick={()=>crop?edit(crop,m):setMethod(m)}>{m}</button>)}</div>
 <div className="fitCrop" hidden={!crop}>
 <canvas ref={preview} onPointerDown={e=>{if(busy)return;e.currentTarget.setPointerCapture(e.pointerId);select([...point(e),...point(e)])}}
 onPointerMove={e=>{if(box)select([...box.slice(0,2),...point(e)])}} onPointerCancel={()=>select(undefined)}
 onPointerUp={e=>{
  if(!box||!crop)return
  select(undefined)
  const [x,y]=point(e),w=crop.width,h=crop.height
  const dx=Math.round(Math.abs(x-box[0])*w),dy=Math.round(Math.abs(y-box[1])*h)
  if(Math.min(dx,dy)<24)return
  const region=surface(dx,dy)
  region.drawImage(crop,-Math.round(Math.min(x,box[0])*w),-Math.round(Math.min(y,box[1])*h));edit(region.canvas)
 }}/>
 {box&&<i style={{left:Math.min(box[0],box[2])*100+'%',top:Math.min(box[1],box[3])*100+'%',width:Math.abs(box[0]-box[2])*100+'%',height:Math.abs(box[1]-box[3])*100+'%'}}/>}
 </div>
 {crop&&<button disabled={!!busy} onClick={()=>{
  const g=surface(),scale=960/Math.max(crop.width,crop.height),w=crop.width*scale,h=crop.height*scale
  g.drawImage(crop,(960-w)/2,(960-h)/2,w,h)
  segment(g.canvas)
 }}>点选衣物 · SAM 2.1</button>}
 {source&&<button disabled={!!busy} onClick={()=>edit(source)}>拖框裁图 · 还原</button>}
 {product&&<div className="fitThumb"><img alt="提取的衣物" src={product.thumb}/><small>{product.depth?'相对深度':'轮廓估厚'}<br/>{rear?'背照配准':'背面推测'}</small></div>}
 {product&&!rear&&<label><input type="checkbox" checked={fillBack} disabled={!!busy} onChange={e=>fill(e.target.checked)}/> 邻近布纹推测后背中线</label>}
 {product&&<><input hidden type="file" ref={rearInput} aria-label="服装背照" accept="image/png,image/jpeg,image/webp" onChange={e=>{backPhoto(e.target.files?.[0]);e.target.value=''}}/>
 <button disabled={!!busy} onClick={()=>rear?setRear(undefined):rearInput.current?.click()}>{rear?'移除背照':'＋ 同款背照'}</button></>}
 {!guest&&!staticSite&&product&&<KolorsDesign key={kind} item={uncut??product} kind={kind} current={product} busy={!!busy||editing} run={run}
  apply={item=>{reset();setRear(undefined);viewProjection(false);keepOriginal(item===(uncut??product)?undefined:uncut??product);setProduct(item)
   say(item===uncut?'已恢复原款':'已切换改款，保留轮廓与深度。')}}/>}
 <button disabled={!product||!!busy} onClick={save}>仅将衣物送入设计台</button>
 </aside>
 <div className="fitMiddle">
 <div className={photo?'fitScreen':'fitScreen empty'}>
 {!photo&&<div><strong>截图试穿</strong><p>先选一件衣服，再放入单人正面照。</p><small>商品图用纯色背景，穿搭照请框选目标衣物。<br/>人物双臂自然分开，下装请用全身照。</small></div>}
 <div className="fitFrame" style={photo?{aspectRatio:photo.width/photo.height,width:'min(100%,432px,calc(var(--fit-height, 498px) * '+photo.width/photo.height+'))'}:{display:'none'}}>
 <canvas ref={canvas} style={{touchAction:'none',cursor:orbit?'grab':mode?'move':'default'}}
 onPointerDown={e=>{
  if(busy||!mode||!e.isPrimary||e.button!==0)return
  drag.current={x:e.clientX,y:e.clientY,start:angle,adj}
  e.currentTarget.setPointerCapture(e.pointerId)
 }}
 onPointerMove={e=>{
  const d=drag.current
  if(!d||!e.isPrimary||busy)return
  if(d.start!==undefined){turn(((d.start+e.clientX-d.x)%360+360)%360);return}
  const b=e.currentTarget.getBoundingClientRect()
  const offset=(n:number)=>Math.max(-30,Math.min(30,Math.round(n)))
  const x=offset(d.adj.x+100*(e.clientX-d.x)/b.width),y=offset(d.adj.y+100*(e.clientY-d.y)/b.height)
  if(x!==adj.x||y!==adj.y){setMask(undefined);showAI(undefined);allow(false);adjust({...adj,x,y})}
 }}
 onLostPointerCapture={()=>drag.current=null}/>
 {!orbit&&generated&&<img src={generated.src} alt={imported?'回传图局部合成':'AI 生成效果'}/>}
 {!orbit&&photo&&<img alt={generated&&reference?'对照版本':'原始照片'} style={{clipPath:'inset(0 '+(mode?100-split:0)+'% 0 0)'}} src={generated&&reference?reference.src:person!.url}/>}
 {!orbit&&mode&&split>0&&split<100&&<i style={{left:split+'%'}}/>}
 </div></div>
 <div className="fitCompare"><button disabled={!mode||!!busy} onClick={()=>turn(orbit?undefined:28)}>{orbit?'返回试穿':'衣物环视'}</button>
 {ai&&!orbit&&<button onClick={()=>viewProjection(!originalProjection)}>{generated?'看投影':imported?'看回传合成':'看生成照'}</button>}
 {orbit?<label>0° <input type="range" aria-label="衣物环视角度" max="360" value={angle} onChange={e=>turn(+e.target.value)}/> {Math.round(angle)}°</label>:<label>试穿 <input type="range" aria-label="原图对比" value={split} disabled={!mode} onChange={e=>compare(+e.target.value)}/> {generated&&reference?'对照':'原图'}</label>}</div>
 <div role="status">{busy===generating?<GenerationTime/>:busy||note||(orbit?(rear?'背照配准 · 缺失区域镜像补齐':fillBack?'拖动旋转 · 背面由镜像与邻近布纹推测':'拖动旋转 · 仅衣物网格，背面为镜像推测'):mode?(generated?imported?'外部回传 · 遮罩合成':fitModels[style]+' · AI 生成':mode+' · 可拖动')+(person?.segmented?' · 发丝与手臂遮挡':' · 遮挡识别不可用'):'预览在浏览器内处理')}</div>
 </div>
 <aside>
 <div className="fitAdjust"><h3>试穿调整</h3>
 <div className="fitMethods">{(Object.keys(kinds) as Kind[]).map(k=><button key={k} disabled={!!busy} className={kind===k?'selected':''} onClick={()=>{if(!fitStyles(k).includes(style))choose('natural');setKind(k);reset()}}>{kinds[k]}</button>)}</div>
 {(Object.keys(labels) as (keyof Adjust)[]).map((key,i)=><label key={key}>{labels[key]}<input aria-label={labels[key]} disabled={!!busy||!mode} type="range" min={i<2?55:-30} max={i<2?155:30} value={adj[key]} onChange={e=>{setMask(undefined);showAI(undefined);allow(false);adjust({...adj,[key]:+e.target.value})}}/>{adj[key]}%</label>)}
 <button disabled={!!busy} onClick={reset}>恢复自动对齐</button>
 <small>原衣可能露出。屏幕比例不代表实际尺码。</small></div>
 <div className="fitOutput">
 <button disabled={!!busy||!mode||orbit} onClick={()=>editMask(true)}>{ai?'点选原衣残留':custom?'修改已应用的遮罩':'修正试穿遮罩'}</button>
 {beforeMask&&!ai&&<small>已保留修改遮罩前的结果，重新生成后可拖动分界线对比。</small>}
 <details><summary>本地交换 · 其他试穿模型</summary>
 <p>导出包包含人物原图、提取的衣服与遮罩，仅下载到本机。请勿公开分享。可用 OOTDiffusion 等自行处理后导回。</p>
 <button disabled={!!busy||!mode||orbit} onClick={()=>{
  if(!person||!product||!draft.current)return
  const mask=custom??tryMask(person,draft.current,kind,style)
  void run('打包中…',signal=>fitPack(person,product,mask,kind,signal))
 }}>下载含人物照片的试穿包</button>
 <label>回传构图<select aria-label="回传构图" value={layout} onChange={e=>chooseFrame(e.target.value as typeof layout)}>
 <option value="original">原构图 · 含脚本还原结果</option><option value="pad">补边 768 × 1024 · prepared</option><option value="stretch">拉伸 768 × 1024 · 原生 OOTDiffusion</option>
 </select></label>
 <label>导回同一构图，最多四张
 <input type="file" multiple aria-label="回传试穿照" accept="image/png,image/jpeg,image/webp" disabled={!!busy||!mode||orbit} onChange={e=>{
  const files=Array.from(e.target.files??[]);e.target.value=''
  if(!files.length||!person||!draft.current)return
  if(files.length>4){say('请一次选择一至四张相同构图的试穿照。');return}
  const mask=custom??tryMask(person,draft.current,kind,style)
  void run('合成中…',async signal=>{
   const group=[]
   for(const [i,file] of files.entries()){
    const image=await maskedReturn(file,person,mask,layout)
    if(signal.aborted)return
    group.push({image,name:'导回 '+(i+1)+' · '+file.name.slice(0,42)})
   }
   keepReturns(group);selectReturn({style,index:0})
   allow(false);viewProjection(false);selectBaseline(group.length>1?'file-1':undefined);compare(group.length>1?50:0)
  })
 }}/></label>
 <small>同一批使用当前遮罩。新一批全部合成成功后替换旧批，保留各模型生成照。</small>
 <ClothPoints/></details>
 {returns.length>0&&!orbit&&<label className="fitChoice">显示<select aria-label="显示试穿版本" disabled={!!busy} value={active} onChange={e=>{
  const index=Number(e.target.value)
  selectReturn(index<0?undefined:{style,index});allow(false);viewProjection(false);selectBaseline(undefined);compare(0)
 }}>
 <option value={-1}>{results[style]?fitLabels[style]:'试穿投影'}</option>
 {returns.map(({name},i)=><option key={i} value={i}>{name}</option>)}
 </select></label>}
 {canGenerate?<><h3>{inferenceHost}生成</h3>
 <div className="fitMethods fitModes">{fitStyles(kind).map(k=><button key={k} className={style===k?'selected':''} disabled={!!busy||orbit}
 aria-pressed={style===k} onClick={()=>{if(style!==k){allow(false);setContinueFit(false)}choose(k);selectBaseline(undefined);compare(0);viewProjection(false);say('')}}>{fitLabels[k]}{results[k]?' ✓':''}</button>)}</div>
 <small>{style==='idm'?'IDM-VTON · 限非商业。依据人体分区和衣物参考重绘。交叉手臂、领口和图案可能变化。':style==='magic'?'MagicClothing · 限非商业。按投影位置重绘上装和袖口。适合调整原衣残留，小图案可能变化。':style==='ootd'?'OOTDiffusion HD · 限非商业。用上装正面图重绘上半身，适合衣物平铺图，文字和花纹可能改变。':'CatVTON · 限非商业。'+(style==='detail'?'优先保留剪裁、领型和图案。':'按人物轮廓重绘，版型和图案可能变化。')}调整衣物会清除生成结果。</small>
 {style==='magic'&&results.ootd&&<label><input aria-label="沿用衣物参考" type="checkbox" disabled={!!busy} checked={continueFit} onChange={e=>{allow(false);setContinueFit(e.target.checked)}}/>沿用衣物参考的版型，轻度重绘</label>}
 <label className="fitConsent"><input type="checkbox" disabled={!!busy} checked={permission} onChange={e=>allow(e.target.checked)}/>允许{inferenceHost}处理两图{style==='natural'?'':'、投影'}{base?'、衣物参考结果':''}{style==='idm'?'、人物范围':''}与遮罩</label>
 <button disabled={!!busy||!mode||!permission||orbit} onClick={generate}>生成试穿照</button></>:<p>本站未启用 CatVTON 生成。可用点选分割、贴合预览和衣物环视。</p>}
 {generated&&!orbit&&alternatives.length>0&&<label className="fitChoice">对照左侧<select aria-label="试穿对照版本" disabled={!!busy} value={reference?baseline:''} onChange={e=>{selectBaseline(e.target.value||undefined);compare(50)}}>
 <option value="">人物原图</option>{alternatives.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
 </select></label>}
 <button className="fitExport" disabled={!mode||!!busy} onClick={()=>void run('导出…',async()=>{
   const blob=!orbit&&generated?await (await fetch(generated.src)).blob():await png(canvas.current!)
   download(blob,orbit?(rear?'衣物环视-背照配准.png':'衣物环视-背面推测.png'):generated?imported?'试穿参考-回传合成.png':'试穿参考-AI生成-'+fitLabels[style]+'.png':'试穿参考-投影.png')
 })}>下载试穿 PNG</button></div>
 </aside></div></>
}
