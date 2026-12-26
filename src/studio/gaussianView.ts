// TRELLIS Gaussian.save_ply: little-endian float vertex list, wxyz rotation,
// log scale, logit opacity, order-zero spherical harmonic coefficients.
const props=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3']
const limit=180000,headerLimit=16384
export type Cloud=ReturnType<typeof readGaussians>
export function readGaussians(buffer:ArrayBuffer){
 const header=new TextDecoder('latin1').decode(new Uint8Array(buffer,0,Math.min(buffer.byteLength,headerLimit)))
 const end=/^end_header\r?\n/m.exec(header)
 if(!end||buffer.byteLength>64*1024**2)throw Error('需要 64 MiB 内的高斯 PLY')
 const start=end.index+end[0].length
 const lines=header.slice(0,end.index).split(/\r?\n/).filter(x=>x&&!/^comment /.test(x))
 if(lines[0]!=='ply'||lines[1]!=='format binary_little_endian 1.0')throw Error('仅支持二进制小端高斯 PLY')
 const count=Number(/^element vertex (\d+)$/.exec(lines[2])?.[1])
 const names=lines.slice(3).map(l=>/^property (?:float|float32) (\w+)$/.exec(l)?.[1])
 const offsets=props.map(p=>names.indexOf(p)*4)
 const stride=names.length*4
 if(names.includes(undefined)||new Set(names).size!==names.length||offsets.some(v=>v<0)||!count||count>1000000||
  start+count*stride!==buffer.byteLength)throw Error('需要完整的位置、颜色、透明度、尺寸和旋转属性，最多一百万点')
 const src=new DataView(buffer,start),size=Math.min(limit,count),points=new Float32Array(size*16)
 const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v)
 for(let n=0;n<size;n++){
  const off=Math.floor(n*count/size)*stride,j=n*16
  const get=(k:number)=>{
   const v=src.getFloat32(off+offsets[k],true)
   if(!Number.isFinite(v)||Math.abs(v)>1e7)throw Error('高斯参数无效')
   return v
  }
  for(let k=0;k<3;k++){
   const x=points[j+k]=get(k)
   min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)
   points[j+3+k]=Math.max(0,Math.min(255,255*(.5+.2820947918*get(3+k))))
  }
  points[j+6]=1/(1+Math.exp(-get(6)))
  const q=[get(10),get(11),get(12),get(13)],mag=Math.hypot(...q)
  if(mag<1e-8)throw Error('旋转向量为零')
  const [w,x,y,z]=q.map(v=>v/mag)
  const axes=[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),
   2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),
   2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]
  for(let k=0;k<3;k++){
   const v=get(7+k)
   if(Math.abs(v)>40)throw Error('高斯尺度异常')
   for(let a=0;a<3;a++)points[j+7+k*3+a]=axes[k*3+a]*Math.exp(v)
  }
 }
 const span=Math.max(...max.map((v,i)=>v-min[i]))
 if(!(span>1e-8))throw Error('没有可显示的空间范围')
 const center=max.map((v,i)=>(v+min[i])/2)
 for(let j=0;j<points.length;j+=16)for(let k=0;k<3;k++)points[j+k]-=center[k]
 return {points,size,count,span}
}

// Orthographic covariance projection and front-to-back alpha compositing.
// Cap the footprint and total pixel visits so pathological files fail locally.
export function splat(cloud:Cloud,n:number,yaw:number,pitch:number,zoom:number){
 const {points:p,size,span}=cloud
 const c=Math.cos(yaw),s=Math.sin(yaw),d=Math.cos(pitch),t=Math.sin(pitch),scale=n*.76*zoom/span
 const u=(k:number)=>scale*(p[k]*c+p[k+2]*s)
 const v=(k:number)=>scale*(-p[k+1]*d+(p[k+2]*c-p[k]*s)*t)
 const depths=new Float32Array(size),order=new Uint32Array(size)
 for(let i=0;i<size;i++){
  const j=16*i
  depths[i]=p[j+1]*t+(p[j+2]*c-p[j]*s)*d;order[i]=i
 }
 order.sort((a,b)=>depths[b]-depths[a])
 const pixels=new Float32Array(n*n*4)
 let visits=0
 for(const k of order){
  const j=16*k
  if(p[j+6]<.003)continue
  const x=n/2+u(j),y=n/2+v(j)
  let a=.32,b=0,g=.32
  for(let h=j+7;h<j+16;h+=3){
   const dx=u(h),dy=v(h)
   a+=dx*dx;b+=dx*dy;g+=dy*dy
  }
  const det=a*g-b*b
  if(!(det>0))continue
  const rx=Math.min(3*Math.sqrt(a),n*.35),ry=Math.min(3*Math.sqrt(g),n*.35)
  const left=Math.max(0,Math.floor(x-rx)),right=Math.min(n-1,Math.ceil(x+rx))
  const top=Math.max(0,Math.floor(y-ry)),bottom=Math.min(n-1,Math.ceil(y+ry))
  if(left>right||top>bottom)continue
  visits+=(right-left+1)*(bottom-top+1)
  if(visits>75000000)throw Error('投影过密，请降低放大倍数或简化点云')
  for(let iy=top;iy<=bottom;iy++)for(let ix=left;ix<=right;ix++){
   const m=(iy*n+ix)*4
   if(pixels[m+3]>.998)continue
   const r=ix+.5-x,l=iy+.5-y,z=(g*r*r-2*b*r*l+a*l*l)/det
   if(z>9)continue
   const alpha=(1-pixels[m+3])*Math.exp(-z*.5)*p[j+6]
   pixels[m+3]+=alpha
   for(let i=0;i<3;i++)pixels[m+i]+=alpha*p[j+3+i]
  }
 }
 const data=new Uint8ClampedArray(pixels.length)
 for(let j=0;j<pixels.length;j+=4){
  const a=pixels[j+3]
  if(!a)continue
  for(let i=0;i<3;i++)data[j+i]=pixels[j+i]/a
  data[j+3]=255*a
 }
 return data
}
