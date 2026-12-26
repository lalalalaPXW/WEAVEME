import {it,expect} from 'vitest'
import {bindDetails,drapeSolver} from '../src/modules/surface'
import {body,newLayer} from '../src/studio/drapeDraft'

const c=Math.cos(1.2),s=Math.sin(1.2)
function turn(a:ArrayLike<number>){
 const out=new Float32Array(a.length)
 for(let i=0;i<a.length;i+=3){
  const x=c*a[i]-s*a[i+1]
  out[i]=c*x+s*a[i+2]
  out[i+1]=s*a[i]+c*a[i+1]
  out[i+2]=-s*x+c*a[i+2]
 }
 return out
}
function mismatch(a:ArrayLike<number>,b:ArrayLike<number>){
 let worst=0
 for(let i=0;i<a.length;i+=3)worst=Math.max(worst,Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]))
 return worst
}
const sheet=body([[.25,.2],[.75,.2],[.75,.8],[.25,.8]])
const layers=(['front','back'] as const).flatMap(side=>([
 newLayer('绒边',side,[[.22,.32,1],[.58,.25,1]],{seed:1,density:13}),
 newLayer('褶带',side,[[.16,.41,1],[.55,.42,1]],{seed:2}),
 newLayer('叠片',side,[[.18,.51,1],[.61,.52,1],[.49,.7,1]],{seed:3}),
 newLayer('流苏',side,[[.32,.75,1],[.53,.76,1]],{seed:4,fringeStyle:'绞穗'})
]))
it.each([false,true])('carries mounted fur, band and free overhangs through a compound turn, wrapped=%s',wrap=>{
 const {net}=drapeSolver({...sheet,wrapEdges:wrap?[[0,1],[0,3]]:[]},wrap)
 const p=new Float32Array(net.uv.flatMap(([u,v],i)=>[u-.5,.5-v,i<net.front?.05:-.05]))
 const n=p.map((_,i)=>i%3===2?(i<3*net.front?1:-1):0)
 const errors=bindDetails(layers,net).map(({motion,mesh,layer})=>{
  const a=new Float32Array(mesh.vertices.length*3),b=a.slice()
  motion(a,p,n,0,0,0)
  motion(b,turn(p),turn(n),0,0,0)
  const max=mismatch(b,turn(a))
  return [layer.kind,layer.side,max] as const
 })
 console.log('Turn errors',errors)
 expect(errors.length).toBe(8)
 for(const [kind,side,error] of errors)expect(error,kind+side).toBeLessThan(2e-6)
})


import {trackedDetails,garmentMesh} from '../src/modules/surface'
import {fresh} from '../src/modules/garments'
it('keeps live trim depth on the correct side at a 180 degree turn, independent of preview resolution',()=>{
 const chart=garmentMesh({...fresh(),template:sheet,drapes:layers})
 const rig=trackedDetails(layers,chart)!
 function draw(scale:number,sign:number,time:number){
  const frame=chart.points.map(v=>({x:(1+sign*v.x)*scale,y:(1+v.y)*scale,z:sign*v.z*scale}))
  rig.update(frame,scale,2*scale,time)
  return rig.details.map(d=>d.positions.map(x=>x/scale))
 }
 const front=draw(500,1,0),rear=draw(500,-1,420),small=draw(250,1,0)
 expect(front).toHaveLength(8)
 for(let j=0;j<front.length;j++){
  const a=front[j],b=rear[j]
  expect(mismatch(a,small[j])).toBeLessThan(.00001)
  const flipped=a.map((v,i)=>i%3===0?2-v:i%3===2?-v:v)
  expect(mismatch(flipped,b)).toBeLessThan(.00001)
 }
})
it('lets hanging tassels settle down after a raised sleeve and resets history on a cut',()=>{
 const chart=garmentMesh({...fresh(),template:sheet,drapes:layers})
 const fringe=newLayer('流苏','front',[[.34,.51,1],[.58,.51,1]],{variation:0,seed:8})
 const rig=trackedDetails([fringe],chart)!
 const frame=chart.points.map(v=>({x:(1+v.y)*300,y:(1-v.x)*300,z:0}))
 const {mesh,positions:p}=rig.details[0]
 const i=mesh.tufts![0].first*3,k=i+60
 rig.update(frame,300,600,0)
 const start=p.slice()
 expect(p[k]-p[i]).toBeGreaterThan(23)
 for(let j=1;j<121;j++)rig.update(frame,300,600,j*17)
 expect(p[k+1]-p[i+1]).toBeLessThan(-22)
 rig.update(frame,300,600,3000)
 expect(p).toEqual(start)
})
