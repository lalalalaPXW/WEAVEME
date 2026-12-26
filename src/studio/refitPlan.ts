import type {Drape,Project} from '../contracts'
import {drapeOps} from './drapeDraft'
import {garmentDraft,planGarment,type GarmentPlan} from './garmentAgent'
import {canWrap,coatEdges,withWrap} from './wrapDraft'

type Template=Project['template']
export type StitchChoice='沿用'|'缝合'|'留开'
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
type Generated=ReturnType<typeof garmentDraft>
function byRole(draft:Generated){
 return new Map(draft.layers.map(l=>[draft.roles.get(l.id)!,l]))
}
function sameCut(a:Template,b:Template){
 return equal(a.sections,b.sections)&&canWrap(a)&&canWrap(b)
}
// An old plan has no explicit layer role. Only match a unique source using
// its generator seed, face and kind, and only within the same construction.
// Preserve existing ids, ordering, omissions, extra strokes and local edits.
function refit(p:Project,v:GarmentPlan,next:Generated){
 const old=p.template.couture
 if(!old||!p.drapes?.length)return
 if(old.shape!==v.shape)return
 const base=garmentDraft(old)
 if(!sameCut(p.template,base.template))return
 const before=byRole(base),after=byRole(next)
 const slots=p.template.coutureLayers
 if(slots&&slots.length!==base.layers.length)throw Error('立裁图层记录和原稿不一致，请先核对图层')
 // A single cuff explicitly moved to the other side keeps its edits.
 // When adding or removing one side of a pair, match the surviving side.
 for(const site of ['袖','肩']){
  const a=[...before.keys()].filter(k=>k.startsWith(site))
  const b=[...after.keys()].filter(k=>k.startsWith(site))
  if(a.length===1&&b.length===1&&a[0]!==b[0]){
   after.set(a[0],after.get(b[0])!);after.delete(b[0])
  }
 }
 const seen=new Set<string>(),layers:Drape[]=[],rank=new Map<string,number>()
 const changes=new Map<string,number>()
 function describe(role:string,action:string){
  const label=role.startsWith('披')?'层披肩':role.startsWith('领饰')?'层领饰':role.startsWith('腰带')?'层腰带':'个穗位'
  const key=action+' '+label
  changes.set(key,(changes.get(key)??0)+1)
 }
 let fixed=0,custom=0,removed=0
 const matches=(a:Drape,b:Drape)=>a.seed===b.seed&&a.kind===b.kind&&a.side===b.side
 for(const l of p.drapes){
  const original=slots?base.layers[slots.indexOf(l.id)]:base.layers.find(r=>matches(r,l))
  if(!original){
   fixed++;layers.push(l);continue
  }
  if(original.kind!==l.kind||original.side!==l.side)throw Error('图层的正反面或类型已改变，请先核对')
  const role=base.roles.get(original.id)!
  if(seen.has(role))throw Error('相同纹理种子的叠层存在多个副本，请在立体叠搭中调整')
  seen.add(role)
  const target=after.get(role)
  if(!target){removed++;describe(role,'移除');continue}
  rank.set(l.id,next.layers.indexOf(target))
  const out:Drape={...target,id:l.id,seed:old.seed===v.seed?l.seed:target.seed}
  if(l.kind!==target.kind&&!role.startsWith('领饰')||l.side!==target.side)throw Error('叠层顺序已变，请核对造型')
  for(const k of Object.keys({...original,...l}) as (keyof Drape)[]){
   if(k==='id'||k==='seed'||equal(original[k],l[k]))continue
   if(k==='nodes'){fixed++;out.nodes=l.nodes}
   else if(k==='size'&&l.kind==='流苏')out.size=target.size===original.size?l.size:target.size*l.size/original.size
   else Object.assign(out,{[k]:l[k]})
  }
  if(!equal({...original,id:l.id,seed:l.seed},l))custom++
  layers.push(out)
 }
 if(!seen.size)return
 // An intentionally removed source stays absent. Only new sites get new IDs.
 const added:string[]=[],used=new Set(layers.map(l=>l.seed))
 for(const [role,layer] of after){
  if(before.has(role))continue
  // New trims sit above the body and below the existing hanging fringe.
  // Keep the relative order of every surviving layer and handmade insertion.
  const index=next.layers.indexOf(layer)
  while(used.has(layer.seed))layer.seed=(layer.seed+977)%65536
  used.add(layer.seed)
  const at=layer.kind==='流苏'?-1:layers.findIndex(l=>(rank.get(l.id)??-1)>index)
  layers.splice(at<0?layers.length:at,0,layer)
  rank.set(layer.id,index)
  describe(role,'新增');added.push(layer.id)
 }
 if(layers.length>20)throw Error('保留手绘层后超过 20 层，请先减少穗位或叠层')
 const notes=[...changes].map(([key,n])=>key.replace(' ',' '+n+' ')+'。')
 // Rebuilding a collar or removing a sash shifts generator indices.
 // Keep these separate from the seed used to draw the individual strands.
 const coutureLayers=next.layers.map((_,i)=>layers.find(l=>rank.get(l.id)===i)?.id??null)
 return {layers,fixed,custom,removed,added,notes,coutureLayers}
}

export function restylePlan(p:Project,plan:GarmentPlan,keep:boolean,choice:StitchChoice='沿用'){
 const raw=garmentDraft(plan)
 const restored=keep?refit(p,plan,raw):undefined
 if(restored&&p.template.couture?.base===plan.base)raw.color=p.parts.find(a=>a.id==='zone0')!.color
 const ops=drapeOps(p,raw)
 const existing=p.template.wrapEdges??[]
 const supported=coatEdges(raw.template.sections![0])
 const copy=canWrap(p.template)&&!!existing.length&&
  (sameCut(p.template,raw.template)||supported.length>0&&coatEdges(p.template.sections![0]).length>0)
 const saved=choice==='沿用'&&copy?existing.map(e=>e[1]):[]
 const ids=choice==='缝合'?supported:saved
 if(choice==='缝合'&&!supported.length)throw Error('当前轮廓没有可自动缝合的肩袖')
 for(const op of ops){
  if(op.type==='drapes'&&restored)op.layers=restored.layers
  if(op.type==='template'){
   // Retain non-geometric metadata when only recolouring an existing cut.
   if(restored&&sameCut(p.template,op.template))op.template={...p.template,couture:op.template.couture,wrapEdges:undefined}
   if(restored)op.template.coutureLayers=restored.coutureLayers
   if(ids.length)op.template=withWrap(op.template,ids)
  }
 }
 const notes=restored?['沿用原图层顺序和编号，保留 '+restored.custom+' 层局部修改。'+
  (restored.fixed?'其中 '+restored.fixed+' 层手绘或移点造型保留原坐标，请核对位置。':'')]:
  ['将重新生成衣身、分色和叠层。']
 if(restored)notes.push(...restored.notes)
 if(ids.length)notes.push('缝合 '+ids.length+' 条边。')
 else if(existing.length)notes.push('应用后会移除原有围合缝边。')
 return {ops,notes,restored:!!restored,added:restored?.added??[],removed:restored?.removed??0}
}
// A request to add a site differs from editing a layer already on the coat.
export function fringeRequest(q:string){
 return /^(?:请)?(?:在|给|为)?(?:原稿|这件(?:长衣|大衣|外套)?|当前款)(?:上)?(加上|增加|加|添加|补上|移除|去掉)(左|右|双|两)?(袖口|肩部?|下摆|腰间)(?:的)?(?:流苏|穗子)$/.exec(q.replace(/\s/g,''))
}
function changedSite(old:GarmentPlan,match:RegExpExecArray):GarmentPlan{
 const [,action,side,name]=match
 const remove=action==='移除'||action==='去掉'
 const site=name.startsWith('肩')?'肩':name==='袖口'?'袖':name==='下摆'?'摆':'腰'
 if(site==='袖'&&['披风','单肩礼裙'].includes(old.shape)||site==='腰'&&(!old.sash||old.shape==='披风')||
   site==='肩'&&side&&old.shape==='单肩礼裙'||side&&(site==='腰'||site==='摆'))throw Error('当前造型不支持这个穗位')
 const sites=old.trim==='流苏'?old.sites.slice():[]
 const active=sites.includes(site),next:GarmentPlan={...old,sites,trim:'流苏'}
 const key=site==='袖'?'cuffSide':'shoulderSide'
 const current=old[key]??(site==='袖'?'双':old.direction==='偏右'?'右':'左')
 const paired=site==='肩'||site==='袖'
 const one=side==='左'||side==='右'?side:undefined
 if(remove){
  if(!active||one&&current!=='双'&&current!==one)throw Error('原稿没有该穗位')
  if(one&&current==='双')next[key]=one==='左'?'右':'左'
  else sites.splice(sites.indexOf(site),1)
  if(!sites.length){next.trim='无';next.sites=old.sites.slice()}
 }else{
  if(active&&(!paired||current==='双'||current===one))throw Error('该穗位已存在，可直接修改颜色或长度')
  if(!active)sites.push(site)
  if(paired)next[key]=active?'双':one??'双'
 }
 return next
}
function wrapRequest(q:string){
 return /^(?:请)?(?:把|在|给|为)?(?:原稿|这件(?:长衣|大衣|外套)?|当前款)(?:上|的)?(加上|添加|加|移除|拆下|去掉)(左|右|两|双)?(?:边|侧|肩)?(长|短)?(?:披肩|披巾)$/.exec(q.replace(/\s/g,''))
}
function editWrap(old:GarmentPlan,match:RegExpExecArray){
 const [,action,value,length]=match
 const side=value==='左'||value==='右'?value:'双'
 const remove=['移除','拆下','去掉'].includes(action)
 const plan={...old}
 if(remove){
  if(!old.shawlSide||side!=='双'&&old.shawlSide!=='双'&&side!==old.shawlSide)throw Error('原稿没有这一侧披肩')
  if(old.shawlSide==='双'&&side!=='双')plan.shawlSide=side==='左'?'右':'左'
  else{delete plan.shawlSide;delete plan.shawlDrop}
 }else{
  plan.shawlSide=old.shawlSide&&old.shawlSide!==side?'双':side
  if(length)plan.shawlDrop=length==='长'?.228:.108
 }
 return plan
}
export function detailRequest(q:string){
 if(wrapRequest(q))return true
 return /^(?:请)?(?:把|在|给|为)?(?:原稿|这件(?:长衣|大衣|外套)?|当前款)(?:上|的)?(?:(?:领型|领口|领饰)?(?:改成|换成|改为|换为|加上|添加|加)(?:绒领|翻领|荷叶边|净边|腰带)|(?:去掉|移除)(?:领饰|腰带))$/.test(q.replace(/\s/g,''))
}
export function refitRequest(q:string){
 if(fringeRequest(q)||detailRequest(q))return true
 return /原稿|现有|这件|当前|保留.{0,4}(手绘|叠层|细节)/.test(q)&&
  /大摆|收身|修身|中长|及膝|改成短款|改成长款|改为短款|改为长款|衣身|主色|里襟|换成缎面|换成粗花呢/.test(q)&&
  !/如何|怎么|是否|能否|[吗?？]|不要|别改|重新设计|重新生成/.test(q)
}
export function refitCurrent(p:Project,q:string){
 const old=p.template.couture
 if(!old)throw Error('原稿没有可复用的立裁参数，请在立体叠搭中按层编辑。')
 const match=fringeRequest(q),wrap=wrapRequest(q)
 const command=detailRequest(q)?q.replace(/\s/g,'').replace('移除','去掉'):q
 const next=wrap?editWrap(old,wrap):match?changedSite(old,match):planGarment(command.replace(/这件(?:裹身)?(?:长大衣|长衣|大衣|外套)/,'这件'),undefined,old)
 if(equal(next,old))throw Error('没有识别到参数变化，请指定衣身颜色、衣长或摆量。')
 const work=restylePlan(p,next,true)
 if(match&&work.restored&&!work.added.length&&!work.removed)throw Error('该穗位对应的图层已移除，请在手动立裁中核对')
 if(!work.restored)throw Error('造型结构或原裁片已改变，无法无损改款。请在手动立裁中对照后再应用。')
 return work
}
