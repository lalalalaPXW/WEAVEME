import {hingeBlock,flexBlock} from '../contracts/hinge'
import {NURBSCurve} from 'three/examples/jsm/curves/NURBSCurve.js'
import {CatmullRomCurve3,Vector3,Vector4,Matrix4,Quaternion,Euler} from 'three'
import type {Part} from '../modules/garments'

export type Rail=NonNullable<Part['rails']>[number]
export type Point=Rail['nodes'][number]
export const earType=(name?:string)=>name==='耳坠'||name==='耳钉'
export const starts=['素环','开口弧','垂链','曲线','扁带','串珠'] as const
const rad=Math.PI/180
export type Braid=NonNullable<Rail['braid']>
export const braidDefaults:Braid={style:'绞线',strands:3,cycles:8,spacing:1,phase:0,reverse:false}
export function woven(r:Rail){return r.mode==='圆线'||r.mode==='扁带'?r.braid:undefined}
export function newRail(name:string,rows:Rail[]=[],parent=-1):Rail{
 const base=rows[parent]
 const loop=['素环','串珠'].includes(name)
 const mode=name==='垂链'?'链条':name==='串珠'||name==='扁带'?name:'圆线'
 const nodes:Point[]=loop||name==='开口弧'?Array.from({length:12},(_,i)=>{
  const a=rad*(loop?i*30:30+i*300/11)
  return [Math.round(Math.sin(a)*35)||0,-Math.round(Math.cos(a)*35)||0,0]
 }):name==='垂链'?[[0,-36,0],[0,0,0],[0,36,0]]:[[-29,-30,0],[10,-16,5],[-10,16,-5],[29,30,0]]
 return {mode,nodes,parent,...(base&&(base.mode==='链条'||mode==='链条')?{joinRadius:.45}:{}),at:base?.closed ? .5 : 1,closed:loop,radius:mode==='串珠'?4:mode==='扁带'?4.5:2,scale:base ? .45 : 1,angle:0,
  count:loop?26:10,aspect:.62,side:base?.side??'双侧',finish:mode==='串珠'?'珍珠':'金属'}
}
export function issue(rows:Rail[]){
 if(!rows.length)return '请画一条路径或添加部件'
 for(const [i,r] of rows.entries()){
  if(r.bendLimit!==undefined&&flexBlock(rows,i))return flexBlock(rows,i)
  if(r.swingLimit!==undefined){
   if(!Number.isFinite(r.swingLimit)||r.swingLimit<5||r.swingLimit>60)return '摆动上限为 5 至 60 度'
   const block=hingeBlock(rows,i)
   if(block)return block
  }
  if(r.pinEnd&&(r.closed||r.endAt!==undefined))return '终点定位仅适用于没有双端连接的开放路径'
  const end=rows[r.endParent??r.parent]
  if(r.endParent!==undefined&&(r.endAt===undefined||r.endParent>=i||!end||end.side!=='双侧'&&end.side!==r.side))return '检查第 '+(i+1)+' 条路径的末端挂接和连接侧'
  if(r.endAt!==undefined&&(r.closed||r.parent<0||end===rows[r.parent]&&(Math.abs(r.endAt-r.at)<.001||end?.closed&&Math.abs(r.endAt-r.at)>.999)))return '请将开放路径的两端挂在不同位置'
  if(r.loft?.some((s,j)=>r.loft!.some((other,i)=>i!==j&&s.at===other.at)||r.closed&&s.at===50))return '请错开放样位置，闭环的 50% 留给半程截面'
  if(r.closed&&r.nodes.length<3)return '闭合至少需要三个节点'
  if(r.closed&&r.mode==='链条'&&r.count%2)return '闭合链条需要偶数节'
  if(r.parent>=i||r.parent>=0&&rows[r.parent].side!=='双侧'&&rows[r.parent].side!==r.side)return '检查第 '+(i+1)+' 条路径的连接侧'
  if(r.nodes.some(([x,y,z],j)=>{
   const prev=r.nodes[j-1]??(r.closed?r.nodes.at(-1):undefined)
   return prev&&Math.hypot(x-prev[0],y-prev[1],z-prev[2])<.1
  }))return '路径 '+(i+1)+' 有相邻点重合，请拖开节点'
 }
 return ''
}
// Copy a complete branch. Anchor by arc length and remap its descendants,
// so moving the carrier later still drives every copy.
export function arrayBranch(rows:Rail[],index:number,count:number,span:number,rotate:boolean){
 const root=rows[index],parent=rows[root.parent]
 if(!parent||count<2||!Number.isInteger(count)||!Number.isFinite(span)||!span)throw Error('请先选定挂接分支、数量和分布范围')
 const ids=new Set([index])
 rows.forEach((r,i)=>{if(ids.has(r.parent)||r.endParent!==undefined&&ids.has(r.endParent))ids.add(i)})
 if(rows.length+ids.size*(count-1)>12)throw Error('连同子路径最多 12 条，请减少数量')
 const result=rows.slice()
 const offset=(u:number,carrier=parent)=>{
  if(!carrier.closed&&(u<0||u>1))throw Error('超出上级曲线范围，请调整挂点或缩短分布范围')
  return carrier.closed?(u%1+1)%1:u
 }
 for(let i=1;i<count;i++){
  const d=span*i/(parent.closed&&Math.abs(span)===1?count:count-1)
  const map=new Map<number,number>()
  for(const j of ids){
   const r=structuredClone(rows[j])
   if(j===index){
    r.at=offset(r.at+d)
    if(r.endAt!==undefined)r.endAt=offset(r.endAt+d,rows[r.endParent??r.parent])
    if(rotate)r.angle=((r.angle+360*d+540)%360)-180
   }else{
    r.parent=map.get(r.parent)??r.parent
    if(r.endParent!==undefined)r.endParent=map.get(r.endParent)??r.endParent
   }
   map.set(j,result.length);result.push(r)
  }
 }
 const error=issue(result)
 if(error)throw Error(error)
 return result
}
export function removeRail(rows:Rail[],index:number){
 return rows.filter((_,i)=>i!==index).map(r=>{
  const next={...r}
  if(r.parent===index){
   next.parent=-1;delete next.pinEnd;delete next.endParent;delete next.endAt;delete next.joinRadius;delete next.swingLimit;delete next.bendLimit
  }else{
   if(r.parent>index)next.parent--
   if(r.endParent===index){delete next.endParent;delete next.endAt}
   else if(r.endParent!==undefined&&r.endParent>index)next.endParent=r.endParent-1
  }
  return next
 })
}
// Retain the original curve parameterisation for attachment, width and
// sampling. At zero smoothness the incoming and outgoing chords form a corner.
class DrawnCurve extends CatmullRomCurve3{
 constructor(points:Vector3[],row:Rail){
  super(points,row.closed)
  this.weights=row.smoothness
  if(row.nurbs&&points.length>=2){
   const n=points.length,d=Math.min(3,n-1)
   const controls=points.map((p,i)=>new Vector4(p.x,p.y,p.z,row.nurbs![i]))
   if(row.closed){
    // Periodic uniform knots, end d controls wrap back to the start.
    // Translate the whole closed curve to keep its mounting point fixed.
    const offset=row.reverseFrame&&d===2?0:Math.floor(d/2)
    const periodic=Array.from({length:n+d},(_,i)=>controls[(n+i-offset)%n])
    this.spline=new NURBSCurve(d,Array.from({length:n+2*d+1},(_,i)=>i),periodic,d,n+d)
    this.shift=points[0].clone().sub(this.spline.getPoint(0))
   }else{
    const knots=Array.from({length:n+d+1},(_,i)=>Math.max(0,Math.min(n-d,i-d)))
    this.spline=new NURBSCurve(d,knots,controls)
   }
  }
 }
 private spline?:NURBSCurve
 private shift=new Vector3()
 weights?:number[]
 override getPoint(t:number,target=new Vector3()){
  if(this.spline)return this.spline.getPoint(t,target).add(this.shift)
  const q=super.getPoint(t,target)
  if(!this.weights)return q
  const n=this.points.length,segments=this.closed?n:n-1
  const k=Math.min(segments-1,Math.floor(t*segments)),u=t*segments-k,j=(k+1)%n
  const weight=this.weights[k]+(this.weights[j]-this.weights[k])*u
  if(weight<1)q.multiplyScalar(weight).addScaledVector(this.points[k],(1-u)*(1-weight)).addScaledVector(this.points[j],u*(1-weight))
  return q
 }
}
export function layout(rows:Rail[],label?:string){
 const paired=earType(label)
 const paths:CatmullRomCurve3[]=[]
 for(const r of rows){
  const pts=r.nodes.map(([x,y,z])=>new Vector3(x,-y,z).multiplyScalar(r.scale))
  const pivot=r.parent<0?new Vector3():pts[r.pinEnd?pts.length-1:0].clone()
  const anchor=paths[r.parent]?.getPointAt(r.at)??new Vector3()
  const rotation=new Quaternion().setFromEuler(new Euler((r.pitch??0)*rad,(r.tilt??0)*rad,-r.angle*rad,'ZYX'))
  for(const p of pts)p.sub(pivot).applyQuaternion(rotation).add(anchor)
  if(r.endAt!==undefined&&r.parent>=0){
   // Distribute the endpoint change along the drawn chord, keeping local bends.
   const delta=paths[r.endParent??r.parent].getPointAt(r.endAt).sub(pts.at(-1)!)
   pts.forEach((p,i)=>p.addScaledVector(delta,i/(pts.length-1)))
  }
  paths.push(new DrawnCurve(pts,r))
 }
 // Both ear sides share a scale. Their first independent strand defines the piercing.
 let scale=paired ? .58 : 1
 const list=(paired?[-1,1]:[0]).flatMap(side=>{
  const keep=rows.map((r,i)=>r.side==='双侧'||(side<0?'左侧':'右侧')===r.side?i:-1).filter(i=>i>=0)
  const root=new Vector3(side*22,label==='耳坠'?32:0,0)
  const origin=label==='耳坠'&&keep.length?paths[keep[0]].points.at(rows[keep[0]].pinEnd?-1:0)!:new Vector3()
  return keep.map(i=>{
   const row=rows[i],curve=new DrawnCurve(paths[i].points.map(p=>p.clone().sub(origin).multiply(new Vector3(side||1,1,1))),row)
   const pad=row.mode==='链条'?curve.getLength()/row.count*.85*Math.max(1,...row.motif??[]):row.radius*Math.max(1,...row.widths??[])*Math.max(1,...row.profile??[],...row.endProfile??[],...row.section?.outer.map(([x,y])=>Math.hypot(x,y))??[])*row.scale*Math.max(1,...row.loft?.map(v=>v.gain*Math.max(1,v.aspect)*Math.max(1,...v.rays))??[])*(woven(row)?1.6:1)
   for(const v of curve.getPoints(96)){
    scale=Math.min(scale,(paired?21:48)/(Math.abs(v.x)+pad),(48-Math.sign(v.y)*root.y)/(Math.abs(v.y)+pad))
   }
   return {i,row,curve,root,side}
  })
 })
 return list.map(item=>{
  const {curve,root}=item
  const path:CatmullRomCurve3=new DrawnCurve(curve.points.map(p=>p.clone().multiplyScalar(scale).add(root)),item.row)
  return {...item,path,scale}
 })
}
export type Located=ReturnType<typeof layout>[number]
// Start parallel transport at the same physical end even if the designer
// flipped the control order. Restarting from the other tangent changes the
// initial normal, particularly for asymmetric sections and non-planar rails.
export function railFrames(path:CatmullRomCurve3,n:number,reverse?:boolean){
 if(!reverse)return path.computeFrenetFrames(n,path.closed)
 const frames=path.computeFrenetFrames.call({
  getTangentAt:(u:number,to:Vector3)=>path.getTangentAt(1-u,to).negate()
 },n,path.closed)
 frames.normals.reverse();frames.binormals.reverse();frames.tangents.reverse()
 return frames
}
// Adjacent link planes alternate by 90 degrees in a transported frame.
export function pattern({path,row,scale}:Located){
 const n=row.count,step=path.getLength()/n,rx=.68*step,ry=rx*row.aspect
 const frames=railFrames(path,n*2,row.reverseFrame)
 const radius=Math.min(ry*.36,step*.18)*Math.sqrt(row.radius/6)
 const instances=Array.from({length:n},(_,i)=>{
  const k=row.reverseFrame?n-1-i:i
  const j=2*i+1,t=frames.tangents[j],u=frames.normals[j].clone().applyAxisAngle(t,.62+k%2*Math.PI/2)
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(t,u,new Vector3().crossVectors(t,u)))
  return {center:path.getPointAt(j/(2*n)),q}
 })
 return {rx,ry,radius:row.mode==='链条'?radius:row.radius*scale*row.scale,instances}
}
export function widthAt(row:Rail,t:number){
 if(!row.widths)return 1
 const u=t*(row.nodes.length-(row.closed?0:1)),i=Math.floor(u),k=u-i
 const a=row.widths[i%row.widths.length],b=row.widths[(i+1)%row.widths.length]
 return a+(b-a)*k*k*(3-2*k)
}
export function oval(rx:number,ry:number,motif?:number[]){
 if(motif)return motif.map((r,i)=>new Vector3(r*rx*Math.cos(i*Math.PI/8),r*ry*Math.sin(i*Math.PI/8),0))
 return Array.from({length:24},(_,i)=>new Vector3(rx*Math.cos(i*Math.PI/12),ry*Math.sin(i*Math.PI/12),0))
}
export function line(points:Vector3[]){
 return points.map(({x,y},i)=>(i?'L':'M')+x.toFixed(3)+' '+(-y).toFixed(3)).join('')
}
