import type {BufferGeometry} from 'three'
import type {garmentMesh} from '../modules/surface'

type Points=ReturnType<typeof garmentMesh>['points']
// UV seams use separate vertices and materials. Average position after the
// final quilting displacement, and soften normals only across shallow folds.
// Precompute chart membership once, never search adjacent vertices per frame.
export function seamFinish(points:Points,faces:BufferGeometry[]){
 const groups=new Map<number,{i:number,side:number}[]>()
 points.forEach((v,i)=>{
  const id=v.wear?.seam??v.junction
  if(id===undefined)return
  const list=groups.get(id)??[]
  list.push({i,side:Number(v.wear?.rear??(i>=points.length/2))})
  groups.set(id,list)
 })
 const links=[...groups.values()].filter(group=>group.length>=2)
 return ()=>{
  if(faces.length!==2)return
  for(const group of links){
   let x=0,y=0,z=0,nx=0,ny=0,nz=0
   for(const {side,i} of group){
    const {position:p,normal:n}=faces[side].attributes
    x+=p.getX(i);y+=p.getY(i);z+=p.getZ(i)
    nx+=n.getX(i);ny+=n.getY(i);nz+=n.getZ(i)
   }
   const length=Math.hypot(nx,ny,nz),count=group.length
   for(const {side,i} of group){
    const {position:p,normal:n}=faces[side].attributes
    p.setXYZ(i,x/count,y/count,z/count)
    if(length>count*.78)n.setXYZ(i,nx/length,ny/length,nz/length)
   }
  }
  if(links.length)for(const face of faces){
   face.attributes.position.needsUpdate=true
   face.attributes.normal.needsUpdate=true
  }
 }
}
