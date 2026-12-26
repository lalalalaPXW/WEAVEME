import {CylinderGeometry,type BufferGeometry} from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {Brush,Evaluator,SUBTRACTION} from 'three-bvh-csg'
import {bandGeometry,bandScale} from './RingBand'
import {drillPlan} from '../contracts/drill'
import type {Part} from '../modules/garments'

// Generate all disjoint cylindrical cutters together. Do not repeatedly
// subtract from a triangulated result or persist the render mesh.
let cache:{key:string,geometry:BufferGeometry}|undefined
export function previewBand(a:Part){
 const b=a.band!
 if(!a.ringSet?.drill)return bandGeometry(b)
 const {holes,warning}=drillPlan(a)
 if(!holes.length||warning)return bandGeometry(b)
 const key=JSON.stringify([b,holes])
 if(cache?.key===key)return cache.geometry.clone()
 const stock=bandGeometry(b,true)
 const tools=holes.map(h=>{
  const geo=new CylinderGeometry(h.r,h.r,h.end-h.start,24)
  return geo.translate(0,(h.start+h.end)/2,h.z).rotateZ(-h.angle)
 })
 const cutter=mergeGeometries(tools)
 tools.forEach(g=>g.dispose())
 const evalCSG=new Evaluator()
 evalCSG.useGroups=false
 try{
  const result=evalCSG.evaluate(new Brush(stock),new Brush(cutter),SUBTRACTION).geometry
  const s=bandScale(b)
  result.scale(s,s,s)
  if(!result.attributes.position.count||!result.attributes.position.array.every(Number.isFinite))throw Error('戒圈开孔计算未收敛')
  cache?.geometry.dispose()
  cache={key,geometry:result}
  return result.clone()
 }finally{stock.dispose();cutter.dispose()}
}
