import {drapeSolver} from './drape'
import cdt from 'cdt2d'
import type {Project} from '../../contracts'

export type Vertex={junction?:number,cap?:{x:number,z:number,v:number},tee?:{face:number,row:number,lateral:number},wear?:{seam?:number,armhole?:boolean,rise:number,span:number,lower:boolean,sleeve:boolean,rear:boolean},arm?:number,along?:number,across?:number,x:number,y:number,z:number,u:number,v:number,light:number}
type Triangle=[number,number,number,number]
const {sin,cos,PI,min,max}=Math
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
const unit=(t:number)=>min(1,max(0,t))

// Build front and rear cloth panels from normalized flat pattern coordinates.
// A shared lateral seam closes the volume. The rear texture uses its own viewing direction.
export function garmentMesh(p:Project,neck=false,flat=false,worn=false){
 if((p.template.assembly||p.template.panelRoles)&&!flat)return assembled(p.template)
 const points:Vertex[]=[],faces:Triangle[]=[]
 if(p.template.traced){
  for(const rear of [0,1]){
   const sections=rear&&p.template.backPanels?p.template.backPanels.sections:p.template.sections
   for(const ring of sections?(rear?sections.map(r=>r.map(([x,y]):[number,number]=>[1-x,y])):sections):[p.template.regions[rear*4].outline]){
   // Sample long cut edges as well as interior points. The stand can
   // otherwise pass through a single straight chord along a deep opening.
   const contour=p.drapes?.length?ring.flatMap(([x,y],i)=>{
    const [a,b]=ring[(i+1)%ring.length],count=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)*50))
    return Array.from({length:count},(_,k):[number,number]=>[mix(x,a,k/count),mix(y,b,k/count)])
   }):ring
   const n=ring.length,start=points.length
   const samples=contour.slice(),dist=contour.map(()=>0)
   for(let j=1;j<64;j++)for(let i=1;i<64;i++){
    const x=i/64,y=j/64
    let inside=false,d=2
    for(let k=0;k<n;k++){
     const [a,b]=ring[k],[c,e]=ring[(k+1)%n]
     if((b>y)!==(e>y)&&x<(c-a)*(y-b)/(e-b)+a)inside=!inside
     const u=c-a,v=e-b,f=unit(((x-a)*u+(y-b)*v)/(u*u+v*v||1))
     d=min(d,(x-a-u*f)**2+(y-b-v*f)**2)
    }
    if(inside&&d>.000009){samples.push([x,y]);dist.push(Math.sqrt(d))}
   }
   const triangles=cdt(samples,contour.map((_,i)=>[i,(i+1)%contour.length]),{exterior:false})
   samples.forEach(([u,v],i)=>{
    const field=p.template.photoDepth
    const col=Math.min(63,Math.floor((rear?1-u:u)*64)),row=Math.min(63,Math.floor(v*64))
    const relief=field?field[row*64+col]/255-.5:0
    const depth=(1-Math.exp(-dist[i]*18))*(.082+.004*sin(48*u+3*v)+(rear?.036:.116)*relief)
    points.push({x:(u-.5)*(rear?-1:1),y:v-.5,z:(rear?-1:1)*depth,u,v,light:.95})
   })
   triangles.forEach(([i,j,k])=>faces.push([i+start,j+start,k+start,rear]))
   }
  }
  return {points,faces}
 }
 function patch(w:number,h:number,side:number,fn:(a:number,b:number)=>Vertex){
  const start=points.length
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
   const n=start+j*(w+1)+i
   points.push(fn(i/w,j/h))
   if(i&&j)faces.push([n-w-2,n-w-1,n,side],[n-w-2,n,n-1,side])
  }
 }
 for(const rear of [0,1]){
  const regions=p.template.regions.filter(a=>a.side===(rear?'back':'front'))
  const body=regions[0].outline,d=rear?-1:1
  const cut=p.template.id
  if(cut==='cut8'||cut==='cut9'){
   const pants=cut==='cut8',hem=body[pants?10:7],rise=body[5][1]
   const top=body[0][1],end=hem[1]
   const segment=(s:number,t:number,y:number,leg:number)=>{
    const extent=y<rise?mix(.5-body[0][0],.5-body[8+(pants?3:0)][0],(y-top)/(rise-top)):mix(body[5][0]-.5,.5-hem[0],(y-rise)/(end-rise))
    const gap=leg?.035*t:0
    const x=leg?leg*mix(gap,extent,leg>0?s:1-s):extent*(2*s-1)
    const legDepth=.071*sin(PI*s)**.64
    const topDepth=.112*sin(PI*s)**.64
    const seamDepth=.071*Math.abs(sin(2*PI*s))**.64
    const z=leg?legDepth:mix(topDepth,seamDepth,pants?unit((t-.72)/.28):0)+.006*sin(76*x+t*2)*sin(PI*s)*(1-t)
    return {x:x*d,y:y-.5,z:z*d,u:.5+x,v:y,light:.87+.13*sin(PI*s)}
   }
   patch(64,pants?16:48,rear,(s,t)=>segment(s,t,mix(top,pants?.355:end,t),0))
   if(pants)for(const leg of [-1,1])patch(32,36,rear,(s,t)=>segment(s,t,mix(.355,end,t),leg))
   continue
  }
  // Both sleeve heads and the armhole sample the same 27 seam stations.
  const hem=body.slice(6,-1).reverse(),armpit=body.at(-1)!
  const tee=worn&&(cut==='cut0'||cut==='cut3')
  const sewn=!tee
  const start=points.length
  patch(64,tee?54:45,rear,(s,t)=>{
   const top=body[1][1],shoulder=body[0][1],arm=armpit[1]
   const row=Math.round(t*(tee?54:45))
   const a=PI*(s-.5),f=sin(a),round=max(0,cos(a))
   const pos=(f+1)*.5*(hem.length-1),k=Math.min(hem.length-2,Math.floor(pos))
   const end=mix(hem[k][1],hem[k+1][1],pos-k)
   const finish=mix(hem[k][0],hem[k+1][0],pos-k)-.5
   const y=row<=5?mix(top,shoulder,row/5):row<=31?mix(shoulder,arm,(row-5)/26):mix(arm,end,(row-31)/(tee?23:14))
   const side=y<shoulder?mix(body[1][0],body[0][0],unit((y-top)/Math.max(.001,shoulder-top))):
    y<arm?mix(body[0][0],armpit[0],unit((y-shoulder)/Math.max(.001,arm-shoulder))):armpit[0]
   const x=mix(f*(.5-side),finish,unit((y-arm)/Math.max(.001,end-arm)))
   const ripple=.008*sin(33*x+y*3)+.004*sin(73*x-5*y)
   // Fan folds from the armhole and diagonal creases near the waist.
   const edge=Math.abs(x),asym=x>0?1:-1
   const run=y-.335-(.236-edge)*(.48+.13*asym)
   const axilla=.014*Math.sin(72*run)*Math.exp(-run*run*117-((edge-.19)**2)*122)
   const drape=.009*Math.sin(68*x+6*Math.sin(y*5)+2*asym)*t*t
   const waist=.007*Math.sin(y*89-22*edge+asym)*Math.exp(-((y-.64)**2)*58-((edge-.2)**2)*154)
   const loft=cut==='cut11'?.049*Math.sin(PI*8*t)**2:0
   const depth=(.128+loft+.023*sin(t*PI*2)+ripple*(.4+t)+axilla+drape+waist)*round**.8*unit(.41+(y-.075)*7)
   if(sewn){
    // Corresponding stations on the sleeve cap and armscye share a 3D
    // position. The front and back meet at zero depth below the armpit.
    const cap=cut!=='cut2'&&row>5&&row<31?.086*sin(PI*(row-5)/26):0
    const radial=Math.hypot(depth,cap*f)
    const shift=.006*sin(29*x*d)*unit((row-31)/14)**2
    // Stay inside the pattern ink. Interpolating right on the outer edge
    // samples transparent texels on steep segments and in the mip chain.
    const inset=flat?0:.004*Math.abs(f)**6
    const nx=x/(cut==='cut2'?.14:.108)
    const drop=neck?(rear?.04:.091)*max(0,1-nx*nx)**.66*max(0,1-t*2):0
    return {x:x*d,y:y+drop-.5+shift,z:d*radial,u:.5+x-inset*Math.sign(x),v:flat?y+drop:y+drop+.002*max(0,1-row/5)-.002*max(0,(row-40)/5),light:.78+.23*round-.065*f*round+.03*cos(33*x+3*y)}
   }
   const u=x/(p.template.id==='cut2'?.14:.108)
   const delta=neck?(rear&&!tee?.04:.091)*Math.max(0,1-u*u)**.66*Math.max(0,1-t*2):0
   return {...(tee?{tee:{face:d,row:y,lateral:f*d}}:{}),x:x*d,y:y+delta-.5+.006*sin(29*x)*t*t,z:d*depth,u:.5+x,v:y+delta,light:.76+.26*round-.08*f+.036*cos(33*x+3*y)}
  })
  if(p.template.id==='cut2')continue
  for(const region of regions.slice(1,3)){
   const q=region.outline
   patch(26,28,rear,(s,t)=>{
    const b=s
    const edge=(k:number)=>mix(t<.14?mix(q[0][k],q[1][k],t/.14):mix(q[1][k],q[2][k],(t-.14)/.86),mix(q[4][k],q[3][k],t),b)
    const u=edge(0),v=edge(1),round=sin(PI*s)
    if(sewn){
     const side=q[0][0]<.5?0:64
     const head=points[start+(5+Math.round(s*26))*65+side]
     const fade=unit(t/.38),blend=fade*fade*(3-2*fade)
     const change=head.x-(mix(q[0][0],q[4][0],s)-.5)*d
     const arc=(1-cos(PI*s))/2
     const x=(u-.5)*d+change*(1-blend)+(arc-s)*(edgeAcross(0))*d*blend
     const y=v-.5+(arc-s)*edgeAcross(1)*blend
     function edgeAcross(k:number){
      return mix(q[4][k],q[3][k],t)-(t<.14?mix(q[0][k],q[1][k],t/.14):mix(q[1][k],q[2][k],(t-.14)/.86))
     }
     const z=d*(.086-.03*t+.005*sin(t*18)+(cut==='cut11'?.026*sin(PI*7*t)**2:0))*round
     const inward=.026*(1-2*s)
     const uv=(k:number)=>edge(k)+inward*edgeAcross(k)
     return {arm:Math.sign((q[0][0]-.5)*d),along:t,across:1-2*arc,
      ...(worn&&t<.43?{cap:{x:head.x,z:head.z,v:head.v}}:{}),
      x:t?x:head.x,y:t?y:head.y,z:t?z:head.z,
      u:flat?(t?u:head.u):mix(uv(0),(q[1][0]+q[4][0])/2,.009),v:flat?(t?v:head.v):mix(uv(1),(q[1][1]+q[4][1])/2,.009),light:.78+.22*round+.035*sin(16*t)}
    }
    return {...(tee?{tee:{face:d,row:mix(q[0][1],q[4][1],b),lateral:1-2*b}}:{}),arm:Math.sign((q[0][0]-.5)*d),along:t,across:1-2*b,x:(u-.5)*d,y:v-.5,z:d*(.106-.034*t+.005*sin(t*18))*round,u,v,light:.7+.3*round+.035*sin(16*t)}
   })
  }
 }
 if(!flat&&points.some(v=>v.arm)){
  // Keep UV charts separate. Reconcile coincident stations after collisions.
  const shared=new Map<string,number>()
  points.forEach((v,i)=>{
   if(v.arm&&v.along!==0&&Math.abs(v.across!)<.99999)return
   if(!v.arm){
    // Row starts in the rear chart are shifted by both sleeve grids.
    const local=i%(points.length/2)
    if(local%65!==0&&local%65!==64)return
   }
   const vertex=v.tee
   const key=vertex?(v.arm&&v.along!==0?
    ['sleeve',v.arm,v.across,v.along].join():
    ['torso',v.arm||vertex.lateral,Math.round(vertex.row*1e6),vertex.row>.15+1e-6&&vertex.row<.39-1e-6?vertex.face:0].join()):
    [v.x,v.y,v.z].map(n=>Math.round(n*1e7)).join()
   const k=shared.get(key)
   if(k===undefined)shared.set(key,i)
   else points[k].junction=v.junction=k
  })
 }
 return {points,faces}
}



// The assembled shape is shared by orbit, still views, and live pose projection.
// Copy for callers that edit the vertex positions, never edit the paper snapshot.
const settled=new WeakMap<Project['template'],{points:Vertex[],faces:Triangle[]}>()
// Closing a short dart changes the rest position of its two legs. Spread
// this displacement through the triangle graph without pinching the whole
// hem. Neighbours on opposite sides of a cut stay independent.
function dartOffsets(net:ReturnType<typeof drapeSolver>['net']){
 const {uv,seams,owners,tri}=net
 const moves=seams.filter(([i,j])=>Math.hypot(uv[i][0]-uv[j][0],uv[i][1]-uv[j][1])>1e-5)
 if(!moves.length)return []
 if(moves.some(([i,j])=>owners[i]!==owners[j]&&(i<net.front)===(j<net.front)))return null
 const around=uv.map(()=>new Set<number>()),fixed=new Set<number>()
 for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){
  const a=tri[i+k],b=tri[i+(k+1)%3]
  around[a].add(b);around[b].add(a)
 }
 const shift=uv.map(()=>[0,0])
 for(const [a,b] of moves){
  fixed.add(a);fixed.add(b)
  for(let j=0;j<2;j++){
   shift[a][j]=(uv[b][j]-uv[a][j])*.5
   shift[b][j]=-shift[a][j]
  }
 }
 for(let pass=0;pass<32;pass++)for(let i=0;i<uv.length;i++){
  if(fixed.has(i))continue
  let dx=0,dy=0
  for(const j of around[i]){dx+=shift[j][0];dy+=shift[j][1]}
  shift[i][0]=dx/(around[i].size+.2)
  shift[i][1]=dy/(around[i].size+.2)
 }
 return shift
}
function assembled(t:Project['template']){
 const cached=settled.get(t)
 if(cached)return structuredClone(cached)
 const sim=drapeSolver(t,true)
 for(let i=0;i<10;i++)sim.advance(.05,'中厚',0,true)
 const {uv,tri,owners,pins,hood,sleeve,placed}=sim.net,x=sim.position
 const supports=Array.from(pins).filter(i=>!hood?.[owners[i]])
 const top=supports.length?Math.max(...supports.map(i=>x[3*i+1])):Math.max(...Array.from(pins,i=>x[3*i+1]))
 const lower=t.assembly?.frames.every(f=>/skirt|pant|trouser|裤|裙/i.test(f.name))??['cut8','cut9'].includes(t.id)
 const span=Math.max(.16,...supports.map(i=>Math.abs(x[3*i])*2))
 const minY=Math.min(...uv.map((_,i)=>x[3*i+1])),maxY=Math.max(...uv.map((_,i)=>x[3*i+1]))
 const center=(minY+maxY)/2,mid=(Math.max(...uv.map((_,i)=>x[3*i]))+Math.min(...uv.map((_,i)=>x[3*i])))/2
 const panelDepth=t.assembly?.frames.map(()=>0)??[]
 if(placed)owners.forEach((panel,i)=>panelDepth[panel]+=placed[i].z)
 const rear=owners.map((panel,i)=>placed?panelDepth[panel]<0:i>=sim.net.front)
 const points=uv.map(([u,v],i):Vertex=>({
  x:x[3*i]-mid,y:center-x[3*i+1],z:x[3*i+2],u:rear[i]?1-u:u,v,light:.92,
  wear:{rear:rear[i],rise:top-x[3*i+1],span,lower,sleeve:rear[i]&&t.backPanels?t.backPanels.panelRoles[owners[i]]==='sleeve':!!sleeve?.[owners[i]]}
 }))
 const parent=Int32Array.from(points,(_,i)=>i)
 function root(i:number):number{
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 for(const [i,j] of sim.net.seams)parent[root(i)]=root(j)
 for(const [i,j] of sim.net.seams)points[i].wear!.seam=points[j].wear!.seam=root(i)
 // A design cut through an already aligned flat garment should not
 // collapse its silhouette into a narrower size during the settling pass.
 // Keep the solver for separate patterns and spatial assemblies.
 const offset=t.panelRoles&&sim.net.front<uv.length?dartOffsets(sim.net):null
 if(offset){
  const shoulder=Math.max(.16,...supports.map(i=>2*Math.abs(uv[i][0]-.5)))
  const topY=Math.min(...Array.from(pins,i=>uv[i][1]))
  const seams=new Map<number,number[]>()
  const sides=Array.from(sim.net.closed),backSides=Array.from(sim.net.rearClosed)
  for(const [i,v] of points.entries()){
   const [u,y]=uv[i],arm=v.wear!.sleeve
   const f=v.wear!.rear?-1:1
   let nearest=1
   for(const k of v.wear!.rear?backSides:sides)nearest=Math.min(nearest,(uv[k][0]-u)**2+(uv[k][1]-y)**2)
   const round=Math.sin(Math.PI*.5*unit(Math.sqrt(nearest)/(arm?.11:.23)))
   const depth=(arm?.064:.125)*round**.7
   const fold=.005*sin(51*u+4*y)+.003*sin(92*u-6*y)
   v.x=mix(u-.5+(offset[i]?.[0]??0),v.x,.16)
   v.y=mix(y-.5+(offset[i]?.[1]??0),v.y,.16)
   v.z=mix(f*(depth+fold*round),v.z,.26)
   v.wear!.span=shoulder
   if(v.wear!.seam!==undefined){
    const id=v.wear!.seam!,group=seams.get(id)??[]
    group.push(i);seams.set(id,group)
   }
  }
  // A cap belongs to both charts. Give both copies the torso transform
  // before collision, including in the software projection.
  for(const group of seams.values()){
   if(group.some(i=>points[i].wear!.sleeve)&&group.some(i=>!points[i].wear!.sleeve))
    for(const i of group)points[i].wear!.armhole=true
  }
  for(const group of seams.values())for(const key of ['x','y','z'] as const){
   const mean=group.reduce((s,i)=>s+points[i][key],0)/group.length
   for(const i of group)points[i][key]=mean
  }
  for(const v of points)v.wear!.rise=v.y+.5-topY
 }
 const faces:Triangle[]=[]
 for(let i=0;i<tri.length;i+=3){
  const [a,b,c]=[tri[i],tri[i+1],tri[i+2]]
  // ClothMesh flips the rear chart at upload. panelNet already reversed
  // its winding in wearer space, so return both charts in drawing order.
  faces.push(rear[a]&&!placed?[a,b,c,1]:[a,c,b,rear[a]?1:0])
 }
 const mesh={points,faces}
 settled.set(t,mesh)
 return structuredClone(mesh)
}
