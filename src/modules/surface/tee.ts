import type {Projection} from './pose'
type Point={x:number,y:number,z:number}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k

// The sleeve begins on an open armhole, wraps around the upper arm and ends
// on an angled cuff. Both halves share the same shoulder and underarm rails.
export function teeProjection(pt:Point[],visible:number[],width:number,cos:number,sin:number,ease:number,length:number,partial:boolean,sleeveLength=1,cuffWidth=1):Projection{
 const [l,r]=[pt[11],pt[12]]
 const sx=(l.x+r.x)/2,sy=(l.y+r.y)/2,sz=(l.z+r.z)/2
 const roll=clamp((l.y-r.y)/width,-.34,.34)
 const sway=partial?0:clamp(((pt[23].x+pt[24].x)/2-sx)/width,-.32,.32)
 const high=partial?1.46:clamp(((pt[23].y+pt[24].y)/2-sy)/width,1.12,1.68)
 const sleeve=(side:number)=>{
  const i=side>0?11:12
  const dx=side*(pt[i+2].x-pt[i].x)*Math.sign(cos)/width,dy=(pt[i+2].y-pt[i].y)/width
  const trust=clamp((visible[i+2]-.32)/.4,0,1)*clamp(Math.hypot(dx,dy)*4,0,1)
  // Reduce the influence of elbows pointing toward the lens.
  const projected=Math.hypot(dx,dy)
  const angle=lerp(.13,clamp(Math.atan2(dx,dy),-.26,2.35),trust*clamp((projected-.07)/.19,0,1))
  const depth=clamp((pt[i+2].z-pt[i].z)/width,-.3,.36)*trust
  const reach=clamp(sleeveLength,.68,1.5)*lerp(1,clamp(projected/.68,.72,1.1),trust*.72)
  return {run:Math.sin(angle),drop:Math.cos(angle),depth,reach}
 }
 const arms=[sleeve(1),sleeve(-1)]
 return (v,out)=>{
  const {face,row,lateral}=v.tee!
  const side=v.arm||Math.sign(v.x)
  const b=clamp((row-.15)/.24,0,1)
  const rim=Math.sin(b*Math.PI)
  const edge=(.275-.023*b)*2.02
  const fraction=v.arm?side:lateral
  const rise=v.arm?row:v.v
  const drift=clamp((row-.15)/.65,0,1)
  let x=(v.arm?side*edge:v.x*2.02)*ease
  let y=-.144+(rise-.15)*1.94+Math.max(0,rise-.39)*(high*1.46*length-1.94)
  // The cross section only closes below the armhole. Match its depth and
  // its two seam endpoints on both UV charts, including when the arms lift.
  const profile=Math.sqrt(Math.max(0,1-fraction*fraction))
  const dome=(.225+.03*Math.sin(6*row))*clamp(.5+6*(row-.075),.5,1)
  const front=face*Math.hypot(profile*dome,.143*rim*fraction)
  // Broad folds fan away from each underarm. Taper to zero at the seam.
  const arm=arms[side>0?0:1]
  const reach=clamp(arm.run+.45*arm.depth,-.28,1)
  const crease=row-.405-(.25-Math.abs(v.x))*(.62+.42*reach+.08*side)-.035*reach
  const fold=(.021+.009*reach)*Math.sin(53*crease)*Math.exp(-65*crease*crease-95*(Math.abs(v.x)-.2)**2)
  const drape=.013*Math.sin(57*v.x+3*Math.sin(5*row)+side)*drift
  const pull=rise-.335+Math.abs(v.x)*.47+.042*reach
  const tension=.009*Math.sin(69*pull)*Math.exp(-90*pull*pull-40*(Math.abs(v.x)-.23)**2)
  const collar=.075+.091*Math.max(0,1-(v.x/.108)**2)**.66
  const binding=Math.abs(v.x)<.115?.005*Math.exp(-(((rise-collar-.014)/.011)**2)):0
  let z=front+(v.arm?0:profile*(v.z*.16+face*(fold+drape+tension+binding)))
  if(!v.arm)y+=Math.max(0,(row-.39)/.54)**2*(.012*Math.sin(8*lateral+1)-.05*reach*lateral*lateral)
  if(v.arm){
   const {run,drop,depth,reach:extension}=arms[side>0?0:1]
   const a=lateral,t=v.along!,q=1-t,round=Math.sqrt(Math.max(0,1-a*a))
   const cuff=clamp(cuffWidth,.72,1.35)
   const hem=.185*ease*cuff
   const sag=.035*extension*run*run*(1-a)*.5
   const cx=.568*ease+.41*run*extension+hem*drop*a
   const cy=.443*drop*extension-hem*run*a-.038*a+.009*round*face+sag
   const outer=(a+1)*.5
   const mx=lerp(.426,.718,outer)*ease+.19*run*extension
   const my=lerp(.385,-.132,outer)-.185*run+.21*drop*(extension-1)
   x=side*(edge*ease*q*q+2*t*q*mx+t*t*cx)
   y=y*q*q+2*t*q*my+t*t*cy
   const crease=.045*Math.sin(12*t+3*b)+.031*Math.sin(19*t-5*b+reach)*b
   const band=.005*Math.exp(-(((t-.95)/.04)**2))
   z=lerp(front,face*round*.139*cuff,t)+depth*t*.56*extension+face*round*(crease*t*q+band)
  }
  const weight=v.arm?1-v.along!:1
  out.x=sx+width*(x*cos-z*sin+sway*drift*weight)
  out.y=sy+width*(y+roll*clamp(x,-.5,.5)*(1-drift*weight))
  out.z=sz+width*(x*sin+z*cos)
 }
}
