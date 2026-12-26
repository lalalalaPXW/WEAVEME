type Joint={x:number,y:number,z:number,visibility:number}
export type Insert='auto'|'ivory'|'dark'|'off'
type Mask={width:number,height:number,labels:Uint8Array}
export function collarBox(w:number,h:number,pose:Joint[]){
 const a=pose[11],b=pose[12]
 if(!a||!b||Math.min(a.visibility,b.visibility)<.65||a.x-b.x<.115||Math.abs(a.z-b.z)>1.3*(a.x-b.x))return
 const span=(a.x-b.x)*w,mid=(a.x+b.x)*w*.5,y=(a.y+b.y)*h*.5
 const tilt=(a.y-b.y)*h/span
 if(Math.abs(tilt)>.65)return
 const x0=Math.max(0,Math.floor(mid-span*.55)),y0=Math.max(0,Math.floor(y-span*.48))
 const width=Math.min(w,Math.ceil(mid+span*.55))-x0,height=Math.min(h,Math.ceil(y+span*.7))-y0
 if(width<8||height<8)return
 return {x0,y0,width,height,span,mid,y,tilt,w,h}
}
type Box=NonNullable<ReturnType<typeof collarBox>>
// A rib-knit inset can only occupy the wearer's original clothing between
// two fitted lapels. Never synthesize skin, fill the silhouette or draw over
// a tracked hand. Evaluate only a shoulder-sized crop at output resolution.
export function collarInsert(box:Box,mask:Mask,cover:Uint8ClampedArray,pixels:Uint8ClampedArray,hex:string,reference?:Uint8ClampedArray){
 const {width,height,x0,y0,span,mid,y,tilt,w,h}=box
 const {labels,width:mw,height:mh}=mask
 pixels.fill(0)
 if(cover.length!==width*height*4||pixels.length!==cover.length||labels.length!==mw*mh||!/^#[0-9a-f]{6}$/i.test(hex))return 0
 const ink=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
 const center=Math.round(mid-x0)
 let count=0
 for(let row=0;row<height;row++){
  const offset=row*width
  let left=0,right=width-1
  // Require solid support on both sides, ignoring isolated fibres.
  while(left<center&&(cover[(offset+left)*4+3]<155||cover[(offset+left+1)*4+3]<155))left++
  while(right>center&&(cover[(offset+right)*4+3]<155||cover[(offset+right-1)*4+3]<155))right--
  if(left>=center||right<=center)continue
  const my=Math.floor((row+y0+.5)*mh/h)
  for(let col=left+1;col<right;col++){
   const k=(offset+col)*4
   if(cover[k+3]>=254)continue
   const x=col+x0-mid,u=x/span,v=(row+y0-y-x*tilt)/span
   if(Math.abs(u)>.29||v<-.33||v>.57)continue
   const mx=Math.floor((col+x0+.5)*mw/w)
   if(labels[my*mw+mx]!==4)continue
   let edge=1,light=1
   if(reference?.length===pixels.length){
    // Follow local light, but suppress the low resolution segmentation
    // stair-step where the original neckline meets the neck.
    const luma=(i:number)=>(reference[i]*.26+reference[i+1]*.62+reference[i+2]*.12)
    light=.94+Math.min(.18,luma(k)/720)
    const stride=Math.ceil(h/mh)
    if(my>0&&labels[(my-1)*mw+mx]!==4&&row>=stride&&row+stride<height){
     const a=luma(k-stride*width*4),b=luma(k+stride*width*4)
     if(Math.abs(a-b)>26)edge=Math.max(0,Math.min(1,(luma(k)-a)/(b-a)))
     else edge=Math.min(1,((row+y0+.5)*mh/h-my)*1.5)
    }
   }
   const fade=edge*Math.min(1,(.29-Math.abs(u))/.05,(.57-v)/.08,(v+.33)/.05)
   const grain=2*Math.PI*(u*52+u*v*3+v*v*.8)
   const shade=.95-.45*Math.abs(u)-.18*v+.052*Math.cos(grain)+.024*Math.sin(grain*2)
   for(let channel=0;channel<3;channel++)pixels[k+channel]=ink[channel]*shade*light
   pixels[k+3]=255*fade
   count++
  }
 }
 return count
}
