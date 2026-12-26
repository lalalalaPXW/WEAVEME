import * as T from 'three'

// Reproject the transformed meshes with the library preview's shading model.
// Group IDs survive occlusion so later colour changes reuse the same buffers.
export function modelProjection(group:T.Group,size:number,tilt:number){
 const result=new Uint8Array(size*size*2),depth=new Float32Array(size*size).fill(-Infinity)
 group.rotation.x=tilt
 group.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(group,true)
 const scale=size/(2*Math.max(.5,-bounds.min.x,-bounds.min.y,bounds.max.x,bounds.max.y))
 for(const obj of group.children){
  const mesh=obj as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>,geo=mesh.geometry
  const {position,normal}=geo.attributes,normalMatrix=new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const point=new T.Vector3(),n=new T.Vector3()
  const view=Array.from({length:position.count},(_,i)=>{
   point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
   n.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
   return [size/2+scale*point.x,size/2-scale*point.y,point.z,n.x,n.y,n.z]
  })
  const index=geo.index
  for(let i=0;i<(index?.count??position.count);i+=3){
   const a=view[index?.getX(i)??i],b=view[index?.getX(i+1)??i+1],c=view[index?.getX(i+2)??i+2]
   const u=b[0]-a[0],v=b[1]-a[1],r=c[0]-a[0],s=c[1]-a[1],det=u*s-v*r
   if(Math.abs(det)<1e-8)continue
   const right=Math.min(size-1,Math.max(a[0],b[0],c[0])),bottom=Math.min(size-1,Math.max(a[1],b[1],c[1]))
   for(let y=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])));y<=bottom;y++)
    for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])));x<=right;x++){
     const f=((x-a[0])*s-(y-a[1])*r)/det,g=((y-a[1])*u-(x-a[0])*v)/det
     if(f<0||g<0||f+g>1)continue
     const k=y*size+x,at=(j:number)=>a[j]*(1-f-g)+b[j]*f+c[j]*g,z=at(2)
     if(z<=depth[k])continue
     depth[k]=z
     const l=.15+.56*Math.abs(at(4)*.6+at(5)*.8)+.65*Math.pow(Math.cos(at(3)*6+at(4)*3),6)
     result[k*2]=mesh.userData.catalogIndex+1
     result[k*2+1]=Math.round(l*160)
    }
  }
  geo.dispose()
  mesh.material.dispose()
 }
 return result
}
