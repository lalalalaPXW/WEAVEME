import {panelLimit} from '../contracts'
import {z} from 'zod'
import type {Project} from '../contracts'
import {pattern} from '../modules/garments'
import {draftTemplate,type XY,type Edge} from './drafting'

type Template=Project['template']
type Triple=[number,number,number]
const value=z.number().min(-1e6).max(1e6)
const xy=z.tuple([value,value]),xyz=z.tuple([value,value,value])
const ix=z.int().min(0).max(95)
const ref=z.object({panel:z.string(),edge:ix})
const curve=z.union([xy,
 z.object({type:z.literal('quadratic'),params:z.tuple([xy])}),
 z.object({type:z.literal('cubic'),params:z.tuple([xy,xy])}),
 z.object({type:z.literal('circle'),params:z.tuple([value,z.literal([0,1]),z.literal([0,1])])})
])
const panel=z.object({
 vertices:z.array(xy).min(3).max(96),edges:z.array(z.object({endpoints:z.tuple([ix,ix]),curvature:curve.nullish()})).min(3).max(96),
 rotation:xyz.default([0,0,0]),translation:xyz
})
const file=z.object({
 properties:z.object({curvature_coords:z.enum(['relative','absolute']).optional(),units_in_meter:z.number().positive().optional()}).optional(),
 pattern:z.object({panels:z.record(z.string().min(1).max(96),panel),stitches:z.array(z.union([z.tuple([ref,ref]),z.tuple([ref,ref,z.literal('right_wrong')])])).max(384).default([])})
})
const distance=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function along(a:XY,b:XY,t:number):XY{return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}

// GarmentCode uses a local chord frame for Bézier controls, with +y up.
// Equal arc fractions keep paired seam samples in register even on eased edges.
function path(a:XY,b:XY,c?:z.infer<typeof curve>|null){
 const x=b[0]-a[0],y=b[1]-a[1],length=distance(a,b)
 if(length<1e-8)throw Error('纸样含零长边')
 if(!c)return {at:(t:number)=>along(a,b,t),count:1}
 let sample:(t:number)=>XY
 if(!Array.isArray(c)&&c.type==='circle'){
  const [r,large,right]=c.params
  if(r<length/2-1e-6)throw Error('圆弧半径过小')
  const h=Math.sqrt(Math.max(0,r*r-length*length/4))*(large===right?-1:1)
  const cx=(a[0]+b[0])/2-h*y/length,cy=(a[1]+b[1])/2+h*x/length
  const start=Math.atan2(a[1]-cy,a[0]-cx),arc=2*Math.asin(Math.min(1,length/(2*r)))
  const sweep=(right?1:-1)*(large?Math.PI*2-arc:arc)
  sample=t=>[cx+r*Math.cos(start+t*sweep),cy+r*Math.sin(start+t*sweep)]
 }else{
  const ctrl=[a,...(Array.isArray(c)?[c]:c.params).map(([u,v]):XY=>[a[0]+u*x-v*y,a[1]+u*y+v*x]),b]
  sample=t=>{
   let row=ctrl
   while(row.length>1)row=row.slice(1).map((p,i)=>along(row[i],p,t))
   return row[0]
  }
 }
 const points=Array.from({length:65},(_,i)=>sample(i/64)),s=[0]
 let error=0
 for(let i=1;i<=64;i++){
  s.push(s[i-1]+distance(points[i],points[i-1]))
  error=Math.max(error,Math.abs((points[i][0]-a[0])*y-(points[i][1]-a[1])*x)/length**2)
 }
 return {count:error<.001?1:Math.min(12,Math.ceil(16*Math.sqrt(error))),at(t:number){
  if(!t)return a
  const d=t*s[64],i=s.findIndex(v=>v>=d)
  return along(points[i-1],points[i],(d-s[i-1])/(s[i]-s[i-1]))
 }}
}
export function importPattern(data:unknown):Template{
 const parsed=file.safeParse(data)
 if(!parsed.success)throw Error('需要 GarmentCode 或 Costumy 纸样及成对缝边，请检查格式与三维位置')
 const {pattern:{panels,stitches},properties}=parsed.data,names=Object.keys(panels)
 if(!names.length||names.length>panelLimit)throw Error('仅支持 1 至 24 片')
 const paths=names.map(name=>{
  const {edges,vertices}=panels[name]
  const seen=new Set<number>()
  return edges.map(({endpoints:[i,j],curvature},k)=>{
   if(!vertices[i]||!vertices[j]||seen.has(i)||edges[(k+1)%edges.length].endpoints[0]!==j)throw Error(name+' 的边没有依序闭合')
   seen.add(i)
   let local=curvature
   if(properties?.curvature_coords==='absolute'&&curvature){
    if(!Array.isArray(curvature))throw Error('Costumy 绝对坐标仅支持二次曲线')
    const [x,y]=vertices[i],dx=vertices[j][0]-x,dy=vertices[j][1]-y
    const u=curvature[0]-x,v=curvature[1]-y,d=dx*dx+dy*dy
    local=[(u*dx+v*dy)/d,(v*dx-u*dy)/d]
   }
   return {...path(vertices[i],vertices[j],local),start:0}
  })
 })
 const used=new Set<string>()
 // GarmentCode lapels can be sewn right-side to wrong-side. Reverse a
 // consistent set of contours, retaining vertex zero and the original pose.
 const reverse=new Map<string,boolean>()
 if(stitches.some(s=>s[2])){
  const links=new Map(names.map(n=>[n,[] as [string,boolean][]]))
  for(const [a,b,flag] of stitches){
   links.get(a.panel)?.push([b.panel,!!flag])
   links.get(b.panel)?.push([a.panel,!!flag])
  }
  for(const name of names){
   if(reverse.has(name))continue
   const queue=[name];reverse.set(name,false)
   for(const a of queue)for(const [b,flip] of links.get(a)??[]){
    const value=reverse.get(a)!==flip
    if(reverse.has(b)&&reverse.get(b)!==value)throw Error('翻折缝向冲突，请检查 '+b)
    if(!reverse.has(b)){queue.push(b);reverse.set(b,value)}
   }
  }
 }
 const pairs=stitches.map(([a,b])=>[a,b].map(({panel,edge})=>{
  const i=names.indexOf(panel),e=paths[i]?.[edge],key=i+':'+edge
  if(!e||used.has(key))throw Error('纸样中有重复或缺失的缝边')
  used.add(key)
  return {e,i}
 }))
 for(const [{e:a},{e:b}] of pairs)a.count=b.count=Math.max(a.count,b.count)
 for(const [i,edges] of paths.entries())if(reverse.get(names[i])){
  edges.reverse()
  for(const e of edges){const old=e.at;e.at=t=>old(1-t)}
 }
 const flat=paths.map(edges=>{
  const vertices:XY[]=[]
  for(const e of edges){
   e.start=vertices.length
   for(let j=0;j<e.count;j++)vertices.push(e.at(j/e.count))
  }
  return vertices
 })
 const span=(v:number[])=>Math.max(...v)-Math.min(...v)
 const cols=Math.ceil(Math.sqrt(flat.length)),rows=Math.ceil(flat.length/cols)
 const w=Math.max(...flat.map(r=>span(r.map(a=>a[0])))),h=Math.max(...flat.map(r=>span(r.map(a=>a[1]))))
 let scale=.93/Math.max(w*cols,h*rows)
 let anchors=flat.map((_,i)=>[(i%cols+.035)/cols,(Math.floor(i/cols)+.035)/rows])
 // A full-width circular skirt shouldn't force tiny sleeve notches below
 // the editor's tolerance. Pack variable-width rows, never move the notches.
 if(flat.some(r=>r.some((a,j)=>distance(a,r[(j+1)%r.length])*scale<.001))){
  const boxes=flat.map((r,i)=>({i,w:span(r.map(a=>a[0])),h:span(r.map(a=>a[1]))})).sort((a,b)=>b.h-a.h)
  const gutter=Math.max(w,h)*.012
  for(let n=1;n<=boxes.length;n++){
   let x=0,y=0,row=0,width=0
   const place:number[][]=[]
   boxes.forEach((b,j)=>{
    if(j%n===0){y+=row;row=0;x=0}
    place[b.i]=[x+gutter,y+gutter]
    x+=b.w+2*gutter;row=Math.max(row,b.h+2*gutter);width=Math.max(width,x)
   })
   const next=.98/Math.max(width,y+row)
   if(next>scale){scale=next;anchors=place.map(([u,v])=>[u*next+.01,v*next+.01])}
  }
 }
 const rings=flat.map((r,i)=>{
  const x=Math.min(...r.map(a=>a[0])),y=Math.max(...r.map(a=>a[1]))
  return r.map(([u,v]):XY=>[anchors[i][0]+(u-x)*scale,anchors[i][1]+(y-v)*scale])
 })
 const t=draftTemplate(pattern(0),rings)
 t.stitches=[]
 for(const [{i,e:a},{i:k,e:b}] of pairs)for(let j=0;j<a.count;j++){
  const l=a.start+j,m=b.start+b.count-1-j
  const len=(r:XY[],n:number)=>distance(r[n],r[(n+1)%r.length])
  const ratio=len(rings[i],l)/len(rings[k],m)
  if(ratio<.5||ratio>2)throw Error('缝边长度差超过一倍，请检查 '+names[i]+' 和 '+names[k])
  t.stitches.push([[i,l],[k,m]])
 }
 const units=properties?.units_in_meter
 const mm=units?1000/(units*scale):0
 t.assembly={suggestedMm:mm>=10&&mm<=50000?mm:null,frames:names.map((name,i)=>{
  const {rotation:angles,translation}=panels[name]
  const [x,y]=flat[i][0]
  const offset=translation.map(v=>v*scale) as Triple
  if(offset.some(n=>Math.abs(n)>4))throw Error('空间排片超出范围，请移近原点')
  return {name,angles,offset,origin:[rings[i][0][0]-x*scale,rings[i][0][1]+y*scale]}
 })}
 t.referenceMm=null
 return t
}

export function exportPattern(t:Template){
 const mm=t.referenceMm
 if(!mm||mm.width!==mm.height||!t.sections||t.wrapEdges?.length)throw Error('请使用已确认等比尺寸的独立纸样')
 const scale=mm.width/10
 const frames=t.assembly?.frames
 const name=(i:number)=>frames?.[i].name??'panel_'+(i+1)
 const panels=Object.fromEntries(t.sections.map((r,i)=>{
  const f=frames?.[i],[u,v]=f?.origin??r[0]
  return [name(i),{translation:(f?.offset??[u-.5,.5-v,0]).map(n=>scale*n),rotation:f?.angles??[0,0,0],
   vertices:r.map(([x,y])=>[(x-u)*scale,(v-y)*scale]),edges:r.map((_,k)=>({endpoints:[k,(k+1)%r.length]}))}]
 }))
 const link=([i,edge]:Edge)=>({panel:name(i),edge})
 const stitches=[...t.bindings??[],...t.stitches??[]].map(pair=>pair.map(link))
 return {description:'设计沟通草稿 · 折线采样 · 未加缝份',properties:{units_in_meter:100,curvature_coords:'relative',normalize_panel_translation:false,normalized_edge_loops:true},pattern:{panels,stitches,panel_order:Object.keys(panels)},parameters:{},parameter_order:[],constraints:{},constraint_order:[]}
}
