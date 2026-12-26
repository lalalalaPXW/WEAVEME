// Adapted from Decart AI's MIT-licensed useHandGesture.ts in
// DecartAI/tryon-examples @ 074ee714a0ba7fba33a376782783b4f6fdf49951.
// Reuse the current pose. No camera, remote model, extra tracker or timers.
type Landmark={y:number,visibility:number}
export type SwitchSignal={progress:number,hand?:'A'|'B',select?:'A'|'B'}
const dwell=1500,grace=500
export function fittingControl(){
 let started=0,lastSeen=0,current:SwitchSignal['hand'],locked=false
 return (pose:Landmark[],now:number):SwitchSignal=>{
  if(now<lastSeen||now-lastSeen>grace){current=undefined;locked=false}
  lastSeen=now
  if([11,12,15,16].some(k=>!pose[k]||pose[k].visibility<.55||!Number.isFinite(pose[k].y))){
   current=undefined
   return {progress:0}
  }
  const left=pose[15].y<pose[11].y-.035,right=pose[16].y<pose[12].y-.035
  if(!left&&!right){
   if(pose[15].y>pose[11].y+.02&&pose[16].y>pose[12].y+.02)locked=false
   current=undefined
   return {progress:0}
  }
  if(locked||left===right){current=undefined;return {progress:0}}
  const hand=left?'A':'B'
  if(current!==hand){current=hand;started=now}
  const progress=Math.min(1,(now-started)/dwell)
  if(progress===1){
   locked=true
   return {hand,select:hand,progress}
  }
  return {hand,progress}
 }
}
