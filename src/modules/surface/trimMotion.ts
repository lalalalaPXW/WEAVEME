import type {Drape} from '../../contracts'
import {bindDrapes,type Shell} from './drapery'
import type {panelNet} from './drape'

type Net=ReturnType<typeof panelNet>
type Layer=ReturnType<typeof bindDrapes>[number]
type Bind=Layer['binds'][number]
type Numbers=ArrayLike<number>

// Leave the solver topology intact. Rear decorations of a single sheet use
// the same particles but opposite normals and their own reflected artwork.
export function bindDetails(layers:Drape[]|undefined,net:Net){
 if(!layers?.some(l=>l.visible))return []
 const {uv,tri,front,frontIndices}=net
 const single=front===uv.length
 const points=(single?uv.concat(uv):uv).map(([u,v],i)=>({
  u:i<front?u:1-u,v,x:0,y:0,z:0,light:1
 }))
 const faces:[number,number,number,number][]=[]
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i],b=tri[i+1],c=tri[i+2]
  faces.push([a,b,c,Number(i>=frontIndices)])
  if(single)faces.push([a+front,c+front,b+front,1])
 }
 // A full-surface weave must share the sewn boundary, including the
 // shoulder and cuff corners. Only substitute the paper triangulation when
 // the contour matches exactly. Loose overlays retain their own topology.
 const shells=new Map<Drape,Shell>()
 const border=net.edges[0]
 if(!single&&net.edges.length===1&&net.closed.size&&uv.length===front*2&&
  uv.slice(front).every(([x,y],i)=>x===uv[i][0]&&y===uv[i][1])){
  for(const l of layers){
   if(l.kind!=='叠片'||!l.visible||l.nodes.length!==border.length)continue
   const rear=l.side==='back'
   if(!l.nodes.every(([x,y],i)=>{
    const [u,v]=uv[border[i][0]]
    return Math.abs(x-(rear?1-u:u))<1e-7&&Math.abs(y-v)<1e-7
   }))continue
   shells.set(l,{
    uv:uv.slice(0,front).map(([x,y])=>[rear?1-x:x,y]),
    rim:border.reduce((n,row)=>n+row.length-1,0),
    tri:rear?tri.slice(frontIndices).map(i=>i-front):tri.slice(0,frontIndices)
   })
  }
 }
 return bindDrapes(layers,{points,faces},true,shells).map(binding=>{
  if(shells.has(binding.layer)){
   const base=binding.layer.side==='back'?front:0
   binding.binds.forEach((q,i)=>{
    if(net.closed.has(i)){
     // The constraint solver can leave a tiny residual. Use its midpoint
     // for both panels without modifying the physical particles.
     Object.assign(q,{i,j:i+front,k:i,u:.5,v:.5,r:0,x:0,y:0,z:0})
    }else Object.assign(q,{i:i+base,j:i+base,k:i+base,u:1,v:0,r:0,x:0,y:0})
   })
  }
  return {...binding,motion:drive(binding,net,single)}
 })
}

// Two damped axes per tuft. Pendulum length controls
// frequency. A moving root imparts a lateral impulse, the free tip swings
// back after release. The filaments keep their original shape in the tuft.
function drive({mesh,layer,binds}:Layer,{uv,factor:unit}:Pick<Net,'uv'|'factor'>,single:boolean){
 const rear=layer.side==='back',flip=rear?-1:1
 const orientation=rear&&single?-1:1
 const count=mesh.tufts?.length??0,swing=layer.kind==='流苏'
 const regular=mesh.tufts?.[0].first??binds.length
 const state=new Float64Array(count*4),pitch=new Float64Array(count*4)
 const offset=rear&&single?uv.length:0
 if(offset)for(const q of binds){q.i-=offset;q.j-=offset;q.k-=offset}
 let phase=0,first=true
 let x=0,y=0,z=0,nx=0,ny=0,nz=1
 let tx=1,ty=0,tz=0,bx=0,by=1,bz=0
 // UV follows the paper, with V pointing down. Use the local derivative
 // along U, projected onto the smooth tangent plane. This also works on
 // folded sleeves where projecting the world X axis becomes singular.
 function frame(q:Bind,p:Numbers,n:Numbers,factor:number){
  const a=q.i*3,b=q.j*3,c=q.k*3
  x=p[a]*q.u+p[b]*q.v+p[c]*q.r
  y=p[a+1]*q.u+p[b+1]*q.v+p[c+1]*q.r
  z=p[a+2]*q.u+p[b+2]*q.v+p[c+2]*q.r
  nx=n[a]*q.u+n[b]*q.v+n[c]*q.r
  ny=n[a+1]*q.u+n[b+1]*q.v+n[c+1]*q.r
  nz=n[a+2]*q.u+n[b+2]*q.v+n[c+2]*q.r
  const len=Math.sqrt(nx*nx+ny*ny+nz*nz)
  if(len>.00001){
   const k=orientation/len
   nx*=k;ny*=k;nz*=k
  }else{nx=ny=0;nz=flip}
  if(a===b&&a===c||!q.x&&!q.y&&!count)return
  const u=uv[q.i],v=uv[q.j],w=uv[q.k]
  const dv=v[1]-u[1],dw=w[1]-u[1]
  const sign=(v[0]-u[0])*dw-(w[0]-u[0])*dv<0?-1:1
  tx=((p[b]-p[a])*dw-(p[c]-p[a])*dv)*sign
  ty=((p[b+1]-p[a+1])*dw-(p[c+1]-p[a+1])*dv)*sign
  tz=((p[b+2]-p[a+2])*dw-(p[c+2]-p[a+2])*dv)*sign
  const dot=nx*tx+ny*ty+nz*tz
  tx-=dot*nx;ty-=dot*ny;tz-=dot*nz
  let length=Math.sqrt(tx*tx+ty*ty+tz*tz)
  if(length<1e-12){
   // A collapsed triangle can occur momentarily during a grab.
   if(Math.abs(nx)<.9){tx=1-nx*nx;ty=-nx*ny;tz=-nx*nz}
   else{tx=-ny*nx;ty=1-ny*ny;tz=-ny*nz}
   length=Math.sqrt(tx*tx+ty*ty+tz*tz)
  }
  tx/=length;ty/=length;tz/=length
  bx=flip*(ny*tz-nz*ty);by=flip*(nz*tx-nx*tz);bz=flip*(nx*ty-ny*tx)
  x+=factor*(tx*q.x-bx*q.y)
  y+=factor*(ty*q.x-by*q.y)
  z+=factor*(tz*q.x-bz*q.y)
 }
 const clamp=(v:number,r:number)=>Math.max(-r,Math.min(r,v))
 return (out:Float32Array,p:Numbers,n:Numbers,elapsed=0,wind=0,mobility=1,scale=1)=>{
  const factor=unit*scale
  const dt=Math.min(.08,Math.max(0,elapsed))
  if(!dt){state.fill(0);pitch.fill(0);phase=0;first=true}
  phase+=dt
  for(let i=0;i<regular;i++){
   const q=binds[i],h=Math.abs(q.z)*factor
   frame(q,p,n,factor)
   out[i*3]=x+h*nx;out[i*3+1]=y+h*ny;out[i*3+2]=z+h*nz
  }
  const tufts=mesh.tufts
  if(!tufts)return
  for(let j=0;j<count;j++){
   const tuft=tufts[j],k=j*4
   frame(binds[tuft.first],p,n,factor)
   let angle=0,outward=0
   if(swing&&dt&&mobility>0){
    const length=Math.max(.035,tuft.length*unit)
    const omega=Math.sqrt(6/length)
    const vx=first?0:clamp((x-state[k+2])/(dt*scale),1)
    let speed=state[k+1]-clamp((vx-state[k+3])/length,4)*.58
    angle=state[k]
    const gust=.24+.22*Math.sin(phase*4.1+tuft.x*9)+.075*Math.sin(phase*8+j*.28)
    // Express gravity and wind in the tangent plane. A raised cuff
    // turns with the arm while the cord gradually settles downwards.
    const gravity=clamp(Math.atan2(-ty,by),1.45)*Math.min(1,4*Math.hypot(ty,by))
    const force=clamp(wind*gust*mobility*tx,.86)
    // Under a raised sleeve gravity also has a normal component. Do not
    // bend the bundle through its supporting cloth when the cuff turns up.
    let rate=pitch[k+1]
    outward=pitch[k]
    const depthSpeed=first?0:clamp((z-pitch[k+2])/(dt*scale),1)
    rate-=clamp((depthSpeed-pitch[k+3])*nz/length,4)*.46
    const normalAngle=Math.asin(Math.max(0,Math.min(1,-ny)))
    const steps=Math.ceil(dt*120),step=dt/steps
    for(let a=0;a<steps;a++){
     speed+=step*(omega*omega*(force-Math.sin(angle-gravity))-.56*omega*speed)
     angle=clamp(angle+speed*step,1.75)
     rate+=step*(omega*omega*Math.sin(normalAngle-outward)-.74*omega*rate)
     outward+=step*rate
     if(outward<0||outward>1.54){outward=Math.max(0,Math.min(1.54,outward));rate=0}
    }
    state[k]=angle;state[k+1]=speed;state[k+3]=vx
    pitch[k]=outward;pitch[k+1]=rate;pitch[k+3]=depthSpeed
   }else{state[k]=state[k+1]=state[k+3]=pitch[k]=pitch[k+1]=pitch[k+3]=0}
   state[k+2]=x;pitch[k+2]=z
   const ca=Math.cos(angle),sa=Math.sin(angle)
   const cp=Math.cos(outward),sp=Math.sin(outward),pivot=Math.abs(binds[tuft.first].z)*factor
   for(let i=tuft.first;i<tuft.end;i++){
    const v=mesh.vertices[i],dx=flip*(v.x-tuft.x)*factor,dy=(tuft.y-v.y)*factor
    const height=Math.abs(binds[i].z)*factor
    const depth=height-pivot
    const h=outward?pivot+depth*cp-dy*sp:height
    const down=dy*cp+depth*sp
    const rx=dx*ca-down*sa,ry=dx*sa+down*ca
    out[i*3]=x+nx*h+tx*rx+bx*ry
    out[i*3+1]=y+ny*h+ty*rx+by*ry
    out[i*3+2]=z+nz*h+tz*rx+bz*ry
   }
  }
  first=false
 }
}



// A pose is already in camera pixels. Reconstruct outward normals from
// projected triangles, using chart winding (not the camera direction) to
// distinguish the two sides when the wearer turns. CPU and WebGL consume
// the same buffers. No history is shared across outfits or video seeks.
type Chart=Parameters<typeof bindDrapes>[1]
type Target={x:number,y:number,z:number}
export function trackedDetails(layers:Drape[]|undefined,chart:Chart){
 if(!layers?.some(l=>l.visible))return
 const {points,faces}=chart,uv=points.map((p):[number,number]=>[p.u,p.v])
 const p=new Float32Array(3*points.length),n=p.slice()
 const triangles:number[]=[]
 for(const [i,j,k,rear] of faces){
  if(rear>1)continue
  if(rear)for(const a of [i,j,k])uv[a][0]=1-points[a].u
  const a=points[i],b=points[j],c=points[k]
  const det=(b.u-a.u)*(c.v-a.v)-(c.u-a.u)*(b.v-a.v)
  if(Math.abs(det)>1e-12)triangles.push(i*3,j*3,k*3,det<0?1:-1)
 }
 const details=bindDrapes(layers,chart,true).map(binding=>({
  ...binding,positions:new Float32Array(binding.binds.length*3),
  motion:drive(binding,{uv,factor:1},false)
 }))
 let last=NaN
 function update(targets:Target[],scale:number,height:number,time:number){
  n.fill(0)
  for(let i=0;i<targets.length;i++){
   const v=targets[i],k=i*3
   p[k]=v.x;p[k+1]=height-v.y;p[k+2]=v.z
  }
  for(let t=0;t<triangles.length;t+=4){
   const a=triangles[t],b=triangles[t+1],c=triangles[t+2],s=triangles[t+3]
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
   const nx=s*(y*w-z*v),ny=s*(z*u-x*w),nz=s*(x*v-y*u)
   for(let j=t;j<t+3;j++){
    const k=triangles[j]
    n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz
   }
  }
  for(let i=0;i<n.length;i+=3){
   const d=Math.sqrt(n[i]**2+n[i+1]**2+n[i+2]**2)
   if(d>1e-8){n[i]/=d;n[i+1]/=d;n[i+2]/=d}
  }
  const delta=time-last
  const dt=delta>0&&delta<=300?delta*.001:0
  last=time
  for(const item of details)item.motion(item.positions,p,n,dt,0,1,Math.max(1,scale))
 }
 return {details,update}
}
