import {expect,it} from 'vitest'
import {dualGrid,triangulate} from '../vendor/bridges/dualGrid'
import {reliefShape,reliefDefaults} from '../src/studio/voxelRelief'

function fixture(n=64){
 const data=new Uint8ClampedArray(n*n*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const d=Math.hypot(x+.5-n/2,y+.5-n/2)
  if(d<n*.46&&d>n*.18)data.set([x*255/n,y*255/n,80,255],4*(x+n*y))
 }
 return {width:n,height:n,data}
}

it('selects the O-Voxel non-training diagonals and rejects open boundary fields',()=>{
 expect(triangulate([0,0,0,1,0,0,1,1,0,0,1,0],[[0,1,2,3]])).toEqual([0,1,3,3,1,2])
 expect(triangulate([0,0,1,1,0,0,1,1,1,0,1,0],[[0,1,2,3]])).toHaveLength(6)
 const field=new Float32Array(27).fill(-1)
 field[13]=1
 const mesh=dualGrid(field,3,3,3)
 expect(mesh.points.length).toBe(24)
 expect(mesh.index.length).toBe(36)
 field[0]=1
 expect(()=>dualGrid(field,3,3,3)).toThrow('边界')
 field.fill(0)
 expect(()=>dualGrid(field,3,3,3)).toThrow('没有')
 field[1]=NaN
 expect(()=>dualGrid(field,3,3,3)).toThrow('无效')
})

it('preserves a central cutout, winding, vertex colours and edge pairs on a bent pendant',()=>{
 const geometry=reliefShape(fixture(),{...reliefDefaults,bend:8})
 const {position,color,normal}=geometry.attributes,faces=geometry.index!.array
 expect(position.count).toBeGreaterThan(1500)
 expect(color.count).toBe(position.count)
 expect(Array.from(normal.array).every(Number.isFinite)).toBe(true)
 const edges=new Map<number,number>()
 let min=1
 for(let i=0;i<position.count;i++)min=Math.min(min,Math.hypot(position.getX(i),position.getY(i)))
 expect(min).toBeGreaterThan(.15)
 for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
  const a=faces[i+j],b=faces[i+(j+1)%3]
  const key=Math.min(a,b)*position.count+Math.max(a,b)
  edges.set(key,(edges.get(key)??0)+(a>b?1:-1))
 }
 expect([...edges.values()].every(v=>v===0)).toBe(true)
 expect(position.count-edges.size+faces.length/3).toBe(0)
 expect(position.getZ(0)).toBeLessThan(0)
 expect(normal.getZ(0)).toBeLessThan(0)
 geometry.dispose()
})

it('bounds input density and keeps colour relief distinct from the silhouette',()=>{
 const image=fixture()
 const options={...reliefDefaults,invert:true,height:12,bend:-20}
 const fine=reliefShape(image,options)
 fine.computeBoundingBox()
 expect(fine.boundingBox!.max.z).toBeGreaterThan(.05)
 fine.dispose()
 expect(()=>reliefShape(image,{...options,bend:Infinity})).toThrow('越界')
 expect(()=>reliefShape({...image,height:4096},options)).toThrow('网格')
 image.data.fill(255)
 expect(()=>reliefShape(image,options)).toThrow('透明')
 image.data.fill(0)
 expect(()=>reliefShape(image,options)).toThrow('有效')
})
