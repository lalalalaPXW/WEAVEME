import type {Project} from '../contracts'
import {draftTemplate,type Edge,type XY} from './drafting'
import {divide,removePanel,insertStation,seamAt,relocate,sewEdge} from './paperTopology'

type T=Project['template']
const length=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const cross=(a:XY,b:XY,c:XY)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const area=(r:XY[])=>r.reduce((v,p,i)=>v+cross([0,0],p,r[(i+1)%r.length]),0)
function intersects(a:XY,b:XY,c:XY,d:XY){
 if([0,1].some(i=>Math.max(a[i],b[i])<Math.min(c[i],d[i])||Math.min(a[i],b[i])>Math.max(c[i],d[i])))return false
 return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
function inside(r:XY[],[x,y]:XY){
 let odd=false
 r.forEach(([a,b],i)=>{
  const [c,d]=r[(i+1)%r.length]
  if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))odd=!odd
 })
 return odd
}
export function ellipse(a:XY,b:XY){
 return Array.from({length:24},(_,i):XY=>{
  const angle=i*Math.PI/12
  return [(a[0]+b[0]+Math.abs(b[0]-a[0])*Math.cos(angle))/2,(a[1]+b[1]+Math.abs(b[1]-a[1])*Math.sin(angle))/2]
 })
}

// Connect an inner loop to two visible outer vertices. Both bridges become
// matched seams. The remaining loop is a separate removable pattern piece.
export function inlay(t:T,index:number,outline:XY[],keep:boolean){
 const ring=t.sections![index],added=t.sections!.length
 if(added>22)throw Error('开孔或镶片需要预留两片空间')
 draftTemplate(t,[outline])
 const inner=area(ring)*area(outline)<0?outline.slice().reverse():outline
 if(inner.some((v,i)=>!inside(ring,v)||ring.some((p,j)=>intersects(v,inner[(i+1)%inner.length],p,ring[(j+1)%ring.length]))))
  throw Error('内轮廓必须完全落在当前片内，不能碰到外边')
 function clear(r:XY[],i:number,a:XY,b:XY){
  return !r.some((v,j)=>j!==i&&(j+1)%r.length!==i&&intersects(a,b,v,r[(j+1)%r.length]))
 }
 const links=inner.flatMap((b,k)=>ring.flatMap((a,j)=>{
  const m:XY=[(a[0]+b[0])/2,(a[1]+b[1])/2]
  return clear(ring,j,a,b)&&clear(inner,k,a,b)&&inside(ring,m)&&!inside(inner,m)?[{a,b,j,k,d:length(a,b)}]:[]
 }).sort((x,y)=>x.d-y.d).slice(0,5))
 const pairs=links.flatMap((x,i)=>links.slice(i+1).flatMap(y=>{
  if(x.j===y.j||x.k===y.k||intersects(x.a,x.b,y.a,y.b))return []
  return [{x,y,cost:x.d+y.d-length(x.b,y.b)-.25*length(x.a,y.a)}]
 })).sort((a,b)=>a.cost-b.cost)
 for(const {x,y} of pairs.slice(0,64)){
  const loop=inner.slice(x.k).concat(inner.slice(0,x.k)),n=loop.indexOf(y.b)
  try{
   const base=divide(t,index,x.j,y.j,loop.slice(0,n+1))
   const count=base.sections![added].length
   const result=divide(base,added,count-1,count-n-1,loop.slice(n+1))
   if(!keep)return removePanel(result,added+1)
   if(result.bindings!.length>64)throw Error('缝段过多')
   return result
  }catch{continue}
 }
 throw Error('无法在限额内生成两条无交叉拼缝，请简化轮廓或在外边插点')
}

export function dart(t:T,edge:Edge,tip:XY,center:number,width:number){
 const [i,j]=edge,r=t.sections![i],a=r[j],b=r[(j+1)%r.length]
 if(Array.isArray(seamAt(t,edge)))throw Error('请先拆开已配对的橙边')
 if(!inside(r,tip)||center<=width/2||center+width/2>=1||width<=0||Math.abs(cross(a,b,tip))/length(a,b)<.004)
  throw Error('省尖需在片内，省口两端需留在橙边内')
 let next=t
 for(const u of [center+width/2,center,center-width/2]){
  const end=next.sections![i][(j+1)%next.sections![i].length]
  next=insertStation(next,edge,u*length(a,b)/length(a,end)).next
 }
 const left:Edge=[i,j+1],right:Edge=[i,j+2]
 next=relocate(next,right,tip)
 next=sewEdge(sewEdge(next,left),right)
 return sewEdge(next,left,right)
}
