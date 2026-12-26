import {z} from 'zod'
import {drapeWeaves,type Project} from '../contracts'
import {inference} from '../guest'
import {planGarment} from './garmentAgent'
import {drapeOps} from './drapeDraft'
import {editSkirt,initialSkirt,skirtLayout,skirtProfile,type Profile} from './skirtEdit'
import {garmentBlocks} from './garmentBlocks'
import type {GarmentPlan} from './garmentAgent'

export const paperExample='给我设计纸样，深蓝缎面无袖 V 领连衣裙，前短后长，收腰大摆'
export const paperRequest=(q:string)=>/纸样|制版|打版/.test(q)&&/裙|裤|上衣|衬衫|短袖/.test(q)&&
 /做|设计|制作|生成|打版|制版|起稿|画|出一/.test(q)&&!/怎么|怎样|建议|不要做|不要设计|不想|别做|问一下|是否|[？?]/.test(q)
type Cut={kind:'连衣裙'|'半裙'|'裤装'|'上衣'|'连体裤',hem:'前短后长'|'直裙'|'圆摆'|'斜摆',sleeve:'无袖'|'短袖'|'长袖',neck:'V领'|'方领'|'圆领',slit:'左'|'右'|'双'|'无',profile?:Profile,fit:boolean}
export type PaperPlan={cut:Cut,style:GarmentPlan}
export function planPaper(q:string,style:GarmentPlan,previous?:PaperPlan):PaperPlan{
 const cut:Cut=previous?{...previous.cut}:{kind:'上衣',hem:'直裙',sleeve:'短袖',neck:'圆领',slit:'无',fit:false}
 if(/连体裤/.test(q))cut.kind='连体裤'
 else if(/裤/.test(q))cut.kind='裤装'
 else if(/连衣裙|礼裙|长礼服/.test(q))cut.kind='连衣裙'
 else if(/半身裙|半裙|铅笔裙|直筒裙|伞裙|短裙|长裙/.test(q)||!previous&&/裙/.test(q))cut.kind='半裙'
 else if(/上衣|衬衫/.test(q))cut.kind='上衣'
 if(/前短后长|前短背长|燕尾/.test(q))cut.hem='前短后长'
 else if(/斜摆|斜切/.test(q))cut.hem='斜摆'
 else if(/直筒|铅笔裙|直裙/.test(q))cut.hem='直裙'
 else if(/伞裙|圆摆|大摆/.test(q))cut.hem='圆摆'
 if(/无袖|去掉袖/.test(q))cut.sleeve='无袖'
 else if(/短袖/.test(q))cut.sleeve='短袖'
 else if(/长袖/.test(q))cut.sleeve='长袖'
 if(/[vV][形型字]?[ ]*领/.test(q))cut.neck='V领'
 else if(/方领/.test(q))cut.neck='方领'
 else if(/圆领/.test(q))cut.neck='圆领'
 if(/收腰|修身|收身/.test(q))cut.fit=true
 if(/宽松|放腰|不收腰/.test(q))cut.fit=false
 if(/双侧|两边|两侧|左右/.test(q)&&/开[衩叉]/.test(q))cut.slit='双'
 else if(/左.{0,3}开[衩叉]/.test(q))cut.slit='左'
 else if(/右.{0,3}开[衩叉]/.test(q))cut.slit='右'
 if(/(?:取消|去掉|不要|不留|移除|不).{0,3}开[衩叉]/.test(q))cut.slit='无'
 if(/波浪(?:下|裙)?摆|花瓣(?:下|裙)?摆/.test(q))cut.profile='波浪摆'
 else if(/双尖(?:下|裙)?摆/.test(q))cut.profile='双尖摆'
 else if(/偏锋(?:下|裙)?摆/.test(q))cut.profile='偏锋摆'
 if(/(?:取消|去掉|不要).{0,2}(?:波浪|花瓣|偏锋|双尖)|恢复原摆/.test(q))delete cut.profile
 return {cut,style}
}
const call=z.strictObject({name:z.literal('draft_pattern'),arguments:z.strictObject({
 kind:z.enum(['连衣裙','半裙','裤装','上衣','连体裤']),neck:z.enum(['V领','方领','圆领']),
 sleeve:z.enum(['无袖','短袖','长袖']),hem:z.enum(['前短后长','直裙','圆摆','斜摆']),
 length:z.enum(['长','中','短']),volume:z.enum(['收身','自然','大摆']),fabric:z.enum(drapeWeaves)
})})
export function readPaper(text:string,question:string):PaperPlan{
 const raw=text.trim().replace(/^<tool_call>\s*/,'').replace(/\s*<\/tool_call>$/,'')
 const {kind,neck,sleeve,hem,length,volume,fabric}=call.parse(JSON.parse(raw)).arguments
 const style={...planGarment(question),fabric,length,volume}
 return planPaper(question,planGarment(question,undefined,style),{cut:{kind,neck,sleeve,hem,slit:'无',fit:volume==='收身'},style})
}
export async function askPaper(question:string,signal:AbortSignal){
 const response=await inference('advice',{method:'POST',credentials:'omit',redirect:'error',signal,
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'advice','X-Weaveme-Consent':'user_consent_upload=true'},
  body:JSON.stringify({question,tool:'paper',project:'',history:'',reference:'',user_consent_upload:true})})
 if(!response.ok)throw Error('模型不可用')
 return readPaper((await response.json()).text,question)
}
export function makePaper(p:Project,plan:PaperPlan){
 const {style,cut}=plan
 if(p.parts.some(s=>s.locked))throw Error('请先解除锁定或在新工程起稿')
 const pants=cut.kind.includes('裤'),upper=cut.kind!=='半裙'&&cut.kind!=='裤装'
 const straight=cut.hem==='斜摆'||cut.hem==='直裙'
 const length=style.length==='长'?.88:style.length==='中'?.55:.28
 const lower=cut.kind==='上衣'?'null':pants?'Pants':straight?'PencilSkirt':cut.hem==='前短后长'?'AsymmSkirtCircle':'SkirtCircle'
 const keys={
  'meta.upper':upper?(cut.fit?'FittedShirt':'Shirt'):'null','meta.bottom':lower,
  'shirt.width':cut.fit?1:1.12,'shirt.length':lower==='null'?(.55+.86*length):.62,'shirt.flare':cut.fit?.95:1,
  'shirt.openfront':false,'shirt.strapless':false,'sleeve.sleeveless':cut.sleeve==='无袖',
  'sleeve.length':cut.sleeve==='长袖'?.92:.24,'sleeve.end_width':cut.sleeve==='长袖'?.6:.96,
  'collar.f_collar':cut.neck==='圆领'?'CircleNeckHalf':cut.neck==='方领'?'SquareNeckHalf':'VNeckHalf',
  'collar.b_collar':'CircleNeckHalf','collar.fc_depth':cut.neck==='V领'?1.12:.63,
  'pants.width':style.volume==='大摆'?1.35:1.08,'pants.flare':style.volume==='收身'?.62:1.07,'pants.length':length,'pants.rise':.96,
  'flare-skirt.length':length,'flare-skirt.suns':style.volume==='大摆'?1.35:.71,'flare-skirt.asymm.front_length':.46,
  'pencil-skirt.flare':cut.fit?.88:1.08,'pencil-skirt.length':length,'pencil-skirt.low_angle':cut.hem==='斜摆'?23:0,
 }
 let template=garmentBlocks(new Map(Object.entries(keys).map(([k,v])=>[k,String(v)])))
 const layout=skirtLayout(template)
 if(layout&&(cut.slit!=='无'||cut.profile)){
  const edit=initialSkirt(layout)
  if(cut.slit==='左'||cut.slit==='双')edit.left=.44
  if(cut.slit==='右'||cut.slit==='双')edit.right=.44
  if(cut.profile)for(const face of ['front','back'] as const)edit[face]=skirtProfile(layout[face],cut.profile)
  template=editSkirt(template,edit)
 }
 const kind=({'缎面':'缎面','羊毛呢':'羊毛呢','粗花呢':'羊毛呢','运动网眼':'运动网眼','牛仔斜纹':'牛仔斜纹','亚麻混纺':'亚麻混纺'} as const)[style.fabric]
 template.panelFabric=template.sections!.map(()=>({kind,angle:0}))
 const ops=drapeOps(p,{template,color:style.base,layers:[]})
 const slit=layout&&cut.slit!=='无'?' · '+cut.slit+'侧开衩':''
 const changes=[cut.kind+' · '+style.length+'款'+(upper?' · '+cut.sleeve+' · '+cut.neck:'')+(!pants&&lower!=='null'?' · '+cut.hem:'')+(layout&&cut.profile?' · '+cut.profile:'')+slit,
  template.sections!.length+' 片 · '+template.stitches!.length+' 对缝段 · '+kind+' · '+style.base,
  '会更换版型、剪裁线与叠层。保留已有图案和整件织纹。未加缝份，比例未标定。']
 if(!layout&&(cut.slit!=='无'||cut.profile))changes.push('开衩和花式下摆需要裙片，本次未添加。')
 return {ops,changes,target:'zone0',view:'正面'}
}
