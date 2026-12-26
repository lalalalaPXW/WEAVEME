import {drapeSchema,type Drape,type Project} from '../../contracts'

type Link=NonNullable<Drape['follow']>
type Point=Drape['nodes'][number]
type XY=readonly number[]
export function independent(layer:Drape){
 const out={...layer}
 delete out.follow
 return out
}

// Share exact arc-length samples between adjacent panels. Interior corners
// stay pinned, while the free outline is defined in its own chord frame.
export function fastening(path:XY[],index:number,count:number){
 const run=[0]
 for(let i=1;i<path.length;i++){
  const [x,y]=path[i-1]
  run.push(run[i-1]+Math.hypot(path[i][0]-x,path[i][1]-y))
 }
 const total=run.at(-1)!
 if(total/count<.016)throw Error('所选边太短，请减少片数或增加连续边数')
 function at(t:number):Point{
  const n=run.findIndex((v,i)=>i>0&&v>=t)
  if(n<0){const [x,y,w=1]=path.at(-1)!;return [x,y,w]}
  const u=(t-run[n-1])/(run[n]-run[n-1])
  return [0,1,2].map(k=>(path[n][k]??1)*u+(path[n-1][k]??1)*(1-u)) as Point
 }
 const lo=total*index/count,hi=total*(index+1)/count
 const nodes=[at(lo)]
 for(let k=1;k<path.length-1;k++)if(run[k]>lo+.0011&&run[k]<hi-.0011){
  const [x,y,w=1]=path[k];nodes.push([x,y,w])
 }
 nodes.push(at(hi))
 const a=nodes[0],b=nodes.at(-1)!
 if(Math.hypot(b[0]-a[0],b[1]-a[1])<.012)throw Error('起止点过近，请换一段边或增加片数')
 return nodes
}

function remap(layer:Drape,f:Link,source:XY[]){
 const n=source.length
 if(f.vertices!==n)throw Error('原边点数已改变，请先解除跟随再增删节点')
 const sign=f.reverse?-1:1
 const length=(n+sign*(f.end-f.start))%n||n
 const path=Array.from({length:length+1},(_,i)=>source[(n+f.start+sign*i)%n])
 const pins=fastening(path,f.index,f.count)
 const old=layer.nodes
 if(pins.length===f.pins&&pins.every(([x,y],i)=>Math.hypot(old[i][0]-x,old[i][1]-y)<1e-10))return layer
 const [x,y]=old[0],dx=old[f.pins-1][0]-x,dy=old[f.pins-1][1]-y,w=Math.hypot(dx,dy)
 const [u,v]=pins[0],ex=pins.at(-1)![0]-u,ey=pins.at(-1)![1]-v,l=Math.hypot(ex,ey)
 if(w<.01199)throw Error('挂边过短，无法继续跟随')
 const rest=old.slice(f.pins).map(([a,b,t]):Point=>{
  const along=((a-x)*dx+(b-y)*dy)/(w*w),out=((b-y)*dx-(a-x)*dy)/(w*l)
  return [u+ex*along-ey*out,v+ey*along+ex*out,t]
 })
 const angle=layer.angle+Math.atan2(dx*ey-dy*ex,dx*ex+dy*ey)*180/Math.PI
 const next=drapeSchema.safeParse({...layer,angle:(angle+540)%360-180,nodes:[...pins,...rest],follow:{...f,pins:pins.length}})
 if(!next.success)throw Error('跟随后的叠片越界、自交或点数过多，请缩小移动幅度或解除跟随')
 return next.data
}

export function followEdges(layers:Drape[],template:Project['template']){
 if(!layers.some(l=>l.follow))return layers
 const ids=new Map(layers.map(l=>[l.id,l]))
 const solved=new Map<string,Drape>(),visiting=new Set<string>()
 function solve(l:Drape):Drape{
  const f=l.follow
  if(!f)return l
  const done=solved.get(l.id)
  if(done)return done
  if(visiting.has(l.id))throw Error('叠片不能循环跟随')
  visiting.add(l.id)
  let source:XY[]
  if('layer' in f.source){
   const parent=ids.get(f.source.layer)
   if(!parent||parent.side!==l.side||parent.kind!=='叠片')throw Error('找不到原叠片，请先解除跟随')
   source=solve(parent).nodes
  }else{
   const rings=(l.side==='back'?template.backPanels?.sections:undefined)??template.sections
   const ring=rings?.[f.source.panel]
   if(!ring)throw Error('找不到原裁片，请先解除跟随')
   source=l.side==='back'?ring.map(([x,y])=>[1-x,y]):ring
  }
  const changed=remap(l,f,source)
  visiting.delete(l.id);solved.set(l.id,changed)
  return changed
 }
 return layers.map(solve)
}

export function releaseChildren(layers:Drape[],id:string){
 return layers.map(l=>l.follow&&'layer' in l.follow.source&&l.follow.source.layer===id?independent(l):l)
}
