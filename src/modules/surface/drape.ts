import {distanceStep,projectSphere} from './constraints'
import {mountPanels} from './sewingMount'
import {Euler,Vector3} from 'three'
import {clothContacts} from './contact'
import cdt from 'cdt2d'
import {backSeams,paperSide,type Project} from '../../contracts'

type XY=[number,number]
type Edge=[number,number]
type Stitch=[Edge,Edge]
type Constraint={i:number,j:number,rest:number,alpha:number,lambda:number}
export type Weave='轻薄'|'中厚'|'硬挺'
const step=1/90
const dist=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])

export function panelLayout(t:Project['template']){
 const count=['cut2','cut8','cut9'].includes(t.id)||t.traced?1:3
 const rings=t.sections??t.regions.slice(0,count).map(r=>r.outline)
 const joins:Stitch[]=[...t.bindings??[],...t.stitches??[]]
 if(!t.traced&&count===3)joins.push([[0,rings[0].length-1],[1,4]],[[0,4],[2,4]])
 return {rings,joins}
}

// Each polygon owns its boundary vertices. Matching edges use the same number
// of samples even when the two flat lengths differ.
export function wrapEdges(t:Project['template']):Edge[]{
 if(t.traced)return t.wrapEdges??[]
 if(t.id==='cut8')return [[0,4],[0,5],[0,7],[0,8],[0,10],[0,11]]
 if(t.id==='cut9')return [[0,4],[0,5],[0,7],[0,8]]
 const edges:Edge[]=[[0,0],[0,3],[0,5],[0,t.regions[0].outline.length-2]]
 if(t.id!=='cut2')for(const i of [1,2])for(const j of [0,1,3])edges.push([i,j])
 return edges
}
export function panelNet(t:Project['template'],wrap=false){
 if(!t.backPanels||!wrap)return meshPaper(t,wrap)
 const links=backSeams(t)
 if(!links)throw Error('正背缝边无法配对')
 const count=Math.max(t.sections!.length,t.backPanels.sections.length)
 const other=paperSide(t,true)
 const lengths=(s:Project['template'],[i,j]:Edge)=>{
  const r=s.sections![i]
  return dist(r[j],r[(j+1)%r.length])
 }
 const fd=new Map<string,number>(),bd=new Map<string,number>()
 for(const link of links){
  const longest=Math.max(lengths(t,link.front),lengths(other,link.back))
  fd.set(link.front.join(),longest);bd.set(link.back.join(),longest)
 }
 const face=meshPaper(t,false,count,fd),back=meshPaper(other,false,count,bd)
 const offset=face.front
 face.uv.push(...back.uv)
 face.owners.push(...back.owners)
 for(let i=0;i<back.tri.length;i+=3)face.tri.push(offset+back.tri[i],offset+back.tri[i+2],offset+back.tri[i+1])
 for(const p of back.pins)face.pins.add(p+offset)
 for(const [a,b] of back.seams)face.seams.push([offset+a,offset+b])
 const matched=new Set<string>()
 for(const {front:[i,j],back:[k,l],reverse} of links){
  const a=face.edges[i][j],b=back.edges[k][l]
  if(a.length!==b.length)throw Error('正背边细分数不一致')
  a.forEach((v,n)=>{
   const id=b[reverse?b.length-1-n:n]+offset,key=v+','+id
   if(matched.has(key))return
   matched.add(key)
   face.closed.add(v);face.rearClosed.add(id)
   face.seams.push([v,id])
  })
 }
 return face
}
function meshPaper(t:Project['template'],wrap:boolean,sharedCount?:number,matched?:Map<string,number>){
 const {rings,joins}=panelLayout(t)
 const resolution=t.assembly?54:Math.max(18,Math.round(37/Math.sqrt(Math.max(1,(sharedCount??rings.length)/3))))
 const div=rings.map((r,i)=>r.map((a,j)=>Math.max(1,Math.ceil((matched?.get([i,j].join())??dist(a,r[(j+1)%r.length]))*resolution))))
 for(const [[i,j],[k,l]] of joins)div[i][j]=div[k][l]=Math.max(div[i][j],div[k][l])
 const uv:XY[]=[],tri:number[]=[],edges:number[][][]=[],owners:number[]=[]
 for(const [i,r] of rings.entries()){
  const base=uv.length,local:XY[]=[],ends:number[][]=[]
  for(const [j,a] of r.entries()){
   const b=r[(j+1)%r.length],n=div[i][j],ids:number[]=[]
   for(let s=0;s<n;s++){
    ids.push(base+local.length)
    local.push([a[0]+(b[0]-a[0])*s/n,a[1]+(b[1]-a[1])*s/n])
   }
   ends.push(ids)
  }
  const border=local.length
  for(let j=0;j<ends.length;j++)ends[j].push(ends[(j+1)%ends.length][0])
  edges.push(ends)
  for(let y=1;y<resolution;y++)for(let x=1;x<resolution;x++){
   const u=x/resolution,v=y/resolution
   let inside=false,near=false
   for(let j=0;j<r.length;j++){
    const [a,b]=r[j],[c,d]=r[(j+1)%r.length],dx=c-a,dy=d-b
    if((b>v)!==(d>v)&&u<a+dx*(v-b)/dy)inside=!inside
    const k=Math.min(1,Math.max(0,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1)))
    if((u-a-dx*k)**2+(v-b-dy*k)**2<.17/resolution**2){near=true;break}
   }
   if(inside&&!near)local.push([u,v])
  }
  if(uv.length+local.length>8500)throw Error('裁片网格过密，请简化轮廓')
  const faces=cdt(local,Array.from({length:border},(_,k)=>[k,(k+1)%border]),{exterior:false})
  if(!faces.length)throw Error('没有可解算的衣片')
  for(const [a,b,c] of faces)tri.push(a+base,c+base,b+base)
  uv.push(...local);owners.push(...local.map(()=>i))
 }
 const seams:Edge[]=[],groups=rings.map((_,i)=>i)
 for(const [[i,j],[k,l]] of joins){
  const a=edges[i][j],b=edges[k][l].slice()
  const cost=(v:number[])=>dist(uv[a[0]],uv[v[0]])+dist(uv[a.at(-1)!],uv[v.at(-1)!])
  if(t.assembly||cost(b.slice().reverse())<=cost(b))b.reverse()
  a.forEach((v,n)=>{if(v!==b[n])seams.push([v,b[n]])})
  const from=groups[k],to=groups[i]
  groups.forEach((g,m)=>{if(g===from)groups[m]=to})
 }
 // Keep drawing coordinates separate from physical assembly. The paper is
 // packed into a square for editing, while the simulation starts in 3D.
 const frames=t.assembly?.frames.map(f=>({...f,rot:new Euler(...f.angles.map(d=>d*Math.PI/180) as [number,number,number],'ZYX')}))
 let factor=1
 const placed=frames?uv.map(([u,v],i)=>{
  const {origin,offset,rot}=frames[owners[i]]
  return new Vector3(u-origin[0],origin[1]-v,0).applyEuler(rot).add(new Vector3(...offset))
 }):null
 const mount=t.assembly?.mount
 const waistband=mount==='pants'||mount==='skirt'||mount==='pairedPants'||mount==='pairedSkirt'
 if(placed){
  if(mount)mountPanels(t.assembly!,placed,uv,owners,edges)
  const lo=placed[0].clone(),hi=lo.clone()
  for(const p of placed){lo.min(p);hi.max(p)}
  const center=hi.clone().add(lo).multiplyScalar(.5)
  factor=.92/Math.max(.05,hi.x-lo.x,hi.y-lo.y,hi.z-lo.z)
  for(const p of placed)p.sub(center).multiplyScalar(factor)
 }
 const sleeve=frames?.map(f=>/sleeve|袖/i.test(f.name))??t.panelRoles?.map(role=>role==='sleeve')
 const hood=frames?.map(f=>/hood|帽/i.test(f.name))
 const pins=new Set<number>()
 if(!t.traced&&rings.length===3){
  // Suspend the upper sleeve seams, not the two high points of the neckline.
  pins.add(edges[0][0][0]);pins.add(edges[0][4][0])
 }else for(const group of new Set(groups)){
  const candidates=owners.map((_,i)=>i).filter(i=>groups[owners[i]]===group)
  if(t.photoFit&&rings.length===1&&t.photoFit!=='lower'){
   // The top of a hood is not the shoulder. Add two supports near the
   // shoulder caps so a photographed jacket does not collapse at the collar.
   const outline=edges[0].flat()
   const minX=Math.min(...outline.map(i=>uv[i][0])),maxX=Math.max(...outline.map(i=>uv[i][0]))
   const top=Math.min(...outline.map(i=>uv[i][1])),bottom=Math.max(...outline.map(i=>uv[i][1]))
   for(const u of [.18,.82]){
    const score=(i:number)=>Math.hypot(uv[i][0]-minX-u*(maxX-minX),uv[i][1]-top-.18*(bottom-top))
    pins.add(outline.reduce((a,b)=>score(a)<score(b)?a:b))
   }
  }
  const sleeves=candidates.filter(i=>sleeve?.[owners[i]])
  if(!placed&&sleeves.length&&candidates.length>sleeves.length){
   // A split must not move the suspension points to the neckline.
   for(const sign of [-1,1]){
    const score=(i:number)=>uv[i][1]+sign*.12*uv[i][0]
    pins.add(sleeves.reduce((a,b)=>score(a)<score(b)?a:b))
   }
   continue
  }
  const torso=candidates.filter(i=>!sleeve?.[owners[i]]&&!hood?.[owners[i]])
  for(const sign of [-1,1]){
   const score=(i:number)=>placed?-placed[i].y+sign*.51*placed[i].x:uv[i][1]+sign*.47*uv[i][0]
   const pool=torso.length?torso:candidates
   pins.add(pool.reduce((a,b)=>score(a)<score(b)?a:b))
  }
 }
 if(placed){
  // Support both sides of the shoulder seam at the same point.
  if(waistband){
   pins.clear()
   const top=Math.max(...placed.map(p=>p.y))
   // Hold evenly spaced waist points. Dart edges must be free to close.
   for(let k=0;k<12;k++){
    const a=k*Math.PI/6
    let best=Infinity,index=0
    placed.forEach((p,i)=>{
     const d=(top-p.y)*2+.14*(1-Math.cos(Math.atan2(p.z,p.x)-a))
     if(d<best){best=d;index=i}
    })
    pins.add(index)
   }
  }else if(mount==='pairedTop'&&frames&&frames.length>=2){
   // Support the actual shoulder seam on both faces. Do not collapse
   // front-to-front waist joins into the mid-plane of a combined garment.
   const top=Math.max(...placed.map(p=>p.y))
   const threshold=Math.abs(frames[0].offset[1])*factor*.043/1.5
   const anchor=new Set<number>()
   for(const [i,j] of seams){
    const p=placed[i],q=placed[j]
    if(owners[i]===owners[j])continue
    const shoulder=owners[i]<2&&owners[j]<2&&top-Math.min(p.y,q.y)<=threshold
    if(!shoulder&&Math.hypot(p.x-q.x,p.y-q.y)>.025)continue
    p.lerp(q,.5);q.copy(p)
    if(shoulder){anchor.add(i);anchor.add(j)}
   }
   if(anchor.size>=4){
    pins.clear()
    for(const i of anchor)pins.add(i)
   }
  }else if(mount==='shirt'){
   const frontEdges=edges[0]
   if(frontEdges.length===52){
    pins.clear()
    for(const index of [17,34])for(const k of frontEdges[index])pins.add(k)
   }
   for(const k of [...pins]){
    placed[k].z=0
    for(const [i,j] of seams)if(i===k||j===k){
     const other=i===k?j:i
     placed[other].copy(placed[k]);pins.add(other)
    }
   }
  }else{
   for(const k of pins)placed[k].z=0
   // GarmentCode can place the collar above the shoulders and separate
   // the front and back by 55 cm. Suspend the joined bodice, not the lapels.
   if(!mount&&frames&&['left_ftorso','right_ftorso','left_btorso','right_btorso'].every(name=>frames.some(f=>f.name===name))){
    const names=frames.map(f=>f.name)
    const shoulders=new Set<number>()
    for(const side of ['left','right']){
     const f=names.indexOf(side+'_ftorso'),b=names.indexOf(side+'_btorso')
     const top=Math.max(...placed.map((p,i)=>owners[i]===f||owners[i]===b?p.y:-Infinity))
     const height=top-Math.min(...placed.map((p,i)=>owners[i]===f||owners[i]===b?p.y:Infinity))
     for(const [i,j] of seams){
      if(!(owners[i]===f&&owners[j]===b||owners[i]===b&&owners[j]===f))continue
      if(top-Math.min(placed[i].y,placed[j].y)<height*.15){
       shoulders.add(i);shoulders.add(j)
      }
     }
    }
    if(shoulders.size>=8){
     pins.clear()
     for(const [i,p] of placed.entries())p.z-=frames[owners[i]].offset[2]*factor*.62
     for(const [i,j] of seams)if(shoulders.has(i)&&shoulders.has(j)){
      const p=placed[i],q=placed[j]
      p.lerp(q,.5);p.z=0;q.copy(p);pins.add(i);pins.add(j)
     }
     // Shared neck and sleeve corners must not drag a pinned seam apart.
     for(const [i,j] of seams){
      if(pins.has(i)&&!pins.has(j))placed[j].copy(placed[i])
      if(pins.has(j)&&!pins.has(i))placed[i].copy(placed[j])
     }
    }
   }
   // A matched two-panel top with integral sleeves can span half a metre
   // in Z before sewing. Distribute support across its shoulder seams
   // and start both sides together instead of yanking one point per side.
   if(!mount&&frames?.length===2&&frames.some(f=>/front|前片/i.test(f.name))&&frames.some(f=>/back|后片/i.test(f.name))){
    const top=Math.max(...placed.map(p=>p.y))
    const shoulders=seams.filter(([a,b])=>{
     const p=placed[a],q=placed[b]
     return owners[a]!==owners[b]&&Math.abs(p.x-q.x)<.012&&Math.abs(p.y-q.y)<.012&&
      top-p.y<.055&&Math.abs(p.x)>.07&&Math.abs(p.x)<.235
    })
    if([-1,1].every(side=>shoulders.filter(([i])=>side*placed[i].x>0).length>=3)){
     pins.clear()
     for(const [i,j] of shoulders){
      const p=placed[i],q=placed[j]
      p.lerp(q,.5);p.z=0;q.copy(p)
      pins.add(i);pins.add(j)
     }
     for(const [i,j] of seams){
      const p=placed[i],q=placed[j]
      if(Math.hypot(p.x-q.x,p.y-q.y)<.015){p.lerp(q,.5);p.z=0;q.copy(p)}
     }
     const edgesInSeam=new Set(seams.flat())
     for(const border of edges)for(const i of border.flat()){
      const p=placed[i]
      // The two neckline edges are open. Keep the plunge and depth of
      // the flat pattern instead of letting the chest collider lift it.
      if(!edgesInSeam.has(i)&&Math.abs(p.x)<.1&&top-p.y<.14){
       const span=Math.max(.001,Math.sqrt(Math.max(0,1-(p.x/.10)**2)))
       p.z=Math.sign(p.z)*.065*span
       pins.add(i)
      }
     }
     for(const p of placed){
      const r=Math.abs(p.x)
      if(!p.z)continue
      // Keep the open cuff round while the side edges close.
      const depth=r>.215?.065:Math.max(.035,.145*Math.sqrt(Math.max(0,1-(r/.26)**2)))
      p.z=Math.sign(p.z)*Math.min(Math.abs(p.z),depth)
     }
    }
   }
  }
  // A free study (a dart, tube or joined panels) may pin opposite
  // endpoints of the very seam it is closing. Suspend the whole junction
  // from one shared point instead of pulling its two ends apart.
  if(!mount&&frames?.length&&frames.every(f=>/\.试缝\d+$/.test(f.name))){
   const adjacent=new Map<number,number[]>()
   for(const [a,b] of seams){
    if(!adjacent.has(a))adjacent.set(a,[])
    if(!adjacent.has(b))adjacent.set(b,[])
    adjacent.get(a)!.push(b);adjacent.get(b)!.push(a)
   }
   const seen=new Set<number>()
   for(const i of pins){
    if(!adjacent.has(i)||seen.has(i))continue
    const points=new Set([i])
    for(const v of points)for(const next of adjacent.get(v)??[])points.add(next)
    const q=placed[i].clone().set(0,0,0)
    for(const v of points)q.add(placed[v])
    q.multiplyScalar(1/points.size)
    for(const v of points){placed[v].copy(q);pins.add(v);seen.add(v)}
   }
  }
  const crown=seams.filter(([i,j])=>hood?.[owners[i]]&&hood?.[owners[j]])
  if(crown.length){
   const score=([a,b]:Edge)=>placed[a].y+placed[b].y-.22*Math.abs(placed[a].z+placed[b].z)
   const [a,b]=crown.reduce((p,q)=>score(p)>score(q)?p:q)
   placed[a].lerp(placed[b],.5);placed[b].copy(placed[a]);pins.add(a);pins.add(b)
  }
 }
 const front=uv.length,frontIndices=tri.length,closed=new Set<number>(),rearClosed=new Set<number>()
 const closures=wrap?wrapEdges(t):[]
 if(closures.length){
  // Geometry is in wearer space. Only texture coordinates are reflected.
  for(let i=0;i<front;i++){uv.push(uv[i]);owners.push(owners[i])}
  for(let i=0;i<frontIndices;i+=3)tri.push(front+tri[i],front+tri[i+2],front+tri[i+1])
  for(const [i,j] of seams.slice())seams.push([i+front,j+front])
  for(const k of Array.from(pins))pins.add(front+k)
  for(const [i,j] of closures)for(const k of edges[i][j])closed.add(k)
  for(const k of closed){seams.push([k,k+front]);rearClosed.add(k+front)}
 }
 return {uv,tri,seams,pins,owners,edges,front,frontIndices,closed,rearClosed,placed,factor,sleeve,hood}
}

export function drapeSolver(t:Project['template'],wrap=false,preset?:{edgeKe:number,triKe:number,density:number}){
 const net=panelNet(t,wrap),{uv,tri,seams,pins}=net
 const rest=new Float32Array(net.placed?net.placed.flatMap(p=>p.toArray()):uv.flatMap(([x,y])=>[x-.5,.5-y,0]))
 const anchors=Array.from(pins).filter(i=>!net.hood?.[net.owners[i]])
 const pinTop=Math.max(...(anchors.length?anchors:Array.from(pins)).map(i=>rest[3*i+1]))
 const shoulder=Math.max(.09,...Array.from(pins,i=>Math.abs(rest[3*i])))
 const torsoRadius=Math.min(.188,shoulder*.88)
 const hasHood=net.hood?.some(Boolean)
 const cuffAxis=t.assembly?.mount==='pairedTop'?[-1,1].map(sign=>{
  const outer=net.edges[0].map(e=>[e[0],e.at(-1)!]).filter(([a,b])=>
   Math.min(sign*rest[a*3],sign*rest[b*3])>shoulder*1.04)
  if(!outer.length)return null
  const sum=([a,b]:number[])=>sign*(rest[a*3]+rest[b*3])
  const [a,b]=outer.reduce((m,v)=>sum(m)>sum(v)?m:v)
  const x0=sign*shoulder*.88
  const r=Math.min(shoulder*.41,Math.hypot(rest[a*3]-rest[b*3],rest[a*3+1]-rest[b*3+1])*.25)
  const y0=pinTop-r*1.54,dx=(rest[a*3]+rest[b*3])*.5-x0,dy=(rest[a*3+1]+rest[b*3+1])*.5-y0
  return {x0,y0,dx,dy,r,length:dx*dx+dy*dy}
 }):undefined
 const armPanel=(i:number)=>i>=net.front&&t.backPanels?.panelRoles?t.backPanels.panelRoles[net.owners[i]]==='sleeve':net.sleeve?.[net.owners[i]]
 const sleeves=net.sleeve?.some(Boolean)||t.backPanels?.panelRoles?.includes('sleeve')
 const position=rest.slice(),previous=rest.slice()
 const stretch:Constraint[]=[],bend:Constraint[]=[],sewn:Constraint[]=[]
 const across=new Map<number,number>()
 function link(list:Constraint[],i:number,j:number,rest:number){
  const fabric=(t.backPanels&&i>=net.front?t.backPanels:t).panelFabric?.[net.owners[i]]
  // Relative to the Atelier3d poplin preset. NeDO and XPBD do not share units.
  let factor=preset&&list!==sewn?(list===stretch?7.5/preset.triKe:.0012/preset.edgeKe):1
  if(fabric&&list!==sewn){
   // Dimensionless presets, not measured moduli. Bias stretch is greatest
   // diagonally to warp and weft. Reinforced panels resist bending more.
   const a=Math.atan2(uv[j][1]-uv[i][1],uv[j][0]-uv[i][0])-fabric.angle*Math.PI/180
   const bias=Math.sin(a*2)**2
   const [elastic,flex]={
    '缎面':[1.2,2.6],'运动网眼':[2.4,1.85],'绗缝尼龙':[.68,.32],
    '羊毛呢':[.83,.57],'牛仔斜纹':[.49,.36],'纯棉平纹':[1,1],
    '亚麻混纺':[.71,.69],'棉涤混纺':[1.08,.92],'待确认':[1,1]
   }[fabric.kind]
   factor=list===stretch?elastic*(1+.85*bias):flex
  }
  list.push({i,j,rest,alpha:factor,lambda:0})
 }
 for(let f=0;f<tri.length;f+=3)for(let e=0;e<3;e++){
  const a=tri[f+e],b=tri[f+(e+1)%3],c=tri[f+(e+2)%3],key=Math.max(a,b)*uv.length+Math.min(a,b)
  const d=across.get(key)
  if(d===undefined){link(stretch,a,b,dist(uv[a],uv[b])*net.factor);across.set(key,c)}
  else link(bend,c,d,dist(uv[c],uv[d])*net.factor)
 }
 for(const [i,j] of seams)link(sewn,i,j,0)
 let time=0,acc=0
 const inv=new Float32Array(uv.length).fill(1)
 const separate=clothContacts(position,inv,tri,seams,previous)
 const double=uv.length!==net.front
 const mount=t.assembly?.mount
 const lower=t.id==='cut8'||t.id==='cut9'||t.photoFit==='lower'
 const stitched=new Uint8Array(uv.length)
 for(const k of net.closed)stitched[k]=1
 for(const k of net.rearClosed)stitched[k]=1
 const mountedRest=new Float32Array(rest.length)
 // A narrow illustrated bodice may be much smaller than the default
 // mannequin. Bound the proxy by the available half-circumference before
 // resolving contacts, otherwise the side triangles stretch across its depth.
 const joinedOutline=double&&!net.placed&&t.traced&&t.sections?.length===1&&!t.backPanels
 // The front/rear indices correspond exactly only for a copied outline.
 // Taper the gap to zero at the sewn boundary, including the shoulder.
 const separation=joinedOutline?Float32Array.from(uv.slice(0,net.front),(point,i)=>{
  if(net.closed.has(i))return 0
  let d=.05
  for(const j of net.closed)d=Math.min(d,dist(point,uv[j]))
  return 1.2*d
 }):undefined
 function separatePanels(){
  if(!separation)return
  for(let i=0;i<net.front;i++){
   const j=i+net.front,a=3*i+2,b=3*j+2,weight=inv[i]+inv[j]
   const gap=separation[i]
   if(!weight||!gap)continue
   const missing=gap-position[a]+position[b]
   if(missing<=0)continue
   const delta=missing/weight
   position[a]+=delta*inv[i]
   position[b]-=delta*inv[j]
  }
 }
 // A stitched run has more bending resistance along its length than a
 // loose cut edge. Penalise the second difference within each originally
 // straight segment only. Keep notches, corners and open slits independent.
 const stays=joinedOutline?t.wrapEdges?.flatMap(([panel,index])=>{
  const edge=net.edges[panel][index]
  return edge.slice(1,-1).map((b,i)=>[edge[i],b,edge[i+2]])
 }):undefined
 function straighten(strength:number){
  if(!stays)return
  for(const [i,j,k] of stays){
   const a=inv[i],b=inv[j],c=inv[k],sum=a+4*b+c
   if(!sum)continue
   for(let d=0;d<3;d++){
    const x=3*i+d,y=3*j+d,z=3*k+d
    const delta=(position[x]-2*position[y]+position[z])*strength/sum
    position[x]-=a*delta
    position[y]+=2*b*delta
    position[z]-=c*delta
   }
  }
 }
 const axisRadius=(()=>{
  if(!joinedOutline)return .14
  const ring=t.sections![0]
  let r=.14
  for(const y of [.32,.39,.46,.53]){
   const hits=ring.flatMap(([x,v],i)=>{
    const [b,w]=ring[(i+1)%ring.length]
    return (v>y)!==(w>y)?[x+(b-x)*(y-v)/(w-v)]:[]
   })
   const left=Math.max(...hits.filter(x=>x<.5)),right=Math.min(...hits.filter(x=>x>.5))
   if(Number.isFinite(left)&&Number.isFinite(right))r=Math.min(r,.35*(right-left))
  }
  return Math.max(.035,r)
 })()
 let grab=-1
 const target=[0,0,0]
 function reset(){
  time=acc=0;grab=-1;position.set(rest);inv.fill(1)
  for(const i of pins)inv[i]=0
  for(let i=0;!net.placed&&i<uv.length;i++){
   const j=i*3,x=rest[j],y=rest[j+1]
   const side=i>=net.front?-1:1
   const arm=armPanel(i)??(net.owners[i]>0&&!t.traced)
   const depth=arm?.059:.115*Math.cos(Math.min(1,Math.abs(x)/.29)*Math.PI/2)
   const column=Math.min(63,Math.floor(64*uv[i][0])),row=Math.min(63,Math.floor(64*uv[i][1]))
   const relief=t.photoDepth?(t.photoDepth[row*64+column]/255-.5)*(side>0?.071:.021):0
   const initial=Math.max(double?.025:0,depth+relief)+.006*Math.sin(31*x+4*y)
   const gap=separation?.[i%net.front]
   position[j+2]=stitched[i]?0:side*(gap===undefined?initial:Math.max(gap*.5,Math.min(initial,gap*.98)))
  }
  previous.set(position);mountedRest.set(position)
 }
 function relax(list:Constraint[],compliance:number,first:boolean){
  const base=compliance/(step*step)
  for(const c of list){
   const alpha=base*c.alpha
   if(first)c.lambda=0
   const a=3*c.i,b=3*c.j,u=inv[c.i],v=inv[c.j]
   c.lambda=distanceStep(position,a,b,u,v,c.rest,alpha,c.lambda)
  }
 }
 function tick(kind:Weave,wind:number,body:boolean,contact:boolean,retention:number,support:number){
  time+=step
  const fitted=joinedOutline
  const compliance=kind==='轻薄'?.0018:kind==='硬挺'?.000012:.00023
  for(let i=0;i<inv.length;i++){
   const j=i*3
   if(i===grab){position.set(target,j);previous.set(target,j);continue}
   if(!inv[i])continue
   // An optional soft prior on photographed silhouettes. The inferred back
   // has no measured natural lengths, so expose this separately from bending.
   if(mount&&body&&grab===-1){
    const k=mount==='shirt'?.016:.024
    for(let d=0;d<3;d++)position[j+d]+=k*(rest[j+d]-position[j+d])
   }
   if(t.photoFit&&retention){
    const strength=retention*(grab===-1?.037:.006)
    position[j]+=strength*(rest[j]-position[j])
    position[j+1]+=.55*strength*(rest[j+1]-position[j+1])
   }
   const noise=Math.sin(time*3+rest[j]*5+rest[j+1]*3)
   // A single free-drawn panel has no side or sleeve seams to counter the
   // wind. A soft dress form supplies a distributed restoring force. Leave
   // assembled patterns alone and loosen the form while a point is held.
   const form=body&&!double&&!net.placed?support*(grab<0?1:.14):0
   const stiffness=form*(32+68*Math.max(0,.85-uv[i][1]))
   const breeze=(preset?wind*.14/preset.density:wind)/(1+.38*form*wind)
   for(let d=0;d<3;d++){
    const k=j+d,q=position[k]
    const force=d===1?-3.2:d===2?breeze*(1.8+1.6*noise):.25*breeze*noise
    const spring=stiffness*(mountedRest[k]-q)
    position[k]=q+Math.min(.024,Math.max(-.024,(q-previous[k])*(mount&&time<.52?.68:.986-.047*form)))+(force+spring)*step*step
    previous[k]=q
   }
  }
  for(let iter=0;iter<6;iter++){
   relax(stretch,kind==='轻薄'?.000002:.0000005,!iter)
   relax(bend,compliance,!iter)
   if(contact&&iter===4)separate()
   if(stays)straighten(kind==='轻薄'?.11:kind==='中厚'?.28:.44)
   relax(sewn,.00000001,!iter)
   if(body)for(let i=0;i<inv.length;i++){
    if(!inv[i]||stitched[i]&&!fitted)continue
    const k=i*3,x=position[k],y=position[k+1],side=i>=net.front?-1:1
    if(net.placed){
     // Resolve penetration along the radial direction so sewn sides can
     // slide around the torso rather than being pinned to opposite Z planes.
     const top=pinTop
     if(mount==='pants'||mount==='skirt'||mount==='pairedPants'||mount==='pairedSkirt'){
      const depth=top-y,leg=(mount==='pants'||mount==='pairedPants')&&depth>.226
      const cx=leg?(rest[k]<0?-1:1)*.076:0
      const rx=leg?Math.max(.032,.061-.052*(depth-.22)):shoulder*(.8+.12*Math.sin(Math.min(1,depth/.25)*Math.PI))
      const radius=Math.hypot((x-cx)/rx,position[k+2]/(rx*(leg?.95:.76)))
      if(radius>1e-6&&radius<1&&(leg||depth<.32)){
       position[k]=cx+(x-cx)/radius;position[k+2]/=radius
      }
      continue
     }
     const head=hasHood&&y>top+.025
     const taper=head?1-((y-top-.16)/.16)**2:1-(Math.max(0,Math.abs(y-(top-.255))-.19)/.094)**2
     if(taper>0){
      const rx=(head?.083:torsoRadius)*Math.sqrt(taper),rz=rx*(head?1.14:.74),z=position[k+2]
      const r=Math.hypot(x/rx,z/rz)
      if(r<1&&r>1e-7){position[k]=x/r;position[k+2]=z/r}
     }
     const arm=cuffAxis?.[rest[k]<0?0:1]
     if(arm&&net.owners[i]<2&&Math.abs(rest[k])>shoulder*.82&&arm.length>1e-8){
      const {x0,y0,dx,dy,r,length}=arm
      const u=Math.max(0,Math.min(1.06,((x-x0)*dx+(y-y0)*dy)/length))
      projectSphere(position,k,x0+u*dx,y0+u*dy,0,r*(1.16-.16*u),iter===5)
     }
     if(sleeves&&armPanel(i)){
      const sign=rest[k]<0?-1:1
      const ax=Math.abs(x)-shoulder,ay=top-y
      const along=Math.max(0,Math.min(.35,.62*ax+.785*ay))
      projectSphere(position,k,sign*(shoulder+.62*along),top-.785*along,0,.055-.044*along,iter===5)
     }
     continue
    }
    const waist=lower?.18:.174-.035*Math.exp(-((y+.025)**2)/.016)
    if(fitted){
     // Radial sliding allows the cloth to wrap around the side of the
     // mannequin. A fixed Z floor left an abrupt step at each sewn vertex.
     const dz=Math.max(0,Math.abs(y-.08)-.195)/.226
     if(dz<1){
      const rx=Math.min(waist,axisRadius*(1+.15*Math.min(1,Math.abs(y-.08)/.19)))*Math.sqrt(1-dz*dz)
      const rz=rx*.74,z=position[k+2],radial=Math.hypot(x/rx,z/rz)
      if(radial>1e-6&&radial<1){
       const scale=1+Math.min(.75,(1/radial-1)*.68)
       position[k]*=scale;position[k+2]*=scale
      }
     }
     continue
    }
    const d=lower?1-(x/waist)**2-((y-.264)/.178)**2:
      1-(x/waist)**2-(Math.max(0,Math.abs(y-.08)-.195)/.226)**2
    let z=d>0?.126*Math.sqrt(d)-.01:0
    if(armPanel(i)??(!t.traced&&net.owners[i]>0)){
     const arm=.248+Math.min(.11,Math.max(0,.34-y)*.29)
     const q=(Math.abs(x)-arm)/.095
     if(Math.abs(q)<1)z=Math.max(z,.086*Math.sqrt(1-q*q)-.02)
    }
    if(z>0)position[k+2]=side*Math.max(side*position[k+2],z)
   }
   if(fitted&&body&&contact)separatePanels()
  }
 }
 function advance(seconds:number,kind:Weave,wind:number,body:boolean,contact=true,retention=.72,support=0){
  acc+=Math.min(.05,seconds)
  while(acc>=step){tick(kind,wind,body,contact,retention,Math.max(0,Math.min(1,support)));acc-=step}
 }
 function hold(i:number,x:number,y:number,z:number){
  if(i<0||i>=uv.length||pins.has(i))return
  if(grab>=0&&grab!==i)inv[grab]=1
  grab=i;inv[i]=0;target[0]=x;target[1]=y;target[2]=z
 }
 function release(){if(grab>=0)inv[grab]=1;grab=-1}
 reset()
 return {net,position,advance,hold,release,reset}
}
