type Point={x:number,y:number,z:number}
type Joint=Point&{visibility:number}

// Hand depth is relative to its own wrist. Use the pose wrist for the
// torso depth test, and reject ambiguous assignments when wrists cross.
export function foregroundHands(pose:Joint[],hands:Point[][],w:number,h:number){
 if(pose.length<17||!hands.length)return []
 const span=w*Math.hypot(pose[11].x-pose[12].x,(pose[11].z-pose[12].z)*.75)
 if(span<w*.08||Math.min(pose[11].visibility,pose[12].visibility)<.4)return []
 const front=(pose[11].z+pose[12].z)/2
 const dist=(a:Point,b:Point)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h)
 const matches=new Map<number,{hand:Point[],distance:number,size:number}>()
 for(const hand of hands){
  if(hand.length!==21||hand.some(p=>!Number.isFinite(p.x+p.y)))continue
  const a=dist(hand[0],pose[15]),b=dist(hand[0],pose[16])
  const i=a<b?15:16,wrist=pose[i],other=pose[i===15?16:15],distance=Math.min(a,b)
  if(wrist.visibility<.55||wrist.z>front-.035||distance>span*.18)continue
  if(other.visibility>.4&&Math.abs(a-b)<span*.05)continue
  const size=dist(hand[5],hand[17])
  if(size<.065*span||size>.55*span||distance>=(matches.get(i)?.distance??Infinity))continue
  matches.set(i,{hand,distance,size})
 }
 return [...matches.values()]
}

export function cutHands(ctx:CanvasRenderingContext2D,pose:Joint[],hands:Point[][]){
 const {width:w,height:h}=ctx.canvas
 const visible=foregroundHands(pose,hands,w,h)
 if(!visible.length)return false
 ctx.save()
 ctx.globalCompositeOperation='destination-out'
 ctx.lineCap=ctx.lineJoin='round'
 ctx.filter='blur(1px)'
 for(const {hand,size} of visible){
  const point=(i:number)=>[hand[i].x*w,hand[i].y*h] as const
  ctx.beginPath();ctx.moveTo(...point(0))
  for(const i of [1,5,9,13,17])ctx.lineTo(...point(i))
  ctx.closePath();ctx.fill()
  ctx.lineWidth=Math.max(2,size*.16);ctx.stroke()
  for(const root of [1,5,9,13,17]){
   ctx.beginPath();ctx.moveTo(...point(root))
   for(let i=root+1;i<=root+3;i++)ctx.lineTo(...point(i))
   ctx.lineWidth=Math.max(2,size*(root===1?.26:root===17?.17:.21))
   ctx.stroke()
  }
 }
 ctx.restore()
 return true
}
