import {z} from 'zod'
import {omitFringe} from './fringeSelection'
import {dropCount} from './dropRequest'
import {defaultSpan,spaceChains} from './chainContact'
import {guest,staticSite,inference} from '../guest'
import {object,type Part} from '../modules/garments'
import type {Project} from '../contracts'
import {braidDefaults,issue,newRail,type Point,type Rail} from './rails'

export const tripleExample='设计一对银色水滴环双链耳坠，右侧加三条逐节摆动垂链，节间弯角16度，无流苏'
export const twinExample='设计一对银色水滴环双链耳坠，右侧加两条逐节摆动垂链，节间弯角16度，无流苏'
export const flexExample='设计一对银色水滴环双链耳坠，右侧加逐节摆动垂链，节间弯角16度'
export const railExample='设计一对不对称双链耳坠，银色水滴环，三股编织搭桥，右侧珍珠流苏'
export const railRequest=(input:string)=>/做|设计|生成|画|创作|新建|来一/.test(input)
 &&/耳坠|耳环|耳饰|胸针|项链/.test(input)&&/双链|垂链|逐节摆动|节间弯角|自由结构|编织|搭桥|跨链|自由路径|螺旋|波浪链|链桥|流苏耳/.test(input)
 &&!/怎么|如何|能否|可以吗|建议|为什么|[?？]|别做|不要设计|不要做|不(?:要|想)?(?:再|并)?(?:搭)?配|别配/.test(input)
export const shawlExample='设计一件雾灰色不对称粗花呢裹身长大衣，象牙白绒领，收腰大摆，双侧披肩，袖口和腰间垂下鼠尾草绿长混纱穗；缝合肩袖和侧缝，再配一对银色水滴环双链耳坠，右侧加两条逐节摆动垂链，节间弯角16度，无流苏；路径4连接杆半径0.65'
export const lookExample='设计一件墨绿不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和左侧下摆垂下金色长卷穗，再配一对不对称双链耳坠，银色水滴环，三股编织搭桥，右侧珍珠流苏'
export function splitLook(input:string){
 if(/怎么|如何|能否|可以吗|建议|为什么|[?？]|别做|不要设计|不要做|不(?:要|想)?(?:再|并)?(?:搭)?配|别配/.test(input))return
 // Keep qualifiers such as "右侧" and silver out of the fabric planner.
 for(const join of input.matchAll(/(?:再搭配|并搭配|再配|搭配|配上|另加|加配)(?:上)?/g)){
  const garment=input.slice(0,join.index).replace(/[，。；;,\s]+$/,'')
  const [description,...edits]=input.slice(join.index!+join[0].length).trim()
   .split(/[；;｜。\n]+|[，,](?=(?:路径\s*\d+|检查并补齐|缝合肩袖|拆开侧缝))/).map(s=>s.trim()).filter(Boolean)
  const jewel='设计'+description
  if(/衣|裙|衫|裤|外套|上装|袍|披风|礼服|斗篷|FreeSewing|GarmentCode/i.test(garment)&&railRequest(jewel))return {garment,jewel,edits}
 }
}
const choices=z.strictObject({
 frame:z.enum(['圆环','水滴','花瓣','菱形']),strand:z.enum(['链条','圆线','扁带']),
 bridge:z.enum(['圆线','平编','绞线','扁带']),finish:z.enum(['金色','银色','玫瑰金','深灰']),
 shape:z.enum(['波浪','弧线','螺旋']),drop:z.enum(['素线','珍珠','无']),balance:z.enum(['对称','右长','左长'])
})
const responseSchema=z.strictObject({name:z.literal('compose_rails'),arguments:choices})
export function parseRails(s:string){
 const raw=s.trim().replace(/^<tool_call>\s*/,'').replace(/\s*<\/tool_call>$/,'')
 return responseSchema.parse(JSON.parse(raw)).arguments
}
export async function railChoices(q:string,signal:AbortSignal){
 if(guest||staticSite)return
 const response=await inference('advice',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'advice','X-Weaveme-Consent':'user_consent_upload=true'},
  body:JSON.stringify({tool:'rails',question:q,history:'',reference:'',project:'',user_consent_upload:true}),
  signal:AbortSignal.any([signal,AbortSignal.timeout(150000)])})
 if(response.ok)return parseRails((await response.json()).text)
}
type Choices=z.infer<typeof choices>
const metals={'金色':'#d4a952','银色':'#cad3de','玫瑰金':'#ce927f','深灰':'#616477'}
export function railDraft(p:Project,q:string,suggestion?:Choices){
 const label=q.includes('项链')?'项链':q.includes('胸针')?'胸针':'耳坠'
 const frame=q.includes('水滴')?'水滴':q.includes('菱形')?'菱形':q.includes('花瓣')?'花瓣':/圆环|素环/.test(q)?'圆环':suggestion?.frame??'水滴'
 const finish=q.includes('玫瑰金')?'玫瑰金':/银色|铂金|白金/.test(q)?'银色':/金色|黄金/.test(q)?'金色':/深灰/.test(q)?'深灰':suggestion?.finish??'金色'
 const shape=q.includes('螺旋')?'螺旋':q.includes('波浪')?'波浪':q.includes('弧线')?'弧线':suggestion?.shape??'弧线'
 const bridge=/不编织|不要编织|素线/.test(q)?'圆线':q.includes('绞线')?'绞线':/平编|编织/.test(q)?'平编':q.includes('扁带')?'扁带':suggestion?.bridge??'圆线'
 const mode=/无链|不要链/.test(q)?'圆线':/双链|链条|跨链|链桥/.test(q)?'链条':suggestion?.strand??'链条'
 const drop=omitFringe.test(q)?'无':/不要珍珠|不要宝石|无宝石|素线流苏/.test(q)?'素线':/珍珠/.test(q)?'珍珠':q.includes('流苏')?'素线':suggestion?.drop??'无'
 const brief=q.replace(/\s/g,'')
 const requested=brief.match(/(\d+|[一二两三四五六七八九十]+)条(?:\d+节)?(?:逐节摆动的?)?垂链/)?.[1]
 if(/(?:不要|别加|去掉|取消|不加)(?:\d+|[一二两三四五六七八九十]+)条(?:\d+节)?(?:逐节摆动的?)?垂链/.test(brief))throw Error('请直接指定保留几条垂链。')
 const quantity=requested?dropCount(requested):q.includes('双垂链')?2:1
 if(quantity<1||quantity>3)throw Error('每座连接桥的起稿垂链数量请选一到三条。')
 const flexible=(!!requested||/双垂链|逐节摆动|节间弯角/.test(q))&&!/(?:关闭|禁用|不要|别|停止)逐节摆动/.test(q)
 const balance=label!=='耳坠'?'对称':flexible&&q.includes('右侧')?'右长':flexible&&q.includes('左侧')?'左长':/右侧珍珠|右侧流苏|仅右|只在右/.test(q)&&!/左长|左侧长/.test(q)?'右长':/左长|左侧长|左侧珍珠|左侧流苏|仅左|只在左/.test(q)?'左长':/右长|右侧长|不对称|非对称|左右不同/.test(q)?'右长':q.includes('对称')?'对称':suggestion?.balance??'对称'
 const color=q.match(/#[a-f\d]{6}\b/i)?.[0]??metals[finish]
 const count=Number(q.match(/(\d+)\s*节(?!(?:逐节摆动)?垂链)/)?.[1]??12)
 if(count<2||count>64)throw Error('每条链请用 2 至 64 节')
 const triads:number[]=[]
 let rows:Rail[]=[]
 const root=newRail('素环')
 const width=label==='项链'?33:label==='胸针'?22:15
 const height=label==='项链'?28:label==='胸针'?20:14
 root.nodes=Array.from({length:frame==='菱形'?4:20},(_,i):Point=>{
  const a=i*2*Math.PI/(frame==='菱形'?4:20)
  const k=frame==='花瓣'?1-.21*Math.cos(a*5):1
  return [width*k*Math.sin(a)*(frame==='水滴'?1-.45*Math.cos(a):1),-height*k*Math.cos(a),1.3*Math.sin(a*2)]
 })
 if(frame==='菱形')root.smoothness=root.nodes.map(()=>0)
 root.radius=1.35
 rows.push(root)
 const asymmetric=balance!=='对称'
 for(const side of (asymmetric?['左侧','右侧']:['双侧']) as Rail['side'][]){
  const long=side==='双侧'||(balance==='左长')===(side==='左侧')
  const len=(label==='项链'?22:label==='胸针'?26:43)*(long?1:.65)
  const first=rows.length
  for(const sign of [-1,1]){
   const chain=newRail('垂链',rows,0)
   chain.mode=mode;chain.side=side;chain.count=count
   chain.at=sign>0?.32:.68;chain.scale=1;chain.radius=mode==='圆线'?.95:2.3
   chain.nodes=Array.from({length:13},(_,i):Point=>{
    const t=i/12,theta=t*4*Math.PI
    const bend=shape==='螺旋'?4*Math.sin(theta):shape==='波浪'?4.5*Math.sin(theta*.75):5*Math.sin(t*Math.PI)
    return [sign*(bend-width*t*.53),t*len,shape==='螺旋'?4*(1-Math.cos(theta)):3*Math.sin(t*Math.PI)]
   })
   rows.push(chain)
  }
  const link=newRail(bridge==='扁带'?'扁带':'曲线',rows,first)
  link.at=1;link.endParent=first+1;link.endAt=1;link.side=side
  link.nodes=[[-9,0,0],[-6,6,1.5],[0,9,2],[6,6,1.5],[9,0,0]]
  link.scale=.9;link.radius=bridge==='扁带'?2.7:1.1
  if(bridge==='平编'||bridge==='绞线')link.braid={...braidDefaults,style:bridge,cycles:4}
  rows.push(link)
  if(flexible&&!(side==='左侧'&&q.includes('右侧')&&!q.includes('左侧'))&&!(side==='右侧'&&q.includes('左侧')&&!q.includes('右侧'))){
   if(quantity===3)triads.push(rows.length)
   const positions=quantity===3?[.25,.5,.75]:quantity===2?[.29,.71]:[drop==='无'?.5:.24]
   for(const at of positions){
    const free=newRail('垂链',rows,rows.indexOf(link))
    free.side=side;free.at=at;free.scale=(long?.42:.32)*(at>.5?.77:1)
    free.bendLimit=Number(q.match(/(?:节间弯角|逐节摆动)\s*(\d+)(?:度|°)/)?.[1]??16)
    free.swingLimit=Number(q.match(/摆动上限\s*(\d+)(?:度|°)/)?.[1]??32)
    free.count=Number(brief.match(/(\d+)节(?:逐节摆动的?)?垂链/)?.[1]??10)
    if(free.count<2||free.count>64)throw Error('垂链请用 2 至 64 节')
    rows.push(free)
   }
  }
  if(drop!=='无'&&(!/仅右|只在右|右侧珍珠|右侧流苏/.test(q)||side!=='左侧')&&(!/仅左|只在左|左侧珍珠|左侧流苏/.test(q)||side!=='右侧')){
   const strand=newRail('曲线',rows,rows.indexOf(link))
   if(/(?:摆动|活动挂接|可摇摆|会晃动)/.test(q)&&!/(?:不要?|别|禁止)(?:让.{0,8})?(?:摆动|活动挂接|摇摆|晃动)|固定连接/.test(q))
    strand.swingLimit=Number(q.match(/(?:摆动上限|摆动|活动挂接)([0-9]+)度/)?.[1]??32)
   strand.at=.5;strand.nodes=[[0,0,0],[1,9,0],[-1,18,1],[0,28,0]];strand.side=side
   strand.scale=long?.62:.42;strand.radius=.95
   rows.push(strand)
   if(drop==='珍珠'){
    const pearls=newRail('串珠',rows,rows.length-1)
    pearls.closed=false;pearls.at=0;pearls.endAt=1;pearls.side=side
    pearls.nodes=[[0,0,0],[1,9,0],[-1,18,1],[0,28,0]]
    pearls.scale=strand.scale;pearls.count=5;pearls.radius=2.8;pearls.color='#f2eee2'
    rows.push(pearls)
   }
  }
 }
 if(rows.length>12)throw Error('同时添加两侧垂链和珍珠会超过 12 条路径，请指定只在一侧添加')
 for(const i of triads)rows=spaceChains(rows,label,i,defaultSpan.from,defaultSpan.to)
 const fault=issue(rows)
 if(fault)throw Error(fault)
 const part:Part={...object('brooch',label,'front0',1+Math.max(0,...p.parts.map(t=>t.zIndex))),visible:false,color,rails:rows}
 const changes=[(suggestion?'本机 Qwen3 · compose_rails':'浏览器路径规则')+' · '+label+' · '+balance,
  frame+' · '+color+' · '+shape+mode+' · '+bridge+'搭桥 · '+(flexible?(drop==='无'?'活动垂链':drop+'与活动垂链'):drop+'垂饰'),
  rows.length+' 条可编辑路径。路径 2、3 为两侧垂线，路径 4 为连接桥。可继续改节点、挂点和材质。',
  ...(flexible?[rows.filter(r=>r.bendLimit).length+' 条末端垂链逐节摆动，检查同链和跨链线材接触。']:rows.some(r=>r.swingLimit)?['垂饰按单支点摆动，链节保持相对位置。']:[]),
  ...triads.map(i=>rows[i].side+'三条垂链 · 挂接 '+rows.slice(i,i+3).map(r=>Math.round(100*r.at)+'%').join('、')+'。可追加「把三个吊坠从20%到80%均匀排开」。'),
  '确认后单独保存首饰，不覆盖服装。']
 return {part,changes}
}
