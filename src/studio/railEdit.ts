import type {Point,Rail} from './rails'

export const planes=['正视','侧视','俯视'] as const
export type Plane=typeof planes[number]
export const bounds=[50,50,25]
export function projectPoint([x,y,z]:Point,plane:Plane):[number,number]{
 return plane==='正视'?[x,y]:plane==='侧视'?[z,y]:[x,z]
}
export function unproject(x:number,y:number,plane:Plane,origin:Point=[0,0,0]):Point{
 const local:Point=plane==='正视'?[x,y,origin[2]]:plane==='侧视'?[origin[0],y,x]:[x,origin[1],y]
 return local.map((n,i)=>Math.max(-bounds[i],Math.min(bounds[i],n))) as Point
}

// Move from the original drag snapshot. The cosine weight makes the edge
// of the affected neighbourhood continuous and wraps around closed paths.
export function sculptNodes(row:Rail,point:number,to:Point,range:number){
 const first=row.nodes[point],n=row.nodes.length
 return row.nodes.map((p,j):Point=>{
  const delta=Math.abs(j-point),d=row.closed?Math.min(delta,n-delta):delta
  if(d>range)return p
  const w=.5+.5*Math.cos(Math.PI*d/(range+1))
  return p.map((v,i)=>Math.max(-bounds[i],Math.min(bounds[i],v+(to[i]-first[i])*w))) as Point
 })
}

export function reflectRail(row:Rail,plane:Plane,complete:boolean):Rail{
 const axis=plane==='侧视'?2:0
 const reflected=row.nodes.map(p=>{
  const q:Point=[...p];q[axis]=-q[axis]||0;return q
 })
 if(!complete)return {...row,nodes:reflected}
 if(row.closed||row.endAt!==undefined)throw Error('请先解除闭合和末端挂接')
 const n=row.nodes.length
 const indices=reflected.map((_,i)=>i).reverse().filter(i=>(i!==0&&i!==n-1)||Math.abs(row.nodes[i][axis])>=.05)
 if(!indices.length||indices.length+n<3)throw Error('请在中线一侧画出半边轮廓')
 if(n+indices.length>32)throw Error('补全后超过 32 点，请减少半边节点')
 const interior=row.nodes.slice(1,-1)
 if(interior.some(p=>Math.abs(p[axis])<.05)||row.nodes.some(p=>p[axis]<-.05)&&row.nodes.some(p=>p[axis]>.05))
  throw Error('半边轮廓应在中线同一侧，只有首尾可以落在中线上')
 const widths=row.widths
 const count=row.mode==='链条'?row.count+row.count%2:row.count
 return {...row,pinEnd:undefined,nodes:row.nodes.concat(indices.map(i=>reflected[i])),closed:true,count,
  nurbs:row.nurbs?.concat(indices.map(i=>row.nurbs![i])),
  smoothness:row.smoothness?.concat(indices.map(i=>row.smoothness![i])),
  widths:widths?.concat(indices.map(i=>widths[i]))}
}

// A polar edit is only offered for ordered, roughly circular paths.
export function ringOpening(r:Rail){
 if(r.nodes.length<5||r.endAt!==undefined)return
 const angles=r.nodes.map(([x,y])=>Math.atan2(x,-y))
 const radii=r.nodes.map(([x,y])=>Math.hypot(x,y))
 if(Math.min(...radii)<1||Math.max(...radii)>50)return
 const offsets=[0]
 for(let i=1;i<angles.length;i++){
  const d=angles[i]-angles[i-1],step=Math.atan2(Math.sin(d),Math.cos(d))
  if(Math.abs(step)<.005||i>1&&step*offsets[i-1]<=0)return
  offsets.push(offsets[i-1]+step)
 }
 const span=offsets.at(-1)!,gap=360-Math.abs(span)*180/Math.PI
 if(gap<.99||gap>180.01)return
 const mid=angles[0]+span/2
 return {degrees:r.closed?0:Math.round(gap),open:(degrees:number)=>{
  const arc=Math.sign(span)*(360-(degrees||360/r.nodes.length))*Math.PI/180
  const nodes=r.nodes.map((p,i):Point=>{
   const a=mid+(offsets[i]/span-.5)*arc
   return [radii[i]*Math.sin(a),-radii[i]*Math.cos(a),p[2]]
  })
  return {nodes,pinEnd:degrees?r.pinEnd:undefined,closed:!degrees,count:!degrees&&r.mode==='链条'?r.count+r.count%2:r.count}
 }}
}

export function simplifyStroke(nodes:Point[],limit=32){
 if(nodes.length<=limit)return nodes
 // Keep endpoints, then keep the largest deviations from each chord first.
 const kept=[0,nodes.length-1]
 while(kept.length<limit){
  let best=-1,which=-1,slot=0
  for(let k=1;k<kept.length;k++){
   const start=kept[k-1],end=kept[k],a=nodes[start],b=nodes[end]
   const v=b.map((x,i)=>x-a[i]),len=v.reduce((s,x)=>s+x*x,0)
   for(let j=start+1;j<end;j++){
    const d=nodes[j].map((x,i)=>x-a[i])
    const t=len?Math.max(0,Math.min(1,d.reduce((s,x,i)=>s+x*v[i],0)/len)):0
    const error=d.reduce((s,x,i)=>s+(x-v[i]*t)**2,0)
    if(error>best){best=error;which=j;slot=k}
   }
  }
  if(best<.16)break
  kept.splice(slot,0,which)
 }
 return kept.map(i=>nodes[i])
}
