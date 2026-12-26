import {z} from 'zod'
const ordinate=z.number().min(-1.65).max(1.65)
const ring=z.array(z.tuple([ordinate,ordinate])).min(3).max(24)
export type SectionPoint=[number,number]
type P=SectionPoint
const cross=(a:P,b:P,c:P)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
function hit(a:P,b:P,c:P,d:P){
 if([0,1].some(i=>Math.max(a[i],b[i])<Math.min(c[i],d[i])||Math.min(a[i],b[i])>Math.max(c[i],d[i])))return false
 return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
export const signedArea=(r:P[])=>r.reduce((s,p,i)=>s+cross([0,0],p,r[(i+1)%r.length]),0)/2
function simple(r:P[]){
 if(r.length<3||r.length>24||Math.abs(signedArea(r))<.002)return false
 return r.every((a,i)=>{
  const b=r[(i+1)%r.length],prev=r[(i+r.length-1)%r.length]
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.02)return false
  if(Math.abs(cross(prev,a,b))<1e-9&&(prev[0]-a[0])*(b[0]-a[0])+(prev[1]-a[1])*(b[1]-a[1])>0)return false
  return !r.some((c,j)=>j>i+1&&(j+1)%r.length!==i&&hit(a,b,c,r[(j+1)%r.length]))
 })
}
export function sectionError({outer,hole}:{outer:P[],hole?:P[]}){
 if(!simple(outer))return '外轮廓需 3 至 24 点，不能自交、重合或过小'
 if(!hole)return ''
 if(!simple(hole))return '内孔需 3 至 24 点，不能自交、重合或过小'
 const [x,y]=hole[0]
 let inside=false
 for(let i=0;i<outer.length;i++){
  const a=outer[i],b=outer[(i+1)%outer.length]
  if(hole.some((c,j)=>hit(a,b,c,hole[(j+1)%hole.length])))return '内孔不能碰到外轮廓'
  if((a[1]>y)!==(b[1]>y)&&x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside
 }
 return inside?'':'内孔应在外轮廓里'
}
export const wireSection=z.strictObject({outer:ring,hole:ring.optional()}).refine(s=>!sectionError(s),'自绘截面或内孔无效')
