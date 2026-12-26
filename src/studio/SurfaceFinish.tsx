import {yarnField} from '../modules/surface'
const cache=new Map<string,string>()
// A repeatable tile keeps the same yarn pattern in SVG, exported PNG and orbit textures.
function weave(fabric:string){
 const stored=cache.get(fabric)
 if(stored)return stored
 const tile=document.createElement('canvas')
 tile.width=tile.height=192
 const ctx=tile.getContext('2d')!,image=ctx.createImageData(192,192)
 image.data.set(yarnField(fabric))
 ctx.putImageData(image,0,0)
 const url=tile.toDataURL()
 cache.set(fabric,url)
 return url
}

const folds=[
 [143,235,24,178,-21],[161,228,14,149,-40],[150,241,36,240,-7],
 [446,236,22,179,34],[451,241,14,137,46],[443,228,40,252,8],
 [158,560,36,215,187],[204,575,27,185,196],[238,570,41,290,188],
 [294,570,36,185,173],[364,560,22,240,175],[436,555,47,200,166],
 [145,80,25,206,15],[466,86,27,220,-14],[192,68,36,156,-24],[410,64,35,174,18],
 [232,65,11,104,-18],[374,57,13,124,18],[149,240,17,146,105],[455,230,20,150,-102]
]
function drape(hem:number){
 const key='folds'+hem
 if(cache.has(key))return cache.get(key)
 const cloth=document.createElement('canvas')
 cloth.width=cloth.height=900
 const ctx=cloth.getContext('2d')!
 folds.forEach(([x,y,w,h,angle],i)=>{
  if(y>=550)y=hem+12
  ctx.save()
  ctx.scale(1.5,1.5)
  ctx.translate(x,y)
  ctx.rotate(angle*Math.PI/180)
  for(let row=-18;row<h;row++){
   const t=Math.max(0,row/h)
   const bend=Math.sin(t*5+i*2)*w*.15+t*t*w*.47
   const r=w*(.66+.11*Math.cos(6*t+i)+t*.35)
   const gradient=ctx.createLinearGradient(bend-r,0,bend+r,0)
   const strength=(i<6?.86:.68)*(row<0?1+row/18:(1-t*t)**2)
   const stops=[0,.025,.127,.23,.12,0,.145,.19,.084,.017,0]
   stops.forEach((a,k)=>gradient.addColorStop(k/10,'rgba('+(k<5?'29,21,18':'255,253,250')+','+a*strength+')'))
   ctx.fillStyle=gradient
   ctx.fillRect(bend-r,row,2*r,1.3)
  }
  ctx.restore()
 })
 const url=cloth.toDataURL()
 cache.set(key,url)
 return url
}
export function ClothFinish({id,fabric,hem}:{id:string,fabric:string,hem:number}){
 return <g pointerEvents="none" clipPath={'url(#limit-'+id+')'}>
 <defs>
 <pattern id={'thread'+id} width="64" height="64" patternUnits="userSpaceOnUse"><image width="64" height="64" href={weave(fabric)}/></pattern>
 </defs>
 <image data-baked="true" width="600" height="600" href={drape(hem)}/>
 <rect width="600" height="600" fill={'url(#thread'+id+')'}/>
 </g>
}
export function tint(hex:string,t:number){
 return 'rgb('+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-Math.abs(t))+255*Math.max(t,0))).join(',')+')'
}