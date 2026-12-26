import {it,expect} from 'vitest'
import {drapeSolver} from '../src/modules/surface'
import {readFileSync} from 'node:fs'
import {unpackProject} from '../src/modules/project-delivery'
it('keeps the layered coat hanging from its shoulders through a sustained gust while the hem still moves',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/一句成衣/fog.weaveme'))
 const {advance,position,net}=drapeSolver(project.template)
 const ids=net.uv.flatMap((v,i)=>v[1]>.74?[i*3]:[])
 const rest=position.slice()
 let worst=0,travel=0
 for(let i=0;i<50;i++){
  advance(.05,'中厚',1.8,true,true,.72,1)
  for(const k of ids){
   worst=Math.max(worst,position[k+1]-rest[k+1])
   travel=Math.max(travel,Math.abs(position[k+2]-rest[k+2]))
  }
 }
 console.log('Largest hem rise',worst,'depth motion',travel)
 expect(worst).toBeLessThan(.18)
 expect(travel).toBeGreaterThan(.01)
},16000)

import {coatEdges,withWrap} from '../src/studio/wrapDraft'
import {DesignEngine} from '../src/modules/design-engine'
import {uid} from '../src/modules/garments'
it('wraps the front and back with two open cuffs, a neck and hem, preserving the layered archive',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/一句成衣/fog.weaveme'))
 const ring=project.template.sections[0],ids=coatEdges(ring)
 expect(ids).toHaveLength(16)
 expect(ids.filter(i=>[0,1,2,3,8,13,14,15,16,17,22].includes(i))).toHaveLength(0)
 expect(coatEdges(ring.map(([x,y])=>[1-x,y]))).toEqual(ids)
 expect(coatEdges(ring.map(([x,y])=>[x,y+.01]))).toEqual([])
 expect(()=>withWrap(project.template,ring.map((_,i)=>i))).toThrow(/开口/)
 const template=withWrap(project.template,ids)
 const engine=new DesignEngine(project)
 const b={projectId:project.id,id:uid(),baseRevision:project.revision,operations:[{type:'template',template}]}
 const preview=engine.preview(b)
 expect(engine.getSnapshot().template).toEqual(project.template)
 expect(preview.drapes).toEqual(project.drapes)
 const sim=drapeSolver(template,true)
 expect(sim.net.front*2).toBe(sim.net.uv.length)
 expect(sim.net.seams.length).toBeGreaterThan(60)
 for(let i=0;i<40;i++)sim.advance(.05,'中厚',1.8,true,true,.72,1)
 const pos=sim.position
 const diffs=sim.net.seams.map(([i,j])=>Math.hypot(...[0,1,2].map(k=>pos[i*3+k]-pos[j*3+k])))
 const rise=Math.max(...sim.net.uv.flatMap((p,i)=>p[1]>.75?[pos[i*3+1]+p[1]-.5]:[]))
 console.log('Wrapped',sim.net.seams.length,'pairs, max seam gap',Math.max(...diffs),'rise',rise)
 expect(Math.max(...diffs)).toBeLessThan(.003)
 expect(rise).toBeLessThan(.21)
 expect(engine.execute(b).revision).toEqual(project.revision+1)
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(project.template)
},20000)

import {bindDetails} from '../src/modules/surface'
it('keeps the original matching outer panels together at every closed edge on the moving coat',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/动态细节/围合长衣.weaveme'))
 const sim=drapeSolver(project.template,true)
 const {net}=sim
 const layers=bindDetails(project.drapes.filter(l=>l.nodes.length===27),net)
 expect(layers).toHaveLength(2)
 sim.advance(.05,'中厚',1,true)
 const normals=sim.position.map((_,i)=>i%3===2?(i<3*net.front?1:-1):0)
 const buffers=layers.map(l=>{
  expect(l.mesh.vertices.length).toEqual(net.front)
  const out=new Float32Array(net.front*3)
  l.motion(out,sim.position,normals)
  return out
 })
 for(const i of net.closed)for(let j=0;j<3;j++)expect(buffers[0][3*i+j]).toBe(buffers[1][3*i+j])
},15000)

it('prevents distortion in the first triangle strip next to the sewn side at ordinary breeze',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/动态细节/围合长衣.weaveme'))
 const sim=drapeSolver(project.template,true)
 const {net,position}=sim,{uv,tri}=net
 for(let i=0;i<24;i++)sim.advance(.05,'中厚',.24,true,true,.72,1)
 const ratios=[]
 for(let j=0;j<net.frontIndices;j+=3)for(let k=0;k<3;k++){
  const a=tri[j+k],b=tri[j+(k+1)%3]
  if(!net.closed.has(a)&&!net.closed.has(b))continue
  const l=Math.hypot(uv[a][0]-uv[b][0],uv[a][1]-uv[b][1])
  const length=Math.hypot(...[0,1,2].map(d=>position[3*a+d]-position[3*b+d]))
  if(l>.008)ratios.push(length/l)
 }
 ratios.sort((a,b)=>a-b)
 const q=ratios[Math.floor(.95*ratios.length)]
 console.log('Stretch by seams, 95th percentile',q,'peak',ratios.at(-1))
 expect(q).toBeLessThan(1.26)
})

it('keeps matching sleeve vertices in front-to-back order away from the seam',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/动态细节/围合长衣.weaveme'))
 const sim=drapeSolver(project.template,true)
 const {net,position}=sim
 const sleeves=[]
 for(let i=0;i<net.front;i++){
  const [u,v]=net.uv[i]
  if(!net.closed.has(i)&&Math.abs(u-.5)>.21&&v<.53)sleeves.push(i)
 }
 expect(sleeves.length).toBeGreaterThan(26)
 let crossed=0,worst=Infinity
 for(let frame=0;frame<36;frame++){
  sim.advance(.05,'中厚',.24,true,true,.72,1)
  for(const i of sleeves){
   const gap=position[i*3+2]-position[(i+net.front)*3+2]
   if(gap<=0)crossed++
   worst=Math.min(gap,worst)
  }
 }
 console.log('Sleeve pairs per frame',sleeves.length,'crossed samples',crossed,'smallest depth gap',worst)
 expect(crossed).toBe(0)
})
