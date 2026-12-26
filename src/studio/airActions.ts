import type {Project,Batch} from '../contracts'
import type {Hand,Sample} from './gestures'
import {handTarget,handTransform,pairTrack} from './handTransform'
import {canDrawOpening,cutOpening} from './airInlay'
import {cutHem,hemSpan} from './cutHem'

type Action=
 |{kind:'view'}
 |{kind:'pan'}
 |{kind:'point',text:string}
 |{kind:'loop',path:Sample[]}
 |{kind:'cut',path:Sample[],lo:number,hi:number}
 |{kind:'edit',ops:Batch['operations'],id:string,final:boolean,label:string}
const VIEW={kind:'view'} as const
const point=(text:string):Action=>({kind:'point',text})
const pinched=(h:Hand)=>h.pinch<.32
const scissors=(h:Hand)=>h.scissors&&h.gap>.34&&h.pinch>.42
const dist=(a:Sample,b:Sample)=>Math.hypot(a.x-b.x,a.y-b.y)

// One owner per gesture. A cut must start at an edge and travel across the
// body. Losing either active hand or changing revision aborts the preview.
export function airActions(maxGap=380){
 let drawingSide=''
 let path:Sample[]=[],revision=-1,last=0,lost=0,rearm=false
 let pan=false
 let aim:{point:Sample,time:number,side:string,revision:number}|undefined
 let grab:{start:Sample,end:Sample,count:number,shift:Sample}|undefined
 let pair=pairTrack(true),paired=false
 let pivot:{start:Sample,offset:Sample}|undefined
 function cancel(){
  aim=undefined;path=[];lost=0;pan=false;grab=undefined;pivot=undefined;paired=false;pair=pairTrack(true);rearm=true
 }
 return (hands:Hand[],now:number,p:Project,side:string):Action=>{
  const gap=now-last;last=now
  const active=grab||path.length||paired
  if(aim&&(hands.length!==1||aim.revision!==p.revision||aim.side!==side||now-aim.time>210||hands[0].scissors||dist(hands[0],aim.point)>.083))aim=undefined
  if(active&&(revision!==p.revision||gap>maxGap||(hands.length!==(paired?2:1)&&!(grab&&hands.length===2)))){
   cancel();return point('已取消 · 手势中断或工程已变化')
  }
  if(!active&&hands.length===1&&hands[0].fist){pan=false;aim=undefined;return VIEW}
  if(pan){
   pan=hands.length===1&&hands[0].pinch<.5&&gap<=380
   if(pan)return {kind:'pan'}
   return VIEW
  }
  if(!hands.length)return VIEW
  const h=hands[0]
  if(rearm){
   if(hands.some(v=>pinched(v)||scissors(v)))return point('请松开手指再开始')
   rearm=false
  }
  const move=(start:Sample,end:Sample,final:boolean,zoom=1,angle=0):Action=>{
   const label=paired?'双手变换':'移动'
   if(final){cancel();rearm=false}
   if(final&&dist(start,end)<.008&&Math.abs(zoom-1)<.025&&Math.abs(angle)<.04)return point('未移动 · 已松开')
   try{return {kind:'edit',...handTransform(p,side,start,end,zoom,angle),final,label}}
   catch(e){cancel();return point((e as Error).message)}
  }
  // A second pinch can take over scale and rotation without committing the drag.
  const shifted=(pt:Sample,delta:Sample)=>({x:pt.x+delta.x,y:pt.y+delta.y})
  if(grab&&hands.length===2){
   const nearest=dist(hands[0],grab.end)<=dist(hands[1],grab.end)?0:1
   const owner=hands[nearest],other=hands[1-nearest]
   if(dist(owner,grab.end)>.17){cancel();return point('定位跳变 · 已取消')}
   if(owner.pinch>.5){
    if(pinched(other)||grab.count<3){cancel();return point('已取消 · 请重新捏合')}
    return move(grab.start,shifted(grab.end,grab.shift),true)
   }
   grab.end=owner;grab.count++
   if(!pinched(owner)||!pinched(other)||dist(owner,other)<.1)return move(grab.start,shifted(owner,grab.shift),false)
   pivot={start:grab.start,offset:{x:(owner.x-other.x)/2+grab.shift.x,y:(owner.y-other.y)/2+grab.shift.y}}
   grab=undefined;pair=pairTrack(true,true)
  }
  if(hands.length===2){
   const event=pair(hands,now,p.revision)
   if(event.type==='等待'||event.type==='取消'){
    if(paired){cancel();return point('双手变换已取消')}
    return VIEW
   }
   if(!paired&&!pivot){
    try{handTransform(p,side,event.start,event.start)}
    catch{return VIEW}
   }
   paired=true;revision=p.revision
   if(pivot){
    const {x,y}=pivot.offset,c=event.zoom*Math.cos(event.angle),s=event.zoom*Math.sin(event.angle)
    return move(pivot.start,{x:event.end.x+c*x-s*y,y:event.end.y+s*x+c*y},event.type==='提交',event.zoom,event.angle)
   }
   return move(event.start,event.end,event.type==='提交',event.zoom,event.angle)
  }
  pair=pairTrack(true)
  if(grab){
   if(h.pinch>.5){
    const {start,end,count}=grab
    if(count<3){cancel();return point('轻触未修改')}
    return move(start,shifted(end,grab.shift),true)
   }
   if(dist(h,grab.end)>.22){cancel();return point('定位跳变 · 已取消')}
   grab.end=h;grab.count++
   return move(grab.start,shifted(grab.end,grab.shift),false)
  }
  if(path.length||scissors(h)){
   if(canDrawOpening(p.template)){
    if(!path.length){drawingSide=side;revision=p.revision}
    if(!scissors(h)||side!==drawingSide||path.length>=450||path.length&&dist(h,path.at(-1)!)>.125){
     cancel();return point('轮廓中断 · 保留原衣')
    }
    if(!path.length||dist(h,path.at(-1)!)>.004)path.push({x:h.x,y:h.y})
    if(path.length>=7&&dist(h,path[0])<.021&&path.some(q=>dist(q,path[0])>.065)){
     const stroke=path
     cancel()
     try{return {kind:'edit',id:'zone0',final:true,label:p.template.backPanels?'剪空当前面':'正背同形剪空',ops:cutOpening(p,side,stroke)}}
     catch(e){return point((e as Error).message)}
    }
    return {kind:'loop',path:path.slice()}
   }
   let edges
   try{edges=hemSpan(p.template,side,path[0]?.y??h.y)}
   catch(e){return point((e as Error).message)}
   const {lo,hi}=edges
   if(!path.length){
    if(h.x>lo+.045&&h.x<hi-.045)return point('剪刀手从衣身左缘或右缘开始')
    revision=p.revision
   }else if(!scissors(h)){
    if(++lost<=2&&h.gap>.23)return {kind:'cut',path:path.slice(),lo,hi}
    cancel();return point('裁线未跨过两侧 · 保留原衣')
   }
   lost=0
   if(path.length&&dist(h,path.at(-1)!)>.21||path.length>=450){cancel();return point('轨迹不连续 · 请重新横划')}
   if(!path.length||dist(h,path.at(-1)!)>.003)path.push({x:h.x,y:h.y})
   if(path.length>=4&&(path[0].x<=lo+.045?h.x>=hi-.012:h.x<=lo+.012)){
    const stroke=path
    cancel()
    try{return {kind:'edit',id:'zone0',final:true,label:'裁短前后片',ops:cutHem(p,side,stroke)}}
    catch(e){return point((e as Error).message)}
   }
   return {kind:'cut',path:path.slice(),lo,hi}
  }
  // Finger closure sometimes displaces the fingertip off a small print.
  // Preserve only an explicit recent aim, never override a direct hit.
  if(h.pointing&&handTarget(p,side,h))aim={point:h,time:now,side,revision:p.revision}
  if(pinched(h)){
   const start=handTarget(p,side,h)?h:aim?.point
   aim=undefined
   if(!start){pan=true;return {kind:'pan'}}
   revision=p.revision;grab={start,end:h,count:1,shift:{x:start.x-h.x,y:start.y-h.y}}
   return move(start,start,false)
  }
  return VIEW
 }
}
