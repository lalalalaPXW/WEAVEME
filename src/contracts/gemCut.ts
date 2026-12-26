import {z} from 'zod'

// The virtual lap works around a fixed centre. Each control moves on a ray
// separated by 45 degrees. Require a convex waist for the facet shader.
export function validWaist(radii:number[]){
 if(radii.length!==8)return false
 return radii.every((r,i)=>{
  const a=radii[(i+7)%8],b=radii[(i+1)%8]
  return Number.isInteger(r)&&r>=45&&r<=135&&r>=Math.SQRT2*a*b/(a+b)+1
 })
}
export const gemCut=z.strictObject({
 radii:z.array(z.number().int().min(45).max(135)).length(8).refine(validWaist,'腰线不能内凹'),
 table:z.number().int().min(30).max(70),
 crown:z.number().int().min(17).max(50),
 pavilion:z.number().int().min(45).max(108)
})
export type GemCut=z.infer<typeof gemCut>
export const startingCut:GemCut={radii:[100,100,100,100,100,100,100,100],table:54,crown:35,pavilion:87}
// Convex starting profiles for the eight editable rays. All remain editable.
export const cutStarts:Record<string,GemCut>={
 椭圆:{...startingCut,radii:[78,94,126,94,78,94,126,94]},
 枕形:{...startingCut,radii:[91,110,105,110,91,110,105,110],table:61,crown:28},
 公主方:{...startingCut,radii:[96,133,96,133,96,133,96,133],table:68,crown:21,pavilion:95},
 水滴:{...startingCut,radii:[84,78,134,78,84,94,93,94],table:52},
 马眼:{...startingCut,radii:[71,70,132,70,71,70,132,70],table:48},
 八角:startingCut
}
export function waistPoint(cut:GemCut,turn:number):[number,number]{
 const index=turn*4/Math.PI,lo=Math.floor(index),f=index-lo
 const vertex=(i:number,weight:number)=>{
  const a=i*Math.PI/4,r=cut.radii[(i%8+8)%8]*weight*.01
  return [r*Math.cos(a),r*Math.sin(a)]
 }
 const a=vertex(lo,1-f),b=vertex(lo+1,f)
 return [a[0]+b[0],a[1]+b[1]]
}

export function reshapeWaist(radii:number[],index:number,value:number,paired:boolean){
 const out=radii.slice(),from=radii[index],to=Math.min(135,Math.max(45,Math.round(value)))
 for(let r=to;r!==from;r+=Math.sign(from-to)){
  out[index]=r
  if(paired)out[(index+4)%8]=r
  if(validWaist(out))return out
 }
 return radii
}
