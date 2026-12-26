import {expect,it} from 'vitest'
import {drapeSolver,bindDetails} from '../src/modules/surface'
import {newLayer,body} from '../src/studio/drapeDraft'

const fringe=newLayer('流苏','front',[[.32,.76,1],[.57,.76,1]],{seed:23,density:10,size:.18,angle:0})
function fixture(){
 const solver=drapeSolver(body([[.28,.2],[.75,.2],[.75,.8],[.28,.8]]))
 const {net}=solver
 const position=solver.position.map((v,i)=>i%3===2?0:v)
 const normals=position.map((_,i)=>Number(i%3===2))
 const details=bindDetails([fringe,{...fringe,id:'two',side:'back'},{...fringe,id:'three',visible:false}],net)
 return {position,net,normals,details}
}
it('mounts each visible tuft to the correct side of a single sheet, including outside the border',()=>{
 const {details,position,normals,net}=fixture()
 expect(details).toHaveLength(2)
 for(const {mesh,motion,binds,layer} of details){
  expect(binds.every(q=>Math.max(q.i,q.j,q.k)<net.front)).toBe(true)
  const out=new Float32Array(mesh.vertices.length*3)
  motion(out,position,normals)
  expect(out.every(Number.isFinite)).toBe(true)
  expect(out.some((v,i)=>i%3===1&&v<-.37)).toBe(true)
  const sign=layer.side==='back'?-1:1
  expect(out.every((v,i)=>i%3!==2||v*sign>0)).toBe(true)
  const i=mesh.tufts![0].first
  expect(out[3*i]).toBeCloseTo(sign*(mesh.vertices[i].x-.5),5)
 }
})
it('sways against stationary cloth, preserves tuft lengths, supports locking and an exact reset',()=>{
 const {details,position,normals}=fixture()
 const {mesh,motion}=details[0]
 const out=new Float32Array(mesh.vertices.length*3)
 motion(out,position,normals)
 const start=out.slice(),tuft=mesh.tufts![0],i=tuft.first*3,k=i+60
 const span=()=>Math.hypot(out[i]-out[k],out[i+1]-out[k+1])
 const rest=span()
 for(let j=0;j<60;j++)motion(out,position,normals,1/60,1.9)
 expect(Math.abs(out[k]-start[k])).toBeGreaterThan(.005)
 expect(span()).toBeCloseTo(rest,5)
 expect(out.subarray(0,i)).toEqual(start.subarray(0,i))
 motion(out,position,normals,1/60,2,0)
 expect(out).toEqual(start)
 motion(out,position,normals,.08,1.7)
 motion(out,position,normals)
 expect(out).toEqual(start)
})
