import * as T from 'three'
import type {Part} from '../modules/garments'

export type Chain=NonNullable<Part['chain']>
type XY=[number,number]
export function chainOf(a:Pick<Part,'label'|'chain'|'photo'|'rails'>):Chain|undefined{
 if(a.rails||a.photo||!['手链','脚链','项链'].includes(a.label??''))return
 const open=a.label==='项链'
 return a.chain??{style:'椭圆',count:open?48:a.label==='手链'?28:36,wire:1,charm:open?.5:null,
  points:open?[[-41,-39],[-32,-12],[-20,12],[0,29],[20,12],[32,-12],[41,-39]]:
   Array.from({length:8},(_,i):XY=>[38*Math.sin(i*Math.PI/4),-38*Math.cos(i*Math.PI/4)])}
}

// Project equal arc lengths along the spline. In the local frame the long axis
// follows its tangent. Neighbours rotate by 90 degrees about that axis.
export function linkLayout(chain:Chain,closed:boolean,weight=1){
 const curve=new T.CatmullRomCurve3(chain.points.map(([x,y])=>new T.Vector3(x,-y,0)),closed,'centripetal')
 curve.arcLengthDivisions=512
 const step=curve.getLength()/(closed?chain.count:chain.count-1)
 const wire=Math.min(.18,chain.wire*.091*weight)*step
 const rx=.68*step,ry=(chain.style==='圆角长链'?.315:.404)*step
 const links=Array.from({length:chain.count},(_,i)=>{
  const t=i/(closed?chain.count:chain.count-1),p=curve.getPointAt(t),dir=curve.getTangentAt(t)
  return {x:p.x,y:p.y,turn:Math.atan2(dir.y,dir.x),tilt:i%2?.99:.99-Math.PI/2}
 })
 return {links,wire,rx,ry,charm:chain.charm==null?null:curve.getPointAt(chain.charm)}
}

export function makeLinks(chain:Chain,closed:boolean,weight:number,metal:T.Material){
 const group=new T.Group()
 group.name='Chain'
 const {rx,ry,wire,links,charm}=linkLayout(chain,closed,weight)
 const shape=Array.from({length:32},(_,i)=>{
  const t=i*Math.PI/16
  const round=(n:number)=>chain.style==='圆角长链'?Math.sign(n)*Math.pow(Math.abs(n),.49):n
  return new T.Vector3(rx*round(Math.cos(t)),ry*round(Math.sin(t)),0).multiplyScalar(.01)
 })
 const geo=new T.TubeGeometry(new T.CatmullRomCurve3(shape,true),48,wire*.01,10,true)
 for(const [i,{x,y,turn,tilt}] of links.entries()){
  for(const offset of chain.style==='双环'?[-1,1]:[0]){
   const link=new T.Mesh(geo,metal)
   link.name='Link_'+(i+1)+(offset<0?'_b':'')
   link.castShadow=link.receiveShadow=true
   link.position.set(.01*x,.01*y,0)
   link.rotation.set(tilt,0,turn,'ZYX')
   link.translateZ(offset*wire*.0107)
   group.add(link)
  }
 }
 // Open jump ring and sliding latch on the closed-loop designs.
 if(closed){
  const {x,y,turn}=links[0]
  const clasp=new T.Group()
  clasp.name='Clasp';clasp.position.set(x*.01,y*.01,0);clasp.rotation.z=turn
  const hoop=new T.Mesh(new T.TorusGeometry(rx*.01,wire*.014,12,44,Math.PI*1.76),metal)
  hoop.position.y=ry*.009;hoop.rotation.z=.36
  const latch=new T.Mesh(new T.CylinderGeometry(wire*.008,wire*.013,rx*.009,12),metal)
  latch.position.set(rx*.009,ry*.009,0)
  clasp.add(hoop,latch);group.add(clasp)
 }
 return {group,charm}
}
