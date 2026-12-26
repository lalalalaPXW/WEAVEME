import clipper from 'clipper-lib'
import {paperSide,type Project} from '../contracts'
import type {XY} from './drafting'

type T=Project['template']
type Piece={id:string,name:string,fabric:string,angle:number,net:XY[],cut:XY[],w:number,h:number,x:number,y:number}
const scale=1000
const fixed=(v:number)=>v.toFixed(3)

export function offsetPanel(points:XY[],amount:number):XY[]{
 if(!amount)return points.map(p=>[...p])
 const polygon=points.map(([x,y])=>({X:Math.round(x*scale),Y:Math.round(y*scale)}))
 if(!clipper.Clipper.Orientation(polygon))polygon.reverse()
 const engine=new clipper.ClipperOffset(2,.05*scale)
 engine.AddPath(polygon,clipper.JoinType.jtMiter,clipper.EndType.etClosedPolygon)
 const output:(typeof polygon)[]=[]
 engine.Execute(output,Math.round(amount*scale))
 if(output.length!==1||output[0].length<3||Math.abs(clipper.Clipper.Area(output[0]))<=Math.abs(clipper.Clipper.Area(polygon)))
  throw Error('缝份使轮廓分裂或闭合，请缩小缝份并检查内角')
 return output[0].map(p=>[p.X/scale,p.Y/scale])
}

// Rotate each grain to the roll axis before nesting. Work in physical
// units and reflect the back after rotating it. Never merge fabrics.
export type EdgeRule=NonNullable<NonNullable<T['marker']>['edges']>[number]
export function validateEdges(t:T){
 const used=new Set<string>()
 for(const {panel,node,a,b,rear} of t.marker?.edges??[]){
  const ring=(rear?t.backPanels:t)?.sections?.[panel],key=[rear,panel,node].join()
  if(!ring?.[node]||ring[node].join()!==a.join()||ring[(node+1)%ring.length].join()!==b.join()||used.has(key))
   throw Error('独立缝份对应的裁片边已变化或重复。请清除旧边设置再重设。')
  used.add(key)
 }
}
// Union the net, exterior edge strips and bounded convex joins on Clipper's
// integer grid. Concave joins are trimmed by the union. An edge can be a fold (0).
export function offsetEdges(ring:XY[],amounts:number[]):XY[]{
 if(amounts.length!==ring.length||amounts.some(v=>!Number.isFinite(v)||v<0||v>80))throw Error('每边缝份须在 0 至 80 mm 之间')
 if(amounts.every(v=>v===amounts[0]))return offsetPanel(ring,amounts[0])
 const integer=([x,y]:XY)=>({X:Math.round(x*scale),Y:Math.round(y*scale)})
 const sign=clipper.Clipper.Orientation(ring.map(integer))?1:-1
 const n=ring.length,shapes=[ring]
 const edges=ring.map(([x,y],i)=>{
  const [u,v]=ring[(i+1)%n],len=Math.hypot(u-x,v-y)
  if(len<.001)throw Error('边长过小，请检查毫米基准')
  const dx=(u-x)/len,dy=(v-y)/len,off=amounts[i]*sign
  const a:XY=[x+dy*off,y-dx*off],b:XY=[u+dy*off,v-dx*off]
  if(off)shapes.push([[x,y],[u,v],b,a])
  return {a,b,dx,dy}
 })
 for(let i=0;i<n;i++){
  const j=(i+1)%n,A=edges[i],B=edges[j]
  const cross=A.dx*B.dy-A.dy*B.dx
  if(sign*cross<1e-7||!amounts[i]||!amounts[j])continue
  const k=((B.a[0]-A.b[0])*B.dy-(B.a[1]-A.b[1])*B.dx)/cross
  const point:XY=[A.b[0]+A.dx*k,A.b[1]+A.dy*k],corner=ring[j]
  const join:XY[]=[corner,A.b]
  if(k>0&&(point[0]-B.a[0])*B.dx+(point[1]-B.a[1])*B.dy<0&&Math.hypot(point[0]-corner[0],point[1]-corner[1])<=2*Math.max(amounts[i],amounts[j]))join.push(point)
  join.push(B.a)
  shapes.push(join)
 }
 const paths=shapes.map(p=>{const x=p.map(integer);return clipper.Clipper.Orientation(x)?x:x.reverse()})
 const engine=new clipper.Clipper(),out:typeof paths=[]
 const fill=clipper.PolyFillType.pftNonZero
 if(!engine.AddPaths(paths,clipper.PolyType.ptSubject,true)||!engine.Execute(clipper.ClipType.ctUnion,out,fill,fill)||out.length!==1||out[0].length<3)
  throw Error('独立缝份产生分离或封闭区域，请复核内角与边距')
 return out[0].map(({X,Y})=>[X/scale,Y/scale])
}

export function cuttingPlan(t:T){
 const mm=t.referenceMm,settings=t.marker
 if(!mm||!settings||!t.sections)throw Error('请先设置画板毫米基准与排料参数')
 if(![mm.width,mm.height].every(v=>Number.isFinite(v)&&v>=10&&v<=50000))throw Error('画板尺寸需在 10–50000 mm 之间')
 const {allowance,roll,gap}=settings
 if(!(roll>=50&&roll<=10000&&gap>=0&&gap<=100&&allowance>=0&&allowance<=80))throw Error('请检查布幅、间距和缝份')
 validateEdges(t)
 const both=!!t.backPanels||!!t.wrapEdges?.length
 const pieces:Piece[]=[]
 for(const back of both?[false,true]:[false]){
  const side=paperSide(t,back)
  for(const [i,ring] of side.sections!.entries()){
   const attr=side.panelFabric?.[i],angle=attr?.angle??0
   const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
   const net=ring.map(([u,v]):XY=>{
    const x=u*mm.width,y=v*mm.height
    return [(back?-1:1)*(c*x+s*y),-s*x+c*y]
   })
   const margins=net.map(()=>allowance)
   for(const edge of settings.edges??[])if(edge.rear===(back&&!!t.backPanels)&&edge.panel===i)margins[edge.node]=edge.mm
   const cut=offsetEdges(net,margins)
   const xs=cut.map(pt=>pt[0]),ys=cut.map(pt=>pt[1])
   const left=Math.min(...xs),top=Math.min(...ys)
   const w=Math.max(...xs)-left,h=Math.max(...ys)-top
   const name=(both?back?'背片 ':'前片 ':'裁片 ')+(i+1)
   if(w>roll+.0001)throw Error(name+' 需要至少 '+Math.ceil(w)+' mm 布幅，请换布幅或调整经向')
   const local=([x,y]:XY):XY=>[x-left,y-top]
   pieces.push({id:(both?back?'B':'F':'P')+(i+1),name,fabric:attr?attr.kind+' '+(attr.color??'随整件色'):'随整件面料',
    angle,net:net.map(local),cut:cut.map(local),w,h,x:0,y:0})
  }
 }
 // First-fit decreasing height with conservative rectangular reservations.
 const groups=Array.from(new Set(pieces.map(p=>p.fabric))).map(fabric=>{
  const list=pieces.filter(p=>p.fabric===fabric).sort((a,b)=>b.h-a.h)
  const shelves:{x:number,y:number,h:number}[]=[]
  let length=0
  for(const p of list){
   let row=shelves.find(r=>r.x+p.w<=roll+.0001)
   if(!row){
    row={x:0,y:length+(shelves.length?gap:0),h:p.h}
    shelves.push(row);length=row.y+row.h
   }
   p.x=row.x;p.y=row.y;row.x+=p.w+gap
  }
  return {fabric,list,length}
 })
 const rows=[['布组','面料与参考色','编号','裁片','输入经向角度','左上 X mm','左上 Y mm','包围宽 mm','包围高 mm','本布组总长 mm']]
 groups.forEach(({fabric,list,length},i)=>list.forEach(p=>rows.push([String(i+1),fabric,p.id,p.name,String(p.angle),fixed(p.x),fixed(p.y),fixed(p.w),fixed(p.h),fixed(length)])))
 return {groups,settings,rows}
}

type Settings=NonNullable<T['marker']>
const markerKeys={'布幅':'roll','缝份':'allowance','片间距':'gap'} as const
export const markerWords=/布幅|缝份|片间距/
export function measureChange(text:string,settings?:Settings){
 const m=text.trim().match(/^(布幅|缝份|片间距)\s*(?:改成|改为|设为|换成|按|用|为)?\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|米|mm|cm|m)$/i)
 if(!m)throw Error('请写明项目、数值和单位，例如「布幅改成 150 厘米，缝份 10 毫米」。')
 if(!settings)throw Error('请在自由剪裁设置画板尺寸与排料，记入草稿并应用。')
 const value=Number((+m[2]*(/^(米|m)$/i.test(m[3])?1000:/厘米|cm/i.test(m[3])?10:1)).toFixed(6))
 return {...settings,[markerKeys[m[1] as keyof typeof markerKeys]]:value}
}
export function markerChanges(before:T,after:T){
 if(!after.marker||!before.marker)return []
 const changes=Object.entries(markerKeys).flatMap(([title,k])=>before.marker![k]===after.marker![k]?[]:
  [title+' '+before.marker![k]+' → '+after.marker![k]+' mm'])
 if(!changes.length)return changes
 const {groups}=cuttingPlan(after)
 return changes.concat(groups.map(g=>g.fabric+' · 估算排料 '+(g.length/1000).toFixed(3)+' 米'))
}
export function markerAnswer(t:T,revision:number,q:string,history:string[]){
 const base='工程修订 '+revision+' · 缝份 '
 const inherited=history.at(-1)?.startsWith(base)&&/^(那|如果|换成|改成|按)\s*(?:换成|改成)?\s*\d/.test(q)
 if(!markerWords.test(q)&&!/排料|几米布/.test(q)&&!inherited)return ''
 const simulate=/\d/.test(q)
 if(!simulate&&!/多少|哪些|当前|这件|本稿|几米|几组|几片/.test(q))return ''
 if(!t.marker||!t.referenceMm||!t.sections)return '当前修订没有完整的毫米排料信息。请先在自由剪裁设置画板基准与排料，记入草稿并应用。'
 const {roll,gap,allowance}=t.marker
 const title=base+allowance+' mm · 布幅 '+roll+' mm · 片间距 '+gap+' mm'+(t.marker.edges?.length?' · 独立缝份 '+t.marker.edges.length+' 边':'')
 let settings=t.marker
 try{
  let extra=''
  if(simulate){
   const parts=q.trim().replace(/^(?:那|如果|假如|按|试算)+/,'').replace(/[呢？?。！! ]+$/,'').split(/[,，、；;]/)
   const seen=new Set<string>()
   for(const part of parts){
    if(!/\d/.test(part)&&/几米|多少|能排|用量/.test(part))continue
    const input=part.trim().replace(/(?:时|的)?(?:排料)?(?:需要|要|用)?(?:几米布?|多少布|多少米)$/,'')
    const key=input.match(markerWords)?.[0]
    if(key&&seen.has(key))throw Error('请每次只指定一个'+key+'。')
    if(key)seen.add(key)
    settings=measureChange(input,settings)
   }
   extra='本次试算 · 缝份 '+settings.allowance+' mm · 布幅 '+settings.roll+' mm · 片间距 '+settings.gap+' mm。其余取工程值，未改动原稿。'
  }
  const {groups}=cuttingPlan({...t,marker:settings})
  let original:typeof groups|undefined
  if(simulate)try{original=cuttingPlan(t).groups}catch{original=undefined}
  const rows=groups.map((g,i)=>{
   const delta=original?(g.length-original[i].length)/1000:undefined
   return g.fabric+' · '+g.list.length+' 片 · 排料长约 '+(g.length/1000).toFixed(3)+' 米'+
    (delta===undefined?'':Math.abs(delta)<.0005?' · 与原稿相同':' · 比原稿'+(delta<0?'少 ':'多 ')+Math.abs(delta).toFixed(3)+' 米')
  })
  return [title,extra,...rows,'依据 · 当前裁片和经向的矩形包围框估算，未计对花、缩水及损耗。请复核后再购料。'].filter(Boolean).join('\n')
 }catch(e){return title+'\n无法计算用量。'+(e instanceof Error?e.message:'请复核版型')}
}

export function cuttingDxf(plan:ReturnType<typeof cuttingPlan>){
 const out:(string|number)[]=[999,'WEAVEME SAMPLE ONLY - MM - CUT AND NET LAYERS',0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 let handle=512
 for(const [i,group] of plan.groups.entries())for(const p of group.list){
  for(const [key,path] of [['NET',p.net],['CUT',p.cut]] as const){
   if(!plan.settings.allowance&&!plan.settings.edges?.some(e=>e.mm)&&key==='CUT')continue
   out.push(0,'LWPOLYLINE',5,(handle++).toString(16),100,'AcDbEntity',8,key+'_'+(i+1)+'_'+p.id,100,'AcDbPolyline',90,path.length,70,1)
   for(const [x,y] of path)out.push(10,fixed(i*(plan.settings.roll+50)+p.x+x),20,fixed(group.length-p.y-y))
  }
 }
 return [...out,0,'ENDSEC',0,'EOF',''].join('\r\n')
}
