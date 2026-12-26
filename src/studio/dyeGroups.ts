export type Dye={from:string,to:string,radius:number}
const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
const light=(r:number,g:number,b:number)=>(r+2*g+b)/4

// All selections refer to the original pixels. Measuring colour relative
// to local luminance keeps a motif together in light and shade. A muted
// brightness term still separates black stitching from pale grey cloth.
export function dyeGroups(src:Uint8ClampedArray,out:Uint8ClampedArray,groups:Dye[]){
 const colors=groups.map(({from,to,radius})=>{
  const [r,g,b]=rgb(from),y=light(r,g,b)
  return {u:r-g,v:b-g,y,reach:1/(radius*radius),dest:rgb(to)}
 })
 out.set(src)
 for(let k=0;k<src.length;k+=4){
  if(!src[k+3])continue
  const r=src[k],g=src[k+1],b=src[k+2],y=light(r,g,b)
  let best=1,index=-1
  for(let i=0;i<colors.length;i++){
   const c=colors[i]
   const d=((r-g-c.u)**2+(b-g-c.v)**2+.32*(y-c.y)**2)*c.reach
   if(d<best){best=d;index=i}
  }
  if(index<0)continue
  const chosen=colors[index],f=Math.min(1,(1-best)*1.75)
  if(groups[index].from.toLowerCase()===groups[index].to.toLowerCase())continue
  const delta=y-chosen.y
  for(let j=0;j<3;j++){
   const target=chosen.dest[j]
   const tone=delta>0?target+delta*(255-target)/(255-chosen.y):target+delta*target/(chosen.y||1)
   out[k+j]=src[k+j]*(1-f)+tone*f
  }
 }
}
