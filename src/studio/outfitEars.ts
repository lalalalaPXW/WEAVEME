import type {Part} from '../modules/garments'
import {layout,line,oval,pattern,type Located} from './rails'
import {connectors} from './railConnections'
import {projectedStrands,sweptOutline} from './railSweep'
import type {LinkPose} from './linkMotion'
import {hingePivot,railRig} from './railMotion'

type Landmark={x:number,y:number,z:number,visibility:number}
export type EarSettings={id:string,size:number,spread:number,drop:number,hair?:boolean}
type Mask={labels:Uint8Array,width:number,height:number}
type Reference={width:number,roll:number,shoulder:number,left:number}
export const earOptions=(parts:Part[])=>parts.filter(p=>p.kind==='brooch'&&p.label==='耳坠'&&p.rails?.length)
export function earPlacement(p:Landmark[],w:number,h:number,settings:EarSettings,last?:Reference){
 const valid=(i:number)=>p[i]&&p[i].visibility>.45&&[p[i].x,p[i].y,p[i].z].every(Number.isFinite)
 if(![0,11,12].every(valid)||p[0].y>Math.max(p[11].y,p[12].y))return
 const shoulder=Math.hypot((p[11].x-p[12].x)*w,(p[11].y-p[12].y)*h)
 if(shoulder<12)return
 const ears=[7,8].filter(i=>valid(i)&&p[i].x>=0&&p[i].y>=0&&p[i].x<=1&&p[i].y<=1)
 if(!ears.length)return
 if(ears.length===1){
  const i=ears[0],ear=p[i],offset=(ear.x-p[0].x)*w,side=Math.sign(offset)
  // Reject a low-confidence far ear projected onto the nose. Preserve
  // identity on mirrored footage using the last reliable two-ear frame.
  if(Math.abs(offset)<shoulder*.11||Math.abs(offset)>shoulder*.68||Math.abs(ear.y-p[0].y)*h>shoulder*.45)return
  if(last&&side!==(last.left===i?-1:1))return
  const width=last?last.width*shoulder/last.shoulder:shoulder*.45
  const roll=last?.roll??0,drop=settings.drop*.01*width,trim=side*width*(settings.spread-100)*.005
  const x=ear.x*w+trim*Math.cos(roll)-drop*Math.sin(roll)
  const y=ear.y*h+trim*Math.sin(roll)+drop*Math.cos(roll)
  return {anchors:[{side,x,y}],x:p[0].x*w,y:p[0].y*h,roll,width,scale:width*.005*settings.size/100}
 }
 const [a,b]=[p[7],p[8]].sort((a,b)=>a.x-b.x)
 // The far ear can cross the near one for one noisy frame. Do not
 // exchange two different earrings when a reliable identity is available.
 if(last&&last.left!==(a===p[7]?7:8))return
 const x=(a.x+b.x)*.5*w,y=(a.y+b.y)*.5*h
 const dx=(b.x-a.x)*w,dy=(b.y-a.y)*h
 const span=Math.hypot(dx,dy)
 if(span<5||span>shoulder*.92||dx<span*.58)return
 const roll=Math.atan2(dy,dx),yaw=(p[0].x*w-x)/span
 const width=Math.max(span,Math.min(shoulder*.48,Math.hypot(span,(a.z-b.z)*w)))
 const scale=width*.005*settings.size/100
 // Pose ear landmarks can lie inside the cheek when hair covers the
 // ear. Correct only frontal, undersized spans and retain manual trim.
 const spanAdjust=1+Math.min(.44,Math.max(0,.45*shoulder/span-1))*Math.max(0,1-Math.abs(yaw)*2.5)
 const anchors=[a,b].flatMap((ear,i)=>{
  const side=i?1:-1
  if(side*yaw>.42||ear.x<0||ear.y<0||ear.x>1||ear.y>1)return []
  const drop=settings.drop*.01*width
  return [{side,x:x+side*dx*.005*spanAdjust*settings.spread-drop*Math.sin(roll),
   y:y+side*dy*.005*spanAdjust*settings.spread+drop*Math.cos(roll)}]
 })
 return {anchors,x,y,roll,width,scale,reference:{width,roll,shoulder,left:a===p[7]?7:8}}
}
// Cache the projected wire geometry. No extra GPU context or inference is
// needed for a second look or the canvas fallback.
function drawPath(items:Located[],item:Located,base:string){
 const {path,row,scale}=item,color=row.color??base
 const shapes:{p:Path2D,color:string,width:number,index?:number}[]=[]
 function add(d:string,color:string,width=0,index?:number){shapes.push({p:new Path2D(d),color,width,index})}
 for(const rod of connectors(items,item))add(line([rod.from,rod.to]),color,rod.radius*2)
 if(row.mode==='链条'||row.mode==='串珠'){
  const {rx,ry,radius,instances}=pattern(item)
  const colors=[color,...row.repeatColors??[]]
  if(row.mode==='串珠')add(line(path.getPoints(80)),color,radius*.24)
  instances.forEach(({q,center},j)=>{
   const ink=colors[(row.reverseFrame?instances.length-1-j:j)%colors.length]
   if(row.mode==='串珠'){
    const p=new Path2D();p.arc(center.x,-center.y,radius,0,Math.PI*2)
    shapes.push({p,color:ink,width:0})
   }else add(line(oval(rx,ry,row.motif).map(v=>v.applyQuaternion(q).add(center)))+'Z',ink,2*radius,j)
  })
 }else if(row.braid){
  for(const s of projectedStrands(item,color))add(s.d,s.color)
 }else if(row.section||row.profile||row.endProfile||row.turns||row.loft||row.widths)add(sweptOutline(item),color)
 else add(line(path.getPoints(96)),color,2*row.radius*scale*row.scale)
 if(row.swingLimit){
  const v=hingePivot(items,item),p=new Path2D()
  p.arc(v.x,-v.y,scale*1.1,0,2*Math.PI);shapes.push({p,color,width:scale})
 }
 return (g:CanvasRenderingContext2D,scale:number,links?:LinkPose[])=>{
  g.lineJoin=g.lineCap='round'
  for(const {p,color,width,index} of shapes){
   const link=index===undefined?undefined:links?.[index]
   if(link){g.save();g.translate(link.dx,-link.dy);g.rotate(-link.turn)}
   if(width){
    g.strokeStyle='#1e1d2290';g.lineWidth=Math.max(width,1/scale)+.6/scale;g.stroke(p)
    g.strokeStyle=color;g.lineWidth=Math.max(width,1/scale);g.stroke(p)
   }else{g.fillStyle=color;g.fill(p)}
   if(link)g.restore()
  }
 }
}
// Retain only scale, roll and identity during a brief occlusion. Never
// repaint a cached anchor when neither ear is visible in the current frame.
export function earTracking(){
 let reference:Reference|undefined,calibrated=-Infinity,last=-Infinity
 return (points:Landmark[],w:number,h:number,settings:EarSettings,time:number)=>{
  if(time<last||time-calibrated>650)reference=undefined
  last=time
  const placement=earPlacement(points,w,h,settings,reference)
  if(placement?.reference){reference=placement.reference;calibrated=time}
  return placement
 }
}
export function outfitEars(part:Part){
 const items=layout(part.rails!,part.label)
 const rig=railRig(items),paint=items.map(item=>drawPath(items,item,part.color))
 const track=earTracking()
 let last=NaN,previous=0,speed=0
 let accessory:CanvasRenderingContext2D|undefined,hair:CanvasRenderingContext2D|undefined,pixels:ImageData|undefined
 function surface(){return document.createElement('canvas').getContext('2d')!}
 return (dst:CanvasRenderingContext2D,p:Landmark[],settings:EarSettings,time:number,mask?:Mask)=>{
  const placement=track(p,dst.canvas.width,dst.canvas.height,settings,time)
  if(!placement){last=NaN;return 0}
  const {anchors,roll,scale,width}=placement
  const x=p[0].x*dst.canvas.width
  const g=settings.hair&&mask?(accessory??=surface()):dst
  if(g!==dst){
   if(g.canvas.width!==dst.canvas.width||g.canvas.height!==dst.canvas.height){
    g.canvas.width=dst.canvas.width;g.canvas.height=dst.canvas.height
   }
   g.clearRect(0,0,g.canvas.width,g.canvas.height)
  }
  if(last!==time){
   const dt=(time-last)/1000,reset=!(dt>0&&dt<.3)
   const v=reset?0:(x-previous)/(dt*width)
   rig.step(reset?0:dt,-roll*.25,reset?0:Math.max(-.9,Math.min(.9,(speed-v)*.15)))
   last=time;previous=x;speed=v
  }
  let count=0
  for(const a of anchors){
   // A visible wrist or finger crossing the ear in front of the head
   // takes priority over the accessory.
   if(p.slice(15,23).some(v=>v.visibility>.65&&v.z<p[0].z&&Math.hypot(v.x*g.canvas.width-a.x,v.y*g.canvas.height-a.y)<width*.23))continue
   if(!items.some(item=>item.side===a.side))continue
   count++
   g.save();g.translate(a.x,a.y);g.rotate(roll*.25);g.scale(scale,scale);g.translate(-a.side*22,32)
   rig.poses.forEach(({item,turn,dx,dy,flex},i)=>{
    if(item.side!==a.side)return
    g.save();g.translate(dx,-dy);g.rotate(-turn)
    paint[i](g,scale,flex?.links);g.restore()
   })
   g.restore()
  }
  if(count&&mask&&g!==dst){
   // Erase only on the transparent accessory layer. The destination keeps
   // the garment, skin and the caller's A/B comparison clip intact.
   hair??=surface()
   if(!pixels||pixels.width!==mask.width||pixels.height!==mask.height){
    hair.canvas.width=mask.width;hair.canvas.height=mask.height
    pixels=hair.createImageData(mask.width,mask.height)
   }
   for(let i=0;i<mask.labels.length;i++)pixels.data[i*4+3]=mask.labels[i]===1?255:0
   hair.putImageData(pixels,0,0)
   g.save();g.globalCompositeOperation='destination-out'
   g.drawImage(hair.canvas,0,0,g.canvas.width,g.canvas.height);g.restore()
   dst.drawImage(g.canvas,0,0)
  }
  return count
 }
}
