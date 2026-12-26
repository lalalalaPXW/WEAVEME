// Damped swing relative to the anchor, in units of the estimated head width.
export function pendulum(){
 let last=0,x=0,velocity=0,angle=0
 return (anchor:number,width:number,now:number)=>{
  const dt=(now-last)*.001
  if(!last||dt>.25||dt<=0||width<5||Math.abs(anchor-x)>width*.65){
   x=anchor;last=now;velocity=angle=0
   return 0
  }
  const steps=Math.ceil(dt*120),step=dt/steps
  const speed=(anchor-x)/(width*dt)
  for(let i=0;i<steps;i++){
   velocity+=(-116*Math.sin(angle)-5.8*velocity-13*speed)*step
   angle=Math.max(-.56,Math.min(.56,angle+velocity*step))
  }
  last=now;x=anchor
  return angle
 }
}
