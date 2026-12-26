import * as T from 'three'
import {waistPoint,type GemCut} from '../contracts/gemCut'
type Cut='圆形'|'水滴'|'菱形'
export function girdle(cut:Cut,t:number,custom?:GemCut){
 if(custom)return new T.Vector2(...waistPoint(custom,t))
 const x=Math.cos(t),y=Math.sin(t)
 if(cut==='菱形'){
  const d=Math.abs(x)+Math.abs(y)
  return new T.Vector2(x/d,1.2*y/d)
 }
 return cut==='水滴'?new T.Vector2(x*(.85-.38*y),1.22*y+.18*y*y):new T.Vector2(x,y)
}

// All rings share indices. Crown and pavilion are staggered to break up highlights.
export function brilliant(radius:number,cut:Cut='圆形',custom?:GemCut){
 const pos:number[]=[],faces:number[]=[],n=16
 const table=(custom?.table??54)/100,crown=(custom?.crown??35)/100,depth=(custom?.pavilion??87)/100
 const rings=[[table,crown,0],[custom?table+(1-table)*.522:.78,custom?crown*.643:.225,.5],[1,.028,0],[1,-.028,0],[.58,custom?-depth*.448:-.39,.5]]
 rings.forEach(([r,z,phase],row)=>{
  for(let i=0;i<n;i++){
   const v=girdle(cut,2*Math.PI*(i+phase)/n,custom)
   pos.push(v.x*r*radius,v.y*r*radius,z*radius)
   if(!row)continue
   const a=(row-1)*n+i,b=(row-1)*n+(i+1)%n
   if(phase>rings[row-1][2])faces.push(a,a+n,b,b,a+n,b+n)
   else faces.push(a,a+n,b+n,a,b+n,b)
  }
 })
 const tip=pos.length/3
 pos.push(0,0,-depth*radius)
 for(let i=0;i<n;i++){
  if(i>0&&i<n-1)faces.push(0,i,i+1)
  faces.push(tip-n+i,tip,tip-n+(i+1)%n)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setIndex(faces)
 geo.computeVertexNormals()
 return geo
}

// Closed convex sections with a rolled rim, a shallow central vein and a lifted tip.
export function petal(index:number){
 const rows=48,cols=48,positions:number[]=[],indices:number[]=[],uv:number[]=[]
 const bend=.013*Math.sin(index*2.4)
 for(let i=0;i<=rows;i++){
  const t=(1-Math.cos(Math.PI*i/rows))*.5
  const y=.018+.45*t
  const envelope=Math.sqrt(Math.max(0,1-(2*t-1)**2))
  const radius=.114*envelope*(.49+.88*t)
  const center=.042+.046*Math.sin(5.7*t)+.067*t*t*t+bend*t*t
  const base=positions.length/3
  for(let j=0;j<cols;j++){
   const angle=2*Math.PI*j/cols
   const q=Math.cos(angle),s=Math.sin(angle),x=radius*q
   const rib=.009*Math.exp(-q*q*24)*envelope
   const thickness=.014*envelope*Math.sign(s)*Math.pow(Math.abs(s),.57)
   positions.push(x+.013*Math.sin(index*3)*t*t,y,center+rib+thickness+2.8*x*x+x*bend*12)
   uv.push(j/cols,t)
   if(!i)continue
   const a=base+j,b=base+(j+1)%cols
   if(i>1)indices.push(a-cols,a,b-cols)
   if(i<rows)indices.push(b-cols,a,b)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices)
 geo.computeVertexNormals()
 for(const row of [0,rows])for(let j=0;j<cols;j++)geo.attributes.normal.setXYZ(row*cols+j,0,row?1:-1,0)
 return geo
}
