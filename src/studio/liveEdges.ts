type Landmark={x:number,y:number,z:number,visibility:number}
type Mask={labels:Uint8Array,width:number,height:number}


// Refine only the one-pixel boundary of the foreground. Keep thin fingers
// intact, reject unrelated colours and leave hair/clothing interiors alone.
// Input is the current camera sample, never a copy embedded in the design.
export function refineOcclusion(alpha:Uint8ClampedArray,rgb:Uint8ClampedArray,w:number,h:number){
 if(w<3||h<3||alpha.length!==4*w*h||rgb.length!==alpha.length)return
 const stride=w*4
 const offsets=[-stride,-4,4,stride,-stride-4,-stride+4,stride-4,stride+4]
 // The 128 threshold preserves the original classification through the pass.
 for(let y=1;y<h-1;y++)for(let i=4*(y*w+1),end=i+stride-8;i<end;i+=4){
  const k=i+3,inside=alpha[k]>=128
  if((alpha[k-stride]>=128)===inside&&(alpha[k+stride]>=128)===inside&&
   (alpha[k+4]>=128)===inside&&(alpha[k-4]>=128)===inside)continue
  let different=0,weight=2
  for(let n=0;n<8;n++){
   const j=i+offsets[n]
   const d=(rgb[i]-rgb[j])**2+2*(rgb[i+1]-rgb[j+1])**2+(rgb[i+2]-rgb[j+2])**2
   const f=(n<4?1:.6)/(1+d/2304)
   weight+=f
   if((alpha[j+3]>=128)!==inside)different+=f
  }
  const soft=Math.min(102,255*different/weight)
  alpha[k]=inside?255-soft:soft
 }
}

// Grow the rendered edge only into nearby, connected pixels of the original
// garment. The output is an underlay, so the artwork never gets resampled.
// Remove protrusions above the shoulder seam only where the segmenter
// sees background directly over a solid run of original clothing.
export function shoulderMask(mask:Mask,pose:Landmark[],matte:ImageData){
 const {width:w,height:h,labels}=mask
 const a=pose[11],b=pose[12],span=(a.x-b.x)*w
 if(span<.12*w||Math.min(a.visibility,b.visibility)<.55)return
 const center=(a.x+b.x)*w*.5
 const pad=Math.max(1,Math.round(span*.014))
 const from=Math.max(0,Math.floor(center-span*.74)),to=Math.min(w,Math.ceil(center+span*.74))
 for(let x=from;x<to;x++){
  const y=h*(b.y+(a.y-b.y)*(x-b.x*w)/span)
  const lo=Math.max(0,Math.round(y-span*.56)),hi=Math.min(h-pad,Math.round(y+span*.14))
  let edge=lo
  while(edge<hi&&labels[edge*w+x]===0)edge++
  if(edge>=hi||labels[edge*w+x]!==4||labels[(edge+pad)*w+x]!==4)continue
  const strength=Math.max(0,Math.min(1,(.74-Math.abs(x-center)/span)/.06))
  for(let j=lo;j<edge;j++){
   const k=(j*w+x)*4+3
   matte.data[k]=Math.max(matte.data[k],255*strength*Math.min(1,(edge-j)/(pad+1)))
  }
 }
}

export function liveEdges(){
 let queue=new Int32Array(0),distance=new Int16Array(0),rows=new Uint8Array(0)
 return (mask:Mask,projected:ImageData,pose:Landmark[],output:ImageData,kind?:'overall'|'upper'|'lower')=>{
  const {width:w,height:h,labels}=mask,n=w*h
  const dst=output.data,src=projected.data
  dst.fill(0)
  const a=pose[11],b=pose[12]
  if(!a||!b||Math.min(a.visibility,b.visibility)<.55||a.x-b.x<.12||
    Math.abs(a.z-b.z)>1.45*(a.x-b.x)||labels.length!==n||
    projected.width!==w||projected.height!==h||output.width!==w||output.height!==h)return 0
  const span=(a.x-b.x)*w,sy=(a.y+b.y)*h*.5,cx=(a.x+b.x)*w*.5
  const hip=pose[23]&&pose[24]&&Math.min(pose[23].visibility,pose[24].visibility)>.5
   ?(pose[23].y+pose[24].y)*h*.5:sy+1.52*span
  const lower=kind==='lower',long=lower||kind==='overall'
  const top=Math.max(0,Math.round(lower?hip-.2*span:sy-.37*span))
  const ankles=pose[27]&&pose[28]&&Math.min(pose[27].visibility,pose[28].visibility)>.5
   ?Math.max(pose[27].y,pose[28].y)*h:hip+(hip-sy)*1.55
  // Fade the underlay before an asymmetric skirt hem. Otherwise columns
  // of a dark skirt continue onto a contrasting pair of trousers.
  const skirt=kind==='overall'
  const bottom=Math.min(h,Math.round(skirt?hip+.78*(ankles-hip):long?ankles:hip+.06*span))
  const radius=Math.max(3,Math.round((kind ? .26 : .155)*span))
  if(top>=bottom)return 0
  if(queue.length!==n){queue=new Int32Array(n);distance=new Int16Array(n)}
  distance.fill(-1)
  if(rows.length!==h)rows=new Uint8Array(h)
  rows.fill(0)
  let end=0
  for(let y=top;y<bottom;y++)for(let x=0;x<w;x++){
   const i=y*w+x
   if(labels[i]!==4||Math.abs(x-cx)>span*1.1)continue
   // Don't close a neckline, or continue a sleeve below its cuff.
   if(!lower&&y<sy+span*.21&&Math.abs(x-cx)<span*.245)continue
   const region=x<cx-span*.48?1:x>cx+span*.48?2:4
   distance[i]=0
   if(src[4*i+3]>225){distance[i]=1;queue[end++]=i;rows[y]|=region}
  }
  if(end<span*span*.12)return 0
  for(let y=top;y<bottom;y++)for(let x=0;x<w;x++){
   const region=x<cx-span*.48?1:x>cx+span*.48?2:4
   // Below the hips a flared skirt can have both legs inside the central
   // panel. A missing row still stops filling at the original hem.
   if(!(long&&y>=hip?rows[y]:rows[y]&region))distance[y*w+x]=-1
  }
  const seeds=end
  function visit(j:number,depth:number){
   if(distance[j]!==0)return
   distance[j]=depth;queue[end++]=j
  }
  // Wavefront averaging avoids streaks from repeating one edge texel.
  for(let head=0;head<end;head++){
   const i=queue[head],x=i%w,d=distance[i]
   if(d>1){
    let samples=0,r=0,g=0,b=0
    for(let side=0;side<4;side++){
     if((side===0&&!x)||(side===1&&x===w-1))continue
     const j=i+(side===0?-1:side===1?1:side===2?-w:w)
     if(distance[j]!==d-1)continue
     const pixels=d===2?src:dst
     samples++;r+=pixels[j*4];g+=pixels[j*4+1];b+=pixels[j*4+2]
    }
    const k=i*4
    dst[k]=r/samples;dst[k+1]=g/samples;dst[k+2]=b/samples
    const feather=Math.max(2,.022*span),row=Math.floor(i/w),hem=skirt?Math.max(feather,(ankles-hip)*.23):feather
    dst[k+3]=255*Math.min(1,(radius+2-d)/(.38*radius),(bottom-row)/hem,(row-top+1)/feather)
   }
   if(d>radius)continue
   if(x)visit(i-1,d+1)
   if(x<w-1)visit(i+1,d+1)
   if(i>=w)visit(i-w,d+1)
   if(i+w<n)visit(i+w,d+1)
  }
  if(kind){
   // Diffuse edge colour along each connected strip, without dilating the
   // coverage mask or spreading across hands. Skip all original mesh pixels.
   const limit=Math.max(2,Math.round(span*.085))
   for(let pass=0;pass<2;pass++)for(let q=seeds;q<end;q++){
    const i=queue[pass===0?q:end-1-q+seeds],x=i%w,k=4*i
    let r=0,g=0,b=0,weight=0
    for(let dir=0;dir<4;dir++){
     const step=dir===0?-w:dir===1?w:dir===2?-1:1
     const count=dir===2?Math.min(limit,x):dir===3?Math.min(limit,w-1-x):limit
     for(let j=1;j<=count;j++){
      const at=i+j*step
      if(distance[at]===undefined||distance[at]<1)break
      const pixel=distance[at]===1?src:dst
      const f=limit+1-j
      r+=pixel[4*at]*f;g+=pixel[4*at+1]*f;b+=pixel[4*at+2]*f;weight+=f
     }
    }
    if(weight){dst[k]=r/weight;dst[k+1]=g/weight;dst[k+2]=b/weight}
   }
  }
  return end-seeds
 }
}
