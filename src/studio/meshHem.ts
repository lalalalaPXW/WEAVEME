import {BufferGeometry,Float32BufferAttribute} from 'three'

export type HemCut={left:number,right:number,front:number,normalize:boolean}
export const originalHem:HemCut={left:0,right:0,front:0,normalize:false}

// Coordinates are relative to the original bounds. Each crossing is split
// once per indexed edge. UV islands retain their own texture coordinates.
export function trimHem(geo:BufferGeometry,cut:HemCut){
 const {left,right,front,normalize}=cut
 if(![left,right,front].every(v=>Number.isFinite(v)&&v>=0&&v<=80)||Math.max(left,right)+front>90)
  throw Error('下摆最高裁至衣长的 90%')
 if(!left&&!right&&!front&&!normalize)return
 const pos=geo.attributes.position,idx=geo.index!.array
 geo.computeBoundingBox()
 const {min,max}=geo.boundingBox!
 const w=max.x-min.x,h=max.y-min.y,d=max.z-min.z
 const span=Math.max(w,h,d)
 if(h<1e-8||w<1e-8)throw Error('请使用 Y 轴向上的衣片')
 if(left||right||front){
  const levels=new Float64Array(pos.count)
  for(let i=0;i<pos.count;i++){
   const x=(pos.getX(i)-min.x)/w,z=d?(pos.getZ(i)-min.z)/d:0
   levels[i]=(pos.getY(i)-min.y)/h-(left+(right-left)*x+front*z)/100
  }
  const attrs=['position','uv','color'].filter(k=>geo.attributes[k]).map(name=>({
   name,src:geo.attributes[name],next:[] as number[]
  }))
  const seen=new Map<number,number>(),out:number[]=[]
  function point(start:number,end=start){
   if(levels[start]===0)end=start
   else if(levels[end]===0)start=end
   if(start>end)[start,end]=[end,start]
   const key=start*pos.count+end,old=seen.get(key)
   if(old!==undefined)return old
   const t=start===end?0:levels[start]/(levels[start]-levels[end])
   const id=seen.size
   if(id>=500000)throw Error('裁切后超过 50 万个顶点，请先简化网格')
   for(const {src,next} of attrs)for(let k=0;k<src.itemSize;k++){
    const a=src.array[start*src.itemSize+k],b=src.array[end*src.itemSize+k]
    next.push(a+t*(b-a))
   }
   seen.set(key,id)
   return id
  }
  for(let i=0;i<idx.length;i+=3){
   const ring:number[]=[]
   for(let k=0;k<3;k++){
    const a=idx[i+k],b=idx[i+(k+1)%3]
    if(levels[a]>=0)ring.push(point(a))
    if(levels[a]*levels[b]<0)ring.push(point(a,b))
   }
   for(let k=2;k<ring.length;k++)out.push(ring[0],ring[k-1],ring[k])
  }
  if(!out.length)throw Error('未保留衣片，请降低裁切高度')
  for(const {name,src,next} of attrs)geo.setAttribute(name,new Float32BufferAttribute(next,src.itemSize))
  geo.setIndex(out)
  geo.deleteAttribute('normal')
  geo.computeVertexNormals()
 }
 // Optional dimensionless -1…1 convention for image-to-3D tools. Apply
 // relative to the uncut object so re-framing cannot change the cut height.
 if(normalize){
  geo.translate(-(max.x+min.x)/2,-(max.y+min.y)/2,-(max.z+min.z)/2)
  geo.scale(2/span,2/span,2/span)
 }
 geo.computeBoundingBox()
}
