import {profiles,interpolate} from './loft'
import {signedArea,type SectionPoint} from '../contracts'
import {ShapeUtils,Vector2,CatmullRomCurve3,BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {railFrames,widthAt,woven,type Located} from './rails'

function contours(item:Located){
 const s=item.row.section
 if(!s)return
 const winding=(r:SectionPoint[],ccw:boolean)=>(signedArea(r)>0)===ccw?r:r.slice().reverse()
 return {outer:winding(s.outer,true),hole:s.hole?winding(s.hole,false):[]}
}
const resolution=({row}:Located)=>row.loft?Math.max(200,Math.ceil((woven(row)?.cycles??0)*.24)*100):Math.max(144,(woven(row)?.cycles??0)*24)

// Transport an entire bundle along the editable centreline. A three-strand
// braid uses phase-shifted figure eights, so crossings alternate in depth.
export function strands(item:Located,base:string){
 const {path,row,scale}=item,braid=woven(row)
 const colors=[row.color??base,...row.repeatColors??[]]
 if(!braid)return [{item,color:colors[0]}]
 const steps=resolution(item),frames=railFrames(path,steps,row.reverseFrame)
 const origin=row.reverseFrame?steps:0
 const tangent=frames.tangents[origin],lateral=new Vector3(-tangent.y,tangent.x,0)
 const initial=Math.atan2(lateral.dot(frames.binormals[origin]),lateral.dot(frames.normals[origin]))+braid.phase*Math.PI/180
 const normal=Math.cos(initial),binormal=Math.sin(initial)
 const flat=braid.style==='平编',count=braid.strands
 const wire=flat?.27:.94/(1+1/Math.sin(Math.PI/count))
 const centers=path.getSpacedPoints(steps)
 if(path.closed)centers.pop()
 return Array.from({length:count},(_,k)=>{
  const points=centers.map((p,i)=>{
   const u=i/steps,angle=2*Math.PI*(k/count+(row.reverseFrame?1-u:u)*braid.cycles*(braid.reverse?-1:1))
   const radius=row.radius*scale*row.scale*widthAt(row,path.getUtoTmapping(u,0))*braid.spacing*(flat?.76:1-wire)
   const x=radius*Math.cos(angle),y=radius*(flat?.46*Math.sin(2*angle):Math.sin(angle))
   return p.clone().addScaledVector(frames.normals[i],normal*x-binormal*y).addScaledVector(frames.binormals[i],binormal*x+normal*y)
  })
  const strand=new CatmullRomCurve3(points,path.closed)
  strand.arcLengthDivisions=steps*3
  return {item:{...item,path:strand,row:{...row,radius:row.radius*wire}},color:colors[k%colors.length]}
 })
}

export function projectedStrands(item:Located,base:string){
 const strips:{z:number,d:string,color:string}[]=[]
 for(const s of strands(item,base)){
  sweptOutline(s.item,(d,z)=>strips.push({z,d,color:s.color}))
 }
 const paths:{color:string,d:string}[]=[]
 for(const strip of strips.sort((a,b)=>a.z-b.z)){
  const last=paths.at(-1)
  if(last?.color===strip.color)last.d+=strip.d
  else paths.push({color:strip.color,d:strip.d})
 }
 return paths
}
// Project each section's outermost points onto the screen normal. Keep
// adjacent strips in one opaque SVG path so crossings don't punch holes.
export function sweptOutline(item:Located,add?:(d:string,z:number)=>void){
 const steps=resolution(item),section=item.row.section
 const n=section?section.outer.length+(section.hole?.length??0):16
 const g=railSweep(item),p=g.attributes.position
 const edge=(i:number)=>{
  const t=item.path.getTangentAt(i/steps)
  let lo=Infinity,hi=-Infinity,a='',b=''
  for(let j=i*n;j<(i+1)*n;j++){
   const x=100*p.getX(j),y=100*p.getY(j)
   const d=t.x*y-t.y*x,point=x.toFixed(3)+' '+(-y).toFixed(3)
   if(d<lo){lo=d;a=point}
   if(d>hi){hi=d;b=point}
  }
  return [a,b]
 }
 let d='',last=edge(0)
 for(let i=1;i<=steps;i++){
  const next=edge(i===steps&&item.path.closed?0:i)
  const part='M'+last[0]+'L'+next[0]+'L'+next[1]+'L'+last[1]+'Z'
  if(add)add(part,item.path.getPointAt((i-.5)/steps).z)
  else d+=part
  last=next
 }
 g.dispose()
 return d
}

// Sweep an editable 16-ray section along the transported frame. Closed paths
// return to the starting profile and reuse its vertices at the last join.
export function railSweep(item:Located){
 const {path,row,scale}=item,steps=resolution(item)
 const frames=railFrames(path,steps,row.reverseFrame)
 const outline=contours(item)
 const polygon=outline?.outer.concat(outline.hole)
 const rim=outline?.outer.length??16,n=polygon?.length??16
 const positions:number[]=[],indexes:number[]=[],uv:number[]=[]
 const sections=path.closed?steps:steps+1
 const loft=row.loft?profiles(row):undefined
 for(let i=0;i<sections;i++){
  const u=i/steps,c=path.getPointAt(u),normal=frames.normals[i],binormal=frames.binormals[i]
  const mix=path.closed?.5-.5*Math.cos(2*Math.PI*u):u
  const station=loft?interpolate(loft,u*100):undefined
  const radius=(station?.gain??1)*row.radius*row.scale*scale*widthAt(row,path.getUtoTmapping(u,0))
  const turn=2*Math.PI*(row.reverseFrame?1-u:u)*(row.turns??0)+(station?.turn??0)*(row.reverseFrame?-1:1)*Math.PI/180
  const ca=Math.cos(turn),sa=Math.sin(turn)
  for(let j=0;j<n;j++){
   const start=row.profile?.[j]??1,end=row.endProfile?.[j]??start
   const r=radius*(station?.rays[j]??(start+(end-start)*mix))
   const x=polygon?radius*polygon[j][0]:r*Math.cos(j*Math.PI/8)
   const y=(polygon?radius*polygon[j][1]:r*Math.sin(j*Math.PI/8))*(station?.aspect??1)*(row.mode==='扁带'?.22:1)
   const p=c.clone().addScaledVector(normal,x*ca-y*sa).addScaledVector(binormal,x*sa+y*ca)
   positions.push(p.x,p.y,p.z);uv.push(u,j/n)
   if(i<steps){
    const next=(i+1)%sections,k=j+1===rim?0:j+1===n?rim:j+1
    const corner=outline?sections*n:0
    // Keep the original diagonal too, or faceted normals flip subtly on a twist.
    const a=row.reverseFrame?next:i,b=row.reverseFrame?i:next
    indexes.push(a*n+j,corner+a*n+k,b*n+j,corner+a*n+k,corner+b*n+k,b*n+j)
   }
  }
 }
 // A polygon edge needs its own normal on each side of a corner.
 // Keep arc-length joins shared so reflections stay smooth along the path.
 if(outline){
  for(let i=0;i<sections*n;i++){
   positions.push(positions[3*i],positions[3*i+1],positions[3*i+2])
   uv.push(uv[2*i],uv[2*i+1])
  }
 }
 if(!path.closed)for(const rear of [false,true]){
  const off=rear?steps*n:0,tip=row.reverseFrame?!rear:rear
  if(outline&&polygon){
   const toVectors=(r:SectionPoint[])=>r.map(([x,y])=>new Vector2(x,y))
   const faces=ShapeUtils.triangulateShape(toVectors(outline.outer),outline.hole.length?[toVectors(outline.hole)]:[])
   const start=positions.length/3
   polygon.forEach(([x,y],j)=>{
    positions.push(...positions.slice(3*(off+j),3*(off+j+1)));uv.push(.5+x/4,.5+y/4)
   })
   for(const [a,b,c] of faces)indexes.push(start+a,start+(tip?b:c),start+(tip?c:b))
   continue
  }
  const center=path.getPointAt(rear?1:0),id=positions.length/3
  positions.push(...center.toArray());uv.push(.5,.5)
  for(let j=0;j<n;j++){
   const v=new Vector3().fromArray(positions,3*(off+j))
   positions.push(...v.toArray());uv.push(.5+.5*Math.cos(j*Math.PI/8),.5+.5*Math.sin(j*Math.PI/8))
   const a=id+1+j,b=id+1+(j+1)%n
   indexes.push(id,tip?a:b,tip?b:a)
  }
 }
 const g=new BufferGeometry()
 g.userData.sweep={steps,size:n,rim}
 g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setIndex(indexes)
 g.setAttribute('uv',new Float32BufferAttribute(uv,2))
 g.computeVertexNormals()
 // Explicit tangents keep brushed highlights continuous across both UV wraps.
 const tangent:number[]=[]
 for(let i=0;i<sections;i++)for(let j=0;j<n;j++){
  const t=frames.tangents[i]
  tangent.push(t.x,t.y,t.z,1)
 }
 if(outline)for(let i=0;i<4*sections*n;i++)tangent.push(tangent[i])
 if(!path.closed)for(const i of [0,steps])for(let j=0;j<(polygon?n:n+1);j++){
  const t=frames.normals[i]
  tangent.push(t.x,t.y,t.z,1)
 }
 g.setAttribute('tangent',new Float32BufferAttribute(tangent,4))
 return g.scale(.01,.01,.01)
}
