type RGB=[number,number,number]
type Sample={x:number,y:number,rgb:RGB}
const channels=[0,1,2] as const
const hex=(rgb:RGB)=>'#'+rgb.map(c=>Math.max(0,Math.min(255,Math.round(c))).toString(16).padStart(2,'0')).join('')
function distance(a:RGB,b:RGB){
 return (a[0]-b[0])**2+2*(a[1]-b[1])**2+(a[2]-b[2])**2
}
function mean(points:Sample[]):RGB{
 const out:RGB=[0,0,0]
 for(const {rgb} of points)for(const c of channels)out[c]+=rgb[c]
 return out.map(x=>x/points.length) as RGB
}
// Sample opaque pixels only. Fit independent RGB planes, then use the
// principal direction of their spatial slopes, including isoluminant ramps.
export function photoPalette({width:w,height:h,data}:ImageData){
 const pixels:Sample[]=[],step=Math.max(1,Math.floor(Math.sqrt(w*h/48000)))
 for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
  const k=4*(x+w*y)
  if(data[k+3]>=128)pixels.push({x,y,rgb:[data[k],data[k+1],data[k+2]]})
 }
 if(pixels.length<12)throw Error('不透明采样点不足')
 const n=pixels.length,center=mean(pixels)
 const mx=pixels.reduce((s,p)=>s+p.x,0)/n,my=pixels.reduce((s,p)=>s+p.y,0)/n
 let xx=0,xy=0,yy=0,total=0
 const sx=[0,0,0],sy=[0,0,0]
 for(const p of pixels){
  const x=p.x-mx,y=p.y-my
  xx+=x*x;xy+=x*y;yy+=y*y
  for(const c of channels){
   const d=p.rgb[c]-center[c]
   sx[c]+=x*d;sy[c]+=y*d;total+=d*d
  }
 }
 const det=xx*yy-xy*xy
 let a=0,b=0,d=0,explained=0
 if(det>0)for(const c of channels){
  const gx=(yy*sx[c]-xy*sy[c])/det,gy=(xx*sy[c]-xy*sx[c])/det
  a+=gx*gx;b+=gx*gy;d+=gy*gy
  explained+=gx*sx[c]+gy*sy[c]
 }
 const theta=Math.atan2(2*b,a-d)/2
 const order=(p:Sample)=>p.x*Math.cos(theta)+p.y*Math.sin(theta)
 pixels.sort((a,b)=>order(a)-order(b))
 const edge=Math.max(2,Math.round(n*.1)),left=mean(pixels.slice(0,edge)),right=mean(pixels.slice(-edge))
 const gradient=explained>total*.55&&distance(left,right)>1200?
  {from:hex(left),to:hex(right),angle:Math.round(theta*180/Math.PI)}:undefined
 // Deterministic median-cut groups, with very similar neighbours suppressed.
 const buckets=[pixels]
 while(buckets.length<7){
  let best=-1,score=0,axis=0
  buckets.forEach((group,i)=>{
   for(const c of channels){
    let min=255,max=0
    for(const {rgb} of group){min=Math.min(min,rgb[c]);max=Math.max(max,rgb[c])}
    const value=(max-min)*Math.sqrt(group.length)
    if(max-min>=20&&group.length>=8&&value>score){score=value;best=i;axis=c}
   }
  })
  if(best<0)break
  const g=buckets[best].sort((a,b)=>a.rgb[axis]-b.rgb[axis])
  buckets.push(g.splice(g.length>>1))
 }
 const colors:RGB[]=[]
 for(const color of buckets.sort((a,b)=>b.length-a.length).map(mean))if(colors.every(c=>distance(c,color)>640))colors.push(color)
 return {colors:colors.map(hex),gradient}
}
