import {briefText,levels} from './brief'
import {photoPieces} from './photoWeave'
import {presetFor} from './atelierFabrics'
import {stoneSvg,stoneNotes} from './StoneMap'
import {layoutRing,ringDescription,ringTable} from '../contracts/ringSeats'
import {bandDescription} from './RingBand'
import {describeForm} from '../contracts/groupForm'
import {catalogLayers,designs,layerColor,layerFinish} from './JewelryLibrary'
import {chainOf} from './LinkPath'
import {gradeFiles} from './grading'
import {apparelDxf} from '../../vendor/fashioncraft/apparelDxf'
import {cuttingDxf,cuttingPlan} from './cuttingPlan'
import {panelMaterials,paperDxf,paperReport} from './patternReport'
import {exportPattern} from './patternExchange'
import {specPdf} from './SpecPdf'
import {orderScope,gemCaption,crownCaption,mountRows,mountHeaders,mountUnits,emptyDesign,csvText} from './jewelOrder'
import {estimate,sheet} from './Costs'
import {zipSync,strToU8} from 'fflate'
import {useRef,useState} from 'react'
import {Canvas} from './Canvas'
import {Jewel,PinView} from './Jewel'
import {physicalCanvas,download} from './media'
import type {Project} from '../contracts'
import {cuts} from '../modules/garments'

export function allowed(p:Project,id:string){
 const seen=new Set<string>()
 let current:string|undefined=id
 while(current){
  if(seen.has(current))return false
  seen.add(current)
  const asset:Project['assets'][number]|undefined=p.assets.find(a=>a.id===current)
  if(asset?.usage!=='commercial')return false
  current=asset.parent
 }
 return true
}
// Render a sequence with one context, even when a collection has many pieces.
// The editable SVG views stay available if a context cannot be created.
function JewelryProofs({parts,urls}:{parts:Project['parts'],urls:Record<string,string>}){
 const [images,set]=useState<string[]>([])
 const current=parts[images.length]
 return <>
 {parts.map((part,i)=><div className="proofSurface" key={part.id} style={{width:190,margin:'auto'}}>
 <svg viewBox="-62 -62 124 124" height="190" width="190" style={{visibility:images[i]?'hidden':'visible'}} xmlns="http://www.w3.org/2000/svg">
 {part.photo&&part.sourceAsset&&<image href={urls[part.sourceAsset]} x="-50" y="-50" width="100" height="100"/>}
 <Jewel a={part}/></svg>
 {images[i]&&<img alt={part.label+' 材质图'} src={images[i]} style={{position:'absolute',inset:'10%',width:'80%'}}/>}
 </div>)}
 {current&&<div hidden data-render-queue><PinView pin={current} urls={urls} onPaint={(a,canvas)=>{
  if(a.id!==current.id)return
  const url=canvas.toDataURL('image/png')
  set(old=>old.length===images.length?[...old,url]:old)
 }}/></div>}
 </>
}
export function Delivery({p,urls,initial}:{p:Project,urls:Record<string,string>,initial?:string}){
 const jewelry=p.parts.filter(t=>t.kind==='brooch')
 const [target,select]=useState(initial??'')
 const [recipient,choose]=useState(initial?'首饰':'成衣'),[ok,check]=useState(false)
 const [busy,setBusy]=useState(false),[error,warn]=useState('')
 const ref=useRef<HTMLDivElement>(null)
 const jewels=recipient==='首饰'
 const {parts:chosen,pricing,single}=orderScope(p,jewels?target:'')
 const parts=jewels?chosen:p.parts.filter(t=>t.visible&&t.kind!=='brooch')
 const c=pricing.costs
 const mounts=jewels?mountRows(parts):[]
 const empty=parts.some(emptyDesign)
 const assets=parts.flatMap(t=>[...(t.assetId?[t.assetId]:[]),...(t.sourceAsset?[t.sourceAsset]:[])])
 if(!jewels&&p.textile)assets.push(p.textile.assetId,...(p.textile.rearId?[p.textile.rearId]:[]))
 if(!jewels&&p.textile?.maps)assets.push(p.textile.maps.normal,p.textile.maps.height,p.textile.maps.roughness,...p.textile.maps.specular?[p.textile.maps.specular]:[])
 const blocked=empty||assets.some(id=>!allowed(p,id))
 const missing=parts.filter(t=>t.kind!=='fabric'&&t.widthMm?.status!=='confirmed')
 const sizeStatus=[...(!jewels?[(p.template.sections?'排料图尺寸':'版型尺寸')+(p.template.referenceMm?'已有基准':'待确认')]:[]),...(parts.some(t=>t.kind!=='fabric')?['独立图层宽度待确认 '+missing.length+' 项']:[])].join('，')
 const label='设计沟通草稿 · '+recipient+(single?'单件':'')+' · R'+p.revision
 const cost=estimate(pricing)
 const price=(key:string)=>{
  const n=cost.items.find(t=>t.key===key)?.price
  return n?'¥'+n:'待报价'
 }
 const info=[label,p.name??'作品','屏幕 sRGB 参考色，坐标为当前视图比例。请核实实物尺寸和工艺。',single?'单件询价 · 未套用整套预算':'套数 '+(c?.count??1),'报价有效期 '+(c?.validUntil??'待确认'),
 ...(jewels?[single?'单件待报价':'每套首饰 '+price('pin'),...(mounts.length?[mountUnits]:[])]:[p.textile?.estimatedBack?'背面由布纹推测 · 未核验':p.template.assembly?'导入裁片 · 空间装配预演':p.template.backPanels?'正背独立衣片':p.template.traced?'原图自绘衣片 · 背面估算':cuts[+p.template.id.slice(3)],'面料 '+(c?.fabric??'待确认'),c?.breakdown?'成衣费用按明细拆算':'成衣单价 '+price('shirt'),...(parts.some(t=>t.kind==='print')?['印花 '+(c?.process??'待确认')+' '+price('printing')]:[]),(p.template.sections?'排料图尺寸 ':'版型尺寸 ')+(p.template.referenceMm?p.template.referenceMm.width.toFixed(2)+' × '+p.template.referenceMm.height.toFixed(2)+' mm':'待确认')])]
 const stages=levels(p,jewels,single?target:null)
 const scope=jewels?parts.find(a=>a.id===p.brief?.target)?.id:null
 const plan=p.brief&&p.brief.target===scope&&scope!==undefined?briefText(p,scope):[]
 info.push(...stages.map(row=>row.join(' · ')),...plan)
 const split=!jewels?c?.breakdown:undefined
 if(split)info.push('单件用量拆算替代成衣整价 · 净用量 '+(split.meters??'待确认')+' m · 损耗 '+(split.loss??'待确认')+'% · 每米 '+(split.rate??'待报价')+' 元。辅料与工费另列。')
 const paper=!jewels&&p.template.sections?paperReport(p.template):undefined
 if(paper)info.push('共 '+paper.parts.length+' 片，'+(paper.seamRows.length-1)+' 对缝段。原轮廓为净样。'+(p.template.referenceMm?'毫米基准与比例须复核。':'仅提供相对坐标，未生成 DXF。'))
 const rows=parts.filter(t=>!paper||t.kind!=='fabric').map(t=>[t.label??t.kind,single?'单件':t.kind==='fabric'?'正背':t.regionId.startsWith('front')?'正面':'背面',t.color,single?'独立预览':t.kind==='fabric'?'':t.anchorXY.map(v=>(100*v).toFixed(2)+'%').join(' / '),single?'—':t.rotationDeg+'°',t.kind==='fabric'?'随版型核对':t.widthMm?[t.widthMm.value+' mm',t.widthMm.status==='confirmed'?'已确认':'估算',t.widthMm.datum,t.widthMm.source].join(' '):'待确认',[...(t.band?[bandDescription(t.band)]:[]),...(t.ringSet?[ringDescription(t)]:[]),...(t.setting?[(t.prongs??4)+' 爪 · 爪径为石半径的 '+t.setting.diameter+'% · 爪根加粗 '+t.setting.taper+'% · 圆顶 '+t.setting.dome+'% · 吃石 '+t.setting.overlap+'% · 起始角 '+t.setting.rotation+'°']:[]),...(t.catalogModel?.recut?[crownCaption(t)]:[]),...(t.catalogModel?[designs[t.catalogModel.key]+' · Jewelry-3D-configurator · GPL-3.0',...catalogLayers(t.catalogModel.key).map((l,i)=>l.name+describeForm(t.catalogModel!.forms?.[i])+' '+layerColor(t,i)+' '+layerFinish(t,i)+'（外观模拟）')]:[]),...(t.photo?['照片估厚 · '+(t.photoFinish?.base??'原照'),...new Set(t.photoFinish?.marks.map(m=>'局部 '+m.material))]:[]),...(chainOf(t)?[chainOf(t)!.style+' · '+chainOf(t)!.count+' 节 · 线径倍率 '+chainOf(t)!.wire+(chainOf(t)!.charm!==null?' · 带挂坠':'')]:[]),...(t.jewel?['主石外形 '+t.jewel.shape+' '+t.jewel.accent]:[]),...(t.pieces??[]).map(b=>b.material+' '+b.color+' '+(gemCaption(b)||b.profile||'默认造型')+(b.combine?' · '+b.combine.action+' 至部件 '+(1+t.pieces!.findIndex(v=>v.id===b.combine?.target)):'')),...(t.seams??[]).map(b=>(b.side==='front'?'正面':'背面')+'下片 '+b.color)].join(' / ')])
 if(paper)rows.unshift(...paper.parts.map(a=>[a.name,'平铺',p.parts[0].color,'见排料图','—','随纸样核对','轮廓周长 '+a.perimeter]))
 const checks=[
  ...(jewels?['确认主石实测轮廓、材质与镶座余量','复核连接件、背扣方向及佩戴承重']:['确认面料批次、布纹、缩率与目标尺码','核对缝份、拼接对位点和实物色样']),
  sizeStatus+'，核实测量基准与来源',
  '核对报价与打样日期，缺项不得计作零元'
 ]
 if(!jewels&&p.assets.find(t=>t.id===p.textile?.assetId)?.photoLayers?.some(l=>l.estimatedFill))info.push('照片含估算底布，请核对实物纹理')
 const lines=cost.items.filter(i=>jewels?i.key==='pin':i.key!=='pin'&&i.key!=='setup').map(i=>single?{...i,label:'单件首饰'}:i)
 const known=lines.filter(i=>i.price!==null)
 info.push('报价来源 '+(c?.quoteSource||'待确认')+(cost.expired?' · 默认有效期已过，分项另核':''),
  '本方已知小计 '+(known.length?'¥'+(known.reduce((a,i)=>a+Math.round(i.price!*100)*i.qty,0)/100).toFixed(2):'暂无有效报价')+'，待报价 '+(lines.length-known.length)+' 项',
  single?'打样费待另询':'一次性打样费 '+price('setup')+'，全稿只计一次，未分摊到本方')
 if(!jewels)panelMaterials(p.template).forEach(({fabric:a,key,name})=>{
  info.push(name+' · '+a.kind+' · 经向 '+a.angle+'° · '+(a.color??'原色')+' · 单件加价 '+price(key))
 })
 if(!jewels&&p.drapes?.some(l=>l.visible))info.push('立体叠搭为外观意图，辅料用量、缝合位置和工费待打样核定。')
 if(!jewels&&p.textile?.maps)info.push('织物贴图 · '+(p.textile.maps.lighting==='external'?'外部贴图':p.textile.maps.lighting==='four'?'四向照明解算':'单图估算')+' · 相对凹凸，粗糙度未标定')
 if(!jewels&&p.template.referenceMm)info.push('尺寸来源 '+p.template.referenceMm.source)
 async function save(pdf:boolean){
  if(blocked||!ok||!parts.length)return
  setBusy(true);warn('')
  try{
  const entries:Record<string,Uint8Array>={}
  const csv=(data:string[][])=>strToU8('\uFEFF'+data.map(row=>row.map(v=>'"'+v.replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'))
  entries['交付分级与缺项.csv']=csv([['交付层级','本次提供','边界与待补项'],...stages])
  if(!jewels&&p.drapes?.length)entries['立体叠搭意图.csv']=csv([['叠放顺序','视面','种类','织纹','显示','主色','辅色','宽或长（画板比）','起伏（画板比）','方向角','密度','变化','种子','路径（视面左上原点，x y 倍率）'],
   ...p.drapes.map((l,i)=>[String(i+1),l.side==='back'?'背面':'正面',l.kind,l.fabric??'素面',l.visible?'是':'否',l.color,l.accent,...[l.size,l.lift,l.angle,l.density,l.variation,l.seed].map(String),l.nodes.map(q=>q.join(' ')).join(' / ')])])
  if(plan.length)entries['设计方案.txt']=strToU8(plan.join('\r\n'))
  if(split)entries['单件成本依据.csv']=csv([['净用量 m','单价 元每米','损耗 %','辅料 元','工费 元'],[split.meters,split.rate,split.loss,split.trim,split.labor].map(v=>String(v??'待确认'))])
  if(jewels){
   const profiles:string[][]=[],wires:string[][]=[],rails:string[][]=[]
   parts.forEach((a,i)=>{
    const {band:b,earPath:d}=a
    if(b?.contour)b.contour.forEach((v,j)=>profiles.push([String(i+1),String(j+1),String(j*30),String(b.diameter),(v.wall*b.thickness/100).toFixed(3),(v.breadth*b.width/100).toFixed(3),String(v.shift)]))
    a.rails?.forEach((r,k)=>r.nodes.forEach(([x,y,z],j)=>rails.push([String(i+1),a.label??'',String(k+1),r.mode,r.finish,r.color??a.color,r.side,r.parent<0?'独立':String(r.parent+1),String(r.at),String(r.endAt??''),String(r.widths?.[j]??1),r.nurbs?'':String(r.smoothness?.[j]??1),String(r.nurbs?.[j]??''),String(r.scale),String(r.angle),String(r.tilt??0),String(r.pitch??0),String(r.turns??0),r.profile?.join(' ')??'',r.endProfile?.join(' ')??'',r.motif?.join(' ')??'',r.repeatColors?.join(' ')??'',String(r.radius),r.closed?'闭合':'开放',String(r.count),String(r.aspect),String(j+1),String(x),String(y),String(z),...((r.mode==='圆线'||r.mode==='扁带')&&r.braid?[r.braid.style,String(r.braid.strands),String(r.braid.cycles),String(r.braid.spacing),String(r.braid.phase),r.braid.reverse?'反向':'正向']:['','','','','','']),String(r.joinRadius??''),r.endAt===undefined?'':String((r.endParent??r.parent)+1),r.endAt!==undefined?'双端':r.pinEnd?'终点':'起点',r.reverseFrame?'反向':'正向',String(r.swingLimit??''),String(r.bendLimit??'')])))
    if(d)d.nodes.forEach(([x,y,z],j)=>wires.push([String(i+1),String(j+1),String(x),String(y),String(z),String(d.wire),String(d.stone),d.closed?'闭合':'开放',d.mirror?'镜像':'同向']))
   })
   const sections:string[][]=[],loft:string[][]=[]
   parts.forEach((a,i)=>a.rails?.forEach((r,k)=>{
    if(r.mode==='圆线'||r.mode==='扁带')r.loft?.forEach((s,n)=>loft.push([String(i+1),String(k+1),String(n+1),String(s.at),String(s.gain),String(s.aspect),String(s.turn),r.section?'沿用多边形':s.rays.join(' ')]))
    if(!r.section||r.mode==='串珠'||r.mode==='链条')return
    for(const side of ['outer','hole'] as const)r.section[side]?.forEach(([x,y],j)=>sections.push([String(i+1),a.label??'',String(k+1),side==='outer'?'外轮廓':'内孔',String(j+1),String(x),String(y)]))
   }))
   if(loft.length)entries['路径放样.csv']=strToU8(csvText([[label],['首饰序号','路径','截面号','弧长位置 %','大小倍率','纵向倍率','局部角度','径向倍率'],...loft]))
   if(sections.length)entries['自绘截面.csv']=strToU8(csvText([[label],['相对线半径，横向向右，纵向向上。扁带纵向乘 0.22。未核验壁厚。'],['首饰序号','类别','路径','轮廓','节点','横向','纵向'],...sections]))
   if(rails.length)entries['自由结构路径.csv']=strToU8(csvText([[label],['局部画板坐标，向右、向下、朝前为正。按弧长挂接，尺寸为相对值，非毫米。'],['首饰序号','类别','路径','造型','材质','色号','侧别','上级路径','挂接比例','终点挂接比例','节点宽度倍率','节点圆滑度 0–1','NURBS 控制点权重','比例','旋转角度','左右翻转','前后倾斜','扭转圈数','起截面','末或半程截面','链节轮廓','循环色','半径或链线粗细','状态','链节或珠数','链节宽长比','节点','横向','垂直','前后','编织方式','股数','编织周期','股间距倍率','编织面角度','方向','链节连接杆半径（相对值）','末端挂接路径','定位端','截面方向','支点摆幅 °','节间弯角 °'],...rails]))
   if(profiles.length)entries['戒身节点.csv']=strToU8(csvText([[label],['从顶部顺时针，尺寸为造型设计值，未作壁厚和镶嵌校核。'],['首饰序号','节点','角度 °','内径 mm','壁厚 mm','带宽 mm','轴向偏移 mm'],...profiles]))
   if(wires.length)entries['耳线节点.csv']=strToU8(csvText([[label],['右耳针为原点，向右、向下、朝前为正。画板相对值，非毫米。'],['首饰序号','节点','横向','垂直','前后','线半径','坠石半径','形态','方向'],...wires]))
  }
  const seats=jewels?ringTable(parts):[]
  if(jewels)parts.forEach((part,i)=>{
   if(!part.ringSet||!part.band)return
   const layout=layoutRing(part)
   entries['戒臂编号图-'+(i+1)+'.svg']=strToU8(stoneSvg(layout.seats))
   entries['镶位核对-'+(i+1)+'.txt']=strToU8(stoneNotes(layout.seats)+'。M 为主石，配石编号依次为排号、左右和列号。按石腰中心和预留半径估计，展开图仅作位置索引，未做实体碰撞、公差或铸造确认。')
  })
  if(seats.length)entries['戒圈镶位.csv']=strToU8(csvText([[label],['沿戒圈，角度从顶部向右为正。仅供设计沟通。'],['首饰序号','镶位','切型','色样','基准宽 mm','爪数','角度 °','石腰中心半径 mm','轴向偏移 mm','戒臂通孔直径 mm'],...seats]))
  if(mounts.length)entries['镶石明细.csv']=strToU8(csvText([[label],[mountUnits],mountHeaders,...mounts]))
  const photo=photoPieces(p)
  if(!jewels&&photo?.some(l=>l.weave))entries['照片分片外观.csv']=csv([[label],['片号','名称','模拟面料','色样','说明'],...photo.map((l,i)=>[String(i+1),l.name??'',presetFor(l.weave)?.label??'跟随整件',l.gradient?l.gradient.from+' → '+l.gradient.to:l.tint??'原色','视觉预设，实物材质与报价待确认'])])
  if(!jewels&&panelMaterials(p.template).length)entries['分片面料.csv']=csv([[label],['片号','面料','经向角度','屏幕参考色','单件加价','说明'],...panelMaterials(p.template).map(({fabric:a,key,name})=>[name,a.kind,String(a.angle),a.color??'原色',price(key),'核对成衣报价是否已包含'])])
  if(paper){
   const t=p.template
   if(t.grading){
    try{for(const [name,data] of Object.entries(gradeFiles(t)))entries['分码/'+name]=data}
    catch(e){entries['分码待修正.txt']=strToU8((e as Error).message)}
   }
   if(t.marker){
    try{
     const plan=cuttingPlan(t)
     if(t.marker.edges?.length)entries['独立缝份.csv']=csv([['裁片面','片号','起点边号','缝份 mm'],...t.marker.edges.map(e=>[e.rear?'背':t.backPanels?'前':'正背共用',String(e.panel+1),String(e.node+1),String(e.mm)])])
     entries['分块交换-AAMA子集-mm.dxf']=strToU8(apparelDxf(plan,t.grading?'M':'BASE'))
     entries['分块交换说明.txt']=strToU8('试验性 DXF R12 · 公制毫米。按 FashionCraft 的 DXF-AAMA 写出逻辑适配。每片一个块，1 裁线，14 净样，2 折线顶点，7 经向。F 前 B 背 P 裁片，布组按分组排料表对应。无独立经向时按画板竖直方向。无放码表、剪口和钻孔。曲线已离散。请在目标 CAD 核对毫米尺度、件数、曲线、方向、拼缝和放量后再打样。')
     entries['分层排料-沟通稿-mm.dxf']=strToU8(cuttingDxf(plan))
     entries['分组排料.csv']=csv([[label],['布幅 '+t.marker.roll+' mm · 默认缝份 '+t.marker.allowance+' mm'+(t.marker.edges?.length?'（另见独立缝份.csv）':'')+' · 间距 '+t.marker.gap+' mm'],
      ['布组各自以左上为原点。DXF 按组横排，纵轴向上。净样 NET，外轮廓 CUT。矩形排料估算一套，需另核缩水、对花、尖角和省道。'],...plan.rows])
    }catch(e){entries['排料待修正.txt']=strToU8((e as Error).message+'。请在自由剪裁中重新核对排料。')}
   }
   entries['裁片坐标.csv']=csv([[label],['画板左下角为原点，顶点和边号从 1 开始，末点连回首点'],...paper.points])
   if(paper.alignment.length>1)entries['差量缝对位.csv']=csv([[label],['缝段按缝边配对表的数据行从 1 编号，坐标按各面画板原点。点位用于对齐，不含剪口与缝份。'],...paper.alignment])
   entries['缝边配对.csv']=csv([[label],['折线长度，须复核吃势和对位'],...paper.seamRows])
   if(t.referenceMm){
    entries['设计沟通草稿-未加缝份-mm.dxf']=strToU8(paperDxf(t))
    if(!t.wrapEdges?.length&&t.referenceMm.width===t.referenceMm.height)entries['设计沟通草稿_specification.json']=strToU8(JSON.stringify(exportPattern(t),null,2))
   }
  }
  entries['规格表.csv']=csv([...info.map(t=>[t]),['图层','视图','参考色','位置','角度','宽度','材料'],...rows])
  entries['分项报价.csv']=csv([[label],['项目','数量','单价 CNY','金额 CNY','报价来源','有效期','归属','供应商','报价日','起订套数','状态'],
   ...[...lines,...cost.items.filter(i=>!single&&i.key==='setup')].map(i=>[
    i.label,String(i.qty),i.price===null?'待报价':String(i.price),i.price===null?'待报价':(Math.round(i.price*100)*i.qty/100).toFixed(2),
    i.source||'待确认',i.until||'待确认',i.label==='一次性打样费'?'全稿单列，勿重复计入':recipient,i.supplier||'待确认',i.date||'待确认',String(i.minimum),i.reason||(i.price===null?'待报价':'参考价')
   ])])
  if(!pdf&&!jewels&&p.textile?.maps){
   const {assetId,maps}=p.textile
   for(const [name,id] of Object.entries({baseColor:assetId,normal:maps.normal,height:maps.height,roughness:maps.roughness,specular:maps.specular})){
    if(!id)continue
    entries['织物贴图/'+name+'.png']=new Uint8Array(await (await fetch(urls[id])).arrayBuffer())
   }
  }
  let physical=0
  const names=Array.from(ref.current!.querySelectorAll('svg')).filter(svg=>!svg.closest('[data-render-queue]')).map((svg,i)=>{
   const rendered=jewels?svg.parentElement!.querySelector('img')?.src:physicalCanvas(svg)?.toDataURL('image/png')
   const copy=svg.cloneNode(true) as SVGSVGElement
   copy.querySelectorAll('[data-layer]').forEach(el=>el.remove())
   copy.classList.remove('litEdit');copy.removeAttribute('style');copy.setAttribute('width','1200');copy.setAttribute('height','1200')
   const marker=copy.childNodes.length
   if(paper)for(const [n,ring] of (i&&p.template.backPanels?p.template.backPanels.sections:p.template.sections!).entries()){
    const svgNS='http://www.w3.org/2000/svg'
    const outline=document.createElementNS(svgNS,'polygon')
    const pts=ring.map(([x,y])=>[600*(i?1-x:x),600*y])
    outline.setAttribute('points',pts.map(q=>q.join(',')).join(' '))
    outline.setAttribute('fill','none');outline.setAttribute('stroke','#514c44')
    outline.setAttribute('stroke-width','1.3');copy.append(outline)
    const label=document.createElementNS(svgNS,'text')
    for(const [axis,key] of ['x','y'].entries()){
     const values=pts.map(v=>v[axis])
     label.setAttribute(key,String((Math.min(...values)+Math.max(...values))/2))
    }
    label.setAttribute('font-size','21');label.setAttribute('text-anchor','middle')
    label.setAttribute('stroke','white');label.setAttribute('stroke-width','3')
    label.setAttribute('paint-order','stroke');label.textContent=(p.template.backPanels?(i?'背':'前'):'')+String(n+1)
    copy.append(label)
   }
   const name=(jewels?'首饰'+(i+1):p.template.assembly?(i?'排料图反面':'排料图正面'):i?'背面':'正面')+'.svg'
   entries[name]=strToU8(new XMLSerializer().serializeToString(copy))
   if(!rendered)return name
   physical++
   for(let k=0;k<marker;k++)copy.firstChild!.remove()
   const img=document.createElementNS('http://www.w3.org/2000/svg','image')
   const size=jewels?'100':'600',origin=jewels?'-50':'0'
   img.setAttribute('href',rendered);img.setAttribute('x',origin);img.setAttribute('y',origin)
   img.setAttribute('width',size);img.setAttribute('height',size)
   copy.prepend(img)
   const renderedName='材质预演-'+name
   entries[renderedName]=strToU8(new XMLSerializer().serializeToString(copy))
   return renderedName
  })
  const details=[...info,'物理材质预演 '+physical+' / '+names.length+' 张。'+(physical<names.length?'其余为结构示意。':'')+(jewels?'源图中的刀具轮廓不代表镂空结果。':'')+'请以实物样板核对。']
  if(pdf){
   const blob=await specPdf(details,rows,names.map(n=>[n,new TextDecoder().decode(entries[n])]),checks)
   download(blob,label+'.pdf')
   return
  }
  entries['打样核对.txt']=strToU8([label,...checks].join('\r\n'))
  entries['打样沟通.html']=strToU8('<!doctype html><meta charset="utf-8"><title>'+label+'</title><style>body{font:16px/1.8 sans-serif;margin:5%}img{width:47%}</style><h1>'+label+'</h1>'+details.slice(1).map(t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;')).join('<br>')+'<hr>'+names.map(n=>'<img src="'+n+'">').join(''))
  download(new Blob([new Uint8Array(zipSync(entries,{level:1}))]),label+'.zip')
  }catch{warn('无法生成文件，请检查素材是否可读并重试。')}finally{setBusy(false)}
 }
 return <div className="delivery">
 {['成衣','首饰'].map(t=><button disabled={busy} className={recipient===t?'sel':''} key={t} onClick={()=>{choose(t);check(false);warn('')}}>{t}制作方</button>)}
 {jewels&&<label>首饰交付范围<select aria-label="首饰交付范围" value={target} disabled={busy} onChange={e=>{select(e.target.value);check(false);warn('')}}>
 <option value="">已搭配到成衣的首饰 · {jewelry.filter(a=>a.visible).length} 件</option>
 {jewelry.slice().reverse().map((a,i)=><option key={a.id} value={a.id}>{jewelry.length-i} · {a.catalogModel?designs[a.catalogModel.key]:a.label} · {a.visible?'已搭配':'独立'} · {a.color}</option>)}
 </select></label>}
 <h3>{label}</h3><div className="levels">{stages.map(([name,state,limit])=><div key={name}><b>{name}</b>{state}<small>{limit}</small></div>)}</div>
 {plan.length>0&&<button onClick={()=>download(new Blob([plan.join('\n')],{type:'text/plain;charset=utf-8'}),'设计方案.txt')}>下载设计方案 TXT</button>}
 <details><summary>查看规格、方案与报价说明</summary><p>{info.slice(3).join('　')}</p></details>
 <div ref={ref} style={{display:'grid',gridTemplateColumns:'1fr 1fr',pointerEvents:'none'}}>
 {jewels?<JewelryProofs key={p.id+'-'+p.revision+'-'+target} parts={parts} urls={urls}/>:['front','back'].map(side=><div className="proofSurface" key={side} style={{width:230,margin:'auto'}}><Canvas lit p={{...p,parts}} side={side} urls={urls} selected="" select={()=>{}} move={()=>{}} zoom={100} clean/></div>)}</div>
 <small>材质图完成后随包导出。提前导出或三维不可用时，仍可交付结构示意图。</small>
 <p>{!parts.length?jewels&&jewelry.length?'请选择要交付的独立首饰':'没有可交付的图层':empty?'请先为首饰添加材料或宝石':blocked?'存在授权不明、仅个人使用的图片或来源。请在素材栏核实。':sizeStatus+'。只供打样讨论。'}</p>
 <label><input type="checkbox" checked={ok} onChange={e=>check(e.target.checked)}/> 已核对接收方与使用许可。SVG 可能内嵌可见图片，不含对话和相机画面。</label>
 {jewels&&<button disabled={busy||!parts.length||blocked||!ok} onClick={()=>sheet(p,true,target)}>导出本次首饰询价 CSV</button>}
 <button className="primary" disabled={busy||!parts.length||blocked||!ok} onClick={()=>save(false)}>导出分工制作包 ZIP</button><button disabled={busy||!parts.length||blocked||!ok} onClick={()=>save(true)}>下载打样说明 PDF</button>
 <p role="status">{error||(busy?'正在排版…':'PDF 为 A4 图像版。可编辑规格表和独立视图请使用 ZIP。')}</p></div>
}
