// Select one connected patch outside the current mask. Reject large background
// selections before changing anything. A small rim includes antialiased edges.
export function selectPatch(photo:ImageData,mask:ImageData,x:number,y:number,tolerance:number){
 const {width:w,height:h,data}=photo
 if(x<0||x>=w||y<0||y>=h||mask.width!==w||mask.height!==h)return false
 const start=Math.floor(y)*w+Math.floor(x)
 const seen=new Uint8Array(w*h),queue=new Int32Array(w*h)
 let head=0,end=0
 function add(i:number,rim:boolean){
  if(seen[i]||mask.data[i*4]>=128)return
  if(!rim){
   const r=data[i*4]-data[start*4],g=data[i*4+1]-data[start*4+1],b=data[i*4+2]-data[start*4+2]
   if(r*r+g*g+b*b>3*tolerance*tolerance)return
  }
  seen[i]=1;queue[end++]=i
 }
 function expand(limit:number,rim:boolean){
  while(head<limit){
   const i=queue[head++]
   if(i%w)add(i-1,rim)
   if(i%w!==w-1)add(i+1,rim)
   if(i>=w)add(i-w,rim)
   if(i+w<w*h)add(i+w,rim)
  }
 }
 add(start,false)
 const cap=w*h*.14
 while(head<end&&end<=cap)expand(end,false)
 if(!end||end>cap)return false
 const padding=Math.max(1,Math.round(Math.min(w,h)*.012))
 head=0
 for(let n=0;n<padding;n++)expand(end,true)
 if(end>cap)return false
 for(let k=0;k<end;k++)mask.data.fill(255,4*queue[k],4*queue[k]+4)
 return true
}
