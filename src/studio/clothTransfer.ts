type Point={x:number,y:number,z:number,visibility:number}
type Mask={width:number,height:number,labels:Uint8Array}

// The person's existing cut is the silhouette. Keep projected pigment where
// available, extrapolate only across nearby connected clothing, and relight
// with luminance from this camera frame. Never sample camera chroma.
export function clothTransfer(onMiss?:(reason:string)=>void){
 let queue=new Uint32Array(0),depth=new Uint16Array(0),exposure=0
 function miss(reason:string){exposure=0;onMiss?.(reason);return false}
 const hist=new Uint32Array(256)
 return (mask:Mask,projected:ImageData,video:ImageData,pose:Point[],out:ImageData,strength:number)=>{
  const {labels,width:w,height:h}=mask,n=w*h
  const src=projected.data,cam=video.data,dst=out.data
  const a=pose[11],b=pose[12]
  if(!a||!b||Math.min(a.visibility,b.visibility)<.48||a.x-b.x<.11||Math.abs(a.z-b.z)>1.3*(a.x-b.x))return miss('请正面露出双肩')
  if(labels.length!==n||[video,projected,out].some(im=>im.width!==w||im.height!==h))return miss('正在对齐画幅')
  const span=w*(a.x-b.x),cx=w*(a.x+b.x)/2,cy=h*(a.y+b.y)/2
  const hips=pose[23]&&pose[24]&&Math.min(pose[23].visibility,pose[24].visibility)>.5
  const bottom=Math.min(h,Math.round(hips?(pose[23].y+pose[24].y)*h*.5:cy+span*1.65))
  const top=Math.max(0,Math.round(cy-span*.42)),radius=Math.max(3,Math.round(.32*span))
  if(queue.length!==n){queue=new Uint32Array(n);depth=new Uint16Array(n)}
  hist.fill(0);depth.fill(0);dst.fill(0)
  let end=0,torso=0
  for(let y=top;y<bottom;y++)for(let x=0;x<w;x++){
   const i=y*w+x,k=i*4
   if(labels[i]!==4||Math.abs(x-cx)>span*1.28)continue
   depth[i]=1
   if(src[k+3]<222)continue
   depth[i]=2;queue[end++]=i
   dst[k]=src[k];dst[k+1]=src[k+1];dst[k+2]=src[k+2]
   if(Math.abs(x-cx)<span*.45&&y>cy){
    hist[(cam[k]+2*cam[k+1]+cam[k+2])>>2]++;torso++
   }
  }
  if(torso<.09*span*span)return miss('上衣重合不足，请调整对位')
  let median=0,acc=0
  while(median<255&&(acc+=hist[median])<.55*torso)median++
  exposure=exposure&&Math.abs(median-exposure)<42?exposure*.78+median*.22:median
  function push(i:number,d:number){
   if(depth[i]!==1)return
   depth[i]=d;queue[end++]=i
  }
  for(let head=0;head<end;head++){
   const i=queue[head],x=i%w,d=depth[i],k=i*4
   if(d>2){
    let r=0,g=0,b=0,m=0
    for(let s=0;s<4;s++){
     if((s===0&&!x)||(s===1&&x===w-1))continue
     const j=i+(s===0?-1:s===1?1:s===2?-w:w)
     if(depth[j]!==d-1)continue
     r+=dst[j*4];g+=dst[j*4+1];b+=dst[j*4+2];m++
    }
    dst[k]=r/m;dst[k+1]=g/m;dst[k+2]=b/m
   }
   if(d>=radius+2)continue
   if(x)push(i-1,d+1)
   if(x<w-1)push(i+1,d+1)
   if(i>=w)push(i-w,d+1)
   if(i+w<n)push(i+w,d+1)
  }
  // Only shade after propagation to avoid compounding shadows at the edge.
  for(let j=0;j<end;j++){
   const i=queue[j],k=i*4,x=i%w,y=Math.floor(i/w)
   const edge=x&&x<w-1&&depth[i-1]&&depth[i+1]&&depth[i-w]&&depth[i+w]?1:.65
   const light=(cam[k]+2*cam[k+1]+cam[k+2])*.25
   const v=Math.max(-.63,Math.min(.44,(light-exposure)/(exposure+22)))*strength
   for(let c=0;c<3;c++){
    const t=dst[k+c]
    dst[k+c]=v<0?t*(1+v):t+v*(255-t)*.68
   }
   dst[k+3]=255*edge*Math.min(1,(radius+3-depth[i])/(radius*.32),bottom===h?1:(bottom-y)/(.14*span))
  }
  return true
 }
}
