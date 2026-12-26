import type {Project} from './index'
type Point=[number,number]
export type Seam=NonNullable<Project['parts'][number]['seams']>[number]
// Resolve the horizontal colour break in the current body charts. Never
// treat the extra neck stations or the sleeve outlines as a side seam.
export function paperHem(t:Project['template'],rear:boolean){
 const face=rear&&t.backPanels?t.backPanels:t
 const f=face.finishes,rings=face.sections
 if(!f||!rings||!f.hem.length)return 0
 return Math.min(...f.hem.flatMap(([i,j])=>{
  const r=rings[i]
  return [r?.[j]?.[1]??0,r?.[(j+1)%r.length]?.[1]??0]
 }))
}
export function paperSplice(t:Project['template'],s:Seam){
 const rear=s.side==='back',face=rear&&t.backPanels?t.backPanels:t
 const f=face.finishes,rings=face.sections,hem=paperHem(t,rear)
 if(!f||!rings||!hem)return
 if(s.curve.some(y=>y<.2||y>hem-.025))return
 const bodies=rings.filter((_,i)=>f.zones[i]===0)
 const [a,b,c,d]=s.curve,seam:Point[]=[]
 for(let i=0;i<=48;i++){
  const u=i/48,v=1-u,y=a*v**3+3*b*u*v*v+3*c*u*u*v+d*u**3
  let left=1,right=0
  for(const ring of bodies)ring.forEach(([x,h],j)=>{
   const [z,k]=ring[(j+1)%ring.length]
   if((h>y)===(k>y))return
   const hit=x+(z-x)*(y-h)/(k-h),at=rear?1-hit:hit
   left=Math.min(left,at);right=Math.max(right,at)
  })
  if(right-left<.001)return
  seam.push([v*left+u*right,y])
 }
 const bottom:Point[]=[[0,a],...seam,[1,d],[1,1],[0,1]]
 return {seam,bottom}
}

export function panels(outline:Point[],curve:Seam['curve']){
 function edge(y:number,left:boolean){
  const [a,b]=left?(y<.39?[outline[0],outline.at(-1)!]:[outline.at(-1)!,outline.at(-2)!]):(y<.39?[outline[4],outline[5]]:[outline[5],outline[6]])
  return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])
 }
 const [a,b,c,d]=curve
 const seam=Array.from({length:49},(_,i):Point=>{
  const u=i/48,v=1-u,y=a*v**3+3*b*u*v*v+3*c*u*u*v+d*u**3
  return [v*edge(y,true)+u*edge(y,false),y]
 })
 const top=[...outline.slice(0,5),...(d>.39?[outline[5]]:[]),...seam.slice().reverse(),...(a>.39?[outline.at(-1)!]:[])]
 const bottom=[...seam,...(d<.39?[outline[5]]:[]),...outline.slice(6,-1),...(a<.39?[outline.at(-1)!]:[])]
 return {seam,top,bottom}
}
