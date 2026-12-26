type Joint={x:number,y:number,z:number,visibility:number}
type Pose=Joint[]
type Image={width:number,height:number,labels:Uint8Array}

// Transport only observed skin from the previous forearm. The cloth, face
// and hair have their own alignment. Drop unreliable or receding arms.
export function moveForearm(source:Image,prev:Pose,pose:Pose,side:13|14,output:Uint8Array,confirmed?:(from:number,to:number)=>boolean){
 const {width:w,height:h,labels}=source
 const p=prev[side],q=prev[side+2],a=pose[side],b=pose[side+2]
 const span=(pose[11].x-pose[12].x)*w
 if(span<18||Math.min(p.visibility,q.visibility,a.visibility,b.visibility)<.55||
   Math.min(a.z,b.z)>(pose[11].z+pose[12].z)/2+.03)return false
 const dx=(b.x-a.x)*w,dy=(b.y-a.y)*h,oldX=(q.x-p.x)*w,oldY=(q.y-p.y)*h
 const length=Math.hypot(dx,dy),oldLength=Math.hypot(oldX,oldY)
 if(Math.min(length,oldLength)<.28*span||length<oldLength*.65||length>oldLength*1.46||
    dx*oldX+dy*oldY<.28*length*oldLength)return false
 const radius=.15*span
 const left=Math.max(0,Math.floor(Math.min(a.x,b.x)*w-radius)),right=Math.min(w,Math.ceil(Math.max(a.x,b.x)*w+radius))
 const top=Math.max(0,Math.floor(Math.min(a.y,b.y)*h-radius)),bottom=Math.min(h,Math.ceil(Math.max(a.y,b.y)*h+radius))
 let hits=0
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
  const u=x-a.x*w,v=y-a.y*h
  const along=(u*dx+v*dy)/(length*length),across=(v*dx-u*dy)/length
  if(along<-.06||along>1.08||Math.abs(across)>radius)continue
  const sx=Math.round(p.x*w+along*oldX-across*oldY/oldLength)
  const sy=Math.round(p.y*h+along*oldY+across*oldX/oldLength)
  if(sx<0||sy<0||sx>=w||sy>=h||labels[sy*w+sx]!==2)continue
  const i=y*w+x
  if(output[i]===1||output[i]===3||confirmed&&!confirmed(sy*w+sx,i))continue
  output[i]=2;hits++
 }
 return hits>0
}
