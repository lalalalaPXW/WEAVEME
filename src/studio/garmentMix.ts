import type {Recipe} from './redesign'
const swatches:Record<Recipe['color'],number[]|undefined>={
 原色:undefined,雾灰:[145,150,143],象牙白:[239,232,216],墨绿:[18,69,60],酒红:[133,38,67],藏蓝:[32,52,84],
 冰蓝:[136,180,205],炭黑:[37,36,43],香槟金:[198,163,107],鼠尾草绿:[135,161,140],紫罗兰:[117,70,137],樱粉:[219,152,166]
}
const {sin,cos,PI}=Math

function textile(material:Recipe['material']){
 switch(material){
  case '针织':return (x:number,y:number)=>.18*cos((y+Math.abs(x%10-5))*PI/4)-.06*cos(x*PI/5)
  case '天鹅绒':return (x:number,y:number)=>.085*sin((x+.22*y)/20)+.053*cos(y*PI)
  case '提花织锦':return (x:number,y:number)=>.18*Math.pow(cos(x*PI/38)*cos(y*PI/38),3)+.08*sin((x+y)*PI/3)
  case '薄纱叠层':return (x:number,y:number)=>.085*(sin(x*PI/2)*sin(y*PI/2)+cos((x+sin(y/20)*4)*PI/16))
  case '立体绗缝':return (x:number,y:number)=>.24*(Math.abs(sin((x+y)*PI/56)*sin((x-y)*PI/56))**.45-.7)
  case '牛仔布':return (x:number,y:number)=>.12*sin((x-y)*PI/2)+.06*cos(x*PI)
  case '粗花呢':return (x:number,y:number)=>.12*sin(y*.76)+.08*sin(x*1.09)+.065*cos((y-x)*.24)+.085*sin((x*73+y*97)%43)
  case '缎面':return (x:number,y:number)=>.23*Math.pow(cos(x/49+sin(y/81)*.34),12)-.035
 }
}

// Immediate local colour study. Work on a fresh copy, retaining alpha exactly.
export function sampleFabric(source:Uint8ClampedArray,width:number,recipe:Recipe){
 const target=source.slice(),base=swatches[recipe.color],texture=textile(recipe.material)
 const lum=(i:number)=>(source[i]*54+source[i+1]*183+source[i+2]*19)>>8
 const bins=new Uint32Array(256)
 let pixels=0
 for(let i=0;i<source.length;i+=4)if(source[i+3]>127){bins[lum(i)]++;pixels++}
 if(!pixels)throw Error('没有可见的衣物。')
 let mid=0,sum=0
 while(mid<255&&(sum+=bins[mid])<pixels/2)mid++
 for(let i=0;i<source.length;i+=4){
  if(!source[i+3])continue
  const light=lum(i),x=i/4%width,y=Math.floor(i/4/width)
  const fold=light>mid?.58*(light-mid)/Math.max(1,255-mid):.78*(light-mid)/Math.max(1,mid)
  const grain=texture(x,y+recipe.seed%31)
  for(let k=0;k<3;k++){
   const pigment=base?base[k]+fold*(fold>0?255-base[k]:base[k]):source[i+k]
   target[i+k]=pigment+grain*(grain>0?Math.max(70,255-pigment):Math.max(65,pigment))
  }
 }
 return target
}

// The protection mask selects colour only. Never let it fill a hole, even at
// the antialiased edge of a translucent fringe.
export function mixFabric(source:Uint8ClampedArray,variant:Uint8ClampedArray,mask:Uint8ClampedArray,out:Uint8ClampedArray){
 if(source.length!==variant.length||mask.length!==source.length||out.length!==source.length)throw Error('拼色尺寸不符。')
 for(let i=0;i<source.length;i+=4){
  const original=mask[i]/255
  for(let k=0;k<3;k++)out[i+k]=variant[i+k]+(source[i+k]-variant[i+k])*original
  out[i+3]=source[i+3]
 }
}
