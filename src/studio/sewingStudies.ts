import type {Paper} from './sewingEngine'
import type {XY} from './drafting'
import {importPattern} from './patternExchange'

// Each range uses the original path operation numbers. Reversing the
// second range indicates that its last point meets the first point of A.
export type Join=[number,number,number,number,number,number]
export type Study={title:string,parts:[string,number][],joins:Join[]}
const study=(title:string,parts:[string,number][],...joins:Join[]):Study=>({title,parts,joins})
const together=(title:string,a:string,n:number,b:string,m:number,...ranges:[number,number,number,number][])=>study(title,[[a,n],[b,m]],...ranges.map(([x,y,u,v]):Join=>[0,x,y,1,u,v]))
const mirror=(title:string,a:string,n:number,...ranges:[number,number][])=>together(title,a,n,a,n,...ranges.map(([x,y]):[number,number,number,number]=>[x,y,x,y]))
const leg=(n:number,m:number,...ranges:[number,number,number,number][])=>together('单腿内外侧','front',n,'back',m,...ranges)

// These are editable subassemblies, not complete outfits. No artificial
// seams on a single-piece bib, cloak or circular costume.
export const studies:Record<string,Study>={
 albert:study('围裙系带 · 长边对合',[['strap',4]],[0,0,1,0,3,2]),
 ashley:study('后腰育克与裤片',[['front',7],['back',6],['yoke',4]],[0,0,1,1,5,4],[0,5,6,1,1,0],[1,1,2,2,4,3]),
 bee:study('颈带长边对合',[['neckTie',5]],[0,1,2,0,5,4]),
 bella:study('侧省、腰省与单肩',[['frontSideDart',13],['back',10]],[0,1,2,0,3,2],[0,5,6,0,7,6],[1,2,3,1,4,3],[0,10,11,1,8,9]),
 benjamin:study('领结与领带连接',[['bow1',12],['collarBand',4],['bow1',12]],[0,0,1,1,1,0],[1,2,3,2,1,0]),
 bent:together('衣身 · 双肩与两侧','+front',14,'+back',14,[1,2,1,2],[5,6,5,6],[8,9,8,9],[12,13,12,13]),
 breanna:study('侧省、腰省与单肩',[['front',12],['back',10]],[0,2,3,0,4,3],[0,6,7,0,8,7],[1,2,3,1,4,3],[0,5,6,1,5,6],[0,10,11,1,8,9]),
 bruce:together('侧片接后身','side',4,'back',5,[0,1,2,3]),
 carlita:study('前侧拼片与单肩',[['front',10],['side',9],['back',13]],[0,0,1,1,8,6],[0,3,4,2,11,12]),
 carlton:study('大衣单肩与后腰省',[['front',13],['back',13]],[0,6,7,1,11,12],[1,4,5,1,6,5]),
 cathrin:study('六片腰封 · 半幅',Array.from({length:6},(_,i)=>['panel'+(i+1),[4,6,6,6,6,5][i]]),
  [0,1,2,1,6,4],[1,1,3,2,6,4],[2,1,3,3,6,4],[3,1,3,4,6,4],[4,1,3,5,5,3]),
 charlie:leg(10,13,[0,2,13,11],[6,9,3,0]),
 cornelius:together('裤脚接脚口带','back',7,'legband',9,[4,5,2,1]),
 crux:together('裤脚至膝部','front',20,'back',13,[6,11,7,8],[14,19,11,12]),
 devon:study('后育克、后中片与侧片',[['backPanel',4],['backSide',7],['backYoke',7]],[0,1,2,1,2,1],[0,2,3,2,.66,0],[1,0,1,2,1,.66]),
 florence:mirror('面罩前中弧线','mask',5,[2,4]),
 florent:together('帽檐上下层','brimBottom',4,'brimTop',10,[0,2,0,6]),
 hi:together('鱼鳍上下层','topOfFin',3,'bottomOfFin',3,[0,1,3,2],[1,2,2,1]),
 holmes:mirror('帽檐两层','visor',4,[0,2]),
 hortensia:study('包底与前后片',[['frontPanel',4],['bottomPanel',4],['frontPanel',4]],[0,2,3,1,1,0],[1,2,3,2,1,0]),
 jaeger:study('侧身拼片与肩部',[['front',15],['side',9],['back',14]],[0,0,3,1,8,5],[1,0,3,2,0,3],[0,6,7,2,5,6]),
 jane:study('袖底缝',[['sleeve',4]],[0,1,2,0,4,3]),
 jett:study('侧缝、后育克与肩线',[['front',9],['back',8],['yoke',5]],[0,1,2,1,3,4],[1,7,8,2,2,1],[0,5,6,2,3,4]),
 lucy:mirror('口袋外缘 · 留袋口','pocket',8,[0,2],[2,5],[5,7]),
 lumina:together('裤腿外侧拼片','panel',8,'leg',12,[1,4,1,4],[5,8,9,12]),
 lumira:study('整片裤腿合缝',[['leg',11]],[0,1,4,0,8,5]),
 noble:study('前后公主线与单侧拼合',[['frontInside',6],['frontOutside',10],['backInside',6],['backOutside',7]],
  [0,0,2,1,10,5],[2,2,4,3,7,5],[1,1,2,3,1,2],[0,2,3,2,4,5],[1,4,5,3,4,5]),
 octoplushy:together('相邻两片头部','headSection1',10,'headSection1',10,[0,2,10,8]),
 onyx:study('插肩袖和单侧身缝',[['front',12],['back',12],['raglanSleeve',8]],[0,0,5,1,0,5],[0,5,7,2,6,4],[1,5,7,2,1,3],[2,0,1,2,7,6]),
 opal:study('工具挂带长边对合',[['hammerLoop',4]],[0,1,2,0,4,3]),
 otis:together('连身衣单侧身缝','front',7,'back',8,[2,3,2,3]),
 paco:leg(10,10,[4,5,3,2],[6,7,1,0]),
 penelope:study('铅笔裙 · 侧缝、后中缝与八道腰省',[['+front',22],['back',16],['~back',16]],
  [0,2,4,1,7,9],[0,18,20,2,9,7],[1,0,1,2,0,1],[0,5,6,0,7,6],[0,8,9,0,10,9],[0,12,13,0,14,13],[0,15,16,0,17,16],
  [1,10,11,1,12,11],[1,13,14,1,15,14],[2,10,11,2,12,11],[2,13,14,2,15,14]),
 percy:study('腰头前中后拼合',[['waist_front',5],['waist_side',5],['waist_back',5]],[0,1,2,1,4,3],[1,1,2,2,4,3]),
 polly:study('布偶单腿内缝',[['leg',9]],[0,1,2,0,9,8]),
 sabrina:study('左右侧片与双肩',[['+front',10],['side',4],['+back',12],['~side',4]],
  [0,1,2,1,4,3],[1,1,2,2,5,4],[0,3,4,2,2,1],[0,8,9,3,3,4],[3,1,2,2,7,8],[0,6,7,2,11,10]),
 sandy:study('圆裙 · 展开与合缝',[['+skirt',10]],[0,2,3,0,8,7]),
 sasha:study('后身分割线',[['backInside',10],['backOutside',9]],[0,2,3,1,9,8],[0,3,5,1,8,6]),
 shin:together('泳裤侧缝','front',8,'back',6,[0,4,0,3]),
 skully:mirror('头顶中缝','head1',3,[1,2]),
 sophie:together('前后肩带与侧边','cup',5,'backStrap',5,[0,1,0,1],[3,4,3,4]),
 sunny:mirror('开衩裙两片 · 下部留衩','panel',4,[.3,1],[2,2.7]),
 tiberius:mirror('长袍 · 留领口与双袖窿','+tunica',6,[0,.72],[1.3,2],[4,4.7],[5.28,6]),
 tina:study('交叠前襟 · 双肩与两侧',[['front',10],['back',16],['~front',10]],[0,2,4,1,1,3],[0,7,8,1,6,7],[2,2,4,1,15,13],[2,7,8,1,10,9]),
 trayvon:together('领带大小头斜接','fabricTail',5,'fabricTip',5,[2,3,3,2]),
 tristan:study('拼片马甲单侧',[['frontInside',6],['frontOutside',9],['backInside',6],['backOutside',6]],
  [0,1,3,1,8,3],[2,0,2,3,5,3],[1,0,1,3,0,1],[0,3,4,2,2,3],[1,2,3,3,2,3]),
 uma:together('左右侧缝','front',7,'back',8,[1,2,6,7],[5,6,1,2]),
 umbra:together('左右侧缝','front',10,'back',10,[3,4,1,2],[6,7,8,9]),
 wahid:together('前贴边接里布','frontFacing',9,'frontLining',12,[0,4,11,7]),
 walburga:together('罩衫 · 双肩与两侧','+front',12,'+back',8,[1,3,.55,1],[3.3,4,1.3,2],[8,8.7,6,6.7],[9,11,7,7.45]),
 waralee:mirror('裹裤裆弧','pants',16,[10,12],[12,14]),
 yuri:study('三片帽顶',[['hoodSide',5],['hoodCenter',4],['hoodSide',5]],[0,2,4,1,1,2],[1,3,4,2,4,2])
}

export const bodyStudies=['bent','sabrina','penelope','sandy','sunny','tiberius','tina','walburga']
export const studyScope=(id:string)=>bodyStudies.includes(id)?'主体试缝':'局部试缝'
type Range={start:number,end:number,points:XY[],key:number}
type Ref={panel:string,edge:number}
const dist=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const length=(pts:XY[])=>pts.reduce((l,p,i)=>i?l+dist(p,pts[i-1]):0,0)
function at(pts:XY[],fraction:number):XY{
 if(fraction<=0)return pts[0]
 let d=length(pts)*fraction
 for(let j=1;j<pts.length;j++){
  const a=pts[j-1],b=pts[j],l=dist(a,b)
  if(l>0&&d<=l)return [a[0]+(b[0]-a[0])*d/l,a[1]+(b[1]-a[1])*d/l]
  d-=l
 }
 return pts.at(-1)!
}
function path(lines:XY[][],a:number,b:number){
 if(!(a>=0&&b<=lines.length&&b>a))throw Error('原版轮廓已变动')
 const out:XY[]=[]
 for(let j=Math.floor(a);j<Math.ceil(b);j++){
  const line=lines[j],l=Math.max(0,a-j),r=Math.min(1,b-j)
  if(!out.length)out.push(at(line,l))
  if(line.length>2){
   const size=length(line)
   let d=0
   for(let k=1;k<line.length-1;k++){
    d+=dist(line[k-1],line[k])
    if(d>l*size&&d<r*size)out.push(line[k])
   }
  }
  out.push(at(line,r))
 }
 return out
}
function resample(pts:XY[],n:number){return Array.from({length:n},(_,k)=>at(pts,k/n))}

export function cutPlan(pieces:Paper[]){
 return pieces.flatMap(p=>(p.cuts?.length?p.cuts:[undefined]).map(c=>({
  part:p.name,material:c?.material??'待核',count:c?.count??null,
  direction:c?c.bias?'斜裁':c.identical?'同向':c.count%2===0?'成对':'按原版':'待核',
  fold:c?.fold?'对折':p.axis?'有折线，核对原版':'',outline:p.lines.length?'可选':'仅 SVG'
 })))
}
// Reflect the outline across a straight boundary, never an internal grain line.
// Reject other points crossing the axis and multiple disjoint fold segments.
export function unfold(p:Paper):Paper{
 if(!p.axis||!p.lines.length)throw Error('缺少折线或完整轮廓')
 const [a,b]=p.axis,l=dist(a,b)
 if(l<1)throw Error('折线过短')
 const nx=(a[1]-b[1])/l,ny=(b[0]-a[0])/l
 const d=([x,y]:XY)=>(x-a[0])*nx+(y-a[1])*ny
 const side=p.lines.flat().map(d)
 if(Math.max(...side)>.05&&Math.min(...side)<-.05)throw Error('折线穿过裁片内部')
 const flat=p.lines.map(line=>line.every(v=>Math.abs(d(v))<=.05))
 const j=flat.findIndex((s,i)=>!s&&flat[(i+flat.length-1)%flat.length])
 if(j<0)throw Error('未找到连续对折边')
 const lines=p.lines.slice(j).concat(p.lines.slice(0,j))
 const keep=lines.slice(0,lines.findIndex(line=>line.every(v=>Math.abs(d(v))<=.05)))
 if(keep.length<2||flat.filter(Boolean).length+keep.length!==flat.length)throw Error('对折边不连续')
 const reflect=(v:XY):XY=>[v[0]-2*d(v)*nx,v[1]-2*d(v)*ny]
 return {name:p.name+'.展开',lines:[...keep,...keep.slice().reverse().map(line=>line.slice().reverse().map(reflect))]}
}

export function assembleStudy(pieces:Paper[],plan:Study){
 const parts=plan.parts.map(([label,count],i)=>{
  let p=pieces.find(p=>p.name.endsWith('.'+label.replace(/^[+~]/,'')))
  // Walburga's shoulder mark is an exact out-and-back on the upper edge.
  // Keep the original SVG and only remove this zero-area mark in the study.
  if(p?.name==='walburga.back'&&p.lines.length===7){
   const [a,b]=p.lines.slice(1,3)
   if(a.length===2&&b.length===2&&dist(a[0],b[1])<.01&&dist(a[1],b[0])<.01)
    p={...p,lines:[p.lines[0],...p.lines.slice(3)]}
  }
  if(p&&label.startsWith('+'))p=unfold(p)
  if(p&&label.startsWith('~'))p={...p,lines:p.lines.map(line=>line.map(([x,y]):XY=>[-x,y]))}
  if(!p||p.lines.length!==count)throw Error(label+' 原版轮廓改变，未套用旧缝位')
  return {name:p.name+'.试缝'+(i+1),lines:p.lines,runs:[] as Range[]}
 })
 if(!plan.joins.length)throw Error('请选择要保留的缝线')
 const refs:Ref[][]=[]
 const measurements=plan.joins.map(([a,x,y,b,u,v],key)=>{
  const left=path(parts[a].lines,x,y),right=path(parts[b].lines,Math.min(u,v),Math.max(u,v))
  const l=length(left),r=length(right)
  if(!l||!r||Math.max(l,r)/Math.min(l,r)>1.22)throw Error('第 '+(key+1)+' 组缝线长度差过大')
  const n=Math.min(18,Math.max(4,Math.ceil(Math.max(l,r)/28)),Math.floor(Math.min(l,r)/5))
  if(n<1)throw Error('缝线过短')
  parts[a].runs.push({key:key*2,start:x,end:y,points:resample(left,n)})
  parts[b].runs.push({key:key*2+1,start:Math.min(u,v),end:Math.max(u,v),points:resample(right,n)})
  return {l,r,delta:r-l}
 })
 // Lay out connected panels by the endpoints of their first shared seam.
 // The source contour stays in millimetres. The pose is independent of it.
 const pose=parts.map(()=>({r:0,x:0,y:0,known:false}))
 const turn=(p:XY,r:number):XY=>[p[0]*Math.cos(r)-p[1]*Math.sin(r),p[0]*Math.sin(r)+p[1]*Math.cos(r)]
 for(let k=0;k<parts.length;k++){
  if(pose.every(t=>t.known))break
  const next=plan.joins.find(([a,,,b])=>pose[a].known!==pose[b].known)
  if(!next){pose.find(t=>!t.known)!.known=true;continue}
  const [a,x,y,b,u,v]=next
  const point=(i:number,t:number)=>at(parts[i].lines[Math.floor(t)%parts[i].lines.length],t%1)
  const anchor=(i:number,l:number,r:number)=>{
   const s=point(i,l),t=point(i,r)
   return {c:[(s[0]+t[0])/2,(s[1]+t[1])/2] as XY,theta:Math.atan2(t[1]-s[1],t[0]-s[0])}
  }
  const forward=pose[a].known,from=forward?anchor(a,x,y):anchor(b,u,v),to=forward?anchor(b,u,v):anchor(a,x,y)
  const base=pose[forward?a:b],r=base.r+from.theta-to.theta
  const start=turn(from.c,base.r),end=turn(to.c,r)
  pose[forward?b:a]={r,x:base.x+start[0]-end[0],y:base.y+start[1]-end[1],known:true}
 }
 const panels=Object.fromEntries(parts.map(({name,lines,runs},i)=>{
  if(!runs.length)throw Error('请移除未参与的裁片')
  const ring:XY[]=[]
  let cursor=0
  const free=(end:number)=>{
   while(cursor<end){
    const next=Math.min(end,Math.floor(cursor)+1)
    const curve=path(lines,cursor,next)
    ring.push(...resample(curve,curve.length<=2?1:Math.min(4,Math.max(1,Math.floor(length(curve)/12)))))
    cursor=next
   }
  }
  for(const run of runs.sort((a,b)=>a.start-b.start)){
   if(run.start<cursor)throw Error('缝位重叠')
   free(run.start)
   refs[run.key]=run.points.map((_,j)=>({panel:name,edge:ring.length+j}))
   ring.push(...run.points);cursor=run.end
  }
  free(lines.length)
  const {r,x,y}=pose[i]
  return [name,{vertices:ring.map(([x,y])=>[x,-y]),rotation:[0,0,-r*180/Math.PI],translation:[x,-y,(i%2?1:-1)*14],
   edges:ring.map((_,i)=>({endpoints:[i,(i+1)%ring.length]}))}]
 }))
 const stitches=plan.joins.flatMap(([,,,,u,v],k)=>{
  const peer=refs[2*k+1]
  return refs[2*k].map((a,j)=>u<v?[a,peer[j],'right_wrong']:[a,peer[peer.length-1-j]])
 })
 const template=importPattern({properties:{units_in_meter:1000},pattern:{panels,stitches}})
 return {template,measurements}
}
