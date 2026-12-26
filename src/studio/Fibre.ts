// Periodic, two-scale luminance residual. Values express relative relief only.
export function relief(image:ImageData,strength:number,threads=false){
 const {width:w,height:h,data}=image
 const l=new Float32Array(w*h),height=new Uint8Array(data.length)
 const normal=new Uint8Array(data.length),roughness=new Uint8Array(data.length)
 for(let k=0;k<l.length;k++){
  const i=k*4
  l[k]=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x,i=k*4
  const a=l[x?k-1:k+w-1],b=l[x<w-1?k+1:k-w+1],c=l[y?k-w:k+w*(h-1)],d=l[y<h-1?k+w:k-w*(h-1)]
  const base=(a+b+c+d)*.25
  const contrast=Math.min(1.8,150/(60+base))
  const residual=(l[k]-base)*contrast
  const fine=threads?1:0
  const gx=Math.tanh((a-b)*contrast/80)*strength+fine*.12*Math.sin(x*2.13+.55*Math.cos(y))
  const gy=Math.tanh((c-d)*contrast/80)*strength+fine*.13*Math.cos(y*2.1+.63*Math.sin(x))
  const f=127/Math.sqrt(1+gx*gx+gy*gy)
  normal[i]=128+gx*f;normal[i+1]=128+gy*f;normal[i+2]=128+f
  const v=Math.max(0,Math.min(255,128+residual*3))
  const r=Math.max(135,Math.min(245,209-residual*.8+Math.abs(gx*gy)*28))
  height[i]=height[i+1]=height[i+2]=v
  roughness[i]=roughness[i+1]=roughness[i+2]=r
  normal[i+3]=roughness[i+3]=height[i+3]=255
 }
 return {normal,roughness,height}
}

// Change only the segmented top, preserving local contrast around its median exposure.
export function recolor(frame:ImageData,mask:Uint8Array,mw:number,mh:number,hex:string,hip:number,previous=0){
 const {data,width:w,height:h}=frame
 const histogram=new Uint32Array(256)
 const end=Math.floor(h*Math.max(0,Math.min(1,hip)))
 let n=0
 const isCloth=(x:number,y:number)=>mask[Math.floor(y*mh/h)*mw+Math.floor(x*mw/w)]===4
 for(let y=0;y<end;y+=3)for(let x=0;x<w;x+=3){
  if(!isCloth(x,y))continue
  const i=(y*w+x)*4
  histogram[(data[i]+2*data[i+1]+data[i+2])>>2]++;n++
 }
 if(n<w*h/900)return 0
 let mid=0,total=0
 while(mid<255&&(total+=histogram[mid])<n*.5)mid++
 const center=previous?.8*previous+.2*mid:mid
 const target=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
 const steps=new Float32Array(256*3)
 for(let i=0;i<256;i++){
  const ratio=Math.pow((i+18)/(center+18),.79)
  for(let k=0;k<3;k++){
   const value=target[k]
   steps[i*3+k]=ratio<1?value*ratio:value+(255-value)*(1-Math.exp(-(ratio-1)*(.45+value/140)))
  }
 }
 for(let y=1;y<end-1;y++)for(let x=1;x<w-1;x++){
  if(!isCloth(x,y))continue
  const i=(y*w+x)*4,j=((data[i]+2*data[i+1]+data[i+2])>>2)*3
  const edge=isCloth(x-1,y)&&isCloth(x+1,y)&&isCloth(x,y-1)&&isCloth(x,y+1)
  const blend=(edge?.96:.45)*Math.min(1,(end-y)/Math.max(1,h*.035))
  for(let k=0;k<3;k++)data[i+k]+=(steps[j+k]-data[i+k])*blend
 }
 return center
}
