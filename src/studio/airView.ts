import type {Hand,Sample} from './gestures'

const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x))
const center=(h:Hand)=>h.palm??h
// Move relative to the first visible palm. A reacquisition, mode change or
// hand-count change must never drag the garment across the screen.
export function airView(){
 let zoomOrigin:Sample|undefined
 let dual=0,seen:Sample|undefined
 let start:Sample|undefined,span=0,last=0,angle:number|undefined,cooldown=0
 let flippedFrames=0,facing=0,edgeAt=-Infinity,settle=0,previous=0,anchor:Sample|undefined
 let yaw=0,pitch=0,zoom=1,baseYaw=0,basePitch=0,baseZoom=1
 return (hands:Hand[],now:number)=>{
  if(now-last>350||!hands.length){start=undefined;span=0;angle=undefined}
  if(now-last>350||hands.length!==1||!hands[0].middlePinch)zoomOrigin=undefined
  last=now
  if(hands.length===1&&hands[0].middlePinch){
   const pos=center(hands[0])
   if(!zoomOrigin){zoomOrigin=pos;baseZoom=zoom}
   start=undefined;span=0;dual=0
   zoom=clamp(baseZoom*Math.exp((zoomOrigin.y-pos.y)*3.2),.55,2.4)
   return {yaw,pitch,zoom,flip:false}
  }
  if(hands.length===2&&hands[0].palm&&hands[1].palm){
   const a=hands[0].palm,b=hands[1].palm
   // An edge-on palm can briefly produce two overlapping detections.
   // Follow its nearest centre instead of resetting a turn into zoom.
   ++dual
   const d=Math.hypot(a.x-b.x,a.y-b.y)
   if(start&&seen&&d<.23&&dual<=5){
    const near=(q:Sample)=>Math.hypot(q.x-seen!.x,q.y-seen!.y)
    hands=[near(a)<=near(b)?hands[0]:hands[1]]
   }else if(dual===1||d<.095){
    return {yaw,pitch,zoom,flip:false}
   }
  }else dual=0
  let flip=false
  if(hands.length===1){
   const h=hands[0],point=center(h)
   seen=point;span=0
   if(!start){
    flippedFrames=0;facing=h.facing??0;edgeAt=-Infinity;settle=0;previous=h.angle
    start=anchor=point;baseYaw=yaw;basePitch=pitch;angle=h.angle
   }
   const delta=h.angle-(angle??h.angle)
   if(h.facing!==undefined&&Math.abs(facing)<.25)facing=h.facing
   const reversed=h.facing===undefined||h.facing*facing<-.09
   const distance=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))
   const step=Math.abs(Math.atan2(Math.sin(previous-h.angle),Math.cos(previous-h.angle)))
   previous=h.angle
   // A detector can reverse handedness on its first few frames, even while
   // the hand is stationary. Require a stable normal and a visible turn.
   if(settle<3){
    settle=step<.5?settle+1:0
    angle=h.angle;facing=h.facing??0
   }else if(distance>.76&&distance<2.14&&step<1.6)edgeAt=now
   if(distance<.46&&Math.abs(h.facing??1)>.35){
    anchor=point;angle=(angle??h.angle)+Math.atan2(Math.sin(delta),Math.cos(delta))*.08;facing=h.facing??0
   }
   if(step>1.9||distance<.48)edgeAt=-Infinity
   const turning=reversed&&distance>2*Math.PI/3&&now-edgeAt<1900
   flippedFrames=turning&&now>=cooldown&&Math.hypot(point.x-anchor!.x,point.y-anchor!.y)<.21?flippedFrames+1:0
   if(flippedFrames>=3){
    flip=true;cooldown=now+850;start=undefined;yaw=pitch=0
   }else{
    if(now<cooldown){angle=h.angle;facing=h.facing??0}
    const travel=(d:number)=>Math.sign(d)*Math.max(0,Math.abs(d)-.004)
    yaw=baseYaw+travel(point.x-start.x)*6.2
    pitch=clamp(basePitch+travel(point.y-start.y)*3,-1.05,1.05)
   }
  }else if(hands.length===2){
   start=undefined
   const [a,b]=hands.map(center)
   const distance=Math.hypot(a.x-b.x,a.y-b.y)
   if(distance<.09)span=0
   else{
    if(!span){span=distance;baseZoom=zoom}
    zoom=clamp(baseZoom*distance/span,.55,2.4)
   }
  }
  return {yaw,pitch,zoom,flip}
 }
}
