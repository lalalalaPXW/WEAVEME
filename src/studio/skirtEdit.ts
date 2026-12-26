import type {Project} from '../contracts'
import {draftTemplate,type XY,type Edge} from './drafting'

type Template=Project['template']
export type Face='front'|'back'
export type Profile='波浪摆'|'双尖摆'|'偏锋摆'|'平摆'
const close=(a:number,b:number)=>Math.abs(a-b)<1e-7
const flip=(ring:XY[])=>[ring[0],...ring.slice(1).reverse()]
const gap=(a:XY,b:XY)=>Math.hypot(b[0]-a[0],b[1]-a[1])

// Work in front-view order, from left to right. A slit interrupts a side
// below its stitch, so it must never turn into an extra pair of sewn edges.
function sideOpening(hip:XY,corner:XY,split?:XY){
 if(!split)return 0
 if(!close(gap(hip,split)+gap(split,corner),gap(hip,corner)))return NaN
 return gap(split,corner)/gap(hip,corner)
}
type Frame={ring:XY[],points:XY[],top:number}
// At the outermost handles the flared seam may reach the desired height
// before the hem. Leave a small clearance instead of crossing the seam.
export function minimumHem({ring,points,top}:Frame,fraction:number){
 const a=points[0],b=points.at(-1)!,l=ring.at(-1)!,r=ring[2]
 const x=a[0]+(b[0]-a[0])*fraction
 const left=x<l[0]&&l[0]>a[0]?a[1]+(l[1]-a[1])*(x-a[0])/(l[0]-a[0]):top
 const right=x>r[0]&&r[0]<b[0]?b[1]+(r[1]-b[1])*(b[0]-x)/(b[0]-r[0]):top
 return Math.min(1,Math.max(top,left,right)+.004)
}
function readPanel(raw:XY[],rear:boolean){
 const ring=rear?flip(raw):raw
 const steps=ring.length>=29?24:8
 const extra=ring.length-steps-5
 if(extra<0||extra>2)return
 for(const right of [0,1]){
  const left=extra-right
  if(left<0||left>1)continue
  const points=ring.slice(3+right,4+right+steps).reverse()
  const first=points[0],last=points[steps]
  if(last[0]-first[0]<.026)continue
  if(!points.every(([x],i)=>close(x,first[0]+(last[0]-first[0])*i/steps)))continue
  const l=sideOpening(ring.at(-1)!,first,left?ring.at(-2):undefined)
  const r=sideOpening(ring[2],last,right?ring[3]:undefined)
  if(!(l>=0&&r>=0&&l<=.900001&&r<=.900001))continue
  const top=Math.max(ring.at(-1)![1],ring[2][1])
  if(points.some(p=>p[1]<=top+.002))continue
  const knots=points.filter((_,i)=>i%(steps/8)===0).map(p=>p[1])
  // Do not discard a manually moved intermediate point of a resampled hem.
  if(steps===24&&!smoothHem(knots,{ring,points,top}).every((y,i)=>close(y,points[i][1])))continue
  return {ring,points,knots,top,left:l,right:r}
 }
}

export function skirtLayout(t:Template){
 const a=t.assembly,r=t.sections
 if(!a||!r||!t.stitches||t.backPanels||t.finishes||t.bindings?.length||t.wrapEdges?.length)return
 const start=r.length-2
 if(!(a.mount==='pairedSkirt'&&start===0||a.mount==='pairedTop'&&start===2)||
    a.frames[start]?.name!=='lowerFront'||a.frames[start+1]?.name!=='lowerBack')return
 const front=readPanel(r[start],false),back=readPanel(r[start+1],true)
 if(!front||!back||!close(front.left,back.left)||!close(front.right,back.right))return
 const n=front.ring.length,m=back.ring.length
 const needed=new Set(['1,'+(m-2),'2,'+(m-3),(n-2)+',1',(n-1)+',0'])
 const waist=new Set<number>()
 for(const [a,b] of t.stitches){
  const [f,g]=a[0]<b[0]?[a,b]:[b,a]
  if(g[0]<start)continue
  if(f[0]<start){
   if(g[1]!== (g[0]===start?0:m-1))return
   waist.add(g[0])
  }else if(f[0]!==start||g[0]!==start+1||!needed.delete(f[1]+','+g[1]))return
 }
 if(needed.size||waist.size!==start)return
 return {start,front,back}
}
export type Layout=NonNullable<ReturnType<typeof skirtLayout>>
export type SkirtDraft={front:number[],back:number[],left:number,right:number}
export function initialSkirt(layout:Layout):SkirtDraft{
 const {front,back}=layout
 return {front:front.knots.slice(),back:back.knots.slice(),left:front.left,right:front.right}
}

// Piecewise cubic Hermite with a zero tangent at a direction change.
// Pinned endpoints and monotone spans prevent overshoot past the board.
export function smoothHem(y:number[],frame?:Frame){
 const result=[y[0]]
 function tangent(i:number){
  if(!i)return y[1]-y[0]
  if(i===y.length-1)return y[i]-y[i-1]
  const a=y[i]-y[i-1],b=y[i+1]-y[i]
  return a*b>0?2*a*b/(a+b):0
 }
 for(let i=0;i<y.length-1;i++){
  for(const t of [1/3,2/3]){
   const s=1-t
   const value=y[i]+(y[i+1]-y[i])*t*t*(3-2*t)+t*s*(s*tangent(i)-t*tangent(i+1))
   result.push(frame?Math.max(value,minimumHem(frame,(i+t)/8)):value)
  }
  result.push(y[i+1])
 }
 return result
}

export function skirtProfile(panel:Layout['front'],shape:Profile){
 const {knots,top}=panel
 const style={
  波浪摆:[0,.14,.32,.14,0,.14,.32,.14,0],
  双尖摆:[0,.23,.02,.21,.44,.21,.02,.23,0],
  偏锋摆:[0,.03,.07,.14,.26,.46,.58,.31,0],
  平摆:[0,0,0,0,0,0,0,0,0]
 }[shape]
 return knots.map((y,i)=>{
  if(!i||i===8)return y
  const baseline=knots[0]+(knots[8]-knots[0])*i/8
  return Math.max(minimumHem(panel,i/8),shape==='平摆'?baseline:y-(y-top)*style[i])
 })
}

export function editSkirt(t:Template,change:SkirtDraft){
 const layout=skirtLayout(t)
 if(!layout)throw Error('需要保留成对侧缝的双片裙装纸样')
 const {front,back,start}=layout
 if(t.marker?.edges?.some(e=>e.panel>=start)||t.grading?.points?.length)
  throw Error('此纸样已有逐边缝份或点级放码，请先在副本中移除对应设置')
 const {left,right}=change
 if(![left,right].every(v=>Number.isFinite(v)&&v>=0&&v<=.900001))throw Error('开衩比例超出范围')
 function split(corner:XY,hip:XY,amount:number):XY{
  return [corner[0]+amount*(hip[0]-corner[0]),corner[1]+amount*(hip[1]-corner[1])]
 }
 function rebuild(panel:Layout['front'],ys:number[]){
  const {ring,points,knots,top}=panel
  if(ys.length!==9||ys[0]!==knots[0]||ys[8]!==knots[8]||
     !ys.every(y=>Number.isFinite(y)&&y>top+.002&&y<=1))throw Error('请保留侧缝端点，裙摆不要越过臀线或画板')
  const first=points[0],last=points.at(-1)!
  const hem=ys.every((v,i)=>v===knots[i])?points:smoothHem(ys,panel).map((y,i):XY=>
   i===0?first:i===24?last:[first[0]+(last[0]-first[0])*i/24,y])
  const end=ring.at(-1)!
  return [...ring.slice(0,3),...(right?[split(last,ring[2],right)]:[]),
   ...hem.slice().reverse(),...(left?[split(first,end,left)]:[]),end]
 }
 const sections=t.sections!.slice()
 sections[start]=rebuild(front,change.front)
 sections[start+1]=flip(rebuild(back,change.back))
 const next=draftTemplate(t,structuredClone(sections))
 function mapEdge([id,index]:Edge):Edge{
  if(id<start)return [id,index]
  const old=t.sections![id].length
  return [id,index>=old-3?index+sections[id].length-old:index]
 }
 next.stitches=t.stitches!.map(([a,b])=>[mapEdge(a),mapEdge(b)])
 if(!skirtLayout(next))throw Error('下摆形状无法保留原接缝')
 return next
}
