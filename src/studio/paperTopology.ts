import {paperSplice} from '../contracts/panels'
import {carryRules} from './paperRules'
import {backSeams,paperSide,type Project} from '../contracts'
import {panelLayout,wrapEdges} from '../modules/surface'
import {draftTemplate,moveJoint,type Edge,type XY} from './drafting'
type T=Project['template']
type Pair=[Edge,Edge]
const same=(a:Edge,b:Edge)=>a[0]===b[0]&&a[1]===b[1]
const dist=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// Materialise the implicit sleeve and rear seams before changing edge numbers.
export function editablePaper(p:Project):T{
 const t=p.template,{rings,joins}=panelLayout(t)
 const next=draftTemplate(t,structuredClone(rings))
 if(!t.traced){
  next.stitches=structuredClone(joins)
  next.wrapEdges=wrapEdges(t)
  next.panelRoles=rings.map((_,i)=>i?'sleeve':'body')
  next.panelFabric=rings.map((_,i)=>next.panelFabric?.[i]??null)
  const lower=['cut8','cut9'].includes(t.id)
  next.finishes={zones:rings.map((_,i)=>i),trim:lower?[[0,0],[0,1],[0,2],[0,3]]:[[0,1],[0,2]],
   hem:t.id==='cut8'?[[0,6],[0,9]]:rings[0].slice(6,-2).map((_,j)=>[0,6+j])}
 }
 return next
}

export function remapFinish(t:T,next:T,map:(edge:Edge)=>Edge[]){
 if(!t.finishes||!next.finishes)return
 next.finishes.trim=t.finishes.trim.flatMap(map)
 next.finishes.hem=t.finishes.hem.flatMap(map)
}

// Only coincident native armholes are shared in the drawing. Eased or
// separately placed stitches keep independent paper coordinates.
export function movePaperJoint(t:T,rings:XY[][],edge:Edge,point:XY,source=t,rear=false){
 // A station on an eased side must not drive the other side indirectly
 // through the underarm seam.
 if(source.backPanels?.eased?.some(pair=>{
  const e=t.wrapEdges?.[pair[rear?1:0]]
  return e&&e[0]===edge[0]&&(e[1]===edge[1]||(e[1]+1)%rings[e[0]].length===edge[1])
 }))return moveJoint(rings,t.bindings??[],edge,point)
 const reverse=[...t.bindings??[]],parallel:Pair[]=[]
 if(t.panelRoles)for(const pair of t.stitches??[]){
  const [[i,j],[k,l]]=pair
  if(t.panelRoles[i]===t.panelRoles[k])continue
  const a=t.sections![i],b=t.sections![k],u=a[(j+1)%a.length],v=b[(l+1)%b.length]
  if(dist(a[j],v)+dist(u,b[l])<1e-7)reverse.push(pair)
  else if(dist(a[j],b[l])+dist(u,v)<1e-7)parallel.push(pair)
 }
 moveJoint(rings,reverse,edge,point,parallel)
}

function commit(t:T,rings:XY[][]){
 const next=draftTemplate(t,rings)
 if(next.assembly){
  delete next.assembly.recipe
  delete next.assembly.selvedge
 }
 return next
}
export function relocate(t:T,edge:Edge,at:XY,source=t,rear=false){
 const rings=structuredClone(t.sections!)
 movePaperJoint(t,rings,edge,at,source,rear)
 return commit(t,rings)
}

// Split both halves of a seam at the same distance fraction. A stitch can
// run in either direction while a bound edge always runs in reverse.
export function insertStation(t:T,edge:Edge,fraction=.5){
 const rings=t.sections!,cuts=[{edge,fraction}]
 const ends=([i,j]:Edge)=>[rings[i][j],rings[i][(j+1)%rings[i].length]]
 const [a,b]=ends(edge)
 let reverse=true
 for(const pair of [...t.bindings??[],...t.stitches??[]]){
  const k=pair.findIndex(e=>same(e,edge))
  if(k===-1)continue
  const partner=pair[1-k],[c,d]=ends(partner)
  reverse=!!t.assembly||dist(a,d)+dist(b,c)<=dist(a,c)+dist(b,d)
  cuts.push({edge:partner,fraction:reverse?1-fraction:fraction})
 }
 const indexes=new Map<string,Edge[]>()
 const shapes=rings.map((r,i)=>{
  const result:XY[]=[]
  r.forEach((v,j)=>{
   const key:Edge=[i,j],segments:Edge[]=[[i,result.length]]
   result.push(v)
   const cut=cuts.find(c=>same(c.edge,key))
   if(cut){
    const end=r[(j+1)%r.length]
    segments.push([i,result.length])
    result.push([v[0]+(end[0]-v[0])*cut.fraction,v[1]+(end[1]-v[1])*cut.fraction])
   }
   indexes.set(key.join(),segments)
  })
  return result
 })
 const map=(e:Edge)=>indexes.get(e.join())!
 const pairs=([x,y]:Pair):Pair[]=>{
  const a=map(x),b=map(y)
  return a.map((v,j)=>[v,b[reverse?b.length-1-j:j]])
 }
 const next=commit(t,shapes)
 next.stitches=t.stitches?.flatMap(pairs)
 next.bindings=t.bindings?.flatMap(pairs)
 next.wrapEdges=t.wrapEdges?.flatMap(map)
 remapFinish(t,next,map)
 return {next,point:map(edge)[1]}
}

export type Handles=[XY,XY]
export function curvePoint(a:XY,b:XY,handles:Handles,u:number):XY{
 const v=1-u
 return [0,1].map(k=>v**3*a[k]+3*v*v*u*handles[0][k]+3*v*u*u*handles[1][k]+u**3*b[k]) as XY
}

// The two interior samples at 1/4 and 3/4 determine the two Bézier
// handles uniquely. Check every other knot before treating them as a curve.
export function savedCurve(r:XY[],j:number):Handles|undefined{
 if(j+8>r.length)return
 const a=r[j],b=r[(j+8)%r.length]
 const controls=[0,1].map(m=>[0,1].map(k=>{
  const c=64*r[j+2][k]-27*a[k]-b[k],d=64*r[j+6][k]-a[k]-27*b[k]
  return m?(3*d-c)/72:(3*c-d)/72
 }) as XY) as Handles
 if(controls.flat().some(v=>v< -1e-7||v>1+1e-7))return
 for(let n=1;n<8;n++)if(dist(curvePoint(a,b,controls,n/8),r[j+n])>1e-7)return
 return controls
}
export function reshapeCurve(t:T,rear:boolean,[i,j]:Edge,handles:Handles){
 const face=paperSide(t,rear),r=face.sections![i],opposite=paperSide(t,!rear)
 if(!savedCurve(r,j))throw Error('请选择现有曲线的起点')
 const shapes=structuredClone(face.sections!),others=structuredClone(opposite.sections!)
 for(let n=1;n<8;n++)movePaperJoint(face,shapes,[i,j+n],curvePoint(r[j],r[(j+8)%r.length],handles,n/8))
 const changed=commit(face,shapes)
 if(!t.backPanels)return carryRules(t,changed)
 for(const link of backSeams(t)??[]){
  if(link.eased)continue
  const [p,k]=rear?link.back:link.front,[q,l]=rear?link.front:link.back
  for(const end of [0,1]){
   const v=(k+end)%shapes[p].length,h=(l+(link.reverse?1-end:end))%others[q].length
   if(dist(face.sections![p][v],shapes[p][v]))movePaperJoint(opposite,others,[q,h],shapes[p][v])
  }
 }
 const paired=commit(opposite,others)
 return carryRules(t,rear?withBack(paired,changed):withBack(changed,paired))
}
export function bendEdge(t:T,edge:Edge,control:XY,handles?:Handles){
 const [i,j]=edge,r=t.sections![i],a=r[j],b=r[(j+1)%r.length]
 let current=t,base=edge
 const points:XY[]=[]
 for(let n=1;n<8;n++){
  const {next,point}=insertStation(current,base,1/(9-n))
  const f=n/8,g=1-f
  points.push(handles?curvePoint(a,b,handles,f):[0,1].map(k=>g*g*a[k]+2*g*f*control[k]+f*f*b[k]) as XY)
  current=next;base=point
 }
 const rings=structuredClone(current.sections!)
 points.forEach((p,k)=>movePaperJoint(current,rings,[i,base[1]-6+k],p))
 return commit(current,rings)
}

export function collar(t:T,shape:string,depth:number){
 if(depth<.11||depth>.29||['cut8','cut9'].includes(t.id))throw Error('请核对领深与上装版型')
 if(shape==='平领')return t
 const [l,,r]=t.sections![0].slice(1,4)
 const neck=relocate(t,[0,2],[.5,depth])
 if(shape==='V 领')return neck
 if(shape==='方领'){
  const add=insertStation(neck,[0,2]).next
  const right=relocate(add,[0,3],[r[0],depth])
  return relocate(right,[0,2],[l[0],depth])
 }
 const inset=shape==='船形领'?.076:.016
 return bendEdge(bendEdge(neck,[0,2],[r[0]-inset,depth]),[0,1],[l[0]+inset,depth])
}

// Only an actual shared cut identifies two stations. Different panels may
// overlap on the drawing without sharing any material.
function neckPath(t:T,edges:Edge[]){
 const rings=t.sections!
 const end=([i,j]:Edge):Edge=>[i,(j+1)%rings[i].length]
 const parent=new Map<string,Edge>()
 function root(v:Edge):Edge{
  const next=parent.get(v.join())
  if(!next)return v
  const result=root(next)
  parent.set(v.join(),result)
  return result
 }
 function bind(a:Edge,b:Edge){
  const x=root(a),y=root(b)
  if(!same(x,y))parent.set(x.join(),y)
 }
 for(const [a,b] of t.bindings??[]){bind(a,end(b));bind(b,end(a))}
 const graph=new Map<string,{edge:Edge,neighbors:Edge[]}>()
 function add(a:Edge,b:Edge){
  const key=a.join()
  if(!graph.has(key))graph.set(key,{edge:a,neighbors:[]})
  graph.get(key)!.neighbors.push(b)
 }
 for(const edge of edges){
  if(seamAt(t,edge))throw Error('领边已缝合，请直接调整节点')
  const a=root(edge),b=root(end(edge))
  add(a,b);add(b,a)
 }
 const ends=[...graph.values()].filter(v=>v.neighbors.length===1)
 const invalid=()=>Error('请将领边连成一条不分叉的开放曲线')
 if(ends.length!==2||graph.size!==edges.length+1||[...graph.values()].some(v=>v.neighbors.length>2))throw invalid()
 const path:Edge[]=[]
 let point:Edge|undefined=ends[0].edge
 while(point){
  const prev=path.at(-1)
  path.push(point)
  point=graph.get(point.join())!.neighbors.find(e=>!prev||!same(e,prev))
 }
 if(path.length!==graph.size)throw invalid()
 const stations=path.map(edge=>({edge,xy:rings[edge[0]][edge[1]]}))
 return stations[0].xy[0]<stations.at(-1)!.xy[0]?stations:stations.reverse()
}

// Scale from the shoulder line without changing edge numbers or seam partners.
export function neckDepthEdit(t:T,depth:number){
 const edges=t.finishes?.trim
 if(!edges||edges.length<2||['cut8','cut9'].includes(t.id)||!Number.isFinite(depth)||depth<.085||depth>.29)
  throw Error('请选择连续的上装领边')
 const path=neckPath(t,edges)
 const [x,y]=path[0].xy,[u,v]=path.at(-1)!.xy
 if(u-x<.04)throw Error('请先核对左右领点')
 const interior=path.slice(1,-1).map(({edge,xy:[a,b]})=>{
  const base=y+(a-x)*(v-y)/(u-x)
  return {edge,a,base,rise:b-base}
 })
 if(!interior.some(p=>p.rise>=.005))throw Error('平领请直接拖动领底节点')
 const ratio=Math.min(...interior.filter(p=>p.rise>0).map(p=>(depth-p.base)/p.rise))
 if(ratio<=0||depth<=Math.max(y,v))throw Error('领底需低于两侧领点')
 const shapes=structuredClone(t.sections!)
 for(const {edge,a,base,rise} of interior)movePaperJoint(t,shapes,edge,[a,base+rise*ratio])
 return commit(t,shapes)
}

export function divide(t:T,index:number,start:number,stop:number,via:XY[]){
 const rings=t.sections!,ring=rings[index],map=new Map<number,Edge>(),added=rings.length
 if(start===stop)throw Error('请选择不同的起点和终点')
 if(added>=24)throw Error('最多 24 片')
 function side(a:number,b:number,i:number,middle:XY[]){
  const path:XY[]=[]
  for(let k=a;k!==b;k=(k+1)%ring.length){
   map.set(k,[i,path.length]);path.push(ring[k])
  }
  const seam=path.length
  path.push(ring[b],...middle)
  return {path,seam}
 }
 const left=side(start,stop,index,via.slice().reverse()),right=side(stop,start,added,via)
 const result=rings.slice()
 result[index]=left.path;result.push(right.path)
 const area=(r:XY[])=>r.reduce((sum,[x,y],j)=>{const b=r[(j+1)%r.length];return sum+x*b[1]-y*b[0]},0)
 if(area(left.path)*area(right.path)<=0)throw Error('请让分片线留在衣片内')
 const next=commit(t,result)
 const replace=(e:Edge):Edge=>e[0]===index?map.get(e[1])!:e
 const pair=([a,b]:Pair):Pair=>[replace(a),replace(b)]
 remapFinish(t,next,e=>[replace(e)])
 next.finishes?.zones.push(next.finishes.zones[index])
 next.stitches=t.stitches?.map(pair)
 next.wrapEdges=t.wrapEdges?.map(replace)
 next.bindings=(t.bindings??[]).map(pair)
 for(let i=0;i<=via.length;i++)next.bindings.push([[index,left.seam+i],[added,right.seam+via.length-i]])
 const fabric=next.panelFabric?.[index]
 next.panelFabric?.push(fabric?{...fabric,surcharge:undefined}:null)
 next.panelRoles?.push(next.panelRoles[index])
 if(next.assembly){
  const frame=next.assembly.frames[index]
  next.assembly.frames.push({...frame,name:frame.name.slice(0,78)+'_split'+added})
  delete next.assembly.mount
 }
 return next
}

export function removePanel(t:T,index:number){
 const rings=t.sections!.filter((_,i)=>i!==index)
 const map=([i,j]:Edge):Edge=>[i>index?i-1:i,j]
 const pairs=(list:Pair[]|undefined)=>list?.filter(([a,b])=>a[0]!==index&&b[0]!==index).map(([a,b]):Pair=>[map(a),map(b)])
 const next=commit(t,rings)
 next.bindings=pairs(t.bindings)
 next.stitches=pairs(t.stitches)
 next.wrapEdges=t.wrapEdges?.filter(([i])=>i!==index).map(map)
 remapFinish(t,next,e=>e[0]===index?[]:[map(e)])
 next.finishes?.zones.splice(index,1)
 next.panelRoles?.splice(index,1)
 next.panelFabric?.splice(index,1)
 if(next.assembly){
  next.assembly.frames.splice(index,1)
  delete next.assembly.mount
 }
 return next
}
export function addPanel(t:T,points:XY[],source?:number){
 if(t.assembly)throw Error('空间排片请从现有片上分出新片')
 const next=commit(t,[...t.sections!,points])
 const material=source===undefined?null:t.panelFabric?.[source]
 next.panelFabric?.push(material?{...material,surcharge:undefined}:null)
 next.finishes?.zones.push(source===undefined?null:next.finishes.zones[source])
 next.panelRoles?.push(source===undefined?'body':t.panelRoles![source])
 return next
}

export function transformPanel(t:T,i:number,pivot:XY,values:number[]){
 const [width,height,angle,dx,dy]=values
 const rings=structuredClone(t.sections!),rad=angle*Math.PI/180
 t.sections![i].forEach(([x,y],j)=>{
  const u=(x-pivot[0])*width/100,v=(y-pivot[1])*height/100
  const pos:XY=[pivot[0]+u*Math.cos(rad)-v*Math.sin(rad)+dx/100,pivot[1]+v*Math.cos(rad)+u*Math.sin(rad)+dy/100]
  movePaperJoint(t,rings,[i,j],pos)
 })
 return commit(t,rings)
}
export function removeStation(t:T,[i,j]:Edge){
 const ring=t.sections![i],prev=(j+ring.length-1)%ring.length
 const first=seamAt(t,[i,prev]),second=seamAt(t,[i,j])
 if(first!==second||first&&first!=='rear')throw Error('此点连接不同缝段，需先拆线')
 const rings=t.sections!.slice()
 rings[i]=ring.filter((_,k)=>j!==k)
 const next=commit(t,rings)
 const map=([a,b]:Edge):Edge=>[a,a===i&&b>j?b-1:b]
 for(const list of [t.finishes?.trim,t.finishes?.hem]){
  if(list?.some(e=>same(e,[i,prev]))!==list?.some(e=>same(e,[i,j])))throw Error('此点是领边或下摆端点，请先解除对应装饰')
 }
 remapFinish(t,next,e=>same(e,[i,j])?[]:[map(e)])
 next.wrapEdges=t.wrapEdges?.filter(e=>!same(e,[i,j])).map(map)
 const pair=([a,b]:Pair):Pair=>[map(a),map(b)]
 next.stitches=t.stitches?.map(pair)
 next.bindings=t.bindings?.map(pair)
 return next
}

export function seamAt(t:T,edge:Edge){
 const pair=[...t.bindings??[],...t.stitches??[]].find(p=>p.some(e=>same(e,edge)))
 if(pair)return pair.find(e=>!same(e,edge))
 if(t.wrapEdges?.some(e=>same(e,edge)))return 'rear'
}
export function sewEdge(t:T,edge:Edge,to?:Edge|'rear'){
 const next=commit(t,t.sections!)
 if(to)remapFinish(t,next,e=>same(e,edge)||to!=='rear'&&same(e,to)?[]:[e])
 const free=(pair:Pair)=>!pair.some(e=>same(e,edge))
 next.bindings=t.bindings?.filter(free)
 next.stitches=t.stitches?.filter(free)
 next.wrapEdges=t.wrapEdges?.filter(e=>!same(e,edge))
 if(to==='rear'){
  if(t.assembly||seamAt(t,edge))throw Error('请选择同形背片的自由边')
  next.wrapEdges=[...next.wrapEdges??[],edge]
 }else if(to){
  if(same(to,edge)||seamAt(t,to)||seamAt(t,edge))throw Error('请选择两条不同的空闲边')
  const ends=([i,j]:Edge)=>[t.sections![i][j],t.sections![i][(j+1)%t.sections![i].length]]
  const [a,b]=ends(edge),[c,d]=ends(to)
  if(edge[0]!==to[0]&&dist(a,d)<1e-5&&dist(b,c)<1e-5)next.bindings=[...next.bindings??[],[edge,to]]
  else next.stitches=[...next.stitches??[],[edge,to]]
 }
 return next
}

type Eased=NonNullable<NonNullable<T['backPanels']>['eased']>
export function withBack(t:T,back:T,copy=false,eased=t.backPanels?.eased):T{
 if(copy)back=structuredClone(back)
 if(!t.panelRoles||!back.panelRoles||!back.sections||!back.wrapEdges?.length||t.assembly||back.assembly)
  throw Error('请先在正背同形的上装或下装上建立连接边')
 const {sections,wrapEdges,panelRoles,bindings,stitches,panelFabric}=back
 const next:T={...t,backPanels:{finishes:back.finishes,sections,wrapEdges,panelRoles,bindings,stitches,...(eased?.length&&!copy?{eased}:{}),
  panelFabric:copy?panelFabric?.map(v=>v?{...v,surcharge:undefined}:null):panelFabric},
  regions:t.regions.map((r,i)=>i===4?{...r,outline:sections[0].map(([x,y])=>[1-x,y])}:r)}
 if(copy&&!t.backPanels&&t.marker?.edges?.length){
  const edges=t.marker.edges
  if(edges.length>192)throw Error('分开正背后独立缝份将超过 384 条')
  next.marker={...t.marker,edges:[...edges,...edges.map(e=>({...e,rear:true}))]}
 }
 if(!backSeams(next))throw Error('紫色连接边需保持重合。请先在正背同形时调整这条边，再分开剪裁。')
 return next
}
export function seamMeasure(t:T,front:Edge,back:Edge){
 const a=t.sections![front[0]],b=t.backPanels!.sections[back[0]]
 const start=a[front[1]],end=a[(front[1]+1)%a.length],from=b[back[1]],to=b[(back[1]+1)%b.length]
 const size=t.referenceMm
 const length=(p:XY,q:XY)=>Math.hypot((p[0]-q[0])*(size?.width??1),(p[1]-q[1])*(size?.height??1))
 const first=length(start,end),second=length(from,to)
 return {first,second,unit:size?'mm':'画板单位',reverse:length(start,from)+length(end,to)>length(start,to)+length(end,from)}
}
export function easeJoin(t:T,front:Edge,back:Edge,reverse:boolean){
 if(!t.backPanels)throw Error('请先正背分开设计')
 const a=sewEdge(t,front,'rear'),b=sewEdge(paperSide(t,true),back,'rear')
 return withBack(a,b,false,[...t.backPanels.eased??[],[a.wrapEdges!.length-1,b.wrapEdges!.length-1,reverse]])
}
export function allowEase(t:T,front:Edge,back:Edge,reverse:boolean){
 const i=t.wrapEdges!.findIndex(e=>same(e,front)),j=t.backPanels!.wrapEdges.findIndex(e=>same(e,back))
 return withBack(t,paperSide(t,true),false,[...t.backPanels!.eased??[],[i,j,reverse]])
}
type JointChange='insert'|'remove'|'release'|'join'|{move:XY}|{bend:XY,handles?:Handles}|{notch:[number,number]}

// When a side has been split into extra pieces the opposite edge is no
// longer at the same index. Resolve it on the unmodified pattern first.
export function changeJoint(t:T,rear:boolean,edge:Edge,action:JointChange):T{
 const current=paperSide(t,rear),other=paperSide(t,!rear)
 const notch=typeof action==='object'&&'notch' in action
 if(notch&&(!t.backPanels||action.notch.some(n=>!Number.isFinite(n)||n<=0||n>=1)))throw Error('请检查差量对位比例')
 function apply(face:T,key:Edge,onBack=rear){
  if(action==='insert')return insertStation(face,key).next
  if(action==='remove')return removeStation(face,key)
  if(action==='release')return sewEdge(face,key)
  if(action==='join')return sewEdge(face,key,'rear')
  if('notch' in action)return insertStation(face,key,action.notch[onBack?1:0]).next
  if('move' in action)return relocate(face,key,action.move,t,onBack)
  return bendEdge(face,key,action.bend,action.handles)
 }
 const changed=apply(current,edge)
 if(!t.backPanels)return carryRules(t,changed)
 let opposite=other
 let eased:Eased=t.backPanels.eased??[]
 const links=backSeams(t)
 if(!links)throw Error('请检查正背连接边')
 const next=(face:T,[i,j]:Edge):Edge=>[i,(j+1)%face.sections![i].length]
 const at=(face:T,[i,j]:Edge)=>face.sections![i][j]
 if(action==='join'){
  const a=at(current,edge),b=at(current,next(current,edge)),matches:Edge[]=[]
  other.sections!.forEach((ring,i)=>ring.forEach((c,j)=>{
   const key:Edge=[i,j],d=at(other,next(other,key))
   if(!seamAt(other,key)&&((!dist(a,c)&&!dist(b,d))||(!dist(a,d)&&!dist(b,c))))matches.push(key)
  }))
  if(matches.length!==1)throw Error('另一面需有且仅有一条重合的自由边')
  opposite=apply(other,matches[0])
 }else{
  for(const link of links){
   const here=rear?link.back:link.front,there=rear?link.front:link.back
   if(typeof action==='object'&&'move' in action){
    if(link.eased)continue
    // A binding can carry an edited vertex onto a different panel.
    for(const end of [false,true]){
     const vertex=end?next(current,here):here
     const point=at(changed,vertex)
     if(dist(point,at(current,vertex)))opposite=relocate(opposite,end!==link.reverse?next(other,there):there,point)
    }
   }else if(same(here,edge)){
    if(action==='remove'&&link.eased)throw Error('请先拆开差量缝再合并节点')
    const key=action==='remove'&&link.reverse?next(other,there):there
    if(notch&&!link.eased)throw Error('请先改为差量缝')
    if(typeof action==='object'&&'bend' in action&&action.handles&&link.reverse){
     opposite=bendEdge(other,key,action.bend,[action.handles[1],action.handles[0]])
    }else opposite=apply(other,key,!rear)
    const delta=action==='insert'||notch?1:action==='release'||action==='remove'?-1:7
    const front=(rear?key:edge),back=(rear?edge:key)
    const i=t.wrapEdges!.findIndex(e=>same(e,front)),j=t.backPanels.wrapEdges.findIndex(e=>same(e,back))
    eased=eased.flatMap(([f,b,rev]):Eased=>{
     if(i===f||j===b){
      if(i!==f||j!==b||action==='remove')throw Error('请先拆开差量缝')
      return Array.from({length:delta+1},(_,n)=>[i+n,j+(rev?delta-n:n),rev])
     }
     return [[f+(f>i?delta:0),b+(b>j?delta:0),rev]]
    })
    if(link.reverse&&!link.eased&&(action==='insert'||typeof action==='object')){
     // Use identical coordinates instead of two rounded Bézier evaluations.
     const count=action==='insert'?1:7
     for(let k=1;k<=count;k++)opposite.sections![there[0]][there[1]+k]=[...changed.sections![here[0]][here[1]+count+1-k]]
    }
    break
   }
  }
 }
 return carryRules(t,rear?withBack(opposite,changed,false,eased):withBack(changed,opposite,false,eased))
}

// Adjust a free seam endpoint along its current edge. Preserve the partner
// and propagate only through attachments already owned by this endpoint.
export function matchLength(t:T,rear:boolean,edge:Edge,fixEnd=false){
 const current=paperSide(t,rear),mate=seamAt(current,edge)
 const link=mate==='rear'?backSeams(t)?.find(s=>same(rear?s.back:s.front,edge)):undefined
 const target=mate==='rear'?link&&(rear?link.front:link.back):mate
 if(!target)throw Error('请选择已配对的独立缝边')
 const other=mate==='rear'?!rear:rear
 function ends(pattern:T,back:boolean,[i,j]:Edge){
  const r=paperSide(pattern,back).sections![i]
  return [r[j],r[(j+1)%r.length]]
 }
 const {width,height}=t.referenceMm??{width:1,height:1}
 const length=([p,q]:XY[])=>Math.hypot((p[0]-q[0])*width,(p[1]-q[1])*height)
 const span=ends(t,rear,edge),ref=ends(t,other,target)
 const amount=length(ref)/length(span)
 if(!Number.isFinite(amount)||Math.abs(amount-1)<1e-7)throw Error('缝长已一致')
 const [a,b]=fixEnd?span.reverse():span
 const [i,j]=edge
 const end:Edge=[i,fixEnd?j:(j+1)%current.sections![i].length]
 const next=changeJoint(t,rear,end,{move:[a[0]+(b[0]-a[0])*amount,a[1]+(b[1]-a[1])*amount]})
 const after=ends(next,other,target)
 if(after.some((pt,n)=>dist(pt,ref[n])>1e-7)||Math.abs(length(ends(next,rear,edge))-length(ref))>1e-5)
  throw Error('此端与目标缝共用节点，请改动另一端')
 return next
}

export function outlineOps(p:Project,template:T){
 const ops:import('../contracts').Batch['operations']=[{type:'template',template}]
 const seams=p.parts.find(v=>v.id==='zone0')?.seams
 const kept=seams?.filter(s=>paperSplice(template,s))
 if(kept&&kept.length!==seams?.length)ops.push({type:'edit',target:'zone0',patch:{seams:kept}})
 return ops
}
