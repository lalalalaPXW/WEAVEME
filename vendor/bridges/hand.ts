// MIT, collidingScopes/3D-editor (isFist) and threejs-handtracking-101
// (drawLandmarks). Input XY has already been mirrored by WEAVEME.
type Point={x:number,y:number}
const fingers=[[8,6],[12,10],[16,14],[20,18]]
export function fist(pts:Point[]){
 return fingers.every(([tip,pip])=>pts[tip].y>pts[pip].y)
}
const connections=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],
 [0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20],[5,9],[9,13],[13,17]]
export function skeleton(ctx:CanvasRenderingContext2D,points:Point[],color:string){
 const {width:w,height:h}=ctx.canvas,size=Math.min(w,h)
 ctx.save()
 ctx.lineCap='round'
 ctx.beginPath()
 for(const [a,b] of connections){
  ctx.moveTo(points[a].x*w,points[a].y*h)
  ctx.lineTo(points[b].x*w,points[b].y*h)
 }
 const line=Math.max(2,Math.min(5,size/300))
 ctx.lineWidth=line+2;ctx.strokeStyle='rgba(0,0,0,.5)';ctx.stroke()
 ctx.lineWidth=line;ctx.strokeStyle=color;ctx.stroke()
 ctx.fillStyle='#fff'
 for(const p of points){
  ctx.beginPath();ctx.arc(p.x*w,p.y*h,Math.max(2,Math.min(8,size/250)),0,2*Math.PI);ctx.fill()
 }
 ctx.restore()
}
