import {z} from 'zod'
import {Euler} from 'three'
import {panelLimit} from '../contracts'
import {importPattern} from './patternExchange'

const scalar=z.number().min(-1000).max(1000),xy=z.tuple([scalar,scalar]),xyz=z.tuple([scalar,scalar,scalar])
const label=z.string().min(1).max(96)
const edge=z.object({panel:label,side:label,edge:label.optional(),range:xy.default([0,1])})
const schema=z.object({
 format:z.literal('marvelous-cloth-template'),version:z.literal([1,2]),
 panels:z.array(z.object({
  id:label,grain_degrees:scalar.default(0),
  pattern:z.object({width:scalar.positive(),height:scalar.positive()}),
  polygon:z.object({points:z.array(xy).min(3).max(96),edges:z.array(label).min(3).max(96),
   curves:z.record(label,z.tuple([xy,xy])).optional(),holes:z.array(z.unknown()).max(0).optional()}).optional(),
  placement:z.object({translation:xyz,rotation_degrees:xyz})
 })).min(1).max(panelLimit),
 seams:z.array(z.object({a:edge,b:edge,reverse_b:z.boolean(),notches:z.array(xy).default([])})).max(384)
})
const noChain='仅支持完整单边缝合与等比例对位，局部吃势或多边链请先拆分'
export function clothCraft(data:unknown){
 const parsed=schema.safeParse(data)
 if(!parsed.success)throw Error('需要 ClothCraft v1 矩形或 v2 单轮廓纸样和完整单边缝合')
 const {panels,seams}=parsed.data
 const ids=panels.map(p=>p.id)
 if(new Set(ids).size!==ids.length||ids.some(s=>s==='__proto__'||/^\d+$/.test(s)))throw Error('裁片编号重复或不支持')
 const flip=new Map<string,boolean>()
 // WEAVEME always joins edges in opposite directions. Reverse the contour
 // of a whole panel where the input traversal is parallel.
 for(const id of ids){
  if(flip.has(id))continue
  flip.set(id,false)
  const queue=[id]
  while(queue.length){
   const key=queue.pop()!
   for(const {a,b,reverse_b} of seams){
    if(a.panel!==key&&b.panel!==key)continue
    const other=a.panel===key?b.panel:a.panel,v=reverse_b?flip.get(key)!:!flip.get(key)
    if(flip.has(other)){
     if(v!==flip.get(other))throw Error('缝边方向冲突，请检查翻转设置')
    }else{flip.set(other,v);queue.push(other)}
   }
  }
 }
 const lookup=new Map<string,string[]>()
 const pieces=Object.fromEntries(panels.map(p=>{
  const {width:w,height:h}=p.pattern
  const points=p.polygon?.points??[[0,0],[w,0],[w,h],[0,h]]
  const names=p.polygon?.edges.slice()??['top','right','bottom','left']
  if(points.length!==names.length||new Set(names).size!==names.length)throw Error('裁片边名与轮廓不符')
  if(Object.keys(p.polygon?.curves??{}).some(k=>!names.includes(k)))throw Error('找不到曲线对应的边')
  let vertices=points.map(([u,v])=>[u,-v])
  if(flip.get(p.id)){vertices=[vertices[0],...vertices.slice(1).reverse()];names.reverse()}
  lookup.set(p.id,names)
  const [x,y,z]=p.placement.rotation_degrees.map(v=>v*Math.PI/180)
  const rot=new Euler(x,y,z,'XYZ').reorder('ZYX')
  const rotation=[rot.x,rot.y,rot.z].map(a=>a*180/Math.PI)
  const edges=names.map((name,i)=>{
   const j=(i+1)%names.length,controls=p.polygon?.curves?.[name]
   const endpoints=[i,j]
   if(!controls)return {endpoints}
   const [u,v]=vertices[i],dx=vertices[j][0]-u,dy=vertices[j][1]-v,d=dx*dx+dy*dy
   const params=controls.map(([a,b])=>[((a-u)*dx+(-b-v)*dy)/d,((-b-v)*dx-(a-u)*dy)/d])
   if(flip.get(p.id))params.reverse()
   return {endpoints,curvature:{type:'cubic',params}}
  })
  return [p.id,{vertices,edges,rotation,translation:p.placement.translation}]
 }))
 function ref(side:z.infer<typeof edge>){
  if(side.range[0]!==0||side.range[1]!==1)throw Error(noChain)
  const edge=lookup.get(side.panel)?.indexOf(side.edge??side.side)??-1
  if(edge<0)throw Error('找不到对应缝边')
  return {panel:side.panel,edge}
 }
 const stitches=seams.map(s=>{
  if(s.notches.some(([a,b])=>a!==b))throw Error(noChain)
  return [ref(s.a),ref(s.b)]
 })
 const t=importPattern({properties:{units_in_meter:1},pattern:{panels:pieces,stitches}})
 t.panelFabric=panels.map(p=>({kind:'待确认',angle:((p.grain_degrees%180+270)%180)-90}))
 return t
}
