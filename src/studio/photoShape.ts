export type XY=[number,number]

// Compare with several border colours. A transparent input already has its own matte.
export function isolate(src:ImageData,threshold:number,seed?:XY){
 const {data,width:w,height:h}=src
 const refs:number[]=[]
 const sample=(x:number,y:number)=>{
  const k=(y*w+x)*4
  if(data[k+3]>220)refs.push(k)
 }
 if(seed)sample(...seed)
 else for(let j=0;j<16;j++){
  const x=Math.floor(w*j/16),y=Math.floor(h*j/16)
  sample(x,0);sample(x,h-1);sample(0,y);sample(w-1,y)
 }
 const out=new Uint8ClampedArray(w*h)
 for(let i=0;i<out.length;i++){
  const k=i*4
  if(!data[k+3])continue
  let best=Infinity
  if(seed||refs.length>=16)for(const r of refs){
   const d=(data[r]-data[k])**2+(data[r+1]-data[k+1])**2+(data[r+2]-data[k+2])**2
   if(d<best)best=d
   if(best<threshold*threshold)break
  }
  out[i]=Math.min(data[k+3],Math.max(0,(Math.sqrt(best)-threshold)*20))
 }
 return out
}

// Extract oriented cell edges. Follow the outside of the largest continuous island.
export function boundary(mask:Uint8ClampedArray,w:number,h:number,minimum=w*h*.006):XY[]{
 const stride=w+1
 // At diagonal contacts a corner has two outgoing edges. Retain both,
 // preferring a right turn so two touching islands stay separate.
 const edges=new Uint8Array(stride*(h+1))
 const delta=[1,stride,-1,-stride]
 for(let i=0;i<mask.length;i++){
  if(mask[i]<128)continue
  const x=i%w,y=Math.floor(i/w),p=y*stride+x
  if(!y||mask[i-w]<128)edges[p]|=1
  if(x===w-1||mask[i+1]<128)edges[p+1]|=2
  if(y===h-1||mask[i+w]<128)edges[p+stride+1]|=4
  if(!x||mask[i-1]<128)edges[p+stride]|=8
 }
 let best:XY[]=[],area=0
 for(let start=0;start<edges.length;start++)while(edges[start]){
  let p=start,sum=0,direction=3
  const path:XY[]=[]
  while(edges[p]){
   direction=(direction+1)%4
   while(!(edges[p]&(1<<direction)))direction=(direction+3)%4
   const n=p+delta[direction]
   edges[p]&=~(1<<direction)
   const x=p%stride,y=Math.floor(p/stride)
   sum+=x*Math.floor(n/stride)-y*(n%stride)
   path.push([x/w,y/h]);p=n
   if(p===start)break
  }
  if(p===start&&sum>area){area=sum;best=path}
 }
 if(area<2*Math.max(1,minimum))throw Error('未找到足够大的连续主体。请换纯色背景或降低去底强度。')
 // Iterative simplification does not duplicate the closing vertex.
 let ring=best.filter((_,i)=>i%Math.max(1,Math.floor(best.length/450))===0)
 while(ring.length>8){
  let min=Infinity,index=0
  ring.forEach(([x,y],i)=>{
   const [a,b]=ring[(i+ring.length-1)%ring.length],[c,d]=ring[(i+1)%ring.length]
   const v=Math.abs((x-a)*(d-b)-(y-b)*(c-a))
   if(v<min){min=v;index=i}
  })
  if(ring.length<=96&&min>.000065)break
  ring=ring.filter((_,i)=>i!==index)
 }
 return ring
}

export function splitMask(mask:Uint8ClampedArray,n:number,path:XY[]){
 const horizontal=Math.abs(path[0][0]-path.at(-1)![0])>=Math.abs(path[0][1]-path.at(-1)![1])
 const axis=horizontal?0:1
 const sorted=[...path].sort((a,b)=>a[axis]-b[axis])
 const first=new Uint8ClampedArray(mask.length),second=first.slice()
 let j=0,left=0,right=0
 for(let t=0;t<n;t++){
  while(j+1<sorted.length-1&&sorted[j+1][axis]<t)j++
  const a=sorted[j],b=sorted[j+1]
  const f=Math.max(0,Math.min(1,(t-a[axis])/(b[axis]-a[axis]||1)))
  const cut=a[1-axis]*(1-f)+b[1-axis]*f
  for(let k=0;k<n;k++){
   const i=horizontal?k*n+t:t*n+k
   if(!mask[i])continue
   if(k<cut){first[i]=mask[i];left++}else{second[i]=mask[i];right++}
  }
 }
 if(Math.min(left,right)<n*n*.001)throw Error('请横划或竖划穿过所选区域。')
 return [first,second]
}
