import {Box3,BufferGeometry,Matrix4,Mesh,type Object3D} from 'three'
import {MeshBVH} from 'three-mesh-bvh'

type Wall={name:string,mm:number}
export type Inspection={meshes:number,checks:number,contacts:string[],walls:Wall[],self:string[]}
const identity=new Matrix4()
const format=(n:number)=>n===0?'0':n<.001?'<0.001':n.toFixed(3)
export function inspectionNotes(r:Inspection,minimum?:number){
 return [
  '共 '+r.meshes+' 个网格 · 检查 '+r.checks+' 对 · 接触或相交 '+r.contacts.length+' 对',
  ...(!r.walls.length?['当前没有可测的空心截面']:[]),
  ...r.walls.map(w=>w.name+' · 内外壁最短距离 '+format(w.mm)+' mm'+(minimum&&w.mm<minimum?' · 低于自定值':'')),
  ...r.self.map(s=>s+' · 同一条扫掠线存在非邻接面相交'),
  ...r.contacts,
  '外宽按当前导出比例。仅自绘空心截面测内外壁，仅检查自建扫掠网格的非邻接面自交。未经制造公差校验。连接和镶嵌可能有意接触。未检查完全包覆、所有实体的局部厚度或可打印性。'
 ]
}

// Side triangles for a polygon sweep are interleaved by section.
// End caps must stay out of the distance query, or both walls touch them.
function wallDistance(g:BufferGeometry){
 const meta=g.userData.sweep
 if(!meta||meta.rim===meta.size)return
 const {steps,size,rim}=meta
 const groups:number[][]=[[],[]]
 const index=g.getIndex()!
 for(let i=0;i<steps*size;i++){
  const side=groups[i%size<rim?0:1]
  for(let j=0;j<6;j++)side.push(index.getX(6*i+j))
 }
 const [a,b]=groups.map(indices=>{
  const side=new BufferGeometry()
  side.setAttribute('position',g.attributes.position);side.setIndex(indices)
  side.boundsTree=new MeshBVH(side)
  return side
 })
 try{
  const distance=a.boundsTree!.closestPointToGeometry(b,identity)?.distance
  if(distance===undefined||!Number.isFinite(distance))throw Error('内外壁测量失败，请检查截面')
  return distance
 }finally{a.dispose();b.dispose()}
}

export function inspectMeshes(group:Object3D):Inspection{
 group.updateMatrixWorld(true)
 const result:Inspection={meshes:0,checks:0,contacts:[],walls:[],self:[]}
 const entries:{name:string,geo:BufferGeometry,box:Box3}[]=[]
 const tree=(geo:BufferGeometry)=>geo.boundsTree??(geo.boundsTree=new MeshBVH(geo,{indirect:true}))
 try{
  group.traverse(o=>{
   if(!(o instanceof Mesh)||!o.geometry.attributes.position?.count)return
   const rail=o.userData.rail
   const name=(rail===undefined?'':'路径 '+(rail+1)+' · ')+'网格 '+(++result.meshes)
   const geo:BufferGeometry=o.geometry.clone().applyMatrix4(o.matrixWorld)
   geo.computeBoundingBox()
   entries.push({name,geo,box:geo.boundingBox!})
   const mm=wallDistance(geo)
   if(mm!==undefined)result.walls.push({name,mm})
   if(geo.userData.sweep){
    const bvh=tree(geo)
    const hit=bvh.bvhcast(bvh,identity,{intersectsTriangles(a,b,i,j){
     if(i>=j)return false
     // Polygon corners, cap rims and UV joins may duplicate positions.
     for(const v of [a.a,a.b,a.c])if(v.distanceToSquared(b.a)<1e-14||v.distanceToSquared(b.b)<1e-14||v.distanceToSquared(b.c)<1e-14)return false
     return a.intersectsTriangle(b)
    }})
    if(hit)result.self.push(name)
   }
  })
  for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
   const a=entries[i],b=entries[j]
   result.checks++
   if(!a.box.intersectsBox(b.box))continue
   if(tree(a.geo).bvhcast(tree(b.geo),identity,{intersectsTriangles:(x,y)=>x.intersectsTriangle(y)}))
    result.contacts.push(a.name+' 与 '+b.name)
  }
  return result
 }finally{for(const entry of entries)entry.geo.dispose()}
}
