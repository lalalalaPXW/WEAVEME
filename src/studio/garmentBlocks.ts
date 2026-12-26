import {clothCraft} from './clothCraft'
import type {XY} from './drafting'

// Flat draft in metres, front & back share a world frame. Edge names survive
// changes of contour length, including open slit edges and unequal hems.
export function garmentBlocks(values:Map<string,string>){
 const num=(key:string,min:number,max:number,defaultValue?:number)=>{
  const n=Number(values.get(key)??defaultValue)
  if(!Number.isFinite(n)||n<min||n>max)throw Error('参数 '+key+' 超出支持范围 '+min+'–'+max)
  return n
 }
 const upper=values.get('meta.upper'),bottom=values.get('meta.bottom'),top=upper!=='null',lower=bottom!=='null'
 if(!upper||!bottom||(!top&&!lower)||!['Shirt','FittedShirt','null'].includes(upper)||
    !['Pants','Skirt2','PencilSkirt','SkirtCircle','AsymmSkirtCircle','null'].includes(bottom))
  throw Error('请选上衣、裤装、直裙、圆摆裙或组合装。复杂款可用纸样 JSON。')
 const panels:{id:string,pattern:{width:number,height:number},polygon:{points:XY[],edges:string[]},placement:{translation:number[],rotation_degrees:number[]}}[]=[]
 const seams:{a:{panel:string,side:string},b:{panel:string,side:string},reverse_b:boolean}[]=[]
 const mate=(p:string,q:string,k:string,rev=false)=>seams.push({a:{panel:p,side:k},b:{panel:q,side:k},reverse_b:rev})
 function piece(name:string,rear:boolean,y:number,rows:[string,number,number][]){
  const id=name+(rear?'Back':'Front')
  const points=rows.map(([,x,y]):XY=>[x,y]),edges=rows.map(([s])=>s)
  const span=(d:number)=>Math.max(...points.map(q=>q[d]))-Math.min(...points.map(q=>q[d]))
  panels.push({id,pattern:{width:span(0),height:span(1)},polygon:{points,edges},
   placement:{translation:[0,1.5-y,rear?-.15:.22],rotation_degrees:[0,0,0]}})
  if(rear)for(const k of edges)if(k.startsWith('+'))mate(name+'Front',id,k)
 }
 const join=top?.29+.37*num('shirt.length',.5,3.5):.51
 const side=top?.22*num('shirt.width',.8,1.45):.22
 const waist=top?side*num('shirt.flare',.7,1.6)*(upper==='FittedShirt'?.84:1):.19
 if(top){
  if(values.get('shirt.strapless')!=='false'||values.get('shirt.openfront')!=='false')throw Error('无肩带或开襟请导入生成后的纸样 JSON')
  const bare=values.get('sleeve.sleeveless')
  if(!['false','true'].includes(bare??''))throw Error('缺少有袖或无袖设置')
  const arm=bare==='true'?0:num('sleeve.length',.1,1.15)
  const open=arm?.09*num('sleeve.end_width',.3,1.6):0
  const end=side+.11+.34*arm,centre=.18+.25*arm
  const neck=Math.min(side*.72,.075+.044*num('collar.width',-.5,1,.12))
  for(const rear of [false,true]){
   const kind=values.get(rear?'collar.b_collar':'collar.f_collar')
   const depth=rear?.026+.053*num('collar.bc_depth',0,2,.1):.041+.1*num('collar.fc_depth',0,2,.44)
   const rows:[string,number,number][]=[['neckL',-neck,0]]
   if(kind==='VNeckHalf')rows.push(['neckR',0,depth])
   else if(kind==='SquareNeckHalf')rows.push(['neckB',-neck,depth],['neckR',neck,depth])
   else if(kind==='CircleNeckHalf'||kind==='CircleArcNeckHalf'){
    for(let k=1;k<8;k++)rows.push(['neck'+k,-neck*Math.cos(k*Math.PI/8),depth*Math.sin(k*Math.PI/8)])
   }else throw Error('支持圆领、方领和 V 领')
   rows.push(['+shoulderR',neck,0],[arm?'+armR':'armholeR',side,.04])
   if(arm)rows.push(['cuffR',end,centre-open],['+underR',end-.08,centre+open])
   rows.push(['+sideR',side,.29],['waist',waist,join],['+sideL',-waist,join],[arm?'+underL':'armholeL',-side,.29])
   if(arm)rows.push(['cuffL',-end+.08,centre+open],['+armL',-end,centre-open])
   rows.push(['+shoulderL',-side,.04])
   piece('top',rear,0,rows)
  }
 }
 if(lower)for(const rear of [false,true]){
  const rows:[string,number,number][]=[['waist',-waist,0],['+hipR',waist,0]]
  if(bottom==='Pants'){
   const width=Math.max(waist,.216*num('pants.width',1,1.5)),hip=.205*num('pants.rise',.5,1)
   const h=hip+.86*num('pants.length',.2,.9),end=.5*width*(1+num('pants.flare',.5,1.2))
   rows.push(['+outerR',width,hip],['hemR',end,h],['+innerR',.028,h],['+innerL',0,hip+.052],
    ['hemL',-.028,h],['+outerL',-end,h],['+hipL',-width,hip])
  }else{
   const pencil=bottom==='PencilSkirt',simple=bottom==='Skirt2',group=pencil?'pencil-skirt.':simple?'skirt.':'flare-skirt.'
   const hip=.12*num(group+'rise',.5,1,1),length=num(group+'length',pencil?.2:-.2,.95)
   const h=hip+.21+.82*length,w=Math.max(.226,waist+.018)
   const end=w*(pencil?num(group+'flare',.6,1.5):simple?1+.035*num(group+'flare',0,20):1+.94*num(group+'suns',.1,1.95))
   const skew=pencil?Math.tan(num(group+'low_angle',-30,30,0)*Math.PI/180)*Math.min(end,.32):0
   const slit=(key:string)=>pencil?num(group+key+'_slit',0,.9,0):0
   const right=slit('right'),left=slit('left')
   rows.push(['+sideR',w,hip])
   if(right)rows.push(['openR',end+(w-end)*right,h+skew-(h+skew-hip)*right])
   rows.push(['hemR',end,h+skew])
   const frac=bottom==='AsymmSkirtCircle'&&!rear?num('flare-skirt.asymm.front_length',.1,.9):1
   const lift=(1-frac)*(h-hip)
   for(let j=1;j<8;j++){
    const x=1-j/4
    rows.push(['hem'+j,x*end,h+x*skew+(1-x*x)*((pencil||simple?0:.13*end)-lift)])
   }
   rows.push([left?'openL':'+sideL',-end,h-skew])
   if(left)rows.push(['+sideL',-end+(end-w)*left,h-skew-(h-skew-hip)*left])
   rows.push(['+hipL',-w,hip])
  }
  piece('lower',rear,join,rows)
  const face=rear?'Back':'Front'
  if(top)mate('top'+face,'lower'+face,'waist',true)
 }
 const t=clothCraft({format:'marvelous-cloth-template',version:2,panels,seams})
 t.assembly!.suggestedMm=null
 t.assembly!.mount=top?'pairedTop':bottom==='Pants'?'pairedPants':'pairedSkirt'
 return t
}
