import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {unpackProject} from '../src/modules/project-delivery'
import {drapeSolver} from '../src/modules/surface'
import {Vector3} from 'three'
it.each(['双穗围合长衣','单侧开衩'])('limits sharp kinks inside continuous sewn edges while keeping corners and grabs on %s',async name=>{
 const {project}=await unpackProject(readFileSync('deliverables/随动叠搭/'+name+'.weaveme'))
 const {net,position,advance,hold,release}=drapeSolver(project.template,true)
 const pos=i=>new Vector3().fromArray(position,i*3)
 const rows=project.template.wrapEdges.map(([p,i])=>net.edges[p][i])
 const triples=rows.flatMap(row=>row.slice(1,-1).map((b,i)=>[row[i],b,row[i+2]]))
 const angles=()=>triples.map(([a,b,c])=>pos(b).sub(pos(a)).angleTo(pos(c).sub(pos(b)))*180/Math.PI).sort((a,b)=>a-b)
 const samples=[]
 const step=wind=>advance(.05,'中厚',wind,true,true,.72,1)
 for(let i=0;i<28;i++){
  step(.24)
  if(i>=18)samples.push(...angles())
 }
 samples.sort((a,b)=>a-b)
 const q95=samples[Math.floor(samples.length*.95)]
 const hem=net.uv.findIndex(([x,y],i)=>y>.9&&x>.55&&i<net.front&&!net.closed.has(i))
 const grip=pos(hem).add(new Vector3(.12,.13,.08))
 hold(hem,...grip.toArray())
 for(let i=0;i<7;i++)step(1.75)
 expect(pos(hem).distanceTo(grip)).toBeLessThan(1e-5)
 release()
 for(let i=0;i<17;i++)step(.24)
 const post=angles(),peak=post.at(-1),gap=Math.max(...net.seams.map(([a,b])=>pos(a).distanceTo(pos(b))))
 console.log(name,'triples',triples.length,'p95',q95,'peak',samples.at(-1),'post-grab peak',peak,'max gap',gap)
 expect(samples.length).toBeGreaterThan(200)
 expect(pos(hem).distanceTo(grip)).toBeGreaterThan(.04)
 expect(gap).toBeLessThan(.003)
 expect(q95).toBeLessThan(16)
 expect(peak).toBeLessThan(40)
},18000)
