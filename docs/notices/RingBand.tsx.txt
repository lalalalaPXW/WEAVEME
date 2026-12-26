import {drillPlan} from '../contracts/drill'
import {bandScale,sectionAt} from '../contracts/ringSeats'
import * as T from 'three'
import {useState} from 'react'
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js'
import {profiles,outline,sizes} from '../../vendor/lilivy/ring'
import {alloys,estimateMass} from '../../vendor/jewelcraft/jewelry'
import {download} from './media'
import type {Part} from '../modules/garments'

type Band=NonNullable<Part['band']>
const labels=['半圆','舒适内弧','平面','平面内弧','刀锋','双弧']
export const defaultBand:Band={profile:'comfort',diameter:17,width:4,thickness:1.6}
export {bandScale} from '../contracts/ringSeats'
export function bandDescription(b:Band&{alloy?:string}){
 const alloy=alloys.find(m=>m.name===b.alloy)
 return '设计值 · '+labels[profiles.indexOf(b.profile)]+(b.contour?' · 12 点自由戒身 · 以下为基准尺寸':'')+' · 内径 '+b.diameter+' mm · 带宽 '+b.width+' mm · 厚 '+b.thickness+' mm'+(alloy?' · '+alloy.name+' · 未开孔基体估重 '+estimateMass(bandVolume(b),alloy.name).toFixed(3)+' g，不含附加件与损耗':'')
}
// Reach the sampled outer profile at the actual axial position of the foot.
export function seatDepth(b:Band,angle:number,offset:number){
 if(!offset)return 0
 const {width,wall}=sectionAt(b,angle)
 const y=offset*b.width/width
 for(const side of outline(b).slice(0,b.profile==='knife-edge'?2:1)){
  for(let i=1;i<side.length;i++){
   const [r,a]=side[i-1],[s,c]=side[i]
   if(y>=a&&y<=c&&c>a)return Math.max(0,wall*(1-(r+(s-r)*(y-a)/(c-a)-b.diameter/2)/b.thickness))
  }
 }
 return 0
}
// Sum signed frusta along the same closed section used by the STL.
export function bandVolume(b:Band){
 let volume=0
 const sections=outline(b),n=b.contour?240:1
 for(let j=0;j<n;j++){
 const v=sectionAt(b,j*2*Math.PI/n),inner=b.diameter/2
 for(const segment of sections)for(let i=1;i<segment.length;i++){
  const [x,y]=segment[i-1],[w,z]=segment[i]
  const a=inner+(x-inner)*v.wall/b.thickness,c=inner+(w-inner)*v.wall/b.thickness
  volume+=(z-y)*v.width/b.width*(a*a+a*c+c*c)*Math.PI/(3*n)
 }
 }
 return Math.abs(volume)
}
export function bandGeometry(b:Band,mm=false){
 // Keep the edges sharp by separating the normals at profile corners.
 const outlineParts=outline(b)
 const points=outlineParts.flatMap(segment=>segment.map(p=>new T.Vector2(...p)))
 const geo=new T.LatheGeometry(points,160)
 const indices=geo.index!,next:number[]=[],stride=points.length
 const corners=new Set<number>()
 let end=-1
 for(const part of outlineParts){end+=part.length;corners.add(end)}
 for(let i=0;i<indices.count;i+=6)if(!corners.has(indices.getX(i)%stride)){
  for(let j=0;j<6;j++)next.push(indices.getX(i+j))
 }
 geo.setIndex(next)
 geo.rotateX(Math.PI/2)
 if(b.contour){
  const pos=geo.attributes.position,inner=b.diameter/2
  for(let j=0;j<=160;j++){
   const angle=(80-j)*Math.PI/80,section=sectionAt(b,angle)
   for(let k=0;k<stride;k++){
    const r=inner+(points[k].x-inner)*section.wall/b.thickness
    pos.setXYZ(j*stride+k,r*Math.sin(angle),r*Math.cos(angle),section.shift+points[k].y*section.width/b.width)
   }
  }
  geo.computeVertexNormals()
  const normal=geo.attributes.normal
  for(let k=0;k<stride;k++){
   const last=160*stride+k
   const v=new T.Vector3().fromBufferAttribute(normal,k).add(new T.Vector3().fromBufferAttribute(normal,last)).normalize()
   for(const i of [k,last])normal.setXYZ(i,v.x,v.y,v.z)
  }
 }
 if(!mm){const s=bandScale(b);geo.scale(s,s,s)}
 return geo
}
function stl(value:Band){
 const geometry=bandGeometry(value,true)
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
 try{
  const data=new STLExporter().parse(mesh,{binary:true})
  download(new Blob([new Uint8Array(data.buffer)]),'戒圈基体-毫米-'+value.diameter+'.stl')
 }finally{geometry.dispose();mesh.material.dispose()}
}
export function RingBand({a,save,locked}:{a:Part,save:(v:Partial<Part>)=>boolean,locked:boolean}){
 const [band,set]=useState<NonNullable<Part['band']>>(a.band??defaultBand)
 const alloy=alloys.find(m=>m.name===band.alloy)
 const {diameter,width,thickness}=band
 const valid=diameter>=11.46&&diameter<=25.46&&width>=1&&width<=20&&thickness>=.5&&thickness<=Math.min(10,width*2)
 const numbers=valid?sizes(diameter):null
 const issue=valid&&a.ringSet?drillPlan({...a,band}).warning:''
 return <fieldset disabled={locked}>
 <b>参数戒圈 · lilivy</b>
 <label>截面 <select aria-label="戒圈截面" value={band.profile} onChange={e=>set({...band,profile:e.target.value as Band['profile']})}>
 {profiles.map((id,i)=><option key={id} value={id}>{labels[i]}</option>)}</select></label>
 {(['diameter','width','thickness'] as const).map((key,i)=><label key={key} className="modelTint">{['内径','带宽','厚度'][i]} mm
 <input style={{width:82}} type="number" aria-label={['戒圈内径','戒圈带宽','戒壁厚度'][i]} min={[11.46,1,.5][i]} max={[25.46,20,10][i]} step=".01" value={band[key]||''} onChange={e=>set({...band,[key]:+e.target.value})}/></label>)}
 {numbers?<p>内周长 {numbers.circumference.toFixed(2)} mm<br/>近似号数　ISO {numbers.iso}　US {numbers.us??'—'}　UK {numbers.uk??'—'}　JP {numbers.jp??'—'}</p>:<p>内径 11.46–25.46，带宽 1–20，厚度 0.5–10 mm，厚度不超过带宽两倍。</p>}
 <label>JewelCraft · 估重材料
 <select aria-label="估重材料" value={alloy?.name??''} onChange={e=>set({...band,alloy:e.target.value||undefined})}>
 <option value="">未指定</option>{alloys.map(m=><option key={m.name} value={m.name}>{m.name} · {m.composition}</option>)}</select></label>
 {valid&&alloy&&<p>未开孔基体估重 {estimateMass(bandVolume(band),alloy.name).toFixed(3)} g · {bandVolume(band).toFixed(1)} mm³ · 参考密度 {alloy.density} g/cm³。仅计未开孔戒圈基体，不含附加件、塑形或损耗。应用后随工程保存。</p>}
 {issue&&<p role="alert">{issue}</p>}
 <button className="primary" disabled={!valid||!!issue} onClick={()=>save({band,widthMm:null})}>应用戒圈参数</button>
 {a.band&&<button onClick={()=>stl(a.band!)}>导出已应用戒圈 STL</button>}
 <small>应用后清空旧的实测外宽记录。STL 仅含未塑形的戒圈基体，坐标按毫米设计，不含开孔、镶石和附加部件。请打样核对。</small>
 </fieldset>
}
