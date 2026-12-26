import type {NormalizedLandmark} from '../../vendor/pose/vision_bundle.mjs'
type Mask={time?:number,width:number,height:number,labels:Uint8Array}
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v))
const median=(v:number[])=>v.sort((a,b)=>a-b)[v.length>>1]

// Close crops can make the pose model place both shoulders inside the chest.
// Estimate a relative correction only from several contiguous clothing runs.
// Keep real pose landmarks intact for hands, jewelry, depth and segmentation.
export function shirtFrame(){
 let correction:{scale:number,x:number,y:number,tilt:number,at:number}|undefined
 return (pose:NormalizedLandmark[],mask:Mask|undefined,now:number,w:number,h:number)=>{
  const a=pose[11],b=pose[12]
  if(!a||!b||a.x-b.x<.12||Math.abs(a.z-b.z)>.72*(a.x-b.x)||Math.min(a.visibility,b.visibility)<.45){
   correction=undefined
   return pose
  }
  if(correction&&now-correction.at>850)correction=undefined
  // Do not train the fit repeatedly on a single delayed worker result.
  const sampleTime=mask?.time??now
  if(mask&&sampleTime<=now&&now-sampleTime<850&&(!correction||sampleTime>correction.at)){
   const {width,height,labels}=mask
   const span=(a.x-b.x)*width,cx=(a.x+b.x)*width/2,cy=(a.y+b.y)*height/2
   const cloth=(x:number,y:number)=>x>=0&&x<width&&y>=0&&y<height&&labels[Math.floor(y)*width+Math.floor(x)]===4
   const widths:number[]=[],centers:number[]=[]
   for(let i=0;i<11;i++){
    const y=cy+(.28+i*.048)*span
    if(!cloth(cx,y))continue
    const extent=(sign:number)=>{
     let end=0
     for(let n=1;n<span*1.65&&n-end<span*.065;n++)if(cloth(cx+sign*n,y))end=n
     return end
    }
    const l=extent(-1),r=extent(1)
    if(Math.min(l,r)<span*.49||Math.abs(l-r)>span*.54)continue
    widths.push(l+r);centers.push(cx+(r-l)/2)
   }
   if(widths.length>=6){
    const size=median(widths),mid=median(centers)*.68+cx*.32
    const scale=clamp(size/(1.41*span),.98,1.95),fitted=span*scale
    const edge=(side:number)=>{
     const tops:number[]=[]
     for(let i=0;i<7;i++){
      const x=mid+side*(.36+i*.018)*fitted
      for(let y=Math.max(0,cy-.55*fitted);y<cy+.39*fitted;y++){
       if(cloth(x,y)&&cloth(x,y+.05*fitted)){tops.push(y);break}
      }
     }
     return tops.length>=4?median(tops):undefined
    }
    const left=edge(1),right=edge(-1)
    if(left!==undefined&&right!==undefined&&Math.abs(left-right)<.4*fitted){
     const mix=(a:number|undefined,b:number)=>a===undefined?b:a*.65+b*.35
     correction={
      scale:mix(correction?.scale,scale),x:mix(correction?.x,clamp((mid-cx)/span,-.21,.21)),
      y:mix(correction?.y,clamp(((left+right)/2+.15*fitted-cy)/span,-.23,.46)),
      tilt:mix(correction?.tilt,clamp((left-right)/fitted,-.3,.3)),at:sampleTime
     }
    }
   }
  }
  if(!correction)return pose
  const {scale,x,y,tilt}=correction
  const span=a.x-b.x,center=(a.x+b.x)/2+x*span,level=(a.y+b.y)/2+y*span*w/h
  const adjusted=pose.slice()
  // A visible face can stabilize the collar when the hips leave the frame.
  const chin=pose[0]
  const bias=chin.visibility>.55&&Math.abs(chin.x-center)<.27*span*scale
   ?clamp(chin.x-center,-.1*span*scale,.1*span*scale)*.22:0
  // Fall back to the actual shoulder line progressively on mask loss.
  const u=clamp((850-(now-correction.at))/400,0,1),weight=u*u*(3-2*u)
  for(const i of [11,12]){
   const sign=i===11?1:-1
   const tx=center+bias+sign*span*scale/2,ty=level+sign*tilt*span*scale*.5*w/h
   adjusted[i]={...pose[i],x:weight*tx+(1-weight)*pose[i].x,y:weight*ty+(1-weight)*pose[i].y}
  }
  // Ignore extrapolated hips and elbows far outside the camera image.
  for(const i of [13,14,23,24])if(pose[i].y>1.05)adjusted[i]={...pose[i],visibility:0}
  return adjusted
 }
}
