import {nativePaper} from '../contracts/selvedge'
import {importPattern} from './patternExchange'
import {panelLimit,type Project} from '../contracts'
import {createProject,validateProject} from '../../vendor/selvedge/project.js'
import {panelLayout,wrapEdges} from '../modules/surface'
import {photoPieces} from './photoWeave'
import {presetFor} from './atelierFabrics'

// Only geometry and swatches enter the sandbox. Do not forward project assets.
export function toSelvedge(p:Project){
 const t=p.template,{rings,joins}=panelLayout(t),wrap=wrapEdges(t)
 const n=rings.length,total=wrap.length?n*2:n
 if(total>panelLimit||rings.some(r=>r.length>96))throw Error('轮廓过多或过密，前后合计最多 24 片，每片 96 点')
 const doc=createProject(),base=doc.fabrics[0]
 const pieces=photoPieces(p)
 const photo=t.photoFit&&n===1
 const lower=t.photoFit==='lower'
 const xs=rings[0].map(a=>a[0]),ys=rings[0].map(a=>a[1])
 const scale=photo?Math.min(.74/Math.max(.01,Math.max(...xs)-Math.min(...xs)),(t.photoFit==='upper'?.69:1.05)/Math.max(.01,Math.max(...ys)-Math.min(...ys))):1
 doc.name='WEAVEME · relative scale'
 doc.simulation.spacing=4
 doc.fabrics=rings.map((_,i)=>{
  const preset=presetFor(pieces?.[i].weave??p.costs?.atelier)
  return {...base,id:'f'+i,name:preset?.label??'Fabric '+(i+1),color:t.panelFabric?.[i]?.color??pieces?.[i].tint??p.parts[i]?.color??p.parts[0].color,
  ...preset&&{density:preset.density*1000,friction:preset.friction,roughness:preset.roughness}
 }})
 const cols=Math.ceil(Math.sqrt(total))
 doc.patterns=Array.from({length:total},(_,i)=>{
  const j=i%n,r=rings[j],f=t.assembly?.frames[j]
  const x=r.reduce((v,a)=>v+a[0],0)/r.length,y=Math.min(...r.map(a=>a[1]))
  const rear=i>=n||(f&&f.offset[2]<0)
  const side=rear?-1:1
  const nodes=r.map(([a,b])=>({x:(a-x)*100*scale,y:(b-y)*100*scale}))
  const pins=photo?[-1,1].map(sign=>{
   const score=(a:typeof nodes[number])=>a.y+.58*sign*a.x
   return {uv:nodes.reduce((a,b)=>score(a)<score(b)?a:b),target:null}
  }):[]
  const label=pieces?.[j].name?.replace(/[<>]/g,'').trim()
  return {id:'p'+i,name:label?label+(i>=n?' · 背':''):'Panel '+(i+1),fabric:'f'+j,nodes,internal:[],pins,allowance:0,
   layout:{x:104*(i%cols),y:104*Math.floor(i/cols)},
   arrangement:{x:f?f.offset[0]+x-f.origin[0]:photo?0:x-.5,y:f?1+f.offset[1]+f.origin[1]-y:photo?(lower?1.12:1.5):1.55-y,z:f?.offset[2]??side*.18,rotation:f?.angles[0]??0,side,wrap:false}}
 })
 doc.seams=[]
 function stitch(i:number,a:number,k:number,b:number,reverse:boolean){
  const id='s'+doc.seams.length
  doc.seams.push({id,name:id,a:{pattern:'p'+i,edge:a},b:{pattern:'p'+k,edge:b},enabled:true,reverse,compliance:1e-8})
 }
 for(const [[i,a],[k,b]] of joins){
  const dist=(u:number[],v:number[])=>Math.hypot(u[0]-v[0],u[1]-v[1])
  const x=rings[i],y=rings[k],c=x[(a+1)%x.length],d=y[(b+1)%y.length]
  const rev=!!t.assembly||dist(x[a],d)+dist(c,y[b])<=dist(x[a],y[b])+dist(c,d)
  stitch(i,a,k,b,rev)
  if(wrap.length)stitch(i+n,a,k+n,b,rev)
 }
 for(const [i,a] of wrap)stitch(i,a,i+n,a,false)
 return validateProject(doc)
}

export function validatedPaper(data:unknown){
 const doc=nativePaper(data),before=JSON.stringify(doc)
 validateProject(doc)
 if(JSON.stringify(doc)!==before)throw Error('原生稿参数越界，请在仿真中调整后再试')
 return doc
}
export function fromSelvedge(data:unknown){
 const doc=validatedPaper(data)
 const {patterns,seams,fabrics}=doc
 const paired=seams.filter(s=>s.enabled)
 const ids=new Map(patterns.map((p,i)=>[p.id,i]))
 if(ids.size!==patterns.length)throw Error('纸样编号重复')
 // Our sewing kernel pairs edges in reverse order. Solve the orientation
 // of each connected panel before reindexing the quadratic controls.
 const flip=new Map<string,boolean>()
 for(const panel of patterns){
  if(flip.has(panel.id))continue
  flip.set(panel.id,panel.arrangement.side===-1)
  for(let pass=0;pass<patterns.length;pass++)for(const {a,b,reverse} of paired){
   if(!ids.has(a.pattern)||!ids.has(b.pattern))throw Error('缺少配对裁片')
   const x=flip.get(a.pattern),y=flip.get(b.pattern)
   if(x!==undefined&&y!==undefined&&((x===y)!==reverse))throw Error('该组缝线的方向无法一致配对')
   if(x!==undefined)flip.set(b.pattern,reverse?x:!x)
   else if(y!==undefined)flip.set(a.pattern,reverse?y:!y)
  }
 }
 const names=patterns.map((p,i)=>(i+1)+' · '+p.name)
 const panels=Object.fromEntries(patterns.map(({id,nodes,arrangement:f},i)=>{
  const n=nodes.length,back=flip.get(id)
  const vertices=nodes.map(p=>[p.x,-p.y])
  if(back)vertices.reverse()
  const edges=vertices.map(([x,y],k)=>{
   const j=(k+1)%n,ctrl=nodes[back?(2*n-2-k)%n:k].c
   const dx=vertices[j][0]-x,dy=vertices[j][1]-y,sq=dx*dx+dy*dy
   if(!sq)throw Error('纸样包含重合节点')
   const curvature=ctrl?[((ctrl.x-x)*dx+(-ctrl.y-y)*dy)/sq,((-ctrl.y-y)*dx-(ctrl.x-x)*dy)/sq]:null
   return {endpoints:[k,j],curvature}
  })
  return [names[i],{vertices,edges,rotation:[f.rotation,0,0],translation:[100*f.x,100*(f.y-1),100*f.z]}]
 }))
 const ref=({pattern,edge}:typeof seams[number]['a'])=>{
  const i=ids.get(pattern)!,n=patterns[i].nodes.length
  if(edge>=n)throw Error('缝线引用了不存在的边')
  return {panel:names[i],edge:flip.get(pattern)?(2*n-2-edge)%n:edge}
 }
 const stitches=paired.map(s=>[ref(s.a),ref(s.b)])
 const t=importPattern({properties:{units_in_meter:100},pattern:{panels,stitches}})
 t.panelFabric=patterns.map(p=>{
  const f=fabrics.find(f=>f.id===p.fabric)
  if(!f)throw Error('缺少裁片面料')
  return {kind:'待确认',color:f.color,angle:0}
 })
 t.assembly!.selvedge=JSON.stringify(doc)
 return t
}
