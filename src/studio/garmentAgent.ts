import {z} from 'zod'
import {fringeStyles,garmentChoices as design,type couturePlan,drapeWeaves,type Drape,type Project} from '../contracts'
import {body,drapeOps,newLayer,type Knot} from './drapeDraft'
import type {XY} from './drafting'
import {selectFringe} from './fringeSelection'
import {inference} from '../guest'

const tool=z.strictObject({name:z.literal('build_garment'),arguments:design})
type Choices=z.infer<typeof design>
export type GarmentPlan=z.infer<typeof couturePlan>
export const examplesForGarment=[
 '设计一件雾灰色不对称裹身长大衣，象牙白大绒领，腰间斜向收褶，袖口和左侧裙摆垂下长短错落的鼠尾草绿流苏',
 '做一件深蓝缎面单肩礼裙，右肩像潮水翻开的荷叶边，收腰大摆，不要流苏',
 '设计一件雾灰色不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和下摆垂下鼠尾草绿长卷穗',
 '设计一件酒红色羊毛披风，金色内襟，下摆斜切，领口留白',
 '设计一件雾灰色不对称裹身长大衣，象牙白绒领，左肩和右袖口垂下鼠尾草绿长卷穗，下摆不要流苏'
]
export function garmentRequest(q:string){
 return !/怎么|如何|为什么|能否|是否|可以吗|[?？]|建议|教程|不要设计|不想做|别做|只聊/.test(q)&&
  /做|设计|创作|来一|生成|构建|制作|画一|出一|帮我搭|我想要/.test(q)&&/衣服|时装|大衣|外套|风衣|长衣|袍|裙|披风|斗篷|礼服|服装|成衣|裹身|单肩/.test(q)
}
export function readGarmentCall(text:string){
 const raw=text.trim().replace(/^<tool_call>\s*/, '').replace(/\s*<\/tool_call>$/, '')
 return tool.parse(JSON.parse(raw)).arguments
}
export async function askGarment(question:string,signal:AbortSignal){
 const response=await inference('advice',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'advice','X-Weaveme-Consent':'user_consent_upload=true'},
  signal,body:JSON.stringify({question,tool:'garment',history:'',reference:'',project:'',user_consent_upload:true})})
 if(!response.ok)throw Error('模型暂不可用')
 return readGarmentCall((await response.json()).text)
}
const colors:Record<string,string>={
 '雾灰':'#91968f','银灰':'#a1a6ac','炭灰':'#494c50','深灰':'#51575a','灰绿':'#79867a','象牙白':'#efe5d0','米白':'#e9dfc9','香槟金':'#d8bb84',
 '鼠尾草绿':'#819c8b','苔绿':'#627960','墨绿':'#154742','绿色':'#529570','酒红':'#721e37','玫红':'#b72569','红色':'#aa2937','黑色':'#25242b','纯黑':'#18191c',
 '白色':'#f2eee7','金色':'#d2a76a','银色':'#c1c5cf','深蓝':'#162d50','藏蓝':'#1d2947','蓝色':'#31598c','冰蓝':'#a5c6d6','靛蓝':'#2c3966','紫色':'#6e4b82','粉色':'#dd9ca6','橘色':'#d36e39'
}
export function named(q:string){
 return [...q.matchAll(new RegExp('#[a-fA-F0-9]{6}|'+Object.keys(colors).join('|'),'g'))].map(m=>({color:colors[m[0]]??m[0],start:m.index!,end:m.index!+m[0].length}))
}
function seedOf(q:string){return Array.from(q).reduce((n,c)=>(n*31+c.charCodeAt(0))%65536,71)}
// Model proposes style choices. Explicit instructions beat defaults and the
// model. The proposed object is never treated as executable code or a batch.
export function planGarment(q:string,model?:Choices,base?:GarmentPlan):GarmentPlan{
 const fringeStyle=fringeStyles.find(s=>q.includes(s))
 if(fringeStyle)q=q.replaceAll(fringeStyle,'流苏')
 const soft=/风|海|潮|水|月|蓝|星|银河|夜/.test(q)
 const choices:Choices=model??{
  shape:soft?'单肩礼裙':'裹身长衣',lapel:soft?'荷叶边':'翻领',fabric:soft?'缎面':'羊毛呢',
  trim:soft?'褶裥':'流苏',direction:'偏左',volume:'自然',length:'长',
  base:soft?'#23334e':'#737d70',lining:soft?'#61799b':'#506258',accent:soft?'#d0c398':'#e3d8c6'
 }
 const v:GarmentPlan=base?{...base,sites:[...base.sites]}:{...choices,seed:seedOf(q),drop:.104,slope:.063,sites:[],sash:true}
 if(fringeStyle)v.fringeStyle=fringeStyle
 const shawl=q.match(/(左|右|两|双)?(?:侧|边|肩)?(长|短)?(?:披肩|披巾)/)
 if(shawl){
  if(/(?:去掉|拆下|不要|取消|移除|无)(?:双侧|两侧)?(?:披肩|披巾)/.test(q)){delete v.shawlSide;delete v.shawlDrop}
  else{
   v.shawlSide=shawl[1]==='左'||shawl[1]==='右'?shawl[1]:'双'
   if(shawl[2])v.shawlDrop=shawl[2]==='长'?.228:.108
  }
  // A shoulder wrap does not change the direction of the coat opening.
  q=q.replace(shawl[0],'')
 }
 if(/披风|斗篷/.test(q))v.shape='披风'
 else if(/短外套|短款外套|短夹克/.test(q))v.shape='短外套'
 else if(/单肩|斜肩|礼裙|礼服|连衣裙/.test(q))v.shape='单肩礼裙'
 else if(/裹身|大衣|长衣|风衣|外套|长袍/.test(q))v.shape='裹身长衣'
 if(/中长|及膝|中款/.test(q))v.length='中'
 else if(/长款|长裙|长衣|长袍|及踝|拖地|长大衣|落地/.test(q))v.length='长'
 else if(/短款|短外套|短裙|短夹克/.test(q))v.length='短'
 else if(!base&&v.shape==='短外套')v.length='短'
 if(/无领|净边|不要.{0,3}领|去掉.{0,3}领|领口留白/.test(q))v.lapel='净边'
 else if(/绒领|毛领|绒边|毛茸|毛绒/.test(q))v.lapel='绒领'
 else if(/荷叶|波浪领|花瓣/.test(q))v.lapel='荷叶边'
 else if(/翻领|驳领/.test(q))v.lapel='翻领'
 const fabric=drapeWeaves.find(s=>q.includes(s))
 if(fabric)v.fabric=fabric
 else if(/羊毛|呢料/.test(q))v.fabric='羊毛呢'
 else if(/丝绸|真丝|绸缎/.test(q))v.fabric='缎面'
 else if(/粗织|粗纺|花呢/.test(q))v.fabric='粗花呢'
 if(/大摆|宽大|蓬松|伞摆/.test(q))v.volume='大摆'
 else if(/收身|修身|紧身/.test(q))v.volume='收身'
 // Shoulder and cuff placement refers to the drawing, independently of
 // which way the garment wraps.
 const cut=q.split(/[，。；,;]/).filter(line=>!/流苏|穗子|穗边/.test(line)).join('，')
 if(/居中|左右对称/.test(q))v.direction='居中'
 else if(q.includes('偏右'))v.direction='偏右'
 else if(q.includes('偏左'))v.direction='偏左'
 else if(/右肩|右侧|右边/.test(cut))v.direction='偏右'
 else if(/左肩|左侧|左边/.test(cut))v.direction='偏左'
 if(/不对称|斜切|斜摆|高低摆/.test(q))v.slope=.144
 if(/齐平|平下摆|左右对称/.test(q))v.slope=0
 if(/不要腰带|不系腰带|去掉腰带|无腰带/.test(q))v.sash=false
 else if(/腰带|收褶|束腰|收腰/.test(q))v.sash=true
 selectFringe(v,q)
 if(!v.sites.length)v.sites=v.shape==='裹身长衣'?['袖','腰']:['摆']
 if(v.shape==='披风'||v.shape==='单肩礼裙'){
  v.sites=v.sites.filter(s=>s!=='袖')
  if(!v.sites.length)v.sites=['摆']
 }
 if(v.shape==='披风'||!v.sash){
  if(v.trim==='流苏'&&v.sites.every(s=>s==='腰'))v.trim='无'
  v.sites=v.sites.filter(s=>s!=='腰')
  if(!v.sites.length)v.sites=['摆']
 }
 if(/短流苏|流苏.{0,4}(缩短|短一|短些)|穗子短/.test(q))v.drop=.058
 else if(/长流苏|流苏.{0,4}(加长|长一|长些)|长短错落/.test(q))v.drop=.146
 const found=named(q)
 let main=false
 for(const [i,item] of found.entries()){
  const before=q.slice(Math.max(found[i-1]?.end??0,item.start-10),item.start).split(/[，、。；,]/).at(-1)??''
  const after=q.slice(item.end,found[i+1]?.start).split(/[，、。；,]/)[0].slice(0,6)
  if(/(?:不要|不用|避开)$/.test(before))continue
  // A neckline in a garment description does not make the preceding
  // garment color a trim color. Explicit edits to a collar still win.
  const clothing=/^色?\s*(?:深|低|小|宽|大)?(?:方|圆|一字|船形|心形|[Vv][形字型]?)\s*领[^，。、；,]{0,9}(?:裙|衫|衣|礼服|外套|连体裤)/.test(q.slice(item.end))
  const part=/(改为|改成|换成|用|为)$/.test(before)?before:clothing?'衣身':after
  if(/领|饰边|撞色/.test(part))v.accent=item.color
  else if(/流苏|内襟|里衬|腰带|穗/.test(part))v.lining=item.color
  else if(!main||/衣身|主色|整体/.test(part)){v.base=item.color;main=true}
  else if(i===1)v.lining=item.color
  else v.accent=item.color
 }
 return v
}

export function buildGarment(p:Project,v:GarmentPlan){
 return drapeOps(p,garmentDraft(v))
}

// The keys live only during editing. Old projects can reconstruct the same
// keys from their saved plan. Refits store the corresponding layer IDs.
export function garmentDraft(v:GarmentPlan){
 const roles=new Map<string,string>()
 const dress=v.shape==='单肩礼裙',cape=v.shape==='披风'
 const mirror=v.direction==='偏右',flip=(x:number)=>mirror?1-x:x
 const reach=v.length==='短'?.421:v.length==='中'?.48:.54
 const width=v.volume==='收身'?.185:v.volume==='大摆'?.342:.262
 const hem=v.length==='短'?.622:v.length==='中'?.793:.94
 const waist=v.length==='短'?.35:.393,h=hem-waist
 const bias=v.direction==='居中'?0:v.slope
 const end=hem-bias
 const neck:XY[]=dress?[[.318,.107],[.379,.069],[.436,.133],[.515,.182],[.64,.218],[.617,.285],[.602,waist]]:cape?[[.397,.091],[.506,.191],[.604,.09],[.722,.139]]:[[.398,.084],[.43,.146],[.501,.232],[.561,.151],[.601,.084],[.692,.122],[.742,.18],[.807,.34],[.869,reach-.032],[.753,reach+.006],[.684,.303],[.64,.263],[.626,waist]]
 const left:XY[]=dress?[[.38,waist],[.358,.278],[.31,.208]]:cape?[[.278,.139]]:[[.374,waist],[.352,.278],[.314,.331],[.238,reach+.003],[.127,reach-.034],[.19,.336],[.249,.175],[.306,.117]]
 const a=cape?.066:.5-(dress?width:Math.min(v.length==='短'?.216:v.length==='中'?.294:.342,width)),b=1-a
 const edge:XY[]=[[b,hem-.031],[b-.058,hem-.004],[.56,hem],[.442,hem-bias*.42],[a+.062,end],[a,end-.032]]
 const ring:XY[]=[...neck,...edge,...left]
 const template={...body(ring.map(([x,y])=>[flip(x),y])),couture:structuredClone(v)}
 const layers:Drape[]=[]
 function add(kind:Drape['kind'],points:[number,number,number?][],color:string,accent:string,options:Partial<Drape>={}){
  const nodes=points.map(([x,y,w]):Knot=>[flip(x),y,w??1])
  layers.push(newLayer(kind,'front',nodes,{fabric:kind==='叠片'||kind==='褶带'?v.fabric:undefined,
   color,accent,seed:(v.seed+layers.length*977)%65536,...options,angle:(options.angle??0)*(mirror?-1:1)}))
 }
 add('叠片',ring,v.base,v.base,{angle:-2,lift:.019,density:v.trim==='褶裥'?22:9,variation:v.trim==='褶裥'?.74:.34})
 const x1=cape?.26:.362,x2=cape?.74:.638
 add('叠片',[[x1,waist],[x2,waist-.035],[b,hem-.031],[.56,hem],[.466,waist+h*.80],[.394,waist+h*.24],[x1-.025,waist+.038]],v.base,v.lining,{lift:.021,angle:-18,density:11,variation:.58})
 add('叠片',[[x1,waist-.025],[x2,waist],[.48,waist+h*.35],[a+.022,end-.038],[x1-.024,waist+.04]],v.lining,v.base,{angle:20,variation:.48,lift:.013})
 const crossing:[number,number,number?][]=dress?[[.33,.084,.5],[.395,.164,1.3],[.521,.221],[.652,.209,.38]]:cape?[[.303,.14,.35],[.419,.11,1.06],[.5,.202,1.16],[.608,.102],[.696,.14,.4]]:[[.596,.076,.61],[.571,.176,1.2],[.49,.277],[.361,waist,.32]]
 if(v.lapel!=='净边'){
  const start=layers.length
  const fur=v.lapel==='绒领',ruff=v.lapel==='荷叶边'
  const detail={size:ruff?.112:fur?.084:.079,variation:ruff?.91:fur?.49:.15,lift:.025,density:ruff?17:fur?70:5}
  if(!dress&&!cape)add(fur?'绒边':'褶带',[[.404,.08,.56],[.44,.193],[.51,.297,.85],[.609,waist,.27]],v.accent,v.base,detail)
  add(fur?'绒边':'褶带',crossing,v.accent,v.lining,detail)
  add(fur?'绒边':'褶带',[[.396,.107,.3],[.5,.139],[.599,.106,.34]],v.accent,v.base,{...detail,size:.049,side:'back'})
  layers.slice(start).forEach((l,i)=>roles.set(l.id,'领饰'+i))
 }
 if(v.sash&&!cape){
  const start=layers.length
  for(let k=0;k<3;k++)add('褶带',[[.358,waist+.022,.51],[.444,waist-.016+k*.013,.84],[.535,waist-.012+k*.014],[.633,waist-.041+k*.023,.67]],k===1?v.lining:v.base,v.lining,{size:.031,lift:.01,density:4,variation:.21})
  add('褶带',[[.366,waist,.41],[.398,waist+h*.15],[.373,waist+h*.39,.8],[.39,waist+h*.66,.33]],v.lining,v.base,{size:.06,density:6,lift:.014,variation:.29})
  layers.slice(start).forEach((l,i)=>roles.set(l.id,'腰带'+i))
 }
 if(v.shawlSide){
  const fall=v.shawlDrop??.168
  for(const side of ['左','右'] as const){
   if(v.shawlSide!=='双'&&side!==v.shawlSide)continue
   // The hanging edge is sampled from the same contour as the capelet.
   // Coordinates refer to the drawing even when the wrap is reversed.
   const x=(n:number)=>flip(side==='左'?n:1-n)
   const dir=(side==='左'?1:-1)*(mirror?-1:1)
   const hem:Knot[]=[[x(.122),.146+fall,1.26],[x(.179),.138+fall*.92,.87],[x(.231),.144+fall*.98,1.19],
    [x(.294),.129+fall*.84,.72],[x(.357),.14+fall*.91,1.26],[x(.416),.146+fall*.75,.67],[x(.458),.17+fall*.54,.45]]
   add('叠片',[[x(.421),.086],[x(.366),.077],[x(.292),.097],[x(.232),.128],[x(.184),.158],
    [x(.149),.153+fall*.44],...hem,[x(.432),.17]],v.accent,v.lining,
    {angle:-25*dir,lift:.052,density:17,variation:.9})
   roles.set(layers.at(-1)!.id,'披肩'+side)
   if(v.trim==='流苏'){
    add('流苏',hem,v.lining,v.accent,{size:v.drop*.82,angle:-13*dir,lift:.049,density:65,variation:.89,
     fringeStyle:v.fringeStyle??'散穗',shawlEdge:true})
    roles.set(layers.at(-1)!.id,'披穗'+side)
   }
  }
 }
 if(v.trim==='流苏'){
  const tassel=(role:string,pts:[number,number,number?][],angle:number,scale=1)=>{
   add('流苏',pts,v.lining,v.accent,{...(v.fringeStyle?{fringeStyle:v.fringeStyle}:{}),size:v.drop*scale,angle,density:75,lift:.01,variation:.82})
   roles.set(layers.at(-1)!.id,role)
  }
  const left=mirror?'右':'左',right=mirror?'左':'右'
  if(v.sites.includes('袖')&&!dress&&!cape){
   if(v.cuffSide!==right)tassel('袖'+left,[[.128,reach-.042,1.1],[.191,reach-.012],[.24,reach-.006,.53]],-13)
   if(v.cuffSide!==left)tassel('袖'+right,[[.754,reach-.008,.58],[.798,reach-.012],[.867,reach-.042,1.12]],12)
  }
  if(v.sites.includes('肩')){
   const side=dress?undefined:v.shoulderSide
   if(side!==right)tassel('肩'+left,[[.289,.128,.6],[.327,.121],[.393,.114,.71]],-12)
   if(side&&side!==left)tassel('肩'+right,[[.711,.128,.6],[.673,.121],[.607,.114,.71]],12)
  }
  if(v.sites.includes('腰'))tassel('腰',[[.349,waist,1.28],[.452,waist-.01,.66],[.57,waist-.025,.34]],-19)
  if(v.sites.includes('摆'))tassel('摆',[[a+.028,end-.063,.74],[.39,waist+h*.535,1.06],[.463,waist+h*.343,.4]],-13,.76)
 }
 add('叠片',ring.map(([x,y])=>[1-x,y]),v.base,v.lining,{side:'back',angle:2,lift:.015,density:8,variation:.34})
 if(layers.length>20)throw Error('立裁组合超过 20 层。请减少一个穗位或改为单侧披肩。')
 // Back neck trim is the outermost surface on that face.
 layers.unshift(layers.pop()!)
 layers.forEach((layer,i)=>{if(!roles.has(layer.id))roles.set(layer.id,'衣片'+i)})
 return {template,color:v.base,layers,roles}
}

