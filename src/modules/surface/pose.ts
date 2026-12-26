import {teeProjection} from './tee'
import {limbTracks,torsoFraction} from './silhouette'
import {armFrame,sleeveLength} from './anatomy'
import {Vector3} from 'three'
import type {Vertex} from './mesh'
type Point={x:number,y:number,z:number}
type Joint=Point & {visibility:number}
export type Projection=((vertex:Vertex,out:Point)=>void)&{detailScale?:number,sleeveReach?:number,armReach?:readonly [number,number]}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))

// Landmark x/y are image fractions, depth is in image-width units, towards camera negative.
export function fitPose(joints:Joint[],w:number,h:number,cut:string,ease=1,length=1,armLength=1,cuff=1):Projection|undefined{
 if(joints.length<25||[11,12].some(i=>joints[i].visibility<.32))return
 const lower=cut==='cut8'||cut==='cut9'
 if(lower&&[23,24,25,26,27,28].some(i=>!joints[i]||joints[i].visibility<.32))return
 const pt=joints.map(j=>({x:j.x*w,y:j.y*h,z:-j.z*w}))
 const [left,right]=[pt[11],pt[12]]
 const sx=(left.x+right.x)/2,sy=(left.y+right.y)/2,sz=(left.z+right.z)/2
 const partial=Math.min(joints[23].visibility,joints[24].visibility)<.32
 const hx=partial?sx:(pt[23].x+pt[24].x)/2,hy=partial?sy+Math.hypot(left.x-right.x,left.z-right.z)*1.45:(pt[23].y+pt[24].y)/2
 const torso=Math.hypot(hx-sx,hy-sy)
 if(torso<.09*h||hy<=sy)return
 const dx=left.x-right.x,dz=(left.z-right.z)*(partial?.38:.78)
 const span=Math.hypot(dx,dz)
 if(span<.04*w)return
 const width=clamp(span,torso*.5,torso*.85)
 const cos=dx/span,sin=dz/span,roll=clamp((left.y-right.y)/width,-.48,.48)
 const sleeve=sleeveLength(cut)
 function arm(i:number){
  const shoulder=pt[i]
  const elbow=joints[i+2].visibility>.38?pt[i+2]:{...shoulder,y:shoulder.y+.53*torso}
  const wrist=joints[i+4].visibility>.38?pt[i+4]:{...elbow,y:elbow.y+.47*torso}
  return armFrame([shoulder,elbow,wrist].map(v=>new Vector3(v.x,v.y,v.z)),(i===11?1:-1)*(cos>=0?1:-1))
 }
 const arms=[arm(11),arm(12)]
 function torsoPoint(v:Pick<Vertex,'x'|'z'|'v'>,out:Point){
  const t=(v.v-.15)*length*(cut==='cut6'?2.05:1.46)
  const x=v.x*width*2.14*ease,z=v.z*width*2.16*ease
  out.x=mix(sx,hx,t)+x*cos-z*sin
  out.y=mix(sy,hy,t)+x*roll-width*.045
  out.z=sz*(1-t)+x*sin+z*cos
 }
 const tee=cut==='cut0'||cut==='cut3'?teeProjection(pt,joints.map(j=>j.visibility),span,cos,sin,ease,length,partial,armLength,cuff):undefined
 return (v,out)=>{
  if(v.tee&&tee)return tee(v,out)
  if(v.wear){
   const {rise,span:paperSpan,lower:skirt,sleeve}=v.wear
   const shoulder=skirt?width*.98:width*.97
   const scale=shoulder/paperSpan
   const t=skirt?1:clamp(rise*scale/torso,0,1)
   const x=v.x*scale*ease,z=v.z*scale*ease
   out.x=mix(sx,hx,t)+x*cos-z*sin
   out.y=(skirt?hy-width*.26:sy-width*.154)+rise*scale*length+x*roll*(1-t)
   out.z=(partial?sz:sz*(1-t))+x*sin+z*cos
   if(sleeve&&!v.wear.armhole){
    const sign=v.x>0?1:-1
    const run=Math.max(0,Math.abs(x)-.5*width),drop=Math.max(0,rise*scale)
    const reach=.62*run+.785*drop
    const blend=clamp(run/(width*.25),0,1)
    const {center,across,front}=arms[sign>0?0:1](clamp(reach/(torso*.54),0,2))
    const offset=.785*run-.62*drop
    for(const d of ['x','y','z'] as const){
     const at=center[d]+across[d]*offset+front[d]*z-(d==='y'?width*.105:0)
     const limit=width*(d==='z'?.24:d==='x'?.21:.5)
     out[d]+=blend*clamp(at-out[d],-limit,limit)
    }
   }
   return
  }
  if(lower){
   const leg=cut==='cut8'&&v.v>=.355
   const u=(v.v-.105)*length/.835
   const line=(i:number)=>{
    const k=u>.5?i+2:i,t=u*2-(u>.5?1:0)
    return {x:mix(pt[k].x,pt[k+2].x,t),y:mix(pt[k].y,pt[k+2].y,t),z:mix(pt[k].z,pt[k+2].z,t)}
   }
   const l=line(23),r=line(24),sign=Math.sign(v.x)
   const offset=leg?sign*Math.min(1,(v.v-.355)*6):0
   const x=(v.x-offset*.14)*width*1.8*ease,z=v.z*width*1.85
   out.x=mix(r.x,l.x,.5+.5*offset)+x*cos-z*sin
   out.y=mix(r.y,l.y,.5+.5*offset)-width*.22*(1-u)
   out.z=mix(r.z,l.z,.5+.5*offset)+x*sin+z*cos
   return
  }
  if(v.arm){
   const {center,across,front}=arms[v.arm>0?0:1](v.along!*Math.min(2,sleeve*clamp(armLength,.68,1.5)))
   const cap=v.cap?0:Math.max(0,1-v.along!*6)
   const radius=width*ease*mix(1,clamp(cuff,.72,1.35),v.along!**2)*(.206-.065*v.along!+(cut==='cut7'?.095*v.along!:0))*Math.sqrt(1-cap*cap)
   const u=v.across!*radius
   const depth=Math.sign(v.z)*Math.sqrt(Math.max(0,radius*radius-u*u))
   out.x=center.x+across.x*u+front.x*depth
   out.y=center.y+across.y*u+front.y*depth-width*(.05*(1-v.along!)+.124*cap)
   out.z=center.z+across.z*u+front.z*depth
   if(v.cap){
    // The old cap converged to a single point on the shoulder, leaving
    // a slit along the armhole. Start on the exact matching torso station.
    const x=out.x,y=out.y,z=out.z
    torsoPoint(v.cap,out)
    const t=Math.min(1,v.along!/.43),w=t*(2-t)
    out.x=mix(out.x,x,w);out.y=mix(out.y,y,w);out.z=mix(out.z,z,w)
   }
   return
  }
  torsoPoint(v,out)
 }
}
// Shared by the camera projection and the optional silhouette alignment.
export function photoShoulders(joints:Joint[],w:number,h:number){
 if(joints.length<25||Math.min(joints[11].visibility,joints[12].visibility)<.32)return
 const l=joints[11],r=joints[12]
 const partial=Math.min(joints[23].visibility,joints[24].visibility)<.32
 const sx=(l.x+r.x)*w/2,sy=(l.y+r.y)*h/2
 const dx=(l.x-r.x)*w,dz=(r.z-l.z)*w*(partial?.3:.65)
 const span3D=Math.hypot(dx,dz)
 const rise=(joints[23].y+joints[24].y)*h-2*sy
 const width=partial?span3D:clamp(span3D,rise*.24,rise*.48)
 if(!(span3D>=w*.035&&width>=w*.045))return
 return {sx,sy,dx,dz,width,span3D,partial}
}

// Photo meshes keep the original UVs. Fit their occupied area, excluding the
// transparent margin, and blend towards each limb near the corresponding cuff.
export function fitScreenshot(joints:Joint[],w:number,h:number,template:import('../../contracts').Project['template'],ease=1,length=1,offset={x:0,y:0}):Projection|undefined{
 const kind=template.photoFit??'upper',lower=kind==='lower'
 const ring=template.sections?.flat()
 if(!ring?.length||joints.length<29||[11,12,...(lower?[23,24]:[])].some(i=>joints[i].visibility<.32))return
 const xs=ring.map(a=>a[0]),ys=ring.map(a=>a[1])
 const x0=Math.min(...xs),y0=Math.min(...ys),rw=Math.max(...xs)-x0,rh=Math.max(...ys)-y0
 if(rw<.01||rh<.01)return
 const pt=joints.map(v=>({x:v.x*w,y:v.y*h,z:-v.z*w}))
 const [l,r]=[pt[11],pt[12]],sz=(l.z+r.z)/2
 const shoulders=photoShoulders(joints,w,h)
 if(!shoulders)return
 const {sx,sy,dx,dz,width,span3D,partial}=shoulders
 const hx=partial?sx:(pt[23].x+pt[24].x)/2,hy=partial?sy+width*1.45:(pt[23].y+pt[24].y)/2
 const torso=hy-sy
 if(torso<h*.075)return
 const ankles=Math.min(joints[27].visibility,joints[28].visibility)>.36?(pt[27].y+pt[28].y)*.5:hy+torso*1.55
 const top=lower?hy-width*.29:sy-width*.35
 const bottom=kind==='upper'?hy+width*.14:ankles
 if(bottom<=top)return
 const span=(lower?1.17:1.55)*ease*width
 const hz=partial?sz:(pt[23].z+pt[24].z)/2
 const fraction=kind==='upper'?torsoFraction(template.sections!,x0,y0,rw,rh):1
 const gain=clamp(.715/fraction-1,0,.32)
 const tracks=limbTracks(template.sections!,x0,y0,rw,rh,lower)
 // A shirt with distinct sleeves already includes the sleeve caps in its
 // measured width. Extra widening here gives a bulge just before the armpit.
 const flare=lower?0:kind==='upper'&&tracks.every(Boolean)?.06:.23
 const frames=tracks.map((track,side)=>{
  const i=(lower?23:11)+side
  if(!track||joints[i+2].visibility<.38||joints[i+4].visibility<.38)return
  return armFrame([i,i+2,i+4].map(k=>new Vector3(pt[k].x,pt[k].y,pt[k].z)),dx>=0?1:-1)
 })
 const smooth=(x:number)=>{const f=clamp(x,0,1);return f*f*(3-2*f)}
 const project:Projection=(v,out)=>{
  const u=(v.x+.5-x0)/rw-.5,t=(v.v-y0)/rh
  const y=top+t*(bottom-top)*length*(template.photoExtent??1),k=clamp((y-sy)/torso,0,1)
  const shoulder=flare*Math.exp(-(((y-sy)/(.25*width))**2))
  const edge=Math.abs(u),half=fraction*.5
  const extra=gain?gain*Math.min(edge,half)*clamp((.5-edge)/(.5-half),0,1)*smooth((t-.06)/.28):0
  const x=(u+Math.sign(u)*extra)*span*(1+shoulder),z=v.z*width*2.95/Math.max(.46,rw)
  out.x=mix(sx,hx,k)+(x*dx-z*dz)/span3D
  out.y=y+u*clamp(l.y-r.y,-width*.45,width*.45)*(1-k)
  out.z=mix(sz,hz,k)+(x*dz+z*dx)/span3D
  const side=u>0?0:1,track=tracks[side],frame=frames[side]
  if(track&&frame){
   // Blend into the sleeve before the armpit. Switching abruptly from
   // the elbow offset to the arm frame left a visible notch at the seam.
   const {inner,center:axis}=track.at(t)
   const fade=lower?smooth((t-track.start)/.115):smooth((t-track.start+.065)/.21)
   const weight=lower?fade:fade*smooth((Math.abs(u)-Math.abs(inner)+.02)/.04)
   if(weight>0){
    const along=lower?(y-hy)/(bottom-hy||1)*2:(y-sy)/torso*1.87
    const {center,across,front}=frame(clamp(along,0,2.35))
    const radius=Math.abs(axis-inner)
    const fullness=lower?1:clamp((.085-.018*clamp(along-1,0,1))/Math.max(.01,radius),1,1.42)
    const lateral=(u-axis)*span*fullness
    for(const d of ['x','y','z'] as const)out[d]=mix(out[d],center[d]+across[d]*lateral+front[d]*z,weight)
   }
   return
  }
  if(lower||kind==='overall'&&y>hy)return
  const i=u>0?11:12,elbow=pt[i+2],wrist=pt[i+4]
  if(joints[i+2].visibility<.36)return
  const f=clamp((y-sy)/torso*1.8,0,joints[i+4].visibility>.38?2:1)
  const weight=smooth((Math.abs(u)-.26)/.15)*smooth(f*2)*(kind==='overall'?smooth((hy-y)/(.22*torso)):1)
  const at=(axis:'x'|'z')=>f<1?mix(pt[i][axis],elbow[axis],f):mix(elbow[axis],wrist[axis],f-1)
  out.x+=weight*clamp(at('x')-pt[i].x-(hx-sx)*k,-width*.12,width*.12)
  out.z+=weight*clamp(at('z')-pt[i].z,-width*.16,width*.16)
 }
 // Calibrate only the garment. Hands, face and foreground stay in camera space.
 const shiftX=clamp(offset.x,-.35,.35)*width,shiftY=clamp(offset.y,-.35,.35)*width
 if(!shiftX&&!shiftY)return project
 return (v,out)=>{
  project(v,out)
  out.x+=shiftX;out.y+=shiftY
 }
}
