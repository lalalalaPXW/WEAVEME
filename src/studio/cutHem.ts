import type {Project,Batch} from '../contracts'
import {panels,type Seam} from '../contracts/panels'
import {cutSurface} from './cutSurface'
import {draftTemplate,type XY} from './drafting'
import type {Sample} from './gestures'

type Template=Project['template']
export function hemSpan(t:Template,side:string,y:number){
 if(!t.traced){
  if(t.assembly||t.sections||t.id==='cut8'||t.id==='cut9')throw Error('剪裁适用于常规上装、连衣裙或单片照片上装')
  const outline=t.regions.find(r=>r.id===side+'0')!.outline
  if(y<.425||y>=Math.max(...outline.slice(6,-1).map(v=>v[1])))throw Error('剪刀手请移到袖窿和下摆之间')
  return {lo:outline.at(-1)![0],hi:outline[5][0]}
 }
 if(!t.photoFit||t.photoFit==='lower'||t.sections?.length!==1||t.assembly||t.panelRoles||
    t.bindings?.length||t.stitches?.length||t.wrapEdges?.length)
  throw Error('请用单片照片上装或连衣裙，拼接款请到裁片工具编辑')
 const ring=t.sections[0],xs=ring.map(q=>q[0]),ys=ring.map(q=>q[1])
 const mid=(Math.max(...xs)+Math.min(...xs))/2
 const top=Math.min(...ys),base=Math.max(...ys)
 if(y<top+(base-top)*.44||y>=base-.012)throw Error('请在照片衣身下半部横划')
 // At sleeve height only the central interval is the body. Keep detached
 // sleeve intervals on the upper piece, even when cuffs hang below the cut.
 const hits:number[]=[]
 ring.forEach(([x,a],i)=>{
  const [u,b]=ring[(i+1)%ring.length]
  if((a>y)!==(b>y))hits.push(x+(u-x)*(y-a)/(b-a))
 })
 hits.sort((a,b)=>a-b)
 for(let i=0;i+1<hits.length;i+=2){
  const lo=hits[i],hi=hits[i+1]
  if(lo<mid&&hi>mid&&hi-lo>.14)return side==='front'?{lo,hi}:{lo:1-hi,hi:1-lo}
 }
 throw Error('未找到连续衣身，请换一个高度')
}

function trimPhoto(src:Template,side:string,stroke:Sample[]){
 const {lo,hi}=hemSpan(src,side,stroke[0].y)
 const pts=stroke.slice().sort((a,b)=>a.x-b.x)
 if(pts[0].x>lo+.045||pts.at(-1)!.x<hi-.045)throw Error('请横跨照片衣身')
 const path:XY[]=[]
 for(let i=1;i<12;i++){
  const x=lo+(hi-lo)*i/12
  const j=pts.findIndex(q=>q.x>=x)
  const a=pts[Math.max(0,j<0?pts.length-1:j-1)],b=j<0?a:pts[j]
  const y=a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x||1)
  const edge=hemSpan(src,side,y)
  if(x>edge.lo+.002&&x<edge.hi-.002)path.push([side==='front'?x:1-x,y])
 }
 if(path.length<5)throw Error('剪线偏离衣身，请重新横划')
 const pieces=cutSurface(src,0,path,false).sections!
 const top=(r:XY[])=>Math.min(...r.map(p=>p[1]))
 const height=(r:XY[])=>Math.max(...r.map(p=>p[1]))-top(r)
 const ring=pieces[0],other=pieces[1]
 const keep=top(ring)<top(other)?ring:other
 const before=src.sections![0]
 if(top(keep)!==top(before)||height(keep)<height(before)*.4)throw Error('请保留肩颈并横跨衣身下部')
 const result=draftTemplate(src,[keep])
 result.photoExtent=Math.min(1,(src.photoExtent??1)*height(keep)/height(before))
 result.referenceMm=null
 return result
}

export function cutHem(p:Project,side:string,stroke:Sample[]):Batch['operations']{
 const src=p.template
 if(stroke.length<3)throw Error('请从衣身一侧划到另一侧')
 if(src.traced)return [{type:'template',template:trimPhoto(src,side,stroke)}]
 if(src.id==='cut8'||src.id==='cut9'||src.assembly||src.sections)
  throw Error('此处只裁常规上装或连衣裙的下摆')
 const outline=src.regions.find(r=>r.id===side+'0')!.outline
 const ordered=stroke.slice().sort((a,b)=>a.x-b.x)
 const lo=outline.at(-1)![0],hi=outline[5][0]
 if(ordered[0].x>lo+.045||ordered.at(-1)!.x<hi-.045)throw Error('裁线还没有横跨衣身')
 const sample=(x:number)=>{
  const nearest=ordered.slice().sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x)).slice(0,Math.min(5,Math.ceil(ordered.length/5)))
  return nearest.map(q=>q.y).sort((a,b)=>a-b)[nearest.length>>1]
 }
 const curve:Seam['curve']=[sample(lo),sample((lo*2+hi)/3),sample((lo+hi*2)/3),sample(hi)]
 if(Math.min(...curve)<.425)throw Error('请在袖窿以下横划，保留肩袖')
 const hem=outline.slice(6,-1)
 const {seam}=panels(outline,curve)
 const end=seam.filter((_,i)=>i%3===0)
 if(end.some(([,y],i)=>{
  const k=(hem.length-1)*(1-i/16),j=Math.floor(k)
  return y>=hem[j][1]+((hem[j+1]?.[1]??hem[j][1])-hem[j][1])*(k-j)-.009
 }))throw Error('请在现有下摆上方完成剪裁')
 const template=structuredClone(src)
 template.referenceMm=null
 for(const r of template.regions){
  if(r.id!=='front0'&&r.id!=='back0')continue
  const edge=r.side===side?end.slice().reverse():end.map(([x,y]):[number,number]=>[1-x,y])
  r.outline=[...r.outline.slice(0,6),...edge,r.outline.at(-1)!]
 }
 // Earlier two-colour seams that intersect the removed strip cannot
 // remain in the shortened pattern. Preserve any intact upper seam.
 const seams=p.parts.find(a=>a.id==='zone0')?.seams??[]
 const remain=seams.filter(s=>Math.max(...s.curve)<Math.min(...curve)-.025)
 const ops:Batch['operations']=[{type:'template',template}]
 if(remain.length!==seams.length)ops.push({type:'edit',target:'zone0',patch:{seams:remain}})
 return ops
}
