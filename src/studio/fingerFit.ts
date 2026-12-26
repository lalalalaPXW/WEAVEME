import {Vector3} from 'three'

type Mark={x:number,y:number,z:number}
type Wrist=Mark&{visibility:number}

// Hand landmark depth is wrist-relative. Anchor it at the pose wrist before
// comparing it with the existing cloth depth buffer.
export const digits=['食指','中指','无名指','小指','拇指'] as const
export type Placement={right:boolean,digit:number,scale:number,position:number}
export const defaultPlacement:Placement={right:false,digit:0,scale:1,position:.38}

// Only the free hand controls the adjustment. Require an open pinch before
// arming again, and keep the candidate separate until release.
export function ringGesture(){
 let origin:{x:number,y:number,base:Placement}|undefined,preview:Placement|undefined
 let armed=false,last=0,count=0
 function reset(){armed=false;origin=preview=undefined;count=0}
 return (base:Placement,now:number,free?:{x:number,y:number,pinch:number})=>{
  const gap=now-last;last=now
  if(!free||gap>500||(origin&&origin.base!==base))reset()
  if(!free)return
  if(free.pinch>.48){
   const committed=count>=3?preview:undefined
   reset();armed=true
   return committed?{placement:committed,commit:true}:undefined
  }
  if(!armed)return
  if(!origin&&free.pinch<.28)origin={...free,base}
  if(!origin)return
  const dx=free.x-origin.x,dy=free.y-origin.y
  if(Math.hypot(dx,dy)>.45){reset();return}
  count++
  preview={...base,position:Math.max(.15,Math.min(.85,base.position+dx*1.6)),scale:Math.max(.65,Math.min(1.5,base.scale-dy*1.7))}
  return {placement:preview,commit:false}
 }
}
// Close-up mode uses a single hand and a wrist-relative depth origin.
// Derive a visual scale from the palm. Do not infer handedness or millimetres.
export function closeFit(hands:Mark[][],w:number,h:number,placement=defaultPlacement){
 if(hands.length!==1)return
 const hand=hands[0]
 if(hand.length!==21||hand.some(p=>!Number.isFinite(p.x+p.y+p.z)))return
 const distance=(a:Mark,b:Mark)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h)
 const palm=distance(hand[5],hand[17]),rise=distance(hand[0],hand[9])
 if(palm<Math.max(20,.06*Math.min(w,h))||rise<palm*.55||rise>palm*3)return
 const span=4.5*palm
 const fit=fingerFit(hands,{...hand[0],z:0,visibility:1},w,h,span,placement)
 if(!fit||Math.abs(fit.axis.z)>.8||Math.abs(fit.normal.z)<.23)return
 const {center,radius}=fit
 if(center.x<radius||center.y<radius||center.x>w-radius||center.y>h-radius)return
 return {fit,span}
}
export function fingerFit(hands:Mark[][],wrist:Wrist,w:number,h:number,span:number,placement=defaultPlacement,other?:Wrist){
 if(!wrist||!(wrist.visibility>=.5&&span>=12)||!digits[placement.digit])return
 let chosen:Mark[]|undefined,nearest=.24*span
 for(const hand of hands){
  if(hand.length!==21)continue
  const d=Math.hypot((hand[0].x-wrist.x)*w,(hand[0].y-wrist.y)*h)
  // Avoid handing the ring to the other wrist when the hands cross.
  if(other?.visibility&&other.visibility>=.5&&Math.hypot((hand[0].x-other.x)*w,(hand[0].y-other.y)*h)<d+.035*span)continue
  if(d<nearest){chosen=hand;nearest=d}
 }
 if(!chosen)return
 const point=(p:Mark)=>new Vector3(p.x*w,(1-p.y)*h,-(wrist.z+p.z-chosen![0].z)*w)
 const start=placement.digit===4?2:5+placement.digit*4
 const a=point(chosen[start]),b=point(chosen[start+1]),across=point(chosen[17]).sub(point(chosen[5]))
 const axis=b.clone().sub(a),length=axis.length()
 if(!(length>span*.025&&length<span*.35&&across.length()>span*.06))return
 // Thumb MCP-IP runs across the palm. The wrist-middle axis is a
 // more stable normal reference here than the line across the knuckles.
 const palm=point(chosen[9]).sub(point(chosen[0]))
 const normal=new Vector3().crossVectors(axis,placement.digit===4&&palm.length()>.06*span?palm:across)
 if(!(normal.lengthSq()>.01))return
 normal.normalize()
 if(normal.z<0)normal.negate()
 const radius=Math.max(.012*span,Math.min(span*.041,across.length()*.135))*[1,1.02,.93,.79,1.17][placement.digit]
 const ringScale=Math.min(1.5,Math.max(.65,placement.scale))
 return {a,b,hand:chosen,point,center:a.clone().lerp(b,Math.max(.15,Math.min(.85,placement.position))),axis:axis.normalize(),normal,radius,ringScale,length}
}
