/// <reference types="@webgpu/types" />
import type {Project} from '../contracts'
import {drapeSolver} from '../modules/surface'
import {clothLibrary,presetFor} from './atelierFabrics'
import {preparedMesh} from '../../vendor/atelier3d/prepared'
import {NedoSolver} from '../../vendor/atelier3d/sim/NedoSolver'
import {readSdf} from '../../vendor/atelier3d/sim/avatarLoader'
import weights from '../../vendor/atelier3d/weights.bin?url&inline'
import formA from '../../vendor/atelier3d/avatars/female.sdf?url&inline'
import formB from '../../vendor/atelier3d/avatars/male.sdf?url&inline'
import physics from '../../vendor/atelier3d/shaders/physics.wgsl?raw'
import common from '../../vendor/atelier3d/shaders/nedo_common.wgsl?raw'
import apply from '../../vendor/atelier3d/shaders/nedo_apply.wgsl?raw'
import encode from '../../vendor/atelier3d/shaders/nedo_encode.wgsl?raw'
import reduce from '../../vendor/atelier3d/shaders/nedo_reduce.wgsl?raw'
import update from '../../vendor/atelier3d/shaders/nedo_update.wgsl?raw'
import scale from '../../vendor/atelier3d/shaders/nedo_scale.wgsl?raw'

export function solverInput(p:Project,fabricId?:string){
 const t=p.template,fabric=presetFor(fabricId??p.costs?.atelier)??clothLibrary[1]
 const sim=drapeSolver(t,!!(t.backPanels||t.wrapEdges?.length||!t.traced),fabric)
 const {uv,factor,tri,seams,owners,pins}=sim.net
 // Establish the same assembled state for both solvers, including rear panels.
 for(let k=0;k<12;k++)sim.advance(1/60,'中厚',0,true)
 const mm=t.referenceMm?.width??t.assembly?.suggestedMm??1000*factor
 const m=mm/1000/factor,sy=(t.referenceMm?.height??mm)/1000/factor
 const high=Math.max(...Array.from(pins,i=>sim.position[3*i+1]))
 const top=/pants|skirt/i.test(t.assembly?.mount??'')||['cut8','cut9'].includes(t.id)?0:.38
 const points=uv.map(([x,y])=>({x:x*100*m*factor,y:-y*100*sy*factor}))
 const place=(x:Float32Array)=>uv.flatMap((_,i)=>[x[3*i]*m,(x[3*i+1]-(Number.isFinite(high)?high:0))*sy+top,x[3*i+2]*m,1])
 const mesh=preparedMesh(points,place(sim.position),uv.flat(),owners,tri,seams.flat(),pins,Array.from({length:Math.max(...owners)+1},()=>fabric))
 if(!mesh.positions.every(Number.isFinite)||mesh.numFaces*3!==tri.length||!mesh.faceArea.every(a=>a>0))throw Error('请先检查极短边和重叠点')
 return {mesh,reference(ticks:number){
  for(let i=0;i<ticks;i++)sim.advance(1/90,'中厚',0,true)
  return new Float32Array(place(sim.position))
 }}
}

const embedded=(url:string)=>Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),x=>x.charCodeAt(0)).buffer
export type Trial={base:Float32Array,cpu:Float32Array,gpu?:Float32Array,faces:Uint32Array,seams:Uint32Array,model:string}
export async function simulateNedo(p:Project,fabric:string,form:string,steps:number,signal:AbortSignal,progress:(n:number)=>void){
 const {mesh,reference}=solverInput(p,fabric)
 const result:Trial={base:mesh.positions,cpu:reference(steps),faces:mesh.indexBuffer,seams:mesh.stitchesU32.slice(0,mesh.numStitches*2),model:'此设备无法启用 WebGPU，保留 XPBD'}
 const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}).catch(()=>null)
 if(!adapter||signal.aborted)return result
 let solver:NedoSolver|undefined,device:GPUDevice|undefined
 try{
  device=await adapter.requestDevice()
  device.pushErrorScope('validation')
  const shaders={physics,common,apply,encode,reduce,update,scale}
  solver=new NedoSolver(device,shaders,new Float32Array(embedded(weights)),mesh,readSdf(embedded(form==='B'?formB:formA)))
  const error=await device.popErrorScope()
  if(error)throw Error(error.message)
  solver.updateSimParams({dt:1/90,enableDressForm:form!=='off',enableFloor:false})
  for(let i=0;i<steps;i+=3){
   signal.throwIfAborted()
   const enc=device.createCommandEncoder()
   for(let j=i;j<Math.min(i+3,steps);j++)solver.encodeSubstep(enc)
   device.queue.submit([enc.finish()])
   await device.queue.onSubmittedWorkDone()
   progress(Math.min(i+3,steps))
  }
  const gpu=await solver.readPositions()
  if(!gpu.every(v=>Number.isFinite(v)&&Math.abs(v)<30)||!gpu.some((v,i)=>i%4!==3&&Math.abs(v-mesh.positions[i])>1e-7))throw Error('求解未收敛')
  result.gpu=gpu
  result.model='NeDO · WebGPU'
 }catch(e){
  signal.throwIfAborted()
  result.model='WebGPU 未完成，保留 XPBD · '+(e as Error).message.slice(0,160)
 }finally{solver?.destroy();device?.destroy()}
 return result
}
export function trialObj(position:Float32Array,tri:Uint32Array){
 const lines=['# WEAVEME, metres']
 for(let i=0;i<position.length;i+=4)lines.push('v '+position.slice(i,i+3).join(' '))
 for(let i=0;i<tri.length;i+=3)lines.push('f '+[tri[i]+1,tri[i+1]+1,tri[i+2]+1].join(' '))
 return lines.join('\n')
}
