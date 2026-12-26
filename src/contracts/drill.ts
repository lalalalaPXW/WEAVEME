import {layoutRing,sectionAt,stoneId} from './ringSeats'
import type {Project} from './index'
type Part=Project['parts'][number]

// Sample both rims along the curved shank. This is a conservative design
// warning, not certification of the remaining wall in an arbitrary solid.
export function drillPlan(a:Part){
 const b=a.band!,{seats,issue}=layoutRing(a),options=a.ringSet?.drill
 const inner=b.diameter/2
 const holes=seats.filter(s=>options&&(s.i||options.main)).map(s=>{
  const r=s.r*options!.percent/100
  let margin=Infinity
  for(let j=-16;j<=16;j++){
   const t=j/16,f=sectionAt(b,s.angle+Math.asin(t*r/inner))
   margin=Math.min(margin,f.width/2-Math.abs(s.shift-f.shift)-Math.sqrt(1-t*t)*r)
  }
  return {id:stoneId(s),angle:s.angle,z:s.shift,r,margin,
   start:Math.max(.01,Math.sqrt(inner*inner-r*r)-.4),
   end:inner+b.thickness*Math.max(1,...b.contour?.map(v=>v.wall/100)??[])+.4}
 })
 let warning=issue
 let minimum=Infinity
 for(const [i,h] of holes.entries()){
  minimum=Math.min(minimum,h.margin)
  if(h.margin<.12&&!warning)warning=h.id+' 孔靠近戒臂边缘，请减小孔径或加宽戒臂。'
  for(const k of holes.slice(0,i)){
   const gap=Math.hypot(2*inner*Math.sin((h.angle-k.angle)/2),h.z-k.z)-h.r-k.r
   minimum=Math.min(minimum,gap)
   if(gap<.12&&!warning)warning=h.id+' 与 '+k.id+' 孔距过近，请减小孔径。'
  }
 }
 return {holes,warning,minimum}
}
