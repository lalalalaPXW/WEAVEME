// CPU adaptation of the inference branch of Microsoft TRELLIS.2 O-Voxel,
// o-voxel/o_voxel/convert/flexible_dual_grid.py. MIT, Microsoft Corporation.
// See deliverables/Trellis2-LICENSE.txt. We accumulate edge samples instead of
// training dual vertices and orient the output using the signed field.
type Point=[number,number,number]
export const neighbours:Point[][]=[
 [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
 [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
 [[0,0,0],[0,1,0],[1,1,0],[1,0,0]]
]
type Quad=[number,number,number,number]
function alignment(p:number[],i:number,j:number,k:number,l:number){
 const a=i*3,b=j*3,c=k*3,d=l*3
 const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
 const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
 const r=p[d]-p[a],s=p[d+1]-p[a+1],t=p[d+2]-p[a+2]
 return Math.abs((y*w-z*v)*(v*t-w*s)+(z*u-x*w)*(w*r-u*t)+(x*v-y*u)*(u*s-v*r))
}
export function triangulate(points:number[],quads:Quad[]){
 const index:number[]=[]
 for(const [a,b,c,d] of quads){
  if(alignment(points,a,b,c,d)>alignment(points,b,c,d,a))index.push(a,b,c,a,c,d)
  else index.push(a,b,d,d,b,c)
 }
 return index
}

export function dualGrid(field:Float32Array,nx:number,ny:number,nz:number){
 if(![nx,ny,nz].every(n=>Number.isInteger(n)&&n>=3&&n<=256)||field.length!==nx*ny*nz||field.length>6e6)throw Error('体素尺寸超限')
 const layer=nx*ny,steps=[1,nx,layer]
 const keys=new Int32Array(field.length).fill(-1),points:number[]=[],counts:number[]=[],quads:Quad[]=[]
 const offsets=neighbours.map((group,k)=>group.map(([x,y,z])=>x+y*nx+z*layer-(1+nx+layer-steps[k])))
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const cell=x+y*nx+z*layer,value=field[cell]
  if(!Number.isFinite(value))throw Error('无效体素')
  if(value>0&&(!x||!y||!z||x===nx-1||y===ny-1||z===nz-1))throw Error('请为网格留出边界')
  for(let k=0;k<3;k++){
   if((k===0?x===nx-1:k===1?y===ny-1:z===nz-1))continue
   const end=field[cell+steps[k]]
   if((value>0)===(end>0))continue
   const frac=Math.min(.999,Math.max(.001,value/(value-end)))
   const quad:Quad=[0,0,0,0]
   for(let i=0;i<4;i++){
    const key=cell+offsets[k][i]
    if(key<0||key>=field.length)throw Error('请为网格留出边界')
    let id=keys[key]
    if(id<0){
     if(counts.length>=220000)throw Error('网格过密，请降低分辨率或浮雕高度。')
     id=keys[key]=counts.length;counts.push(0);points.push(0,0,0)
    }
    points[id*3]+=x+(k===0?frac:0)
    points[id*3+1]+=y+(k===1?frac:0)
    points[id*3+2]+=z+(k===2?frac:0)
    counts[id]++
    quad[value>0?3-i:i]=id
   }
   quads.push(quad)
  }
 }
 if(!counts.length)throw Error('没有找到可塑形的轮廓。')
 for(let i=0;i<points.length;i++)points[i]/=counts[Math.floor(i/3)]
 return {points,index:triangulate(points,quads)}
}
