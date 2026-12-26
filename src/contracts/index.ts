import {hingeBlock,flexBlock} from './hinge'
import {validateRings} from './rings'
import {paperSplice} from './panels'
import {drillPlan} from './drill'
import {layoutRing} from './ringSeats'
import {groupForm,groupCounts} from './groupForm'
import { z } from 'zod'
import {wireSection} from './wireSection'
export {sectionError,signedArea,type SectionPoint} from './wireSection'
import {gemCut} from './gemCut'
import {selvedgeSource} from './selvedge'

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
const unit = z.number().min(0).max(1)
const point = z.tuple([unit,unit])
const side = z.enum(['front','back'])
const hex = z.string().regex(/^#[a-f0-9]{6}$/i)
const region = z.strictObject({
  id, side, mesh:id, material:id, uvSet:z.int().nonnegative(),
  uvTransform:z.tuple([z.number(),z.number(),z.number(),z.number(),z.number(),z.number()]),
  outline:z.array(point).min(3)
})
const photoDepth=z.array(z.int().min(0).max(255)).length(4096).optional()
const xyz=z.tuple([z.number().min(-4).max(4),z.number().min(-4).max(4),z.number().min(-4).max(4)])
const strokes=z.array(z.strictObject({center:xyz,delta:xyz,radius:z.number().min(.01).max(1),fold:z.strictObject({normal:xyz,angle:z.number().min(-175).max(175)}).optional()})).max(100).optional()
const model=z.strictObject({assetId:id,strokes,locked:z.boolean()})
export const panelLimit=24
export const photoLimit=16
const atelierPreset=z.enum(['silk-charmeuse','cotton-poplin','belgian-linen','raw-indigo-denim','cotton-jersey','silk-organza','wool-crepe','scuba-neoprene'])
const photoPull=z.tuple([unit,unit,z.number().min(-.3).max(.3),z.number().min(-.3).max(.3),z.number().min(.04).max(.6)])
export const groupFinishes=['抛光金属','磨砂金属','拉丝金属','珍珠','宝石','翡翠','珐琅'] as const
const edgeIndex=z.tuple([z.int().min(0).max(panelLimit-1),z.int().min(0).max(95)])
const fabricType=z.enum(['待确认','纯棉平纹','棉涤混纺','亚麻混纺','运动网眼','缎面','羊毛呢','绗缝尼龙','牛仔斜纹'])
export const drapeWeaves=['粗花呢','缎面','羊毛呢','亚麻混纺','牛仔斜纹','运动网眼'] as const
export const garmentChoices=z.strictObject({
 shape:z.enum(['裹身长衣','单肩礼裙','披风','短外套']),
 lapel:z.enum(['绒领','翻领','荷叶边','净边']),fabric:z.enum(drapeWeaves),
 trim:z.enum(['流苏','褶裥','无']),direction:z.enum(['偏左','偏右','居中']),
 volume:z.enum(['收身','自然','大摆']),length:z.enum(['长','中','短']),
 base:hex,lining:hex,accent:hex
})
export const fringeStyles=['散穗','卷穗','绞穗','混纱穗'] as const
export const couturePlan=garmentChoices.extend({
  shawlSide:z.enum(['左','右','双']).optional(),shawlDrop:z.number().min(.08).max(.24).optional(),
  cuffSide:z.enum(['左','右','双']).optional(),shoulderSide:z.enum(['左','右','双']).optional(),
  fringeStyle:z.enum(fringeStyles).optional(),
  seed:z.int().min(0).max(65535),sash:z.boolean(),drop:z.number().min(.02).max(.2),slope:z.number().min(0).max(.144),
  sites:z.array(z.string().regex(/^[袖腰肩摆]$/)).min(1).max(4).refine(v=>new Set(v).size===v.length)
})
const basePattern = z.strictObject({
  couture:couturePlan.optional(),
  // Optional generated slot → stable layer ID. Null denotes an omitted layer.
  coutureLayers:z.array(id.nullable()).max(20).refine(a=>{
    const ids=a.filter(x=>x!==null)
    return new Set(ids).size===ids.length
  },'立裁图层编号重复').optional(),
  assembly:z.strictObject({
    selvedge:selvedgeSource.optional(),
    recipe:z.strictObject({
      base:z.string().regex(/^[AB][0-9]{2}$/),design:z.string().regex(/^[a-z]{1,40}$/),
      measurements:z.record(id,z.number().min(0).max(3500)),
      options:z.record(id,z.union([z.boolean(),z.number().finite(),z.string().max(128)]))
    }).optional(),
    mount:z.enum(['pants','skirt','shirt','pairedTop','pairedPants','pairedSkirt']).optional(),
    frames:z.array(z.strictObject({name:z.string().min(1).max(96),origin:z.tuple([z.number().min(-4).max(4),z.number().min(-4).max(4)]),offset:xyz,angles:z.tuple([z.number(),z.number(),z.number()])})).min(1).max(panelLimit),
    suggestedMm:z.number().min(10).max(50000).nullable()
  }).optional(),
  panelFabric:z.array(z.strictObject({
    kind:fabricType,color:hex.optional(),angle:z.number().min(-90).max(90),
    surcharge:z.number().positive().max(1000000).optional()
  }).nullable()).min(1).max(panelLimit).optional(),
  finishes:z.strictObject({
    zones:z.array(z.int().min(0).max(2).nullable()).min(1).max(panelLimit),
    trim:z.array(edgeIndex).max(384),hem:z.array(edgeIndex).max(384)
  }).optional(),
  panelRoles:z.array(z.enum(['body','sleeve'])).min(1).max(panelLimit).optional(),
  wrapEdges:z.array(edgeIndex).max(768).optional(),
  stitches:z.array(z.tuple([edgeIndex,edgeIndex])).max(384).optional(),
  bindings:z.array(z.tuple([edgeIndex,edgeIndex])).max(64).optional(),
  photoDepth,strokes,photoExtent:z.number().positive().max(1).optional(),photoFit:z.enum(["upper","lower","overall"]).optional(),
  sections:z.array(z.array(point).min(3).max(96)).min(1).max(panelLimit).optional(),traced:z.boolean().optional(),
  id, version:id, regions:z.array(region).min(1),
  grading:z.strictObject({
   width:z.number().min(0).max(150),height:z.number().min(0).max(150),
   points:z.array(z.strictObject({at:point,dx:z.number().min(-100).max(100),dy:z.number().min(-100).max(100)})).max(128)
  }).optional(),
  marker:z.strictObject({edges:z.array(z.strictObject({rear:z.boolean(),panel:z.int().min(0).max(23),node:z.int().min(0).max(95),a:point,b:point,mm:z.number().min(0).max(80)})).max(384).optional(),allowance:z.number().min(0).max(80),roll:z.number().min(50).max(10000),gap:z.number().min(0).max(100)}).optional(),
  referenceMm:z.strictObject({width:z.number().positive(),height:z.number().positive(),source:z.string().min(1)}).nullable(),
  landmarks:z.record(id,point)
})
const backPattern=basePattern.pick({finishes:true,sections:true,panelFabric:true,panelRoles:true,bindings:true,stitches:true,wrapEdges:true}).required({sections:true,panelRoles:true,wrapEdges:true}).extend({
 // Slots in each ordered wrap list survive panel and node renumbering.
 eased:z.array(z.tuple([z.int().min(0).max(767),z.int().min(0).max(767),z.boolean()])).max(768).optional()
})
const template=basePattern.extend({backPanels:backPattern.optional()})
type Pattern=z.infer<typeof template>
type PatternEdge=[number,number]
export function paperSide(t:Pattern,rear:boolean):Pattern{
 const b=t.backPanels
 if(!b||!rear)return t
 return {...t,finishes:b.finishes,sections:b.sections,wrapEdges:b.wrapEdges,panelRoles:b.panelRoles,bindings:b.bindings,
  stitches:b.stitches,panelFabric:b.panelFabric,backPanels:undefined}
}

// Independent panels are stored in wearer coordinates. Match the actual
// segment, even when an inlay moved it to a new piece or renumbered it.
export function backSeams(t:Pattern){
 const b=t.backPanels
 if(!b)return []
 const key=(s:Pattern['sections'],[i,j]:PatternEdge)=>{
  const ring=s?.[i]
  if(!ring?.[j])return ''
  return [ring[j],ring[(j+1)%ring.length]].map(v=>v.join(',')).sort().join('|')
 }
 const front=t.wrapEdges??[]
 const links:{front:PatternEdge,back:PatternEdge,reverse:boolean,eased?:boolean}[]=[]
 const usedFront=new Set<number>(),usedBack=new Set<number>()
 for(const [i,j,reverse] of b.eased??[]){
  const a=front[i],d=b.wrapEdges[j]
  if(!a||!d||usedFront.has(i)||usedBack.has(j)||!key(t.sections,a)||!key(b.sections,d))return null
  usedFront.add(i);usedBack.add(j)
  links.push({front:a,back:d,reverse,eased:true})
 }
 const rear=new Map(b.wrapEdges.flatMap((e,i)=>usedBack.has(i)?[]:[[key(b.sections,e),e] as const]))
 for(const [i,edge] of front.entries()){
  if(usedFront.has(i))continue
  const k=key(t.sections,edge),other=rear.get(k)
  if(!other||!k)return null
  rear.delete(k)
  links.push({front:edge,back:other,reverse:t.sections![edge[0]][edge[1]].join()!==b.sections[other[0]][other[1]].join()})
 }
 return !links.length||rear.size||links.length!==b.wrapEdges.length?null:links
}
const asset = z.strictObject({id,
  pulls:z.array(photoPull).max(96).optional(),
  photoLayers:z.array(z.strictObject({
    shaping:z.array(z.tuple([unit,unit,z.number().min(-.3).max(.3),z.number().min(-.3).max(.3),z.number().min(.005).max(.32)]).refine(([, ,dx,dy,r])=>Math.hypot(dx,dy)<=.48*r+1e-8)).max(24).optional(),
    weave:atelierPreset.optional(),
    name:z.string().max(32).optional(),
    estimatedFill:z.boolean().optional(),
    cuff:z.strictObject({joint:z.number().min(0).max(959),end:z.number().min(1).max(960),
      swing:z.number().min(-50).max(50),length:z.number().min(55).max(155)
    }).refine(c=>c.end>c.joint).optional(),
    dyes:z.array(z.strictObject({from:hex,to:hex,radius:z.number().int().min(5).max(160)})).max(8).optional(),
    gradient:z.strictObject({from:hex,to:hex,angle:z.number().min(-180).max(180)}).optional(),
    image:id,x:z.number(),y:z.number(),w:z.number().positive().max(2),h:z.number().positive().max(2),
    angle:z.number().min(-180).max(180).optional(),mirror:z.boolean().optional(),tint:hex.optional(),
    stitches:z.array(z.strictObject({color:hex,weight:z.number().min(1).max(10),
      points:z.array(z.tuple([z.number(),z.number()])).min(2).max(2048)})).max(12).optional()
  })).min(1).max(photoLimit).optional(),
  photoLine:z.array(z.tuple([z.number(),z.number()])).max(20000).optional(),
  sha256:z.string().regex(/^[0-9a-f]{64}$/),source:z.string(),usage:z.enum(['unknown','personal','commercial']),parent:id.optional()})
const coord=z.number().min(-50).max(50)
const splice=z.strictObject({side,curve:z.tuple([unit,unit,unit,unit]),color:hex})
const finish=z.enum(['原照','金属','宝石','珍珠','珐琅','银片','翡翠','拉丝金'])
const attributes = z.strictObject({
  setting:z.strictObject({
    diameter:z.number().min(12).max(44),taper:z.number().min(0).max(70),dome:z.number().min(10).max(150),
    overlap:z.number().min(10).max(85),rotation:z.number().min(-90).max(90)
  }).optional(),
  ringSet:z.strictObject({
    drill:z.strictObject({percent:z.int().min(12).max(70),main:z.boolean()}).optional(),
    rows:z.union([z.literal(1),z.literal(2),z.literal(3)]).optional(),
    stoneEdits:z.record(z.string().regex(/^[1-3][LR](?:[1-9]|10)$/),z.strictObject({
     omit:z.boolean().optional(),along:z.number().min(-5).max(5).optional(),across:z.number().min(-5).max(5).optional(),
     scale:z.number().min(40).max(160).optional()
    })).optional(),
    stoneColors:z.record(z.string().regex(/^[1-3][LR](?:[1-9]|10)$/),hex).optional(),
    custom:gemCut.optional(),
    diameter:z.number().min(1).max(9),pairs:z.number().int().min(0).max(10),
    side:z.number().min(.65).max(3.5),gap:z.number().min(0).max(2),
    fade:z.number().min(0).max(.5),accent:hex
  }).nullable().optional(),
  rails:z.array(z.strictObject({
    reverseFrame:z.literal(true).optional(),pinEnd:z.literal(true).optional(),
    bendLimit:z.number().min(2).max(35).optional(),
    swingLimit:z.number().min(5).max(60).optional(),
    joinRadius:z.number().min(.1).max(2).optional(),
    mode:z.enum(['圆线','扁带','链条','串珠']),
    nodes:z.array(z.tuple([z.number().min(-50).max(50),z.number().min(-50).max(50),z.number().min(-25).max(25)])).min(2).max(32),
    profile:z.array(z.number().min(.25).max(1.65)).length(16).optional(),
    loft:z.array(z.strictObject({
      at:z.int().min(1).max(99),gain:z.number().min(.2).max(2.5),aspect:z.number().min(.2).max(2),
      turn:z.number().min(-180).max(180),rays:z.array(z.number().min(.25).max(1.65)).length(16)
    })).min(1).max(8).optional(),
    endProfile:z.array(z.number().min(.25).max(1.65)).length(16).optional(),
    turns:z.number().int().min(-4).max(4).optional(),
    motif:z.array(z.number().min(.25).max(1.65)).length(16).optional(),
    section:wireSection.optional(),
    braid:z.strictObject({style:z.enum(['绞线','平编']),strands:z.number().int().min(2).max(6),
      cycles:z.number().int().min(1).max(18),spacing:z.number().min(.65).max(1.8),
      phase:z.number().min(-180).max(180),reverse:z.boolean()
    }).refine(v=>v.style!=='平编'||v.strands===3,'平编需要三股').optional(),
    repeatColors:z.array(hex).min(1).max(8).optional(),
    parent:z.number().int().min(-1).max(10),at:unit,endAt:unit.optional(),endParent:z.number().int().min(0).max(10).optional(),nurbs:z.array(z.number().min(.1).max(10)).min(2).max(32).optional(),smoothness:z.array(unit).max(32).optional(),widths:z.array(z.number().min(.25).max(2)).max(32).optional(),closed:z.boolean(),
    radius:z.number().min(.4).max(6),scale:z.number().min(.1).max(1.5),angle:z.number().min(-180).max(180),tilt:z.number().min(-180).max(180).optional(),pitch:z.number().min(-180).max(180).optional(),
    count:z.number().int().min(2).max(64),aspect:z.number().min(.3).max(1),
    side:z.enum(['双侧','左侧','右侧']),color:hex.optional(),
    finish:z.enum(['金属','拉丝金','珐琅','珍珠','面料','翡翠'])
  })).min(1).max(12).superRefine((rows,ctx)=>{
    rows.forEach((r,i)=>{
      const parent=rows[r.parent]
      if(r.bendLimit&&flexBlock(rows,i))ctx.addIssue({code:'custom',message:flexBlock(rows,i)})
      if(r.swingLimit&&hingeBlock(rows,i))ctx.addIssue({code:'custom',message:hingeBlock(rows,i)})
      if(r.loft?.some((s,j)=>r.loft!.some((other,i)=>i!==j&&s.at===other.at)||r.closed&&s.at===50))
       ctx.addIssue({code:'custom',message:'放样位置重复或占用闭环半程截面'})
      if(r.nurbs&&r.nurbs.length!==r.nodes.length)
       ctx.addIssue({code:'custom',message:'曲线权重与控制点数量不符'})
      if(r.smoothness&&r.smoothness.length!==r.nodes.length)
       ctx.addIssue({code:'custom',message:'节点圆滑度与路径不匹配'})
      if(r.widths&&r.widths.length!==r.nodes.length)
        ctx.addIssue({code:'custom',message:'节点与宽度数量不一致'})
      if(r.pinEnd&&(r.closed||r.endAt!==undefined))ctx.addIssue({code:'custom',message:'终点定位仅适用于没有双端连接的开放路径'})
      const end=rows[r.endParent??r.parent]
      if(r.endParent!==undefined&&(r.endAt===undefined||r.endParent>=i||!end||end.side!=='双侧'&&end.side!==r.side))
        ctx.addIssue({code:'custom',message:'末端需要同侧或双侧的在先路径'})
      if(r.endAt!==undefined&&(r.closed||!parent||end===parent&&(Math.abs(r.endAt-r.at)<.001||parent.closed&&Math.abs(r.endAt-r.at)>.999)))
        ctx.addIssue({code:'custom',message:'两端挂接需要开放路径和不同的挂点'})
      if(r.parent>=i||parent&&parent.side!=='双侧'&&parent.side!==r.side)
        ctx.addIssue({code:'custom',message:'只能连接同侧或双侧的在先路径'})
      if(r.closed&&(r.nodes.length<3||r.mode==='链条'&&r.count%2!==0))
        ctx.addIssue({code:'custom',message:'闭合需要至少三个点，闭合链需要偶数节'})
      if(r.nodes.some(([x,y,z],j)=>{
        const prev=r.nodes[j-1]??(r.closed?r.nodes.at(-1):undefined)
        return prev&&Math.hypot(x-prev[0],y-prev[1],z-prev[2])<.1
      }))ctx.addIssue({code:'custom',message:'相邻路径节点不能重合'})
    })
  }).optional(),
  earPath:z.strictObject({
    post:z.boolean().optional(),
    nodes:z.array(z.tuple([z.number().min(-17).max(17),z.number().min(2).max(64),z.number().min(-12).max(12)])).min(2).max(24),
    wire:z.number().min(.6).max(3),stone:z.number().min(0).max(14),closed:z.boolean(),mirror:z.boolean()
  }).optional(),
  band:z.strictObject({
    contour:z.array(z.strictObject({wall:z.number().min(55).max(250),breadth:z.number().min(55).max(200),shift:z.number().min(-4).max(4)})).length(12).optional(),
    alloy:z.string().min(1).max(64).optional(),profile:z.enum(['half-round','comfort','flat','flat-comfort','knife-edge','court']),
    diameter:z.number().min(11.46).max(25.46),width:z.number().min(1).max(20),thickness:z.number().min(.5).max(10)
  }).refine(b=>b.thickness<=b.width*2,'戒壁厚度不能超过带宽的两倍').optional(),
  catalogModel:z.strictObject({forms:z.array(groupForm.nullable()).max(5).optional(),recut:z.strictObject({custom:gemCut.optional(),cut:z.enum(['圆形','水滴','菱形']),spin:z.number().min(-180).max(180),size:z.number().min(65).max(115)}).optional(),key:z.enum(['ring1','ring2','ring3','ring4','earing','pendalt']),colors:z.array(hex.nullable()).max(5).optional(),finishes:z.array(z.enum(groupFinishes).nullable()).max(5).optional()}).optional(),
  photoFinish:z.strictObject({
    base:finish,
    marks:z.array(z.strictObject({material:finish,radius:z.number().min(.005).max(.2),points:z.array(point).min(1).max(256)})).max(64)
  }).optional(),
  gemRows:z.array(z.strictObject({
    members:z.array(id).min(2).max(24),
    curve:z.array(z.tuple([coord,coord])).length(4),
    follow:z.boolean(),bySize:z.boolean().optional(),rail:id.optional()
  })).max(24).optional(),
  chain:z.strictObject({
    points:z.array(z.tuple([coord,coord])).min(3).max(24),
    count:z.int().min(16).max(80).multipleOf(2),
    wire:z.number().min(.5).max(1.5),
    style:z.enum(['椭圆','圆角长链','双环']),
    charm:z.number().min(0).max(1).nullable()
  }).optional(),
  strokes,prongs:z.union([z.literal(4),z.literal(6),z.literal(8)]).optional(),photoDepth,photo:z.boolean().optional(),group:id.nullable().optional(),sourceAsset:id.optional(),seams:z.array(splice).max(2).optional(),
  pieces:z.array(z.strictObject({id,fixedLift:z.boolean().optional(),mount:z.strictObject({custom:gemCut.optional(),cut:z.enum(['圆形','菱形','水滴']),claws:z.union([z.literal(0),z.literal(4),z.literal(6),z.literal(8)]),spin:z.number().min(-180).max(180),metal:hex}).optional(),combine:z.strictObject({target:id,action:z.enum(['贯穿镂空','浅槽','并集'])}).optional(),material:z.enum(['金属','宝石','珍珠','珐琅','银片','翡翠','拉丝金']),inscription:z.string().regex(/^[a-zA-Z0-9 ]{0,12}$/).optional(),bend:z.number().min(-15).max(15).optional(),lift:z.number().min(-15).max(25).optional(),depth:z.number().min(1).max(30).optional(),profile:z.enum(['直边','圆弧','扫线','镶口','融合']).optional(),color:hex,gloss:z.number().min(0).max(100),shadow:z.number().min(0).max(100),points:z.array(z.tuple([coord,coord])).min(3).max(96)})).max(48).optional(),
  jewel:z.strictObject({shape:z.enum(['圆形','菱形','水滴']),accent:hex,weight:z.number().min(.5).max(1.5)}).optional(),
  label:z.string().max(80).optional(),color:hex, anchorXY:point, sizeXY:z.tuple([unit.positive(),unit.positive()]),
  rotationDeg:z.number(),zIndex:z.int(),visible:z.boolean(),
  widthMm:z.strictObject({value:z.number().positive(),datum:z.string().min(1),source:z.string().min(1),status:z.enum(['estimated','confirmed'])}).nullable()
})
const part = attributes.extend({id,kind:z.enum(['fabric','print','brooch']),regionId:id,assetId:id.nullable(),locked:z.boolean()})
const price=z.number().min(0).max(1000000)
const quote=z.strictObject({
 supplier:z.string().max(80).optional(),source:z.string().max(120).optional(),
 date:z.union([z.literal(''),z.iso.date()]).optional(),until:z.union([z.literal(''),z.iso.date()]).optional(),
 minimum:z.int().min(1).max(100000).optional()
}).refine(q=>!q.date||!q.until||q.date<=q.until,'有效期不能早于报价日期')
export const briefSchema=z.strictObject({
 theme:z.string().trim().min(1).max(120),target:id.nullable(),revision:z.int().nonnegative(),
 silhouette:z.string().trim().min(1).max(140),material:z.string().trim().min(1).max(140),
 craft:z.string().trim().min(1).max(140),details:z.string().trim().min(1).max(180)
})
const costs=z.strictObject({
 breakdown:z.strictObject({
  meters:z.number().positive().max(1000).optional(),loss:z.number().min(0).max(100).optional(),
  rate:price.optional(),trim:price.optional(),labor:price.optional()
 }).optional(),
 budget:z.number().positive().max(1e10).optional(),
 quotes:z.strictObject({shirt:quote.optional(),printing:quote.optional(),pin:quote.optional(),setup:quote.optional()}).optional(),
 atelier:atelierPreset.optional(),
 quoteSource:z.string().max(120).optional(),validUntil:z.string().max(10).optional(),
 fabric:fabricType,
 process:z.enum(['待确认','数码直喷','丝网印花','热转印','刺绣']),
 count:z.int().min(1).max(100000),shirt:price,printing:price,pin:price,setup:price
})
export const drapeKinds=['叠片','褶带','绒边','流苏'] as const
export const drapeSchema=z.strictObject({
  follow:z.strictObject({
    source:z.union([z.strictObject({layer:id}),z.strictObject({panel:z.int().nonnegative().max(4095)})]),
    start:z.int().nonnegative(),end:z.int().nonnegative(),vertices:z.int().min(3).max(65536),
    reverse:z.boolean(),index:z.int().nonnegative(),count:z.int().min(1).max(8),pins:z.int().min(2).max(63)
  }).optional(),
  fringeStyle:z.enum(fringeStyles).optional(),
  shawlEdge:z.literal(true).optional(),
  fabric:z.enum(drapeWeaves).optional(),id,side,kind:z.enum(drapeKinds),visible:z.boolean(),color:hex,accent:hex,
  nodes:z.array(z.tuple([unit,unit,z.number().min(.15).max(2)])).min(2).max(64),
  size:z.number().min(.005).max(.32),lift:z.number().min(0).max(.075),
  angle:z.number().min(-180).max(180),variation:unit,density:z.int().min(3).max(100),seed:z.int().min(0).max(65535)
}).superRefine((layer,ctx)=>{
  const f=layer.follow
  if(f&&(layer.kind!=='叠片'||f.pins>=layer.nodes.length||f.start>=f.vertices||f.end>=f.vertices||f.index>=f.count))
    ctx.addIssue({code:'custom',message:'跟随边、片序或固定点无效'})
  if((layer.shawlEdge||layer.fringeStyle)&&layer.kind!=='流苏')ctx.addIssue({code:'custom',message:'穗型仅适用于流苏'})
  if(layer.kind==='叠片'){
    try{validateRings([layer.nodes.map(([x,y])=>[x,y])])}
    catch(e){ctx.addIssue({code:'custom',message:(e as Error).message})}
  }else if(layer.nodes.some(([x,y],i,r)=>i>0&&Math.hypot(x-r[i-1][0],y-r[i-1][1])<.001))
    ctx.addIssue({code:'custom',message:'相邻点太近，请移动或删除节点'})
})
export type Drape=z.infer<typeof drapeSchema>
const drapes=z.array(drapeSchema).max(20).refine(a=>new Set(a.map(l=>l.id)).size===a.length,'叠搭层编号重复')
const textile=z.strictObject({assetId:id,
 maps:z.strictObject({normal:id,roughness:id,height:id,specular:id.optional(),lighting:z.enum(['single','four','external'])}).optional(),rearId:id.optional(),estimatedBack:z.boolean().optional(),repeat:z.number().min(1).max(32),strength:unit})
const series=z.array(z.strictObject({
  cut:z.int().min(0).max(11).optional(),id,title:z.string().trim().min(1).max(36),source:z.string().trim().min(1).max(100),
  revision:z.int().nonnegative(),colors:z.tuple([hex,hex,hex,hex])
})).max(12).refine(set=>new Set(set.map(s=>s.id)).size===set.length,'配色方案编号重复')
const change = z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('brief'),brief:briefSchema.nullable()}),
  z.strictObject({type:z.literal('series'),series}),
  z.strictObject({type:z.literal('model'),model:model.nullable(),asset:asset.optional()}),
  z.strictObject({type:z.literal('photoSources'),assets:z.array(asset).min(1).max(11)}),
  z.strictObject({type:z.literal('drapes'),layers:drapes}),
  z.strictObject({type:z.literal('textile'),textile:textile.nullable(),assets:z.array(asset).max(2)}),
  z.strictObject({type:z.literal('usage'),target:id,usage:asset.shape.usage}),
  z.strictObject({type:z.literal('costs'),costs}),
  z.strictObject({type:z.literal('add'),part,asset:asset.optional()}),
  z.strictObject({type:z.literal('remove'),target:id}),
  z.strictObject({type:z.literal('template'),template}),
  z.strictObject({type:z.literal('edit'),target:id,patch:attributes.partial()}),
  z.strictObject({type:z.literal('lock'),target:id,locked:z.boolean()})
])
export const batchSchema = z.strictObject({id,projectId:id,baseRevision:z.int().nonnegative(),operations:z.array(change).min(1).max(500)})
export type Batch = z.infer<typeof batchSchema>
export const projectSchema = z.strictObject({
  brief:briefSchema.optional(),series:series.optional(),
  drapes:drapes.optional(),model:model.optional(),textile:textile.optional(),costs:costs.optional(),name:z.string().max(80).optional(),schemaVersion:z.literal(1),id,revision:z.int().nonnegative(),template,
  assets:z.array(asset),parts:z.array(part)
}).superRefine((p,ctx)=>{
  if(p.drapes?.some(l=>l.follow)){
    const byId=new Map(p.drapes.map(l=>[l.id,l]))
    for(const layer of p.drapes){
      const seen=new Set([layer.id])
      let f=layer.follow
      while(f){
        const next='layer' in f.source?byId.get(f.source.layer):undefined
        const ring='panel' in f.source?((layer.side==='back'?p.template.backPanels?.sections:undefined)??p.template.sections)?.[f.source.panel]:undefined
        if(next?(seen.has(next.id)||next.kind!=='叠片'||next.side!==layer.side||next.nodes.length!==f.vertices):ring?.length!==f.vertices){
          ctx.addIssue({code:'custom',message:'叠片跟随关系无效或循环'});break
        }
        if(!next)break
        seen.add(next.id);f=next.follow
      }
    }
  }
  if(p.textile?.maps){
    const {normal,roughness,height,specular}=p.textile.maps
    const refs=[normal,roughness,height,...specular?[specular]:[]]
    if(new Set([...refs,p.textile.assetId]).size!==refs.length+1||refs.some(id=>!p.assets.some(a=>a.id===id&&a.parent===p.textile!.assetId)))ctx.addIssue({code:'custom',message:'面料贴图引用不完整'})
  }
  if(p.textile?.estimatedBack&&!p.textile.rearId)ctx.addIssue({code:'custom',message:'推测的背面资源缺失'})
  for(const item of p.parts)if(item.rails&&(item.kind!=='brooch'||item.photo||item.catalogModel||item.assetId||item.chain||item.band||item.earPath||item.ringSet||
    !['耳坠','耳钉'].includes(item.label??'')&&item.rails.some(r=>r.side!=='双侧')))
    ctx.addIssue({code:'custom',message:'自由结构与原有基体不能混用，单侧仅适用于耳饰'})
  for(const item of p.parts)if(item.earPath&&(item.kind!=='brooch'||item.label!=='耳坠'||item.photo||item.catalogModel||item.chain||item.assetId))
    ctx.addIssue({code:'custom',message:'自定耳线仅适用于可编辑耳坠'})
  for(const item of p.parts)if(item.ringSet&&item.band){
    try{
      const issue=item.ringSet.drill?drillPlan(item).warning:layoutRing(item).issue
      if(issue)ctx.addIssue({code:'custom',message:issue})
    }catch{ctx.addIssue({code:'custom',message:'请核对戒圈尺寸'})}
  }
  for(const item of p.parts)if(item.ringSet&&!item.band)
    ctx.addIssue({code:'custom',message:'联动镶嵌需要参数戒圈'})
  for(const item of p.parts)if(item.band&&(item.kind!=='brooch'||item.label!=='戒指'||item.photo||item.catalogModel||item.chain||item.assetId))
    ctx.addIssue({code:'custom',message:'参数戒圈只适用于基础戒指'})
  for(const p0 of p.parts)if(p0.catalogModel){
    const {key,forms}=p0.catalogModel
    if(forms&&(forms.length!==groupCounts[key]||forms.every(f=>f?.hidden)))
      ctx.addIssue({code:'custom',message:'请保持原模型分组对应，并至少保留一组'})
    if(p0.catalogModel.recut&&key!=='ring3'&&key!=='ring4')ctx.addIssue({code:'custom',message:'当前模型没有可替换的独立主石'})
    if(p0.kind!=='brooch'||p0.photo||p0.chain||p0.assetId||p0.label!==(key==='earing'?'耳坠':key==='pendalt'?'吊坠':'戒指'))
      ctx.addIssue({code:'custom',message:'首饰模型与图层类型不匹配'})
  }
  if(p.template.backPanels&&(!p.template.panelRoles||p.template.assembly||!backSeams(p.template)))
    ctx.addIssue({code:'custom',message:'正背缝边未配对，请检查连接边或使用差量缝。'})
  for(const pattern of p.template.backPanels?[p.template,paperSide(p.template,true)]:[p.template]){
   const grouped=new Set<string>()
   for(const [a,b] of pattern.bindings??[]){
     const x=pattern.sections?.[a[0]],y=pattern.sections?.[b[0]]
     if(!x?.[a[1]]||!y?.[b[1]]||a[0]===b[0]||grouped.has(a.join())||grouped.has(b.join())||
        Math.hypot(x[a[1]][0]-y[(b[1]+1)%y.length][0],x[a[1]][1]-y[(b[1]+1)%y.length][1])>1e-5||
        Math.hypot(x[(a[1]+1)%x.length][0]-y[b[1]][0],x[(a[1]+1)%x.length][1]-y[b[1]][1])>1e-5)
       ctx.addIssue({code:'custom',message:'缝合边错位，请先拆线'})
     grouped.add(a.join());grouped.add(b.join())
   }
   const finish=pattern.finishes
   if(finish){
    const edges=[...finish.trim,...finish.hem]
    if(!pattern.panelRoles||pattern.assembly||finish.zones.length!==pattern.sections?.length||
       finish.zones.some((z,i)=>z!==null&&pattern.panelRoles?.[i]!==(!z?'body':'sleeve'))||
       edges.some(([i,j])=>finish.zones[i]!==0||!pattern.sections?.[i]?.[j])||
       new Set(edges.map(e=>e.join())).size!==edges.length)
     ctx.addIssue({code:'custom',message:'领边、下摆或衣片配色引用失效'})
   }
   if(pattern.panelFabric&&pattern.panelFabric.length!==(pattern.sections?.length??(pattern.traced||['cut2','cut8','cut9'].includes(pattern.id)?1:3)))
     ctx.addIssue({code:'custom',message:'分片面料与纸样数量不匹配'})
   if(pattern.panelRoles&&(!pattern.traced||pattern.assembly||pattern.panelRoles.length!==pattern.sections?.length))
     ctx.addIssue({code:'custom',message:'裁片用途与轮廓不匹配'})
   const assembly=pattern.assembly
   if(assembly&&(!pattern.traced||assembly.frames.length!==pattern.sections?.length||new Set(assembly.frames.map(f=>f.name)).size!==assembly.frames.length||pattern.wrapEdges?.length))
     ctx.addIssue({code:'custom',message:'空间排片与纸样不匹配'})
   for(const [a,b] of pattern.stitches??[]){
    const x=pattern.sections?.[a[0]],y=pattern.sections?.[b[0]]
    if(!x?.[a[1]]||!y?.[b[1]]||a.join()===b.join()||grouped.has(a.join())||grouped.has(b.join()))ctx.addIssue({code:'custom',message:'缝边不存在或已经配对'})
    else{
     const len=(r:[number,number][],i:number)=>Math.hypot(r[i][0]-r[(i+1)%r.length][0],r[i][1]-r[(i+1)%r.length][1])
     const ratio=len(x,a[1])/len(y,b[1])
     if(!Number.isFinite(ratio)||ratio<.5||ratio>2)ctx.addIssue({code:'custom',message:'缝边长度差超过一倍，请先调整轮廓'})
    }
    grouped.add(a.join());grouped.add(b.join())
   }
   for(const edge of pattern.wrapEdges??[]){
     if(!pattern.traced||!pattern.sections?.[edge[0]]?.[edge[1]]||grouped.has(edge.join()))
       ctx.addIssue({code:'custom',message:'前后缝边不存在或已配对'})
     grouped.add(edge.join())
   }
  }
  for(const item of p.parts)if(item.gemRows?.length){
    const ids=new Map(item.pieces?.map(b=>[b.id,b]))
    const seen=new Set<string>()
    for(const row of item.gemRows){
      for(const key of row.members){
        if(item.kind!=='brooch'||seen.has(key)||!ids.get(key)?.mount)
          ctx.addIssue({code:'custom',message:'排石引用了重复或不存在的镶石'})
        seen.add(key)
      }
      if(row.rail){
        const base=ids.get(row.rail)
        if(!base||base.material!=='金属'||base.combine||seen.has(row.rail)||item.pieces?.some(b=>b.combine?.target===row.rail))
          ctx.addIssue({code:'custom',message:'排石底托无效'})
        seen.add(row.rail)
      }
    }
  }
  for(const part of p.parts)if(part.pieces?.length){
    const ids=new Map(part.pieces.map(b=>[b.id,b]))
    if(ids.size!==part.pieces.length)ctx.addIssue({code:'custom',message:'首饰部件编号重复'})
    for(const b of part.pieces)if(b.mount&&(b.combine||b.material!=='宝石'||!b.depth||b.points.length!==32))
      ctx.addIssue({code:'custom',message:'请检查镶石的切型、半径和材料'})
    for(const b of part.pieces)if(b.combine){
      const base=ids.get(b.combine.target)
      if(!base||base.mount||base.combine||base.id===b.id)
        ctx.addIssue({code:'custom',message:'请先解除部件之间的实体运算'})
    }
  }
  for(const part of p.parts)if(part.chain){
   const points=part.chain.points
   const closed=part.label!=='项链'
   if(part.kind!=='brooch'||!['手链','脚链','项链'].includes(part.label??'')||
    points.some(([x,y],i)=>{if(!closed&&i===points.length-1)return false
     const [a,b]=points[(i+1)%points.length];return Math.hypot(x-a,y-b)<1}))
     ctx.addIssue({code:'custom',message:'请确认链型并分开重叠的链路节点'})
  }
  const regions = new Set(p.template.regions.map(r=>r.id))
  const assets = new Set(p.assets.map(a=>a.id))
  if(regions.size!==p.template.regions.length || assets.size!==p.assets.length ||
    new Set(p.parts.map(t=>t.id)).size!==p.parts.length)
    ctx.addIssue({code:'custom',message:'编号重复'})
  if((p.model&&!assets.has(p.model.assetId))||(p.textile&&(!assets.has(p.textile.assetId)||(p.textile.rearId&&!assets.has(p.textile.rearId))))||p.assets.some(a=>(a.parent&&!assets.has(a.parent))||a.photoLayers?.some(l=>!assets.has(l.image))))
    ctx.addIssue({code:'custom',message:'面料或来源图片缺失'})
  for(const t of p.parts){
    if(t.seams?.length){
      const outline=p.template.regions.find(r=>r.id==='front0')?.outline
      const hem=outline?.length===24?Math.min(...outline.slice(6,-1).map(a=>a[1])):outline?.[7]?.[1]
      if(t.id!=='zone0'||new Set(t.seams.map(s=>s.side)).size!==t.seams.length||
         t.seams.some(s=>p.template.finishes?!paperSplice(p.template,s):!hem||s.curve.some(y=>y<.2||y>hem-.025)))ctx.addIssue({code:'custom',message:'剪裁线超过衣身范围，请调整或移除剪裁'})
    }
    if((t.photoFinish&&!t.photo)||(t.photo&&(!t.sourceAsset||t.kind!=="brooch"))||(t.sourceAsset&&!assets.has(t.sourceAsset))||!regions.has(t.regionId) || (t.assetId!==null && !assets.has(t.assetId)))
      ctx.addIssue({code:'custom',message:'引用缺失'})
    const [x,y]=t.anchorXY, [w,h]=t.sizeXY
    if(w/2>Math.min(x,1-x)+1e-10 || h/2>Math.min(y,1-y)+1e-10)
      ctx.addIssue({code:'custom',message:'超出参考框'})
  }
})
export type Project = z.infer<typeof projectSchema>

// P0 fixture only. No calibrated physical dimensions or real mesh.
export function createProject(projectId:string=crypto.randomUUID()):Project {
  return projectSchema.parse({
    schemaVersion:1,id:projectId,revision:0,assets:[],
    template:{id:'fixture',version:'1',referenceMm:null,landmarks:{},regions:[
      {id:'front',side:'front',mesh:'front',material:'body',uvSet:0,uvTransform:[1,0,0,1,0,0],outline:[[0,0],[1,0],[1,1],[0,1]]}
    ]},
    parts:['fabric','print','brooch'].map((kind,i)=>({
      id:kind,kind,regionId:'front',assetId:null,locked:false,visible:true,
      color:['#304B3B','#E8DEBF','#C69F52'][i],anchorXY:[[.5,.5],[.68,.35],[.32,.35]][i],
      sizeXY:[[1,1],[.15,.15],[.08,.08]][i],rotationDeg:0,zIndex:i,widthMm:null
    }))
  })
}

// Add explicit per-version migrations here when a second format ships.
export function readProject(input:unknown):Project{
  if(z.object({schemaVersion:z.number()}).parse(input).schemaVersion!==1) throw Error('不支持的工程版本')
  return projectSchema.parse(input)
}

