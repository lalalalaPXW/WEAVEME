import {paperSide,type Project} from '../contracts'
import {panelLayout} from '../modules/surface'

export type Swatch=NonNullable<NonNullable<Project['template']['panelFabric']>[number]>

// Scan convert each panel separately. Texture coordinates stay in the flat
// pattern even while XPBD moves the triangles. Mirror the reverse only once.
export function weavePanels(t:Project['template'],rear:boolean,w:number,h:number,normal:Uint8Array,rough:Uint8Array){
 if(!t.panelFabric)return
 const {rings}=panelLayout(t)
 t.panelFabric.forEach((a,index)=>{
  if(!a)return
  const ring=rings[index]
  const angle=a.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
  const min=Math.max(0,Math.floor(Math.min(...ring.map(q=>q[1]))*h))
  const max=Math.min(h,Math.ceil(Math.max(...ring.map(q=>q[1]))*h))
  const reflection=rear?-1:1
  for(let j=min;j<max;j++){
   const y=(j+.5)/h,edges:number[]=[]
   for(let i=0;i<ring.length;i++){
    const [x0,y0]=ring[i],[x1,y1]=ring[(i+1)%ring.length]
    if((y0>y)!==(y1>y))edges.push(w*(x0+(y-y0)*(x1-x0)/(y1-y0)))
   }
   edges.sort((a,b)=>a-b)
   for(let k=1;k<edges.length;k+=2)for(let i=Math.max(0,Math.ceil(edges[k-1]-.5));i<Math.min(w,edges[k]-.5);i++){
    const slot=((rear?w-1-i:i)+j*w)*4
    const x=(i+.5)/w
    const u=1024*(x*c+y*s),v=1024*(y*c-x*s)
    let nx=0,ny=0,scale=.58,r=205
    switch(a.kind){
     case '牛仔斜纹':nx=.26*Math.sin(1.4*(u+v));ny=nx+.1*Math.cos(v*2);r=195;break
     case '缎面':nx=.062*Math.sin(u*2);r=78;scale=.2;break
     case '羊毛呢':nx=.29*Math.sin(1.7*u+Math.cos(2.1*v));ny=.31*Math.sin(1.6*v+Math.cos(2*u));r=242;break
     case '运动网眼':nx=.32*Math.sin(.83*u)*Math.cos(.83*v);ny=.32*Math.cos(.83*u)*Math.sin(.83*v);r=162;break
     case '绗缝尼龙':{
      const a=v*Math.PI/94
      ny=.22*Math.cos(a)*Math.tanh(9*Math.sin(a))
      nx=.12*Math.cos(.28*u)*Math.exp(-32*Math.sin(a)**2)
      r=115;scale=.34;break
     }
     case '亚麻混纺':nx=.23*Math.sin(1.39*u+.38*Math.sin(.32*v));ny=.22*Math.sin(1.39*v+.37*Math.cos(.31*u));r=218;break
     case '棉涤混纺':nx=.13*Math.sin(1.9*u);ny=.14*Math.sin(1.9*v);r=155;break
     default:nx=.15*Math.sin(1.64*u);ny=.15*Math.cos(1.64*v)
    }
    const gx=(normal[slot]-128)*scale/127+(nx*c-ny*s)*reflection
    const gy=(normal[slot+1]-128)*scale/127+nx*s+ny*c
    const length=127/Math.sqrt(1+gx*gx+gy*gy)
    normal[slot]=128+gx*length;normal[slot+1]=128+gy*length;normal[slot+2]=128+length
    const value=Math.max(15,Math.min(255,r+.32*(rough[slot+1]-209)))
    rough[slot]=rough[slot+1]=rough[slot+2]=value
   }
  }
 })
}

// The fill volume sits outside the solver surface and fades towards
// all cut edges. This avoids separating the sewn vertex pairs.
export function baffleField(t:Project['template'],uv:{getX:(i:number)=>number,getY:(i:number)=>number,count:number},reverse:(i:number)=>boolean):Float32Array|undefined{
 if(t.backPanels){
  const front=baffleField({...t,backPanels:undefined},uv,()=>false)
  const rear=baffleField(paperSide(t,true),uv,()=>true)
  if(!front&&!rear)return
  return Float32Array.from({length:uv.count},(_,i)=>(reverse(i)?rear:front)?.[i]??0)
 }
 if(!t.panelFabric?.some(a=>a?.kind==='绗缝尼龙'))return
 const heights=new Float32Array(uv.count),{rings}=panelLayout(t)
 t.panelFabric.forEach((a,piece)=>{
  if(a?.kind!=='绗缝尼龙')return
  const ring=rings[piece],angle=a.angle*Math.PI/180
  const co=Math.cos(angle),si=Math.sin(angle)
  for(let i=0;i<uv.count;i++){
   const u=uv.getX(i),v=uv.getY(i),x=reverse(i)?1-u:u
   let inside=false,d2=Infinity
   for(let j=0;j<ring.length;j++){
    const [x0,y0]=ring[j],[x1,y1]=ring[(j+1)%ring.length],dx=x1-x0,dy=y1-y0
    if((y0>v)!==(y1>v)&&x<x0+(v-y0)*dx/dy)inside=!inside
    const s=Math.max(0,Math.min(1,((x-x0)*dx+(v-y0)*dy)/(dx*dx+dy*dy||1)))
    d2=Math.min(d2,(x-x0-dx*s)**2+(v-y0-dy*s)**2)
   }
   if(!inside)continue
   const phase=Math.PI*1024*(v*co-x*si)/94
   heights[i]=.015*Math.min(1,Math.sqrt(d2)/.04)*Math.abs(Math.sin(phase))**.78
  }
 })
 return heights
}
