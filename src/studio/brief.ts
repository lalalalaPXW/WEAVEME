import {briefSchema,type Project} from '../contracts'
import {cuts} from '../modules/garments'
import {presetFor} from './atelierFabrics'
import {layerColor} from './JewelryLibrary'
import {z} from 'zod'

export type Brief=NonNullable<Project['brief']>
export const fields={silhouette:'款式与造型',material:'材料建议',craft:'工艺与打样',details:'部位与细节'}
const tool=z.strictObject({name:z.literal('design_brief'),arguments:briefSchema.pick({silhouette:true,material:true,craft:true,details:true})})
export function readBrief(answer:string){
 const raw=answer.trim().replace(/^<tool_call>\s*([\s\S]+?)\s*<\/tool_call>$/,'$1')
 return tool.parse(JSON.parse(raw)).arguments
}
export function facts(p:Project,target:string|null){
 const a=p.parts.find(t=>t.id===target&&t.kind==='brooch')
 if(target&&!a)throw Error('原首饰已移除，请重新选择。')
 const colors=a?[a.color,...(a.catalogModel?Array.from({length:a.catalogModel.colors?.length??0},(_,i)=>layerColor(a,i)):[]),...(a.pieces??[]).map(v=>v.color)]:
 p.parts.filter(t=>t.visible&&t.kind!=='brooch').map(t=>t.color)
 const name=a?.label??(p.template.sections?'分片设计':p.template.traced?'照片迁移款':cuts[Number(p.template.id.slice(3))]??'当前成衣')
 const material=a?'材质外观模拟':p.costs?.fabric&&p.costs.fabric!=='待确认'?p.costs.fabric:'实物面料待确认'
 return [name,material,'屏幕色 '+[...new Set(colors)].join(' '),...(!a&&p.costs?.atelier?['渲染预设 '+presetFor(p.costs.atelier)?.label]:[])].join(' · ')
}
export function guidance(p:Project,target:string|null){
 if(target)return '区分金属、主石和配石。托位、镶爪间隙、重量与佩戴安全需打样复核。'
 const advice=['从衣身、袖和领口分配色彩，核对布幅、缩水与缝份。']
 if(p.parts.some(t=>t.kind==='print'&&t.visible))advice.push('检查图案是否跨缝，需印花或绣花试样。')
 if(p.template.traced||p.textile?.estimatedBack)advice.push('照片看不到的背面与底布需要补拍。')
 if(p.costs?.fabric==='缎面'||p.costs?.fabric==='绗缝尼龙')advice.push('试验针痕与压脚压力。')
 return advice.join('')
}
export function briefText(p:Project,scope:string|null,brief=p.brief){
 const valid=brief&&scope===brief.target
 return ['设计方案层 · 仅供沟通',facts(p,scope),
 ...(valid?['主题 '+brief.theme,'建议依据 R'+brief.revision+'，请与当前稿 R'+p.revision+' 逐项核对',
 ...Object.entries(fields).map(([k,label])=>label+' · '+brief[k as keyof typeof fields])]:['本对象尚无设计方案']),
 '复核 '+guidance(p,scope),'建议不构成实物规格、生产承诺或报价。']
}
export function levels(p:Project,jewels:boolean,single:string|null){
 const t=p.template
 const scope=p.brief?.target
 const written=!!p.brief&&(jewels?!!scope&&(single?scope===single:p.parts.some(a=>a.visible&&a.id===scope)):scope===null)
 const basis=t.referenceMm
 return [
  ['设计方案层',written?'已附设计建议，须确认':'主题与设计建议待补','屏幕配色与款式参考'],
  ['款式表达层',jewels?'首饰视图、分组和镶石明细按实际内容提供':'正反面 SVG、图层规格、分项询价。'+(t.assembly?'提供排料视图。':'')+(p.textile?.estimatedBack?'背面为估算。':''),'用于沟通与打样，尺寸来源须复核'],
  ['生产制版层','未达直接生产条件',jewels?'缺少已核准的镶口公差、材料、实物尺寸及试样签认':
  (t.sections?(basis?'可附未加缝份 DXF，须核验毫米基准。':'仅有相对裁片，缺少尺寸基准。'):'未附结构纸样。')+'需复核缝份、对位、尺码表、用量、工艺单、工时与样衣。']
 ]
}
