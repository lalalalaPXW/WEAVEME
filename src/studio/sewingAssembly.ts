import {importPattern} from './patternExchange'
import type {Paper} from './sewingEngine'
import type {XY} from './drafting'

const distance=([x,y]:XY,[u,v]:XY)=>Math.hypot(x-u,y-v)
export const pairedDesigns=['teagan','aaron','sven','brian','sarah','titan','bibi','diana','huey','shelly','hugo','toni','hannah','simon','simone','lily','shale']
type Seam={panel:string,edge:number}
type Run={points:XY[],tag?:string}
function sample(points:XY[],count:number){
 const lengths=[0]
 for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+distance(points[i],points[i-1]))
 return Array.from({length:count},(_,i):XY=>{
  if(i===0)return points[0]
  const d=lengths.at(-1)!*i/count,j=lengths.findIndex(v=>v>=d)
  const t=(d-lengths[j-1])/(lengths[j]-lengths[j-1])
  return [points[j-1][0]*(1-t)+points[j][0]*t,points[j-1][1]*(1-t)+points[j][1]*t]
 })
}
function simplify(points:XY[],limit:number):XY[]{
 const a=points[0],b=points.at(-1)!,dx=b[0]-a[0],dy=b[1]-a[1]
 const div=dx*dx+dy*dy||1
 let max=limit,index=0
 for(let i=1;i<points.length-1;i++){
  const [x,y]=points[i],t=Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/div))
  const d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)
  if(d>max){max=d;index=i}
 }
 return index?[...simplify(points.slice(0,index+1),limit).slice(0,-1),...simplify(points.slice(index),limit)]:[a,b]
}
const group=(lines:XY[][],from:number,to:number,count:number,tag?:string):Run=>({points:[...sample(lines.slice(from,to).flat(),count),lines[to-1].at(-1)!],tag})
function reverse(runs:Run[],reflect=false){
 return runs.slice().reverse().map(({points,tag})=>({points:points.slice().reverse().map(([x,y]):XY=>[reflect?-x:x,y]),tag}))
}
const topHalf=(name:string,lines:XY[][],side:string,face:string)=>{
 // Start at the centre hem. The library rotates paths and sometimes supplies both halves.
 if(['bibi','diana','huey','shelly','hugo','toni','hannah'].includes(name)){
  const rotate=(n:number)=>lines.slice(n).concat(lines.slice(0,n))
  const full=name==='toni'||name==='hannah'
  const raglan=name==='shelly'||name==='hugo'
  const l=name==='bibi'?rotate(face==='front'?2:9):name==='huey'?rotate(7):name==='shelly'?rotate(5):lines
  const n=name==='bibi'?10:name==='huey'?8:raglan?6:full?16:9
  if(l.length!==n||Math.abs(l[0][0][0])>.1||Math.abs(l[full?8:n-1][0][0])>.1)throw Error('主片定位改变，请分片导入')
  const a=name==='bibi'?4:raglan||name==='huey'?2:3,b=raglan?4:a+3
  return [group(l,0,1,5),group(l,1,a,8,'side'+side),group(l,a,b,10,face+side),
   ...raglan?[]:[group(l,b,b+1,2,'shoulder'+side)],group(l,raglan?b:b+1,raglan?b+1:b+2,8)]
 }
 const a=name==='aaron'||name==='brian'?1:0
 const k=({aaron:4,brian:6,sven:5,teagan:4} as Record<string,number>)[name]
 if(lines.length!==k+2+(a?0:1))throw Error('轮廓已改变，请改用分片导入')
 return [group(lines,a,a+1,1),group(lines,a+1,a+2,6,'side'+side),
  group(lines,a+2,k,10,name==='aaron'?undefined:face+side),
  group(lines,k,k+1,1,'shoulder'+side),group(lines,k+1,k+2,8)]
}
export function sewingAssembly(id:string,pieces:Paper[],paired:boolean){
 const panels:Record<string,{vertices:XY[],translation:number[],rotation:number[],edges:{endpoints:number[]}[]}>={}
 const open=new Map<string,Seam[]>(),stitches:Seam[][]=[]
 function add(name:string,runs:Run[],x=0,y=0,z=0,angle=0){
  const vertices:XY[]=[]
  for(const {points,tag} of runs){
   const seams=points.slice(0,-1).map(([u,v])=>{
    vertices.push([u,-v]);return {panel:name,edge:vertices.length-1}
   })
   if(tag){
    const prior=open.get(tag)
    if(!prior)open.set(tag,seams)
    else{
     if(prior.length!==seams.length)throw Error('缝边分段不一致')
     seams.reverse().forEach((s,j)=>stitches.push([prior[j],s]))
     open.delete(tag)
    }
   }
  }
  panels[name]={vertices,translation:[x,y,z],rotation:[0,0,angle],edges:vertices.map((_,i)=>({endpoints:[i,(i+1)%vertices.length]}))}
 }
 const piece=(suffix:string)=>{
  const found=pieces.find(p=>p.name.endsWith('.'+suffix))
  if(!found?.lines.length)throw Error('主裁片不完整，请使用分片导入')
  return found.lines
 }
 if(!paired){
  const side=Math.ceil(Math.sqrt(pieces.length))
  const span=Math.max(...pieces.map(p=>Math.max(...[0,1].map(i=>{
   const values=p.lines.flat().map(v=>v[i]);return Math.max(...values)-Math.min(...values)
  }))))
  pieces.forEach(({name,lines},i)=>{
   const raw=lines.flat()
   if(!raw.length)throw Error('轮廓未闭合，请查看原版 SVG')
   const minX=Math.min(...raw.map(p=>p[0])),minY=Math.min(...raw.map(p=>p[1]))
   let ring:XY[]=[]
   for(let eps=.7;eps<20;eps*=1.5){
    ring=simplify(raw,eps).slice(0,-1)
    if(ring.length<=96)break
   }
   const threshold=span*side*.00115
   ring=ring.filter((p,i)=>distance(p,ring[(i+1)%ring.length])>threshold)
   add(name,[{points:[...ring,ring[0]]}],i%side*span*1.06-minX,minY-Math.floor(i/side)*span*1.06)
  })
 }else if(id==='sarah'){
  for(const face of ['front','back']){
   const l=piece(face),front=face==='front'
   if(l.length!==(front?16:22))throw Error('裙片轮廓发生变化，请分片导入')
   const b=front?5:17
   const run=[group(l,0,3,10,'left'),...front?[group(l,3,5,1)]:l.slice(3,b).map((_,i)=>group(l,i+3,i+4,l[i+3].length>2?4:1)),
    group(l,b,b+3,10,'right'),...front?l.slice(8).map((_,i)=>group(l,i+8,i+9,l[i+8].length>2?4:1)):[group(l,20,22,1)]]
   for(const [n,k] of (front?[[9,10],[13,14]]:[[4,5],[7,8],[11,12],[14,15]])){
    const tag=face+'-dart'+n
    run[n-(front?5:2)]=group(l,n,n+1,4,tag)
    run[k-(front?5:2)]=group(l,k,k+1,4,tag)
   }
   const xs=l.flat().map(([x])=>x)
   add(id+'.'+face,run,-(Math.min(...xs)+Math.max(...xs))/2,0,front?85:-85)
  }
 }else if(id==='lily'||id==='shale'){
  const tights=id==='lily'
  for(const face of ['front','back']){
   const l=piece(face),front=face==='front'
   if(l.length!==(tights?front?8:9:7))throw Error('裤片轮廓改变，请分片导入')
   const w=Math.abs(l.flat().reduce((s,p)=>s+p[0],0)/l.flat().length)
   for(const sign of [1,-1]){
    const inner='in'+sign,outer='out'+sign
    const runs=tights?front?
     [group(l,0,2,14,outer),group(l,2,3,1),group(l,3,5,12,inner),group(l,5,7,10,face),group(l,7,8,1)]:
     [group(l,0,2,12,inner),group(l,2,3,1),group(l,3,6,14,outer),group(l,6,7,1),group(l,7,9,10,face)]
     :front?[group(l,0,1,4),group(l,1,4,9,outer),group(l,4,5,5),group(l,5,6,4,inner),group(l,6,7,9,face)]:
      [group(l,0,1,9,face),group(l,1,2,4,inner),group(l,2,3,5),group(l,3,6,9,outer),group(l,6,7,4)]
    const reflect=front!==tights
    const right=reflect?reverse(runs,true):runs
    add(id+'.'+face+(sign>0?'R':'L'),sign>0?right:reverse(right,true),sign*(tights?310-w:12),0,front?86:-86)
   }
  }
 }else if(id==='titan'){
  for(const face of ['front','back']){
   const l=piece(face),front=face==='front'
   if(l.length!==7)throw Error('裤片轮廓发生变化，请分片导入')
   const width=Math.abs(l[4][0][0]-l[front?1:0][0][0])*.72
   for(const sign of [1,-1]){
    const runs=front?[group(l,0,2,12,'out'+sign),group(l,2,3,1),group(l,3,4,10,'in'+sign),group(l,4,6,8,face),group(l,6,7,1)]:
     [group(l,0,1,10,'in'+sign),group(l,1,2,1),group(l,2,4,12,'out'+sign),group(l,4,5,1),group(l,5,7,8,face)]
    for(const r of runs)r.points=r.points.map(([u,v])=>[u*(front?-1:1),v])
    add(id+'.'+face+(sign===1?'R':'L'),sign===1?runs:reverse(runs,true),sign*width,0,front?86:-86)
   }
  }
 }else{
  for(const face of ['front','back']){
   if(id==='simon'||id==='simone'){
    const shoulder=id==='simone'?9:7
    if(face==='front'){
     for(const side of ['R','L']){
      const l=piece(side==='R'?'frontLeft':'frontRight')
      if(l.length!==shoulder+5)throw Error('衬衫前襟改变，请分片导入')
      // Fold the placket at centre front. Keep each half separate for opening.
      const runs=[group(l,0,1,1),group(l,1,shoulder-3,8,'side'+side),group(l,shoulder-3,shoulder,10,'front'+side),
       group(l,shoulder,shoulder+1,2,'shoulder'+side),group(l,shoulder+1,shoulder+2,6),{points:[l[shoulder+2][0],l[0][0]]}]
      add(id+'.front'+side,side==='R'?runs:reverse(runs),side==='R'?4:-4,0,85)
     }
    }else{
     const l=piece(face),y=piece('yoke')
     if(l.length!==9||y.length!==8)throw Error('衬衫后背改变，请分片导入')
     const half=(s:string)=>[group(l,0,1,1),group(l,1,4,8,'side'+s),group(l,4,7,7,'backLower'+s),group(l,7,8,8,'yoke'+s)]
     const shoulderHalf=(s:string)=>[group(y,0,1,8,'yoke'+s),group(y,1,2,3,'backUpper'+s),group(y,2,3,2,'shoulder'+s),group(y,3,4,6)]
     add(id+'.back',reverse([...half('R'),...reverse(half('L'),true)]),0,0,-85)
     add(id+'.yoke',reverse([...shoulderHalf('R'),...reverse(shoulderHalf('L'),true)]),0,0,-85)
    }
    continue
   }
   const lines=piece(face)
   const runs=[...topHalf(id,lines,'R',face),...reverse(topHalf(id,lines,'L',face),true)]
   add(id+'.'+face,face==='front'?runs:reverse(runs),0,0,face==='front'?85:-85)
  }
  if(id==='shelly'||id==='hugo'){
   const l=piece(id==='shelly'?'raglanSleeve':'sleeve')
   if(l.length!==(id==='shelly'?8:9))throw Error('插肩袖轮廓改变，请分片导入')
   for(const side of ['R','L']){
    const under='under'+side
    const runs=id==='shelly'?[group(l,0,1,5,under),group(l,1,3,10,'back'+side),group(l,3,4,5),group(l,4,6,10,'front'+side),group(l,6,7,5,under),group(l,7,8,1)]:
      [group(l,0,2,5),group(l,2,4,10,'front'+side),group(l,4,5,5,under),group(l,5,6,1),group(l,6,7,5,under),group(l,7,9,10,'back'+side)]
    const s=side==='R'?1:-1
    add(id+'.sleeve'+side,s===1?runs:reverse(runs,true),s*310,id==='shelly'?0:-223,0,s*38)
   }
  }else if(id!=='aaron'){
   const lines=piece('sleeve')
   const shirt=id==='simon'||id==='simone',curved=id==='toni'||id==='hannah'
   if(lines.length!==(shirt?13:curved?9:8))throw Error('袖片轮廓发生变化，请分片导入')
   const start=id==='teagan'?2:shirt||['sven','huey','diana'].includes(id)?1:curved?4:3
   const cap=lines.slice(start,start+5).flat()
   const half=sample(cap,20)
   const height=Math.min(...cap.map(p=>p[1]))
   const x=Math.max(...piece(shirt?'frontLeft':'front').flat().map(p=>p[0]))
   for(const sign of [1,-1]){
    const side=sign>0?'R':'L'
    const runs=[{points:[...half.slice(0,11)],tag:'back'+side},{points:[...half.slice(10),cap.at(-1)!],tag:'front'+side}]
    if(shirt)runs.splice(0,1,{points:half.slice(0,8),tag:'backLower'+side},{points:half.slice(7,11),tag:'backUpper'+side})
    const rest=lines.slice(start+5).concat(lines.slice(0,start))
    const under=[group(rest,0,1,4,'under'+side),group(rest,1,rest.length-1,curved||shirt?8:1),group(rest,rest.length-1,rest.length,4,'under'+side)]
    const all=[...runs,...under]
    add(id+'.sleeve'+side,sign>0?all:reverse(all,true),sign*(x+100-height*.6),height*.65,0,sign*44)
   }
  }
 }
 if(open.size)throw Error('存在未配对的缝边')
 const t=importPattern({properties:{units_in_meter:1000},pattern:{panels,stitches}})
 if(paired)t.assembly!.mount=['titan','lily','shale'].includes(id)?'pants':id==='sarah'?'skirt':'shirt'
 return t
}

// Never silently repair self-crossing outlines. Keep all original SVG paths.
export function transferable(id:string,pieces:Paper[]){
 const closed=pieces.flatMap((p,i)=>p.lines.length?[i]:[])
 const works=(ids:number[])=>{
  try{sewingAssembly(id,ids.map(i=>pieces[i]),false);return true}catch{return false}
 }
 if(works(closed))return closed
 const usable:number[]=[]
 for(const i of closed)if(works([...usable,i]))usable.push(i)
 return usable
}
