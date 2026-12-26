type Ring=[number,number][]
type Slice={center:number,inner:number}
const rows=64
function crossings(rings:Ring[],x0:number,width:number,y:number){
  const hits:number[]=[]
  for(const ring of rings)for(let i=0;i<ring.length;i++){
   const [x,a]=ring[i],[z,b]=ring[(i+1)%ring.length]
   if((a>y)!==(b>y))hits.push((x+(z-x)*(y-a)/(b-a)-x0)/width-.5)
  }
  hits.sort((a,b)=>a-b)
  return hits
}
// Infer the body fraction separately from the cuff-to-cuff extent.
// Preserve ambiguous, asymmetric and disconnected designs at original scale.
export function torsoFraction(rings:Ring[],x0:number,y0:number,width:number,height:number){
 if(rings.length!==1)return 1
 const widths=[.58,.69,.78].map(t=>{
  const hits=crossings(rings,x0,width,y0+t*height)
  for(let i=0;i+1<hits.length;i+=2){
   const a=hits[i],b=hits[i+1]
   if(a<0&&b>0&&Math.abs(a+b)<.15&&b-a>=.38)return b-a
  }
  return 1
 })
 return widths.sort((a,b)=>a-b)[1]
}
// Classify detached intervals in horizontal cross sections of the original
// contour. Never split an intact skirt or assign a jacket placket to an arm.
export function limbTracks(rings:Ring[],x0:number,y0:number,width:number,height:number,lower:boolean){
 const tracks=[new Map<number,Slice>(),new Map<number,Slice>()]
 for(let row=6;row<rows;row++){
  const y=y0+(row+.5)*height/rows
  const hits=crossings(rings,x0,width,y)
  if(lower){
   if(hits.length!==4)continue
   const [a,b,c,d]=hits
   if(b>.1||c<-.1||c-b<.008||b-a<.09||d-c<.09||Math.abs(b+c)>.21)continue
   tracks[0].set(row,{center:(c+d)/2,inner:c})
   tracks[1].set(row,{center:(a+b)/2,inner:b})
  }else{
   if(hits.length<4)continue
   for(let side=0;side<2;side++){
    const [outer,inner,next]=side?hits.map(v=>-v):hits.slice().reverse()
    if(inner<.18||outer-inner<.035||inner-next<.008||next<.105)continue
    tracks[side].set(row,{center:(side?-1:1)*(outer+inner)/2,inner:(side?-1:1)*inner})
   }
  }
 }
 return tracks.map(track=>{
  const values=[...track.keys()]
  if(values.length<(lower?12:6)||values[0]>(lower?40:34)||(lower&&values.at(-1)!<54))return null
  const first=values[0],last=values.at(-1)!
  const slices=Array.from({length:rows},(_,i)=>{
   const k=values.reduce((a,b)=>Math.abs(a-i)<Math.abs(b-i)?a:b)
   return track.get(k)!
  })
  return {start:first/rows,end:(last+1)/rows,at:(t:number)=>slices[Math.max(0,Math.min(rows-1,Math.floor(t*rows)))]}
 })
}
