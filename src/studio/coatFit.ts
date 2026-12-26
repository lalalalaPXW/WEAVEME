import {Vector3} from 'three'
import type {Project} from '../contracts'
import {armFrame,photoShoulders,type Projection} from '../modules/surface'
import {canWrap,coatEdges} from './wrapDraft'
import type {XY} from './drafting'

type Template=Project['template']
type Pose=Parameters<typeof photoShoulders>[0]
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

// An older hand-edited garment need not have a plan. Only use these
// landmarks on a recognised cut. Never use a project name to guess them.
export function coatChart(t:Template){
 if(t.photoFit||!canWrap(t))return
 const ring=t.sections![0],edges=coatEdges(ring)
 if(!edges.length)return
 const at=(i:number)=>ring[edges[0]===4?i:(27-i)%27]
 const hem=at(15)[1],waist=at(12)[1]
 if(hem<.58||hem>.99||waist<.33||waist>.43||at(19)[1]!==waist)return
 const length=hem<.71?'短':hem<.86?'中':'长'
 const arm=(indices:number[])=>{
  const pts=indices.map(at),sign=pts[0][0]>.5?1:-1
  return {sign,pts:pts.map(([x,y]):XY=>[(x-.5)*sign,y])}
 }
 const sleeves=[arm([5,6,7,8,9,10,11,12,13]),arm([26,25,24,23,22,21,20,19,18])]
 if(sleeves.some(({pts:[,,,a,b,,,w,h]})=>a[0]-b[0]<.045||b[1]<.37||b[1]>.64||a[1]<=.35||a[1]>=b[1]||h[1]<=w[1]))return
 return {length,hem,waist,sleeves}
}

// Split at the actual underarm, not a horizontal threshold. The cuff is
// diagonal on the pattern. Its two corners must reach the same arm station.
export type CoatTuning={leftArm?:number,rightArm?:number,cuffWidth?:number,shoulders?:number,collar?:number}
export function fitCoat(t:Template,joints:Pose,w:number,h:number,ease:number,length:number,
 offset={x:0,y:0},armLength=1,cuff=1,adjust:CoatTuning={}):Projection|undefined{
 const cut=coatChart(t),s=photoShoulders(joints,w,h)
 if(!cut||!s||joints.length<29)return
 const {width,dx,dz,span3D,sx,sy,partial}=s
 const pt=joints.map(j=>new Vector3(j.x*w,j.y*h,-j.z*w))
 const sz=(pt[11].z+pt[12].z)/2
 const hip=partial?new Vector3(sx,sy+1.45*width,sz):pt[23].clone().lerp(pt[24],.5)
 const torso=hip.y-sy
 if(torso<h*.075)return
 const ankle=Math.min(joints[27].visibility,joints[28].visibility)>.36?(pt[27].y+pt[28].y)*.5:hip.y+torso*1.55
 const bottom=cut.length==='短'?hip.y+width*.14:cut.length==='中'?mix(hip.y,ankle,.5):ankle
 if(bottom<=hip.y)return
 const top=sy-width*.245,belt=sy+torso*(cut.length==='短'?.61:.72)
 const reach=(cut.length==='短'?1.51:cut.length==='中'?1.76:1.95)*armLength
 const armReach=[adjust.leftArm??100,adjust.rightArm??100].map(value=>Math.min(2.1,reach*value/100)) as [number,number]
 const shoulderWidth=(adjust.shoulders??100)/100
 const lift=(adjust.collar??0)/100
 const cuffWidth=cuff*(adjust.cuffWidth??100)/100
 const arms=cut.sleeves.map(({sign,pts})=>{
  const joint=sign>0?11:12,a=pt[joint]
  const b=joints[joint+2].visibility>.38?pt[joint+2]:a.clone().add(new Vector3(0,.53*torso,0))
  const c=joints[joint+4].visibility>.38&&joints[joint+2].visibility>.38?pt[joint+4]:b.clone().addScaledVector(b.clone().sub(a),.87)
  const frame=armFrame([a,b,c],dx>=0?1:-1)
  const [shoulder,cap,upper,outer,inner,elbow,pit,waist,skirt]=pts
  const slope=(inner[1]-outer[1])/(outer[0]-inner[0])
  const distance=(x:number,y:number)=>y-shoulder[1]+slope*(x-shoulder[0])
  const span=distance(...outer)
  function edge(u:XY,v:XY,y:number){return mix(u[0],v[0],clamp((y-u[1])/(v[1]-u[1])))}
  function blend(x:number,y:number){
   if(y>inner[1]+.001)return 0
   const inside=y<=waist[1]?edge(pit,waist,y):edge(waist,skirt,y)
   const seam=y<=elbow[1]?edge(pit,elbow,y):edge(elbow,inner,y)
   const gap=Math.max(.085,seam-inside)
   const capWidth=Math.max(.002,pit[1]-y)
   return smooth((x-(inside+seam)*.5)/(gap+capWidth*.68)+.5)*smooth((y-.1)/.176)
  }
  const knots=[shoulder,cap,upper,outer].map(v=>distance(...v)/span)
  const outerX=(q:number)=>{
   const k=q<knots[1]?0:q<knots[2]?1:2
   return mix(pts[k][0],pts[k+1][0],clamp((q-knots[k])/(knots[k+1]-knots[k])))
  }
  const k=distance(...elbow)/span
  return {sign,frame,blend,station:(x:number,y:number)=>clamp(distance(x,y)/span),
   center:(q:number)=>(outerX(q)+mix(elbow[0],inner[0],clamp((q-k)/(1-k))))/2}
 })
 const project:Projection=(v,out)=>{
  const y=v.v
  const paper=y<=cut.waist?mix(top,belt,(y-.084)/(cut.waist-.084)):mix(belt,bottom,(y-cut.waist)/(cut.hem-cut.waist))
  const row=top+(paper-top)*length,k=clamp((row-sy)/torso)
  // Taper shoulder ease into the torso above the waist, keeping the belt fixed.
  const slope=1-smooth((y-.14)/.16)
  const spread=(2.84+.67*smooth((y-.146)/.206))*mix(1,shoulderWidth,slope)
  const x=v.x*width*ease*spread,z=v.z*width*ease*3.18
  out.x=mix(sx,hip.x,k)+(x*dx-z*dz)/span3D
  out.z=mix(sz,hip.z,k)+(x*dz+z*dx)/span3D
  out.y=row+v.x*spread*Math.max(-width*.45,Math.min(width*.45,pt[11].y-pt[12].y))*(1-k)
  const arm=arms[v.x*arms[0].sign>=0?0:1],u=Math.abs(v.x)
  out.y-=width*lift*slope*(1-smooth((u-.08)/.12))
  const weight=arm.blend(u,y)
  if(weight>0){
   const q=arm.station(u,y),{center,across,front}=arm.frame(q*armReach[arm.sign>0?0:1])
   // Allow room around the upper arm, then taper into the fitted cuff.
   const loft=1-smooth((q-.45)/.52)
   const lateral=arm.sign*((u-arm.center(q))*(2.77+.95*loft)+.055*loft)*width*ease*mix(1,cuffWidth,q*q)*mix(1,shoulderWidth,loft)
   const depth=v.z*width*(3.23+.47*loft)*ease*mix(1,cuffWidth,q*q)
   for(const axis of ['x','y','z'] as const)out[axis]=mix(out[axis],center[axis]+across[axis]*lateral+front[axis]*depth,weight)
  }
  out.x+=offset.x*width;out.y+=offset.y*width
 }
 project.detailScale=width*2.75*ease
 project.sleeveReach=reach
 project.armReach=armReach
 return project
}
