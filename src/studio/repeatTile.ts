// Pick whole pixels through a low-contrast path, without double-exposing prints.
function path(rows:number,band:number,cost:(x:number,y:number)=>number,loop=false){
 const prev=new Int16Array(rows*band)
 let prior=new Float64Array(band),next=new Float64Array(band)
 function trace(anchor?:number){
  prior.fill(0)
  for(let y=0;y<rows;y++){
   next.fill(Infinity)
   for(let x=1;x<band-1;x++){
    if(anchor!==undefined&&(y===0||y===rows-1)&&x!==anchor)continue
    let best=x
    if(prior[x-1]+24<prior[best])best=x-1
    if(prior[x+1]+24<prior[best])best=x+1
    next[x]=prior[best]+cost(x,y)+(best===x?0:24)
    prev[y*band+x]=best
   }
   const swap=prior;prior=next;next=swap
  }
  let x=1
  for(let i=2;i<band-1;i++)if(prior[i]<prior[x])x=i
  const line=new Int16Array(rows)
  for(let y=rows-1;y>=0;y--){line[y]=x;x=prev[y*band+x]}
  return line
 }
 const line=trace()
 // The second seam must close across the first strip at the tile corners.
 return loop?trace(Math.round((line[0]+line[rows-1])/2)):line
}
export function matchRepeat(data:Uint8ClampedArray,n:number,band:number){
 if(data.length!==n*n*4||!Number.isInteger(band)||band<4||2*band>=n)throw Error('重叠宽度无效')
 const size=n-band
 const strip=new Uint8ClampedArray(size*n*4),out=new Uint8ClampedArray(size*size*4)
 const delta=(pixels:Uint8ClampedArray,i:number,j:number)=>{
  let cost=0
  for(let k=0;k<4;k++)cost+=(pixels[i+k]-pixels[j+k])**2
  return cost
 }
 const v=path(n,band,(x,y)=>delta(data,4*(y*n+x),4*(y*n+x+size)))
 for(let y=0;y<n;y++){
  const i=y*size*4,a=y*n*4
  strip.set(data.subarray(a+size*4,a+(size+v[y])*4),i)
  strip.set(data.subarray(a+v[y]*4,a+size*4),i+v[y]*4)
 }
 const h=path(size,band,(y,x)=>delta(strip,4*(y*size+x),4*((y+size)*size+x)),true)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,j=y<h[x]?i+size*size*4:i
  for(let k=0;k<4;k++)out[i+k]=strip[j+k]
 }
 return out
}
