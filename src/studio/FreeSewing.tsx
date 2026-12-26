import {StudyBench,SeamOverlay,type Inspection} from './StudyBench'
import {assembleStudy,studies,bodyStudies,type Study} from './sewingStudies'
import {MeasureExchange} from './MeasureExchange'
import {panelLimit} from '../contracts'
import {useEffect,useRef,useState} from 'react'
import type {Catalog,Draft,Recipe} from './sewingEngine'
import {pairedDesigns,sewingAssembly,transferable} from './sewingAssembly'
import type {Project,Batch} from '../contracts'
import SewingWorker from './sewingWorker?worker&inline'
import {download} from './media'

export const sewingGroups:Record<string,string>={
 '上衣与连衣裙':'teagan 短袖上衣|aaron 背心|sven 套头衫|brian 上身原型|sasha 公主线连衣裙|sophie 吊带裙|simon 衬衫|simone 收省衬衫|shelly 插肩上衣|bibi 针织上衣|bella 收省原型|breanna 衣身原型|bent 两片袖原型|noble 公主线原型|diana 垂领上衣|sabrina 运动上衣|tamiko 零浪费上衣|tina 交叠上衣|toni 合体上衣|tristan 分割线上衣|onyx 连体衣|jane 复古衬裙|otis 连身衣',
 '裤装与半裙':'titan 长裤原型|sarah 半裙原型|ashley A字短裤|charlie 斜纹长裤|paco 夏季长裤|sandy 圆裙|penelope 铅笔裙|sunny 开衩裙|cornelius 骑行裤|crux 登山裤|lily 打底裤|lumina 拼接打底裤|lumira 紧身裤|opal 背带裤|percy 灯笼短裤|shale 短裤|waralee 裹裤',
 '西装与外套':'jaeger 西装外套|wahid 合体马甲|carlita 收腰长大衣|carlton 长大衣|devon 牛仔夹克|hannah 连帽衫|huey 拉链卫衣|hugo 插肩卫衣|jett 飞行夹克|yuri 套头卫衣|lunetius 斗篷|tiberius 长袍|walburga 罩衫|gozer 幽灵戏服',
 '配饰与其他':'albert 围裙|benjamin 领结|bob 围兜|florence 口罩|florent 鸭舌帽|holmes 猎鹿帽|hortensia 手袋|lucy 系带口袋|trayvon 领带|bee 泳装上衣|bruce 平角裤|cathrin 腰封|shin 泳裤|uma 贴身短裤|umbra 贴身底裤|hi 鲨鱼布偶|octoplushy 章鱼布偶|polly 人形布偶|skully 布偶'
}
const terms:Record<string,string>={
 ankle:'踝围',biceps:'上臂围',bustFront:'前胸弧长',bustPointToUnderbust:'胸点至下胸',bustSpan:'胸点间距',chest:'胸围',crossSeam:'裆弧长',crossSeamFront:'前裆弧长',crotchDepth:'立裆深',heel:'脚跟围',head:'头围',highBust:'上胸围',highBustFront:'前上胸弧长',hips:'上臀围',hpsToBust:'肩颈点至胸点',hpsToWaistBack:'后肩颈点至腰',hpsToWaistFront:'前肩颈点至腰',inseam:'内腿长',knee:'膝围',neck:'颈围',seat:'臀围',seatBack:'后臀弧长',shoulderSlope:'肩斜角 °',shoulderToElbow:'肩至肘',shoulderToShoulder:'肩宽',shoulderToWrist:'肩至腕',underbust:'下胸围',upperLeg:'大腿围',waist:'腰围',waistBack:'后腰弧长',waistToArmpit:'腰至腋下',waistToFloor:'腰至地面',waistToHips:'腰至上臀',waistToKnee:'腰至膝',waistToSeat:'腰至臀',waistToUnderbust:'腰至下胸',waistToUpperLeg:'腰至大腿',wrist:'腕围',
 chestEase:'胸围松量',waistEase:'腰围松量',hipsEase:'上臀松量',seatEase:'臀围松量',shoulderEase:'肩部松量',bicepsEase:'上臂松量',sleeveLength:'袖长',lengthBonus:'长度调节',necklineDrop:'领口深度',waistbandWidth:'腰头宽度',circleRatio:'裙摆圆度',sleeveEase:'袖松量',armholeDrop:'袖窿落差',shoulderStrapWidth:'肩带宽度',gathering:'抽褶量',waistbandShape:'腰头形状',hemWidth:'折边宽度',panels:'片数',front:'前片',back:'后片',sleeve:'袖片',cuff:'袖口',waistband:'腰头',neckBinding:'领口包边',armBinding:'袖口包边'
}
const initial:Recipe={design:'teagan',base:'A34',measurements:{},options:{}}
type Props={previous?:Recipe,auto?:boolean,disabled:boolean,apply:(ops:Batch['operations'])=>boolean,done:()=>void}
export function runSewing<T,>(data:Recipe|null,signal:AbortSignal):Promise<T>{
 return new Promise((resolve,reject)=>{
  const worker=new SewingWorker()
  const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);worker.terminate()}
  const cancel=()=>{stop();reject(new Error('已取消'))}
  const timer=setTimeout(()=>{stop();reject(new Error('制版超时，请检查尺寸与参数。'))},18000)
  signal.addEventListener('abort',cancel)
  worker.onmessage=e=>{stop();if(e.data.error)reject(new Error(e.data.error));else resolve(e.data.result)}
  worker.onerror=()=>{stop();reject(new Error('制版模块启动失败，请使用新版独立浏览器。'))}
  worker.postMessage(data)
 })
}

export function FreeSewing(props:Props){
 const [open,toggle]=useState(!!props.auto)
 return <details className="fsMenu" open={open} onToggle={e=>toggle(e.currentTarget.open)}>
 <summary>量体制版 · FreeSewing</summary>
 {open&&<DraftForm {...props}/>}</details>
}
function DraftForm({previous,disabled,apply,done}:Props){
 const [remember,keep]=useState(false)
 const [library,load]=useState<Catalog>(),[form,set]=useState(initial)
 const [result,show]=useState<Draft>(),[indices,choose]=useState<number[]>([])
 const [review,inspect]=useState<Inspection>()
 const [pending,preview]=useState<Project['template']>(),[busy,wait]=useState(false)
 const [note,say]=useState('加载本地制版库…'),[url,view]=useState('')
 const job=useRef<AbortController|null>(null)
 useEffect(()=>{
  const ctrl=new AbortController()
  runSewing<Catalog>(null,ctrl.signal).then(c=>{load(c);say('')}).catch(e=>{if(!ctrl.signal.aborted)say(e.message)})
  return ()=>{ctrl.abort();job.current?.abort()}
 },[])
 useEffect(()=>{
  if(!result)return
  const src=URL.createObjectURL(new Blob([result.svg],{type:'image/svg+xml'}))
  view(src)
  return ()=>URL.revokeObjectURL(src)
 },[result])
 function resetPreview(){preview(undefined);inspect(undefined);say('')}
 function trial(d:Draft,plan:Study){
  resetPreview()
  try{
   const result=assembleStudy(d.pieces,plan)
   inspect({...result,title:plan.title});preview(result.template)
  }catch(e){say((e as Error).message+'。可单独选片查看原版。')}
 }
 function edit(r:Recipe){inspect(undefined);set(r);show(undefined);preview(undefined);say('');view('')}
 function prepare(d:Draft,ids:number[],paired=false){
  inspect(undefined)
  try{preview(sewingAssembly(form.design,paired?d.pieces:ids.map(i=>d.pieces[i]),paired));say('')}
  catch(e){preview(undefined);say('无法自动组装。请调整参数、减少选片或导出完整 SVG。'+(e as Error).message)}
 }
 async function generate(){
  wait(true);resetPreview();show(undefined);view('')
  const ctrl=job.current=new AbortController()
  try{
   const data=await runSewing<Draft>(form,ctrl.signal)
   show(data)
   const ids=transferable(form.design,data.pieces)
   choose(ids)
   if(pairedDesigns.includes(form.design))prepare(data,ids,true)
   else if(bodyStudies.includes(form.design))trial(data,studies[form.design])
   else if(ids.length<data.pieces.length)say('已预选 '+ids.length+' 片。未闭合、过小或自交的部件请单独检查原版 SVG。')
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 const meta=library?.designs[form.design]
 const base=library?.presets[form.base]
 return <>
 {library&&meta&&base&&<fieldset disabled={busy||disabled}>
 <p>{Object.keys(library.designs).length} 款 · 本机制版。基准为示例数据，颈围编号并非成衣尺码。</p>
 {previous&&Object.hasOwn(library.designs,previous.design)&&Object.hasOwn(library.presets,previous.base)&&<button onClick={()=>{edit(previous);keep(true)}}>载入上次量体参数</button>}
 <select aria-label="制版款式"  value={form.design} onChange={e=>edit({...form,design:e.target.value,options:{}})}>
 {Object.entries(sewingGroups).map(([g,items])=><optgroup key={g} label={g}>{items.split('|').map(s=>{const [id,name]=s.split(' ');return <option value={id} key={id}>{name} · {id}</option>})}</optgroup>)}
 </select>
 <label>基准 · 切换会重置量体值<select aria-label="量体基准" value={form.base} onChange={e=>edit({...form,base:e.target.value,measurements:{}})}>
 {Object.keys(library.presets).map(k=><option key={k} value={k}>{k} · 颈围 {library.presets[k].neck} mm</option>)}</select></label>
 <MeasureExchange key={form.design+form.base} keys={meta.keys} base={base} values={form.measurements} terms={terms} apply={m=>edit({...form,measurements:{...form.measurements,...m}})}/>
 <details><summary>量体数据 · mm</summary>
 {meta.keys.map(k=><label key={k} title={k}>{terms[k]??k}<input type="number" step="any" value={Number.isNaN(form.measurements[k])?'':form.measurements[k]??base[k]} onChange={e=>edit({...form,measurements:{...form.measurements,[k]:e.target.valueAsNumber}})}/></label>)}</details>
 <details><summary>款式与松量 · {meta.options.length} 项</summary>
 {meta.options.map(({key:k,kind,value,choices,min,max})=>{
  const v=form.options[k]??value
  const change=(n:string|number|boolean)=>edit({...form,options:{...form.options,[k]:n}})
  return <label key={k} title={k}>{terms[k]??k}{kind==='pct'?' %':kind==='mm'?' mm':''}
   {kind==='bool'?<input type="checkbox" checked={Boolean(v)} onChange={e=>change(e.target.checked)}/>:kind==='list'?<select value={String(v)} onChange={e=>change(e.target.value)}>{choices?.map(x=><option key={x}>{x}</option>)}</select>:<input type="number" min={min} max={max} step={kind==='count'?1:'any'} value={Number.isNaN(v)?'':Number(v)} onChange={e=>change(e.target.valueAsNumber)}/>}</label>
 })}</details>
 <button className="primary" onClick={()=>void generate()}>{busy?'制版中…':'生成量体纸样'}</button>
 <button onClick={()=>edit({...initial,design:form.design})}>重置</button>
 {result&&<>
 <p>{meta.name} · {result.pieces.length} 个版面</p>
 {url&&<a href={url} target="_blank" rel="noreferrer"><img alt="FreeSewing 原版排料图" src={url}/></a>}
 <button onClick={()=>download(new Blob([result.svg],{type:'image/svg+xml'}),'设计沟通草稿-FreeSewing-'+form.design+'.svg')}>导出完整 SVG</button>
 <p>原版保留曲线和标记。工作台采样外轮廓，省道、辅料与缝份需核对。</p>
 <StudyBench design={form.design} pieces={result.pieces} current={review} clear={resetPreview} make={plan=>trial(result,plan)}
  flat={p=>prepare({pieces:[p],svg:result.svg},[0])}/>
 {pairedDesigns.includes(form.design)&&<button onClick={()=>prepare(result,indices,true)}>自动配对主片</button>}
 <details open={!pairedDesigns.includes(form.design)&&!studies[form.design]}><summary>单独选片 · {indices.length}/{panelLimit}</summary>
 {result.pieces.map((p,i)=>{
  const key=p.name.split('.').at(-1)!
  return <label key={p.name}>{terms[key]??key}{!p.lines.length?' · 仅 SVG':''}<input type="checkbox" disabled={!p.lines.length||indices.length>=panelLimit&&!indices.includes(i)} checked={indices.includes(i)} onChange={e=>{choose(e.target.checked?[...indices,i]:indices.filter(v=>v!==i));resetPreview()}}/></label>
 })}
 <button disabled={!indices.length} onClick={()=>prepare(result,indices)}>预览所选裁片</button></details>
 {pending&&<><svg viewBox="0 0 200 200" aria-label="量体纸样预演">{pending.sections?.map((p,i)=><polygon key={i} points={p.map(([x,y])=>x*200+','+y*200).join(' ')} fill="#bfdbd4" stroke="#245448"/>) }<SeamOverlay template={pending}/></svg>
 <p>{pending.sections?.length} 片 · {pending.stitches?.length} 对缝段。{pending.stitches?.length?review?'试缝草稿，未验证完整工艺。':'只装配主体，不含辅料。':'未配缝，请自行指定缝边。'}将替换当前版型、剪裁线与照片面料，可整组撤销。毫米基准待确认。</p>
 <label>工程中保留量体参数（分享工程会包含输入值）<input aria-label="保留量体参数" type="checkbox" checked={remember} onChange={e=>keep(e.target.checked)}/></label>
 <button className="primary" onClick={()=>{
  const template=structuredClone(pending)
  if(remember&&template.assembly)template.assembly.recipe=structuredClone(form)
  if(!apply([{type:'template',template},{type:'edit',target:'zone0',patch:{seams:[]}},{type:'textile',textile:null,assets:[]}]))return say('未替换，请检查锁定与跨缝装饰。')
  done();resetPreview();say('已应用。进入纸样交换可确认毫米基准。')
 }}>确认应用量体纸样</button></>}
 </>}
 </fieldset>}
 {busy&&<button onClick={()=>job.current?.abort()}>取消制版</button>}
 <p role="status">{note}</p>
 </>
}
