// Adapted from FashionCraft dxf_aama/write.rs (MIT, see FashionCraft-LICENSE.txt).
// Only data present in the pattern is exported. All coordinates here are mm.
// This R12 subset does not invent grading points, notches, fold or drill lines.
import type {cuttingPlan} from '../../src/studio/cuttingPlan'
import type {XY} from '../../src/studio/drafting'

export function apparelDxf(plan:ReturnType<typeof cuttingPlan>,size:'S'|'M'|'L'|'BASE'='BASE'){
 const lines:string[]=[]
 function pair(code:number,value:string|number){lines.push(String(code).padStart(3),String(value))}
 function entity(name:string,layer=0){pair(0,name);pair(8,layer)}
 function section(name:string){pair(0,'SECTION');pair(2,name)}
 function at(x:number,y:number,code=10){
  pair(code,Number(x.toFixed(5)));pair(code+10,Number(y.toFixed(5)));pair(code+20,0)
 }
 function label(x:number,y:number,text:string){
  entity('TEXT',1);at(x,y);pair(40,5);pair(1,text)
 }
 function ring(layer:number,points:XY[],height:number){
  entity('POLYLINE',layer);pair(66,1);at(0,0);pair(70,1)
  for(const [x,y] of points){entity('VERTEX',layer);at(x,height-y)}
  entity('SEQEND',layer)
  for(const [x,y] of points){entity('POINT',2);at(x,height-y)}
 }
 pair(999,'WEAVEME SAMPLE - REVIEW BEFORE CUTTING')
 section('HEADER')
 pair(9,'$ACADVER');pair(1,'AC1009')
 pair(9,'$INSBASE');at(0,0)
 pair(9,'$EXTMIN');at(0,-64)
 pair(9,'$EXTMAX');at(plan.groups.length*(plan.settings.roll+50),Math.max(...plan.groups.map(g=>g.length)))
 pair(9,'$MEASUREMENT');pair(70,1);pair(9,'$INSUNITS');pair(70,4)
 pair(0,'ENDSEC')
 section('TABLES')
 pair(0,'TABLE');pair(2,'LTYPE');pair(70,1)
 pair(0,'LTYPE');pair(2,'CONTINUOUS');pair(70,0);pair(3,'Solid line');pair(72,65);pair(73,0);pair(40,0)
 pair(0,'ENDTAB')
 const layers=[0,1,2,7,14]
 pair(0,'TABLE');pair(2,'LAYER');pair(70,layers.length)
 for(const layer of layers){
  pair(0,'LAYER');pair(2,layer);pair(70,0);pair(62,layer===14?3:layer===7?4:7);pair(6,'CONTINUOUS')
 }
 pair(0,'ENDTAB');pair(0,'ENDSEC')
 section('BLOCKS')
 const names:{id:string,x:number,y:number}[]=[]
 for(const [i,group] of plan.groups.entries())for(const p of group.list){
  const id=p.id+'_'+size
  names.push({id,x:i*(plan.settings.roll+50)+p.x,y:group.length-p.y-p.h})
  entity('BLOCK');pair(2,id);pair(70,0);at(0,0);pair(3,id)
  ring(1,p.cut,p.h);ring(14,p.net,p.h)
  const grain=interiorGrain(p.net)
  if(grain){
   const [x,a,b]=grain
   entity('LINE',7);at(x,p.h-b);at(x,p.h-a,11)
  }
  const texts=['Piece Name: '+p.id,'Quantity: 1,0','Size: '+size,'Material: GROUP_'+(i+1)]
  texts.forEach((s,k)=>label(p.w/4,p.h/2+16-k*8,s))
  entity('ENDBLK')
 }
 pair(0,'ENDSEC')
 section('ENTITIES')
 const style=['Style Name: WEAVEME','Creation Date:','Creation Time:','Author: WEAVEME','Sample Size: '+size,'Grade Rule Table:','Units: METRIC']
 style.forEach((s,k)=>label(0,-8*(k+1),s))
 for(const item of names){entity('INSERT',1);pair(2,item.id);at(item.x,item.y)}
 pair(0,'ENDSEC');pair(0,'EOF')
 return lines.join('\r\n')+'\r\n'
}

// cuttingPlan has already rotated the piece to its grain. Use the longest
// vertical interior interval, not the bounding box of a concave pattern.
export function interiorGrain(points:XY[]){
 const xs=points.map(p=>p[0]),lo=Math.min(...xs),hi=Math.max(...xs)
 let best=0,result:[number,number,number]|undefined
 for(const f of [.5,.4,.6,.3,.7,.2,.8]){
  const x=lo+f*(hi-lo),hits:number[]=[]
  points.forEach(([a,b],i)=>{
   const [c,d]=points[(i+1)%points.length]
   if((a>x)!==(c>x))hits.push(b+(x-a)*(d-b)/(c-a))
  })
  hits.sort((a,b)=>a-b)
  for(let i=1;i<hits.length;i+=2){
   const h=hits[i]-hits[i-1]
   if(h>best){best=h;result=[x,hits[i-1]+h*.2,hits[i]-h*.2]}
  }
 }
 return result
}
