import type {Vector3} from 'three'
import type {Project} from '../../contracts'
type Assembly=NonNullable<Project['template']['assembly']>
type XY=[number,number]
const clamp=(x:number)=>Math.min(1,Math.max(0,x))

// Initial guess only. XPBD rest lengths are always derived from the flat paper.
export function mountPanels(assembly:Assembly,placed:Vector3[],uv:XY[],owners:number[],edges:number[][][]){
 const kind=assembly.mount
 if(kind?.startsWith('paired')){
  const flat=placed.map(p=>p.clone())
  // A front/back pair spans half the circumference on each side. The top and
  // bottom must use the same projection at the waist, even on a high-low hem.
  for(const [i,list] of edges.entries()){
   const outline=list.map(([j])=>flat[j])
   const upper=kind==='pairedTop'&&i<2
   const y0=Math.max(...outline.map(p=>p.y))
   const factor=Math.max(.0001,Math.abs(assembly.frames[0].offset[1])/1.5)
   const shoulder=Math.max(...outline.filter(p=>p.y>=y0-.041*factor).map(p=>Math.abs(p.x)))
   const waistY=upper?Math.min(...outline.map(p=>p.y)):y0
   const waist=Math.max(...outline.filter(p=>Math.abs(p.y-waistY)<.000001).map(p=>Math.abs(p.x)))
   const outer=upper?waist:Math.max(...outline.map(p=>Math.abs(p.x)))
   const bottom=Math.min(...outline.map(p=>p.y))
   for(let k=0;k<placed.length;k++){
    if(owners[k]!==i)continue
    const p=placed[k],distance=y0-p.y,down=clamp(distance/Math.max(.0001,y0-bottom))
    const w=Math.max(.0001,upper?shoulder+(waist-shoulder)*down:waist+(outer-waist)*down)
    const alpha=Math.max(-1,Math.min(1,p.x/w))*Math.PI*.5
    const radius=w*2/Math.PI,face=i%2?-1:1
    const blend=upper?clamp((distance/factor-.04)/.26):1
    const offset=Math.sign(p.x)*Math.max(0,Math.abs(p.x)-w)
    // Give integral sleeves a hollow cross section before contact solving.
    // Otherwise the fore and rear start coincident and can invert either cuff.
    const sleeve=upper&&Math.abs(p.x)>shoulder&&distance<factor*.55
    p.z=sleeve?face*.045*factor:face*((1-blend)*factor*.064+blend*radius*.86)*Math.cos(alpha)
    p.x=p.x*(1-blend)+(radius*1.09*Math.sin(alpha)+offset)*blend
   }
  }
  return
 }
 if(!kind||!assembly.suggestedMm)return
 const unit=1/assembly.suggestedMm
 const frames=assembly.frames
 const outline=edges.map((list,i)=>list.map(([v]):XY=>[(uv[v][0]-frames[i].origin[0])/unit,(uv[v][1]-frames[i].origin[1])/unit]))
 const bounds=outline.map(r=>{
  const xs=r.map(p=>p[0]),ys=r.map(p=>p[1])
  return {l:Math.min(...xs),r:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)}
 })
 function span(i:number,y:number){
  const ring=outline[i],xs:number[]=[]
  for(let j=0;j<ring.length;j++){
   const [x0,y0]=ring[j],[x1,y1]=ring[(j+1)%ring.length]
   if(y1!==y0&&y>=Math.min(y0,y1)&&y<=Math.max(y0,y1))xs.push(x0+(x1-x0)*(y-y0)/(y1-y0))
  }
  return xs.length>1?[Math.min(...xs),Math.max(...xs)]:[bounds[i].l,bounds[i].r]
 }
 // Identify the outer end of the slanted shoulder seam by its paired side.
 const family=frames[0].name.split('.')[0]
 const shirt=family==='simon'||family==='simone',raglan=family==='shelly'||family==='hugo'
 const underarm=shirt?9:['bibi','diana','huey','toni','hannah','hugo','shelly'].includes(family)?13:7
 const shoulder=outline[0][Math.min(underarm+10,edges[0].length-1)][0]
 const shoulderX=raglan?bounds[0].r*.68:Math.abs(shoulder)
 const armY=outline[0][Math.min(underarm,edges[0].length-1)][1]
 for(let v=0;v<uv.length;v++){
  const i=owners[v],f=frames[i],b=bounds[i],p=placed[v]
  const x=(uv[v][0]-f.origin[0])/unit,y=(uv[v][1]-f.origin[1])/unit
  const side=f.name.endsWith('L')?-1:1,face=f.name.includes('.back')||f.name.endsWith('.yoke')?-1:1
  if(kind==='pants'){
   const [left,right]=span(i,Math.min(b.bottom-20,Math.max(46,y)))
   const crotch=family==='shale'?b.bottom-58:family==='lily'?b.top+193:face===1?(outline[i][side>0?23:9]?.[1]??b.top+.25*(b.bottom-b.top)):outline[i][0]?.[1]
   const blend=clamp((crotch-y+55)/185)
   const join=blend*blend*(3-2*blend)
   const r=Math.max(25,Math.min(90,(right-left)/Math.PI))
   const pelvis=clamp(y/160)
   const hipRadius=Math.min(182,Math.max(116,(b.r-b.l)*.48))*(.86+.14*pelvis)
   const ratio=clamp((x-left)/Math.max(1,right-left))
   const a=(face===side?1-ratio:ratio)*Math.PI
   // Waist panels cover a quarter of the pelvis, leg panels half a leg.
   p.set(side*((r+10-r*Math.cos(a))*(1-join)+hipRadius*Math.sin(a/2)*join),-y,face*(r*(1-join)*Math.sin(a)+join*.77*hipRadius*Math.cos(a/2)))
  }else if(kind==='skirt'){
   const [left,right]=span(i,y<25?25:y)
   const a=clamp((x-left)/Math.max(1,right-left))*Math.PI
   const r=Math.max(1,right-left)/Math.PI
   p.set(-face*r*1.1*Math.cos(a),-y,face*r*.88*Math.sin(a))
  }else if(f.name.includes('sleeve')){
   const half=(b.r-b.l)*.5
   const radius=half/Math.PI
   const t=clamp((x-b.l)/(2*half)),a=Math.PI*(2*t-1)
   const pit=family==='shelly'?b.top+233:0
   const cap=clamp((y-b.top)/Math.max(1,pit-b.top))
   const h=Math.max(y-pit,0)
   const under=clamp(Math.abs(2*t-1))
   const baseX=shoulderX+radius*(Math.cos(a)-1)*.32+cap*45
   p.set(side*(baseX+h*.57),-(32+(armY-32)*(.57*cap+.43*under)+h*.82),-side*radius*Math.sin(a))
  }else{
   const ratio=Math.min(1,Math.abs(x)/Math.max(5,b.r,-b.l))
   const across=clamp((y-32)/Math.max(1,armY-32))
   p.set(x*(1-.24*across*ratio*ratio),-y,face*(16+82*across)*Math.cos(ratio*Math.PI/2))
  }
  p.multiplyScalar(unit)
 }
}
