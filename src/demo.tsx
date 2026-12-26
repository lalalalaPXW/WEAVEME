import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {clothLibrary} from './studio/atelierFabrics'
import type {Batch,Project} from './contracts'
import {uid} from './modules/garments'
import {packProject} from './modules/project-delivery'
import {Canvas} from './studio/Canvas'
import {Workbench} from './studio/Workbench'
import {Jewel} from './studio/Jewel'
import type {Control} from './studio/BoardTools'
import {download,exportImage} from './studio/media'
import {localPalette,paletteIntent} from './studio/paletteIntent'
import {setPalette,toolColors,design,styles,titles,groupNames,tones,recolor,parseHash,shareHash,type Style} from './studio/playDesign'
import {shawlExample} from './studio/railAgent'
import catalog from '../vendor/jewelry.json'
import {staticSite,inference,stageGarment} from './guest'
import './style.css'
import './demo.css'
import {gemLabels} from './studio/gemLibrary'

const swatches=['#faf9f6','#ece1ca','#d3ac6b','#bf774f','#bd684b','#8c3655','#dbb8b7','#ac8999','#93819e','#747891','#6f81a4','#354863','#b8c8c7','#668776','#204f54','#b9b3a7','#65625d','#27262b']
const urls={}
const noop=()=>{}
function Surface({p}:{p:Project}){
 const air=useRef<Control|null>(null),svg=useRef<SVGSVGElement>(null)
 const motion=useRef({x:0,y:0,yaw:0,pitch:0,id:-1})
 const a=p.parts[4]
 function turn(e:PointerEvent){
  const m=motion.current
  if(m.id!==e.pointerId||e.currentTarget.querySelector('canvas')?.dataset.ready!=='1')return
  m.yaw+=(e.clientX-m.x)*.013
  m.pitch=Math.min(1.4,Math.max(-1.4,m.pitch+(e.clientY-m.y)*.01))
  m.x=e.clientX;m.y=e.clientY
  air.current?.view(true,m.yaw,m.pitch)
 }
 return <div className="showpiece"><div className="playScreen proofSurface" onPointerDown={e=>{
  if(!e.isPrimary)return
  e.currentTarget.setPointerCapture(e.pointerId)
  Object.assign(motion.current,{id:e.pointerId,x:e.clientX,y:e.clientY})
 }} onPointerMove={turn} onLostPointerCapture={()=>motion.current.id=-1}>
 {a?<><Workbench tools part={a} urls={urls} svg={svg} air={air}/><svg id="design" ref={svg} width="100%" height="100%" viewBox="-50 -50 100 100"><Jewel a={a}/></svg></>:
 <Canvas lit air={air} p={p} side="front" selected="" select={noop} move={noop} urls={urls} zoom={100}/>}</div>
 <div className="playCaption"><span><Icon id="rotate"/>拖动环视</span><button onClick={()=>{
  motion.current.yaw=motion.current.pitch=0
  if(air.current?.view(true,0,0)===false)air.current.view(false,0,0)
 }}><Icon id="reset"/>回正</button></div></div>
}
const paths={
 color:'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.8c-1-.7-.6-2.2.7-2.2H17a5 5 0 0 0 5-5c0-4-5-7-10-7ZM6 12h.5M9 8h.5M14 7h.5M18 10h.5',
 material:'M3 7 12 2l9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
 agent:'M11 4c0 6-3 9-9 9 6 0 9 3 9 9 0-6 3-9 9-9-6 0-9-3-9-9ZM19 1v6m-3-3h6',
 photo:'M3 5h18v15H3ZM3 16l5-5 4 4 3-3 6 6M15 9h.4',
 wear:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M8 17a4 4 0 0 1 8 0M12 6a2.5 2.5 0 1 0 .01 0',
 tee:'M8 4Q12 10 16 4l4 2 2 5-4 2-1-2v10H7V11l-1 2-4-2 2-5z',
 dress:'M8 3q4 6 8 0l5 4-3 3-2-1v3l4 9H4l4-9V9l-2 1-3-3zM8 12h8',
 ring:'M8 8A7 7 0 1 0 16 8M9 2h6l2 3-5 5-5-5ZM7 5h10',
 undo:'M8 4 3 9l5 5M3 9h12a6 6 0 0 1 0 12h-4',
 share:'M9 8H4v13h16V8h-5M12 15V2M8 6l4-4 4 4',
 reset:'M4 11a8 8 0 1 0 2-5L3 9M3 4v5h5',
 rotate:'M12 5C5 5 1 8 1 12s4 6 9 6m-3-3 3 3-3 3M15 6c5 1 8 3 8 6s-3 5-8 6'
}
function Icon({id}:{id:keyof typeof paths}){
 return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={paths[id]}/></svg>
}
type Enter=(p:Project,entry?:string)=>void
const tabs=[['color','配色'],['material','材质'],['agent',staticSite?'小梭起稿':'小梭 AI'],['photo','照片迁移'],['wear','试穿']] as const

function Play({open,resume}:{open:Enter,resume?:()=>void}){
 const [initial]=useState(()=>parseHash(location.hash))
 const [engines]=useState(()=>Object.fromEntries(styles.map(s=>[s,design(s,initial?.style===s?initial.colors:undefined)])) as Record<Style,ReturnType<typeof design>>)
 const [style,choose]=useState<Style>(initial?.style??'tee'),[tab,tool]=useState('color')
 const [region,pick]=useState(0),[message,note]=useState(''),[manual,show]=useState('')
 const [p,set]=useState(()=>engines[style].getSnapshot())
 const [alternative,offer]=useState<{colors:string[],source:string}>()
 const [basis,describe]=useState('')
 const [proposal,preview]=useState<Batch>(),[before,compare]=useState(false)
 const [q,ask]=useState(''),[busy,wait]=useState(false),[answer,reply]=useState('')
 const ref=useRef<AbortController|null>(null)
 useEffect(()=>()=>ref.current?.abort(),[])
 const e=engines[style],ring=p.parts[4],labels=groupNames[style]
 const visible=proposal&&!before?e.preview(proposal):p
 const colors=tones(visible)
 function cancel(){ref.current?.abort();ref.current=null;wait(false)}
 function clear(){offer(undefined);preview(undefined);compare(false);note('');show('')}
 function refresh(){set(e.getSnapshot());clear()}
 function apply(c:string){recolor(e,region,c);refresh()}
 function enter(entry=''){open({...p,revision:0,id:uid()},entry)}
 function action(k:string){
  if(k==='photo')return enter(ring?'照片迁移首饰':'照片迁移衣服')
  if(k==='wear')return enter(ring?'3D 试戴':'3D 试穿')
  tool(k);clear()
 }
 function propose(next:string[],explanation:string){
  const batch=setPalette(p,next)
  e.preview(batch);preview(batch);describe(explanation);reply('');note('');compare(false)
 }
 async function suggest(whole:boolean){
  const job=new AbortController()
  ref.current=job;wait(true);reply('');clear()
  try{
   const question=q.trim()||(whole?'日落海岸的复古配色':'请推荐一个新配色，并给出六位十六进制色号。')
   const project=titles[style]+' '+labels.map((s,i)=>s+(whole?'':colors[i])).join(' ')
   const res=await inference('advice',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.any([job.signal,AbortSignal.timeout(160000)]),
    body:JSON.stringify({question,tool:whole?'palette':undefined,project,reference:'',history:'',user_consent_upload:true})})
   const data=await res.json()
   if(job.signal.aborted)return
   if(!whole){reply(data.text);return}
   const trio=toolColors(data.text)
   if(!trio){reply('没有收到完整的三色方案，请换个描述再试。');return}
   const requested=paletteIntent(question,labels)
   if((requested??trio).every((c,i)=>c===colors[i])){reply('建议与当前配色相同，请换个描述。');return}
   if(requested)offer({colors:trio,source:'本站 AI 原始配色 · 可切回指定色样'})
   propose(requested??trio,requested?'已按指定的三个色号或工作室色样覆盖模型配色。':'本站 AI 三色建议 · 确认前可微调')
  }catch(err){if(!job.signal.aborted)reply(err instanceof Error?err.message:'未获得回复，请重试。')}
  finally{if(ref.current===job){wait(false);ref.current=null}}
 }
 async function share(){
  const link=location.origin+location.pathname+shareHash(style,p)
  try{await navigator.clipboard.writeText(link);note('已复制链接，只含款式和三个色号。')}
  catch{show(link);note('请复制下方链接，只含款式和三个色号。')}
 }
 async function save(project:boolean){
  try{
   if(project)download(new Blob([new Uint8Array(await packProject(p,{}))]),titles[style]+'.weaveme')
   else await exportImage(titles[style],'.playScreen > svg')
   note('已生成'+(project?'可编辑工程':' PNG 图片'))
  }catch{note('导出失败，请稍后再试。')}
 }
 const parts=<div className="playParts">{labels.map((name,i)=><button key={name} aria-pressed={region===i} disabled={!!proposal} onClick={()=>pick(i)}><i style={{background:colors[i]}}/>{name}</button>)}</div>
 return <div className="play">
 <div className="playHead"><b><span>𝕎</span> WEAVEME</b><span className="edition">织我　 /　设计工作室</span>
 <div className="playHistory"><button aria-label="撤销" disabled={!e.canUndo||busy||!!proposal} onClick={()=>{e.undo();refresh()}}><Icon id="undo"/><span>撤销</span></button>
 <button aria-label="重做" disabled={!e.canRedo||busy||!!proposal} onClick={()=>{e.redo();refresh()}}><Icon id="undo"/><span>重做</span></button></div>
 {resume&&<button className="resume" onClick={resume}>继续工作台</button>}
 <button aria-label="复制配色链接" disabled={!!proposal} onClick={()=>void share()}><Icon id="share"/><span>分享配色</span></button>
 <button className="primary playOpen" disabled={!!proposal} onClick={()=>enter()} aria-label="带入设计工作台　↗">工作台　↗</button></div>
 <div className="playGrid">
 <nav className="playRail">{tabs.map(([k,t])=><button key={k} aria-pressed={k===tab} disabled={!!proposal||busy} onClick={()=>action(k)}><Icon id={k}/>{k==='wear'&&ring?'试戴':t}</button>)}</nav>
 <div className="playArt">
 <div className="playTabs">{styles.map(s=><button key={s} aria-pressed={s===style} disabled={busy||!!proposal} onClick={()=>{
  choose(s);set(engines[s].getSnapshot());pick(0);reply('');clear()
 }}><Icon id={s}/>{titles[s]}</button>)}</div>
 <Surface key={style} p={visible}/>
 </div>
 <div className="playEdit">
 <div className="playKicker">WEAVEME　/　0{styles.indexOf(style)+1}</div>
 <div className="playTitle"><h1>{titles[style]}</h1>{!ring&&<button className="try playMotion" disabled={!!proposal||busy} onClick={()=>enter('动态试衣')}>动态试衣</button>}<button className="try" disabled={!!proposal||busy} onClick={()=>action('wear')}><Icon id="wear"/>{ring?'3D 试戴':'3D 试穿'}</button></div>
 {!ring&&<button className="playLook" disabled={busy||!!proposal} onClick={()=>{
  const id=uid()
  stageGarment(id,shawlExample);open({...p,id,revision:0},'设计智能体')
 }}>试做衣饰套装　↗</button>}
 <div className="playModes">{tabs.slice(0,3).map(([k,t])=><button key={k} disabled={busy||!!proposal} aria-pressed={tab===k} onClick={()=>action(k)}>{t}</button>)}</div>
 {tab==='color'?<>
 <h2>选择部位</h2>{parts}
 <div className="playShade"><h2>工作室色板</h2><label><input type="color" aria-label="自定颜色" value={colors[region]} onChange={ev=>apply(ev.target.value)}/>{colors[region].toUpperCase()}　＋</label></div>
 <div className="playPalette">{swatches.map(c=><button aria-pressed={colors[region]===c} aria-label={c} key={c} onClick={()=>apply(c)} style={{background:c}}/>)}</div>
 <button className="askPlay" onClick={()=>action('agent')}><Icon id="agent"/>问小梭 AI · 推荐配色<span>↗</span></button>
 </>:tab==='material'?<><h2>{ring?'戒托表面':'整件面料'}</h2><div className="playFinishes">
 {ring?(['抛光金属','磨砂金属','拉丝金属'] as const).map(f=><button key={f} aria-pressed={(ring.catalogModel!.finishes?.[0]??'抛光金属')===f} onClick={()=>{
  e.execute({id:uid(),projectId:p.id,baseRevision:p.revision,operations:[{type:'edit',target:ring.id,patch:{catalogModel:{...ring.catalogModel!,finishes:[f,f,null,null]}}}]});refresh()
 }}>{f}</button>):clothLibrary.map(f=><button key={f.id} aria-pressed={p.costs?.atelier===f.id} onClick={()=>{
  e.execute({id:uid(),projectId:p.id,baseRevision:p.revision,operations:[{type:'costs',costs:{count:1,process:'待确认',fabric:'待确认',printing:0,setup:0,pin:0,shirt:0,...p.costs,atelier:f.id as NonNullable<Project['costs']>['atelier']}}]});refresh()
 }}><i style={{background:f.hex}}/>{f.label}</button>)}</div>{ring&&<div className="playGems"><h2>主石色样 · JewelCraft</h2><div>{Object.values(gemLabels).map(([label,hex])=><button key={label} aria-pressed={colors[1]===hex} onClick={()=>{recolor(e,1,hex);pick(1);refresh()}}><i style={{background:'radial-gradient(at 32% 22%,white,'+hex+' 42%,#17162b)'}}/>{label}</button>)}</div></div>}<p>{ring?'表面反射':'Atelier3d 面料'}为外观模拟。材质随工程保存。</p></>:
 <div className="playAdvice">
 <h2>{proposal?'三色改稿预览':staticSite?'小梭 · 本机设计助手':'小梭 AI 设计助手'}</h2>
 {parts}
 {!proposal&&<><textarea aria-label="给小梭的问题" value={q} onChange={ev=>ask(ev.target.value)} placeholder="例如，替我搭一套日落海岸的复古配色" maxLength={800}/>
 {!staticSite&&<div className="playActions">{busy?<button onClick={cancel}>取消等待</button>:<><button onClick={()=>void suggest(false)}>发送</button><button className="primary" onClick={()=>void suggest(true)}>生成整套配色</button></>}</div>}
 {!ring&&!busy&&<button className="primary" onClick={()=>{
  const id=uid()
  stageGarment(id,q.trim());open({...p,id,revision:0},'设计智能体')
 }}>一句成衣 · 打开工作台</button>}
 <small>{staticSite?'在当前浏览器按规则起稿、试配，不发送描述。可输入「雾灰色裹身长衣，双侧披肩，鼠尾草绿混纱穗」。':'一句成衣仅将描述交给本站 AI 生成可编辑稿。发送和配色会附上款式及部位，单独问答还会附上三个色号。'}</small>
 {!busy&&<button onClick={()=>{const result=localPalette(q,labels);propose(result.colors,result.source)}}>仅本机试配 · 不发送</button>}</>}
 <div role="status">{busy?'小梭正在设计，首次加载模型可能需要一两分钟…':answer}</div>
 {[...new Set(answer.match(/#[\da-f]{6}(?![\da-f])/gi))].slice(0,5).map(c=><button key={c} onClick={()=>apply(c.toLowerCase())}><i style={{background:c}}/>{c}</button>)}
 {proposal&&<><small>{basis}</small>
 {alternative&&<button disabled={before} onClick={()=>{offer({colors,source:basis});propose(alternative.colors,alternative.source)}}>{alternative.source.startsWith('本站')?'查看 AI 原始配色':'返回指定色样'}</button>}
 <div className="playTune">{labels.map((name,i)=><label key={name}>
 <input type="color" aria-label={'微调'+name} disabled={before} value={colors[i]} onChange={ev=>propose(colors.map((c,k)=>k===i?ev.target.value:c),basis)}/>
 {name} {colors[i].toUpperCase()}</label>)}</div>
 <button className="compare" aria-pressed={before} onClick={()=>compare(!before)}>{before?'看新方案':'对比原色'}</button>
 <div className="playActions"><button onClick={clear}>取消</button><button className="primary" disabled={before} onClick={()=>{e.execute(proposal);refresh();note('整套已应用，可一次撤销。')}}>应用整套配色</button></div></>}
 </div>}
 <div role="status">{message}</div>
 {manual&&<input readOnly aria-label="配色链接" value={manual} onFocus={ev=>ev.target.select()}/>}
 <div className="playEnd">
 <div className="playActions"><button disabled={!!proposal} onClick={()=>void save(true)}>下载工程</button><button className="primary" disabled={!!proposal} onClick={()=>void save(false)}>保存图片　↓</button></div>
 <p>免登录试玩 · 离开前请下载工程以保留修改</p></div>
 </div></div></div>
}
function Site(){
 const [full,set]=useState<{App:typeof import('./main').App,p:Project,entry?:string}>()
 const [busy,loading]=useState(false),[error,warn]=useState('')
 async function start(p:Project,entry?:string){
  loading(true)
  try{
   // The mobile entry ships only its own ring. Install the other five models
   // before mounting any studio tools that look up the complete catalogue.
   const response=await fetch('./assets/collection.json')
   if(!response.ok)throw Error('首饰库加载失败')
   const rest=await response.json()
   for(const key of ['ring1','ring2','ring4','earing','pendalt'] as const){
    if(!rest[key]?.layers?.length||!rest[key].data)throw Error('首饰库不完整')
    catalog[key]=rest[key]
   }
   const {App}=await import('./main')
   set({App,p,entry});window.scrollTo(0,0)
  }
  catch{warn('工作台加载失败，请检查网络后再试。')}
  finally{loading(false)}
 }
 if(full)return <full.App initial={full.p} entry={full.entry} play={(open,resume)=><Play open={open} resume={resume}/>}/>
 return <><div inert={busy}><Play open={(p,entry)=>void start(p,entry)}/></div>{(busy||error)&&<div className="demoLoad" role="status">{busy?'正在打开工作台…':error}{error&&<button onClick={()=>warn('')}>关闭</button>}</div>}</>
}
document.documentElement.classList.add('guestSite')
createRoot(document.getElementById('root')!).render(<Site/>)
