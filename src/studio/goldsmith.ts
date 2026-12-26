import {uid,type Part} from '../modules/garments'
import {girdle} from './Facets'
export type Piece=NonNullable<Part['pieces']>[number]
export type Mount=NonNullable<Piece['mount']>
export type XY=[number,number]
export const stones=[['蓝宝石','#2457bd'],['红宝石','#bc153b'],['祖母绿','#008664'],['紫晶','#9c55ca'],['黄晶','#efa630'],['白钻','#daefff']] as const
export function stoneShape(m:Mount,x:number,y:number,r:number){
 const a=m.spin*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 return Array.from({length:32},(_,i):XY=>{
  const p=girdle(m.cut,i*Math.PI/16,m.custom)
  return [x+r*(p.x*c-p.y*s),y-r*(p.y*c+p.x*s)]
 })
}
export function stone(mount:Mount,x:number,y:number,r:number,color:string,lift:number):Piece{
 return {id:uid(),material:'宝石',color,mount,gloss:95,shadow:32,depth:r,lift,points:stoneShape(mount,x,y,r)}
}
export function stoneCenter(b:Piece):XY{
 if(b.mount!.custom){
  const [u,v]=stoneShape(b.mount!,0,0,b.depth!)[0]
  return [b.points[0][0]-u,b.points[0][1]-v]
 }
 // The widest point of a teardrop is not its nominal radius.
 const [x,y]=b.points[0],[u,v]=b.points[16]
 return [(x+u)/2,(y+v)/2]
}
export function recut(b:Piece,mount:Mount,r:number):Piece{
 return {...b,mount,depth:r,points:stoneShape(mount,...stoneCenter(b),r)}
}
export function engraving(points:XY[],width:number):XY[]{
 if(points.length<2)throw Error('请在部件表面划出刻线')
 const along=(sign:number)=>points.map((p,i):XY=>{
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
  if(len<.1)throw Error('请避免刻线折返')
  return [p[0]-sign*dy*width/(2*len),p[1]+sign*dx*width/(2*len)]
 })
 return [...along(1),...along(-1).reverse()]
}
// Reject disconnected results instead of joining distant islands with a fabricated edge.
export function sliceMetal(b:Piece,a:XY,end:XY):Piece[]{
 const dx=end[0]-a[0],dy=end[1]-a[1],n=Math.hypot(dx,dy)
 if(b.inscription)throw Error('请先移除刻字再切割')
 if(n<2||b.mount||b.combine)throw Error('请在普通材料上画一条较长的切线')
 const side=([x,y]:XY)=>((x-a[0])*dy-(y-a[1])*dx)/n
 const parts:XY[][]=[[],[]]
 let count=0
 b.points.forEach((p,i)=>{
  const q=b.points[(i+1)%b.points.length],u=side(p),v=side(q)
  if(Math.abs(u)<.01)throw Error('切线过于靠近节点，请稍移一点')
  parts[Number(u>0)].push(p)
  if(u*v<0){
   const f=u/(u-v),cross:XY=[p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])]
   count++;parts.forEach(t=>t.push(cross))
  }
 })
 if(count!==2)throw Error('切线需要恰好穿过两条边，请调整角度')
 return parts.map(points=>({...b,id:uid(),points,profile:'直边',inscription:undefined}))
}
