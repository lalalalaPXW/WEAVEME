import {CubicBezierCurve,Vector2} from 'three'
import {uid,type Part} from '../modules/garments'
import {engraving,stoneCenter,stoneShape,type Mount,type Piece,type XY} from './goldsmith'

export type GemRow=NonNullable<Part['gemRows']>[number]
export type RowDraft={curve:XY[],follow:boolean,bySize?:boolean,stones:Piece[],rail?:Piece}
export const paths:Record<string,XY[]>={
 '弧线':[[-34,-11],[-17,20],[17,20],[34,-11]],
 '波浪':[[-36,5],[-18,-37],[18,37],[36,-5]],
 '直线':[[-35,0],[-12,0],[12,0],[35,0]],
 '戒肩':[[-26,-20],[-16,-39],[16,-39],[26,-20]]
}
export function rowAt(part:Part,id?:string){
 return id?part.gemRows?.find(r=>r.members.includes(id)||r.rail===id):undefined
}
function curveOf(curve:XY[]){
 const [a,b,c,d]=curve.map(q=>new Vector2(...q))
 return new CubicBezierCurve(a,b,c,d)
}
function tangent(c:CubicBezierCurve,t:number){
 const v=c.getTangentAt(t)
 return -Math.atan2(v.y,v.x)*180/Math.PI
}
const angle=(v:number)=>((v+540)%360)-180
// Allocate arc length according to the sum of neighbouring seat radii.
// With room to spare, distribute the remaining space evenly across gaps.
function fractions(c:CubicBezierCurve,stones:Piece[],bySize=false){
 const n=stones.length
 if(!bySize)return stones.map((_,i)=>i/(n-1))
 const radii=stones.map(b=>envelope({...b,points:stoneShape(b.mount!,0,0,b.depth!)}).radius)
 const steps=radii.slice(1).map((r,i)=>r+radii[i])
 const sum=steps.reduce((a,b)=>a+b,0),length=Math.max(c.getLength(),sum)
 const extra=(length-sum)/(n-1)
 let pos=0
 return [0,...steps.map((v,i)=>{
  pos+=v+extra
  return i===n-2?1:pos/length
 })]
}
export function newRail(color:string,lift:number):Piece{
 return {id:uid(),fixedLift:true,color,lift:Math.max(-15,lift-2),material:'金属',profile:'直边',depth:2,gloss:88,shadow:30,points:[]}
}
export function createRow(a:Part,selected?:Piece,row?:GemRow):RowDraft{
 if(row){
  const find=(id:string)=>a.pieces!.find(b=>b.id===id)!
  const curve=curveOf(row.curve)
  const t=fractions(curve,row.members.map(find),row.bySize)
  const stones=row.members.map((id,i)=>{
   const b=find(id),m=b.mount!
   return {...b,mount:{...m,spin:angle(m.spin-(row.follow?tangent(curve,t[i]):0))}}
  })
  return {curve:row.curve,follow:row.follow,bySize:row.bySize,stones,rail:row.rail?find(row.rail):undefined}
 }
 const ring=a.label==='戒指'
 const lift=selected&&!selected.mount&&!selected.combine?Math.min(25,(selected.lift??0)+(selected.depth??6)+1):ring?4:3
 const mount:Mount=selected?.mount??{cut:'圆形',metal:'#d6ae70',spin:0,claws:4}
 const color=selected?.mount?selected.color:'#1d6972'
 const stones=Array.from({length:7},(_,i):Piece=>({
  id:uid(),fixedLift:true,material:'宝石',color:i%2?'#daefff':color,mount,points:[],lift,
  gloss:95,shadow:32,depth:((ring?20:26)+4*(3-Math.abs(i-3)))/10
 }))
 return {curve:ring?paths.戒肩:paths.弧线,follow:true,stones,rail:newRail(mount.metal,lift)}
}
export function resizeRow(d:RowDraft,n:number){
 if(!Number.isInteger(n)||n<2||n>24)throw Error('每排可放 2 至 24 颗宝石')
 const stones=d.stones.slice(0,n)
 while(stones.length<n)stones.push({...stones[stones.length-2],id:uid()})
 return {...d,stones}
}
function railPoints(c:CubicBezierCurve,width:number){
 const points=engraving(c.getSpacedPoints(32).map(v=>[v.x,v.y]),width)
 // A tight hairpin may invert the sides of a swept strip.
 const side=(a:XY,b:XY,d:XY)=>(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0])
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length]
  for(let j=i+2;j<points.length;j++){
   const u=points[j],v=points[(j+1)%points.length]
   if(side(a,b,u)*side(a,b,v)<0&&side(u,v,a)*side(u,v,b)<0)throw Error('底托在急弯处折叠，请拉开控制点或关闭底托')
  }
 }
 return points
}
export function rowLayout(d:RowDraft){
 const c=curveOf(d.curve),length=c.getLength()
 if(length<2)throw Error('请拉开曲线的起点和终点')
 const ts=fractions(c,d.stones,d.bySize)
 const stones=d.stones.map((b,i)=>{
  const t=ts[i],center=c.getPointAt(t)
  const spin=angle(b.mount!.spin+(d.follow?tangent(c,t):0))
  const mount={...b.mount!,spin:Math.round(spin*100)/100}
  return {...b,mount,points:stoneShape(mount,center.x,center.y,b.depth!)}
 })
 const rail=d.rail&&{...d.rail,points:railPoints(c,Math.min(5,Math.max(1.2,Math.min(...stones.map(b=>b.depth!))*1.25)))}
 return {length,stones,rail}
}
function envelope(b:Piece){
 const [x,y]=stoneCenter(b)
 const radius=Math.max(...b.points.map(([u,v])=>Math.hypot(u-x,v-y)))
 return {x,y,radius:radius+b.depth!*(b.mount!.claws?.065:.13)}
}
// Plan-view bound for the girdle and seat. Negative means inspect, not a
// guaranteed intersection. Excludes prongs, height and the base geometry.
export function clearance(stones:Piece[],others:Piece[]=[]){
 const all=[...stones,...others.filter(b=>b.mount)].map(envelope)
 let min=Infinity,pair=[0,0]
 for(let i=0;i<stones.length;i++)for(let j=i+1;j<all.length;j++){
  const a=all[i],b=all[j],gap=Math.hypot(a.x-b.x,a.y-b.y)-a.radius-b.radius
  if(gap<min){min=gap;pair=[i+1,j+1]}
 }
 return {min,pair}
}
function shrink(d:RowDraft){
 const {stones}=rowLayout({...d,rail:undefined})
 const bounds=stones.map(envelope)
 let factor=1
 for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++){
  const a=bounds[i],b=bounds[j]
  factor=Math.min(factor,(Math.hypot(a.x-b.x,a.y-b.y)-.35)/(a.radius+b.radius))
 }
 if(factor<=0||stones.some(b=>b.depth!*factor<1))throw Error('间距不足，请减少颗数或拉长曲线')
 return {...d,stones:d.stones.map(b=>({...b,depth:Math.floor(b.depth!*factor*100)/100}))}
}
export function fitRow(d:RowDraft){
 let fitted=d
 for(let i=0;i<8;i++){
  fitted=shrink(fitted)
  if(clearance(rowLayout({...fitted,rail:undefined}).stones).min>=.33)return fitted
 }
 throw Error('弯曲过急，请调整曲线或减少颗数')
}
export function rowPatch(a:Part,d:RowDraft,row?:GemRow){
 if(a.locked||a.kind!=='brooch')throw Error('请选择可编辑的首饰')
 const {rail,stones,length}=rowLayout(d)
 const old=a.pieces??[],replace=new Set([...(row?.members??[]),row?.rail])
 const at=old.findIndex(b=>replace.has(b.id))
 const rest=old.filter(b=>!replace.has(b.id))
 const gap=clearance(stones,rest)
 const pieces=rest.slice()
 pieces.splice(at<0?pieces.length:at,0,...(rail?[rail]:[]),...stones)
 const next:GemRow={curve:d.curve,members:stones.map(b=>b.id),follow:d.follow,bySize:d.bySize,rail:rail?.id}
 const gemRows=row?a.gemRows!.map(r=>r===row?next:r):[...a.gemRows??[],next]
 const error=pieces.length>48?'整件最多 48 个部件，请减少颗数':pieces.some(b=>b.points.some(([x,y])=>!Number.isFinite(x+y)||Math.max(Math.abs(x),Math.abs(y))>50))?'轮廓超出白板，请向内移动或缩小宝石':''
 return {patch:{pieces,gemRows,widthMm:null},gap,length,error,stones,rail}
}
