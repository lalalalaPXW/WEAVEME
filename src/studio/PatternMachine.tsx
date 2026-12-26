import {workstation} from '../guest'
import {z} from 'zod'
import {assembleStudy,studies,studyScope,bodyStudies,unfold} from './sewingStudies'
import {guest,staticSite,inference} from '../guest'
import library from '../../vendor/garmentcode/samples.json'
import {useState,useRef,useEffect} from 'react'
import type {Batch,Project} from '../contracts'
import {importPattern} from './patternExchange'
import {download} from './media'
import {runSewing,sewingGroups} from './FreeSewing'
import type {Draft} from './sewingEngine'
import {sewingAssembly,transferable,pairedDesigns} from './sewingAssembly'
import {named} from './garmentAgent'

const styles={shirt:'宽松上衣',fitted:'合体上衣',circle:'圆裙',asymmetric:'不对称圆裙',skirt:'半裙',pencil:'铅笔裙',pants:'裤装',panels:'多片裙',godet:'插片裙',levels:'层叠裙',jumpsuit:'连体裤',dress:'圆裙连衣裙',flare:'不对称连衣裙'}
const necks={round:'圆领',v:'V 领',square:'方领',curve:'曲线领'}
const initial={style:'shirt' as keyof typeof styles,body:'C',neck:'round' as keyof typeof necks,sleeve:30,left:-1,trim:'plain',bottom:50,width:105,length:120,flare:100}
type Params=typeof initial
type Template=Project['template']
const hasUpper=(style:Params['style'])=>['shirt','fitted','dress','flare','jumpsuit'].includes(style)
const hasBottom=(style:Params['style'])=>!['shirt','fitted'].includes(style)
const details:[string,number,string][]=[
 ['左侧无袖',0,'plain'],['左侧长袖',100,'plain'],['翻领',-1,'lapel'],['高领',-1,'turtle'],
 ['连帽',-1,'hood'],['单袖翻领',0,'lapel'],['左长袖连帽',100,'hood'],['单袖高领',0,'turtle']
]
const samples:Record<string,unknown>=library
function entry(id:string,label:string,form:Params){return {id,label,form,raw:samples[id]}}
export const patternLibrary=[
 ...details.map(([label,left,trim],i)=>entry('detail'+i,'V 领上衣 · '+label,{...initial,neck:'v',left,trim})),
 ...Object.keys(styles).flatMap(k=>{
  const style=k as Params['style']
  return (['round','v','square'] as const).map((neck,i)=>{
   const body='CAB'[i],sleeve=[30,70,0][i]
   return entry(style+i,styles[style]+' · '+body+(hasUpper(style)?' · '+necks[neck]+' '+['短袖','七分袖','无袖'][i]:''),{...initial,style,body,neck,sleeve})
  })
 })
]
// Match only settings the chosen garment actually uses. Never swap an unrepresented design for a similar sample.
export function exactSample(p:Params){
 return patternLibrary.find(({form:t})=>p.style===t.style&&p.body===t.body&&(!hasBottom(p.style)||p.bottom===t.bottom)
  &&(!hasUpper(p.style)||p.neck===t.neck&&p.trim===t.trim&&p.sleeve===t.sleeve&&(p.left===p.sleeve?-1:p.left)===t.left
   &&p.length===t.length&&p.width===t.width&&p.flare===t.flare))
}

const labels=Object.values(sewingGroups).join('|').split('|').map(v=>v.split(' '))
export function sewingChoice(q:string){
 const text=q.toLowerCase().replace(/free\s*sewing/g,'')
 return labels.find(([id])=>new RegExp('\\b'+id+'\\b').test(text))
  ??labels.filter(([,label])=>text.includes(label)).sort((a,b)=>b[1].length-a[1].length)[0]
}
export const engineRequest=(q:string)=>/free\s*sewing|garment\s*code|开源制版/i.test(q)&&!/怎么|介绍|不要|不用|[?？]/.test(q)
export function params(q:string){
 const p={...initial}
 if(/连体裤/.test(q))p.style='jumpsuit'
 else if(/插片裙|层叠裙|多片裙/.test(q))p.style=q.includes('插片裙')?'godet':q.includes('层叠裙')?'levels':'panels'
 else if(/连衣裙/.test(q))p.style=/不对称|斜摆/.test(q)?'flare':'dress'
 else if(/裤/.test(q))p.style='pants'
 else if(/裙/.test(q))p.style=/铅笔/.test(q)?'pencil':/不对称|斜摆/.test(q)?'asymmetric':/圆/.test(q)?'circle':'skirt'
 else if(/合体|收腰/.test(q))p.style='fitted'
 for(const m of q.matchAll(/V\s*领|圆领|方领|曲线领/gi)){
  p.neck=/^v/i.test(m[0])?'v':m[0]==='方领'?'square':m[0]==='曲线领'?'curve':'round'
 }
 for(const m of q.matchAll(/翻领|连帽|高领|无附加领饰|去掉领饰/g)){
  p.trim=m[0]==='翻领'?'lapel':m[0]==='连帽'?'hood':m[0]==='高领'?'turtle':'plain'
 }
 for(const m of q.matchAll(/(?:([左右双])(?:边|侧)?(?:袖|手)?(?:改成|改为)?)?(无袖|长袖|短袖|七分袖)/g)){
  const v=m[2]==='无袖'?0:m[2]==='长袖'?100:m[2]==='七分袖'?70:30
  if(m[1]==='左')p.left=v
  else{p.sleeve=v;if(m[1]==='双')p.left=-1}
 }
 if(/长裙|长裤/.test(q))p.bottom=85
 for(const key of ['width','length','flare','sleeve','bottom'] as const){
  const label={width:'衣宽',length:'衣长',flare:'摆量',sleeve:'袖长',bottom:'下装长'}[key]
  const match=Array.from(q.matchAll(new RegExp(label+'\\s*(\\d+)\\s*%','g'))).at(-1)
  if(match)p[key]=Number(match[1])
 }
 return p
}
async function generateLocal(settings:Params,signal:AbortSignal){
 const response=await workstation('pattern',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'pattern'},body:JSON.stringify(settings),
  signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])})
 if(response.status===503)throw Error('GarmentCode 制版依赖未安装')
 if(response.status===409)throw Error('本机服务正忙，请稍后再试')
 if(!response.ok)throw Error('版型或参数无法组合，请调整比例')
 return response.json()
}
async function generate(settings:Params,signal:AbortSignal){
 signal.throwIfAborted()
 const sample=exactSample(settings)
 if(!guest&&!staticSite){
  try{return {data:await generateLocal(settings,signal),offline:false}}
  catch(e){
   signal.throwIfAborted()
   if(!sample||!(e instanceof TypeError||e instanceof Error&&e.message==='GarmentCode 制版依赖未安装'))throw e
  }
 }
 if(!sample)throw Error('当前参数没有对应的内置纸样。请选择 47 组纸样之一，或在本机工作室运行自定义制版。')
 return {data:sample.raw,offline:true}
}
function operations(template:Template,color?:string):Batch['operations']{
 return [{type:'template',template},{type:'edit',target:'zone0',patch:{seams:[],...(color?{color}:{})}},{type:'textile',textile:null,assets:[]}]
}
const sleeve=z.enum(['无袖','短袖','长袖'])
const patternTool=z.strictObject({name:z.literal('select_pattern'),arguments:z.strictObject({
 pattern:z.string().refine(v=>Object.values(styles).some(s=>v==='GarmentCode '+s)||pairedDesigns.some(s=>v==='FreeSewing '+s)),
 color:z.string().regex(/^#[0-9a-f]{6}$/i),neck:z.enum(['圆领','V领','方领','曲线领']),trim:z.enum(['无附加领饰','翻领','高领','连帽']),right:sleeve,left:sleeve
})})
export function readEngineChoice(text:string){
 const raw=text.trim().replace(/^<tool_call>\s*/,'').replace(/\s*<\/tool_call>$/,'')
 return patternTool.parse(JSON.parse(raw)).arguments
}
export type EngineChoice=ReturnType<typeof readEngineChoice>
async function chooseEngine(q:string,signal:AbortSignal){
 const response=await inference('advice',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'advice','X-Weaveme-Consent':'user_consent_upload=true'},
  signal:AbortSignal.any([signal,AbortSignal.timeout(155000)]),
  body:JSON.stringify({question:q,tool:'engine',history:'',reference:'',project:'',user_consent_upload:true})})
 if(!response.ok)throw Error('模型不可用')
 return readEngineChoice((await response.json()).text)
}
export async function generateFromText(q:string,signal:AbortSignal,prior?:EngineChoice){
 let choice=prior
 const automatic=/开源制版/.test(q)&&!/free\s*sewing|garment\s*code/i.test(q)
 if(automatic&&!choice&&!guest&&!staticSite){
  try{choice=await chooseEngine(q,signal)}catch{signal.throwIfAborted()}
 }
 const explicit=sewingChoice(q)
 const picked=choice?.pattern??(explicit&&pairedDesigns.includes(explicit[0])?'FreeSewing '+explicit[0]:'GarmentCode')
 const requiresSleeves=/左(?:侧|边)?(?:袖|手)?(?:短袖|长袖|无袖)|翻领|高领/.test(q)
 const engine=automatic?(requiresSleeves?'GarmentCode':picked):q
 let template:Template,title:string
 if(/garment\s*code/i.test(engine)){
  const settings=params(q)
  if(choice&&automatic){
   const model=params(choice.pattern+' '+choice.trim+' '+choice.neck+' 右侧'+choice.right+' 左侧'+choice.left)
   if(!/衬衫|合体|收腰|裤|裙/.test(q)&&(!q.includes('上衣')||['shirt','fitted'].includes(model.style)))settings.style=model.style
   if(!/翻领|连帽|高领|无附加领饰/.test(q))settings.trim=model.trim
   if(!/圆领|方领|[Vv]\s*领|曲线领/.test(q))settings.neck=model.neck
   if(!q.includes('袖')){settings.sleeve=model.sleeve;settings.left=model.left}
  }
  const {data,offline}=await generate(settings,signal)
  template=importPattern(data)
  title='GarmentCode · '+styles[settings.style]+(offline?' · 内置纸样':'')
 }else{
  const match=sewingChoice(engine)
  if(!match)throw Error('请在 FreeSewing 后写具体款名，例如 Simon 衬衫或 Hugo 插肩卫衣。')
  const [design,label]=match,base=Array.from(q.matchAll(/\b[AB]\d{2}\b/gi)).at(-1)?.[0].toUpperCase()??'A34'
  const recipe={design,base,measurements:{},options:{}}
  const {pieces}=await runSewing<Draft>(recipe,signal)
  title='FreeSewing · '+design+' '+label+' · '+base
  const mode=Array.from(q.matchAll(/独立裁片|试缝|自动配缝|按折线展开|展开对折/g)).at(-1)?.[0]
  const pair=pairedDesigns.includes(design)&&mode!=='独立裁片'
  const plan=studies[design]
  if(mode?.includes('展开')){
   const expanded=pieces.flatMap(p=>{try{return [unfold(p)]}catch{return []}})
   if(!expanded.length)throw Error('没有可直接展开的连续折边，请对照原版 SVG。')
   template=sewingAssembly(design,expanded,false)
   title+=' · 仅展开有连续折边的 '+expanded.length+' 片'
  }else if(plan&&mode!=='独立裁片'&&(mode||bodyStudies.includes(design))){
   const result=assembleStudy(pieces,plan)
   template=result.template
   title+=' · '+studyScope(design)+' · '+plan.title+'，仅载入参与连接的部件。'
   if(result.measurements.some(m=>Math.abs(m.delta)>.05*Math.min(m.l,m.r)))title+='缝长差超过 5%，请复核。'
  }else{
   const ids=pair?[]:transferable(design,pieces)
   if(!pair&&!ids.length)throw Error('没有可导入的闭合主片')
   template=sewingAssembly(design,pair?pieces:ids.map(i=>pieces[i]),pair)
   title+=pair?' · 主体配缝':' · 独立裁片 '+ids.length+'/'+pieces.length+'，未配缝'
  }
  if(template.assembly)template.assembly.recipe=recipe
 }
 if(automatic&&!guest&&!staticSite)title=(choice?'本机 Qwen3 · select_pattern → ':'模型不可用 · 本机规则 → ')+title
 const color=named(q).at(-1)?.color??choice?.color
 return {choice,ops:operations(template,color),changes:[title,template.sections!.length+' 片 · '+(template.stitches?.length??0)+' 对缝段'+(color?' · '+color:''),'采用示例量体，替换当前版型、裁线和照片面料。应用前请核对。']}
}
export function PatternMachine({disabled,apply,done}:{disabled:boolean,apply:(ops:Batch['operations'])=>boolean,done:()=>void}){
 const [form,set]=useState(initial),[result,preview]=useState<Template>(),[note,say]=useState('')
 const [busy,wait]=useState(false),source=useRef(''),task=useRef<AbortController|null>(null)
 useEffect(()=>()=>task.current?.abort(),[])
 const upper=hasUpper(form.style)
 const [example,pick]=useState('')
 function present(data:unknown,offline:boolean){
  const t=importPattern(data)
  source.current=JSON.stringify(data,null,2)
  preview(t)
  say((offline?'内置纸样 · ':'')+t.sections!.length+' 片 · '+t.stitches!.length+' 对缝段。将替换原版型、裁线和照片面料。')
 }
 async function draft(){
  const {signal}=task.current=new AbortController()
  wait(true);preview(undefined);source.current='';say('正在调用本机 GarmentCode 制版…')
  try{
   const {data,offline}=await generate(form,signal)
   if(!signal.aborted)present(data,offline)
  }catch(e){if(!signal.aborted)say(e instanceof TypeError?'请先启动本机工作室服务。':(e as Error).message)}
  finally{if(!signal.aborted)wait(false)}
 }
 function edit(v:Partial<Params>){pick('');preview(undefined);source.current='';say('');set({...form,...v})}
 return <details className="patternMachine"><summary>参数制版 · GarmentCode</summary>
 <p>47 组示例量体纸样，选中即预览。{guest||staticSite?'载入后可继续编辑裁片。':'自定义尺寸由本机 Python 计算。'}</p>
 <fieldset style={{border:0,padding:0}} disabled={disabled||busy}>
 <label>内置纸样<select value={example} onChange={e=>{
  const id=e.target.value,record=patternLibrary.find(item=>item.id===id)
  edit(record?.form??initial)
  if(record){pick(id);present(record.raw,true)}
 }}><option value="">选择款式与领袖</option>{patternLibrary.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
 {!guest&&!staticSite&&<>
 <label>款式<select value={form.style} onChange={e=>edit({style:e.target.value as Params['style']})}>{Object.entries(styles).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 <label>示例体型<select value={form.body} onChange={e=>edit({body:e.target.value})}><option value="C">综合</option><option value="A">A</option><option value="B">B</option></select></label>
 {!['shirt','fitted'].includes(form.style)&&<label>下装长 · {form.bottom}%<input type="range" aria-label="下装长" min={20} max={90} step={5} value={form.bottom} onChange={e=>edit({bottom:+e.target.value})}/></label>}
 {upper&&<>
 <label>领饰<select value={form.trim} onChange={e=>edit({trim:e.target.value})}><option value="plain">无附加领饰</option><option value="lapel">翻领</option><option value="hood">连帽</option><option value="turtle">高领</option></select></label>
 <label>左袖<select value={form.left} onChange={e=>edit({left:+e.target.value})}><option value="-1">与右袖相同</option><option value="0">无袖</option><option value="30">短袖</option><option value="70">七分袖</option><option value="100">长袖</option></select></label>
 <label>领型<select value={form.neck} onChange={e=>edit({neck:e.target.value as Params['neck']})}>{Object.entries(necks).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 {([['sleeve','袖长',0,110],['length','衣长',60,200],['width','衣宽',100,130],['flare','摆量',70,160]] as const).map(([k,label,min,max])=>
  (k==='sleeve'||!['fitted','jumpsuit'].includes(form.style))&&<label key={k}>{label} · {k==='sleeve'&&!form[k]?'无袖':form[k]+'%'}<input aria-label={'制版'+label} type="range" min={min} max={max} step={k==='sleeve'?10:5} value={form[k]} onChange={e=>edit({[k]:+e.target.value})}/></label>)}
 </>}
 <button onClick={draft}>生成 GarmentCode 纸样</button></>}
 {source.current&&<button onClick={()=>download(new Blob([source.current],{type:'application/json'}),'GarmentCode.json')}>保存原始纸样</button>}
 {result&&<><svg viewBox="0 0 200 200" aria-label="GarmentCode 预览">{result.sections!.map((ring,i)=><polygon key={i} points={ring.map(([x,y])=>x*200+','+y*200).join(' ')} stroke="#225954" fill="#c1dfd4"/>)}</svg>
 <button onClick={()=>{if(apply(operations(result))){done();preview(undefined);say('已载入，可在纸样交换确认比例。')}else say('未载入，请检查锁定与跨片装饰。')}}>确认载入纸样</button></>}
 </fieldset><p role="status">{note}</p>
 </details>
}
