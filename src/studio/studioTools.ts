import {workstation} from '../guest'
import {z} from 'zod'
import {garmentChoices,type Batch,type Project} from '../contracts'
import {solitaire} from '../contracts/ringSeats'
import {object,type Part} from '../modules/garments'
import {paperRequest,makePaper,planPaper} from './paperAgent'
import {construct,draftInstructions} from './garmentWork'
import {named,planGarment,type GarmentPlan} from './garmentAgent'

const hex=z.string().regex(/^#[0-9a-fA-F]{6}$/)
const kinds=z.enum(['戒指','吊坠','胸针','项链','耳钉','耳坠'])
const jewel=z.strictObject({metal:hex,gem:hex,cut:z.enum(['圆形','菱形','水滴'])})
const contract=z.discriminatedUnion('name',[
 z.strictObject({name:z.literal('build_garment'),arguments:garmentChoices}),
 z.strictObject({name:z.literal('design_jewel'),arguments:jewel.extend({kind:kinds,weight:z.enum(['纤细','适中','厚实'])})}),
 z.strictObject({name:z.literal('edit_jewel'),arguments:jewel}),
 z.strictObject({name:z.literal('style_layer'),arguments:z.strictObject({color:hex,accent:hex,size:z.enum(['保持','加长','缩短']),density:z.enum(['保持','加密','稀疏'])})})
])
export const actions={design_jewel:'新建首饰',edit_jewel:'修改首饰',build_garment:'设计整件衣服',style_layer:'修改单层'}
export const providers={builtin:'内置 Qwen3',lmstudio:'本机 LM Studio',ollama:'本机 Ollama'}
export type Action=keyof typeof actions
export type Provider=keyof typeof providers
export const toolExamples:Record<Action,string>={
 design_jewel:'设计一枚纤细的金色戒指，以水滴形的翡翠绿主石表现雨后的叶子',
 edit_jewel:'保留金属色，把主石改为深蓝色的菱形宝石',
 build_garment:'设计一件墨绿色披风，下摆斜切，沿肩线加上金色流苏',
 style_layer:'保留原配色，把这一层加长、加密'
}
export const jewelRequest=(s:string)=>/做|设计|创作|来一|生成|制作|我想要/.test(s)&&kinds.options.some(k=>s.includes(k))&&!/怎么|建议|如何|不要|不想|能否|可以吗|[?？]/.test(s)
export function editable(a:Part){
 return a.kind==='brooch'&&kinds.safeParse(a.label).success&&!a.locked&&!a.catalogModel&&!a.photo&&!a.assetId&&!a.rails&&!a.ringSet?.custom
}
function selected(p:Project,id:string){
 const a=p.parts.find(v=>v.id===id)
 if(!a||!editable(a))throw Error('请先选择可修改的参数首饰。照片、锁定件、自由轨道和自定义切面不参与改色。')
 return a
}
function layer(p:Project,id:string){
 const row=p.drapes?.find(v=>v.id===id)
 if(!row?.visible||p.parts.some(a=>a.id==='zone0'&&a.locked))throw Error('请选择未锁定衣身上的可见叠层。')
 return row
}
export function toolContext(p:Project,name:Action,id:string){
 if(name==='build_garment'&&p.parts.some(t=>t.locked))throw Error('请先解除锁定或在新工程起稿。')
 if(name==='edit_jewel'){
  const a=selected(p,id)
  return {metal:a.color,gem:a.jewel?.accent??'#bbdfed',cut:a.jewel?.shape??'圆形'}
 }
 if(name==='style_layer'){
  const a=layer(p,id)
  return {color:a.color,accent:a.accent,size:'保持',density:'保持'}
 }
 return null
}
// Keep the same validation and transaction path when server inference is unavailable.
export function browserTool(p:Project,name:Action,id:string,q:string){
 toolContext(p,name,id)
 if(!q.trim()||q.length>800)throw Error('请输入 1 至 800 字的设计要求。')
 if(name==='build_garment'){
  const plan=planGarment(draftInstructions(q).description)
  const args=Object.fromEntries(Object.keys(garmentChoices.shape).map(key=>[key,plan[key as keyof GarmentPlan]]))
  return contract.parse({name,arguments:args})
 }
 const colors=named(q).map(c=>c.color)
 if(name==='style_layer'){
  const row=layer(p,id)
  return contract.parse({name,arguments:{
   color:colors[0]??row.color,accent:colors[1]??row.accent,
   size:/加长|拉长/.test(q)?'加长':/缩短|变短/.test(q)?'缩短':'保持',
   density:/加密|密一点/.test(q)?'加密':/稀疏|疏一点/.test(q)?'稀疏':'保持'
  }})
 }
 const prev=name==='edit_jewel'?selected(p,id):undefined
 const metalWord=q.match(/玫瑰金|香槟金|铂金|银色|银质|黄金|金色|白金/)?.[0]
 const metal=metalWord==='玫瑰金'?'#ce927f':metalWord&&/银|铂|白金/.test(metalWord)?'#cad3de':
  metalWord?'#d2a76a':/金属|戒圈/.test(q)&&colors.length?colors[0]:prev?.color??'#d2a76a'
 const accents=named(q.replace(metalWord??'','')).map(c=>c.color)
 const gem=/翡翠绿/.test(q)?'#078360':/祖母绿/.test(q)?'#037250':
  /金属|戒圈/.test(q)&&!metalWord&&accents.length===1?prev?.jewel?.accent??'#bbdfed':accents.at(-1)??prev?.jewel?.accent??'#bbdfed'
 const cut=/水滴|梨形/.test(q)?'水滴':/菱形|菱切/.test(q)?'菱形':/圆形|圆钻/.test(q)?'圆形':prev?.jewel?.shape??'圆形'
 if(prev)return contract.parse({name,arguments:{metal,gem,cut}})
 const kind=kinds.options.find(k=>q.includes(k))
 if(!kind)throw Error('请说明首饰类型，例如戒指、吊坠或耳坠。')
 return contract.parse({name,arguments:{kind,metal,gem,cut,weight:/纤细|细款/.test(q)?'纤细':/厚实|厚重|粗款/.test(q)?'厚实':'适中'}})
}
export async function requestTool(provider:Provider,model:string,name:Action,current:ReturnType<typeof toolContext>,question:string,signal:AbortSignal){
 if(question.length>800)throw Error('请把指令控制在 800 字以内。')
 if(provider!=='builtin'&&(!/^[a-zA-Z0-9][\w.:-]{0,95}$/.test(model)||/cloud/i.test(model)))throw Error('请填写本机已加载的模型 ID，仅限字母、数字、点、冒号、短横线和下划线。')
 const res=await workstation('studio-tools',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'studio-tools'},signal:AbortSignal.any([signal,AbortSignal.timeout(157000)]),
  body:JSON.stringify({provider,model:provider==='builtin'?'':model,name,current,question})})
 if(!res.ok)throw Error(res.status===409?'本机服务正忙，请稍后再试。':res.status===422?'模型没有返回合规的工具调用，原稿未改。请简化指令或换用支持工具调用的模型。':'请检查本机推理服务和所选模型。原稿未改。')
 return res.json() as Promise<unknown>
}
type Result={steps?:string[],layerIds?:string[],ops:Batch['operations'],changes:string[],target:string,view:string,plan?:GarmentPlan}
export function toolOps(p:Project,name:Action,id:string,q:string,raw:unknown):Result{
 const call=contract.parse(raw)
 if(call.name!==name)throw Error('调用与所选工具不符，未执行。')
 toolContext(p,name,id)
 if(call.name==='build_garment'){
  const {description,steps}=draftInstructions(q)
  const plan=planGarment(description,call.arguments)
  if(paperRequest(q))return makePaper(p,planPaper(q,plan))
  const work=construct(p,plan,steps)
  return {ops:work.ops,target:'zone0',view:work.view,plan,steps,layerIds:work.ids,changes:[plan.shape+' · '+plan.fabric+' · '+plan.lapel,'重建版型，替换现有分色和叠层。',...work.changes]}
 }
 if(call.name==='style_layer'){
  const row=layer(p,id),v=call.arguments
  const size=Math.min(.32,Math.max(.005,row.size*(v.size==='保持'?1:v.size==='加长'?1.25:.8)))
  const density=Math.min(100,Math.max(3,Math.round(row.density*(v.density==='保持'?1:v.density==='加密'?1.25:.8))))
  const next={...row,size,density,color:v.color,accent:v.accent}
  if(JSON.stringify(next)===JSON.stringify(row))throw Error('本次方案没有改变这一层。')
  return {ops:[{type:'drapes',layers:p.drapes!.map(t=>t===row?next:t)}],target:'zone0',view:row.side==='front'?'正面':'背面',
   changes:[row.kind+' · '+v.color+' / '+v.accent,'密度 '+row.density+' → '+density+' · 尺寸 '+(row.size*100).toFixed(1)+'% → '+(size*100).toFixed(1)+'%']}
 }
 const {cut}=call.arguments
 const metal=call.name==='edit_jewel'&&/保留金属|金属颜?色不变/.test(q)?selected(p,id).color:call.arguments.metal
 // Respect explicit stone palettes for these common named stones. Preserve the
 // raw tool response in the local test trace for comparison.
 const choice=q.match(/(翡翠绿|祖母绿|深蓝色?|酒红色?|#[a-fA-F0-9]{6})(?:的)?(?:水滴|圆|菱)?形?(?:的)?(?:主石|宝石)/)?.[1]
 const tones:Record<string,string>={'翡翠绿':'#078360','祖母绿':'#037250','深蓝':'#162d6b','深蓝色':'#162d6b','酒红':'#721e37','酒红色':'#721e37'}
 const gem=call.name==='edit_jewel'&&/保留(主石|宝石)颜?色/.test(q)?selected(p,id).jewel?.accent??'#bbdfed':
  choice&&!/不要|不用|避免|取消/.test(q)?tones[choice]??choice:call.arguments.gem
 const colors='金属 '+metal+' · '+cut+'主石 '+gem+(gem!==call.arguments.gem?'（按指定色调整）':'')
 if(call.name==='edit_jewel'){
  const a=selected(p,id)
  const patch={color:metal,jewel:{shape:cut,accent:gem,weight:a.jewel?.weight??1}}
  if(a.jewel&&a.color===metal&&a.jewel.accent===gem&&a.jewel.shape===cut)throw Error('本次方案没有改变首饰。')
  return {ops:[{type:'edit',target:id,patch}],target:id,view:'微距',changes:['修改'+a.label,colors]}
 }
 const {kind,weight}=call.arguments
 const part:Part={...object('brooch',kind,'front0',1+Math.max(0,...p.parts.map(t=>t.zIndex))),visible:false,
   color:metal,jewel:{shape:cut,accent:gem,weight:{纤细:.76,适中:1,厚实:1.23}[weight]}}
 if(kind==='戒指'){
  part.band={profile:'comfort',diameter:17,width:{纤细:2.8,适中:4,厚实:5.4}[weight],thickness:1.6}
  part.ringSet={...solitaire,side:weight==='纤细'?1.42:solitaire.side}
  part.prongs=4
 }
 return {ops:[{type:'add',part}],target:part.id,view:'微距',
  changes:['新建'+kind+' · 独立首饰，不上衣身',colors,...(part.band?['默认内径 17 mm · 四爪与两侧各四颗配石，可在戒圈面板调整。']:[])]}
}
