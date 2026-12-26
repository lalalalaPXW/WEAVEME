// Run from the project root. Use only our own bundled projects and source.
const {buildSync}=require('esbuild'),fs=require('node:fs'),assert=require('node:assert/strict')
const {unzipSync,strFromU8}=require('fflate')
const dir='deliverables/动态防穿/'
const port={}
const bundle=buildSync({stdin:{contents:[
 "export {layout,newRail} from './src/studio/rails'",
 "export {railRig} from './src/studio/railMotion'",
 "export {chainMonitor} from './src/studio/chainContact'",
 "export {drapeSolver} from './src/modules/surface/drape'",
 "export {clothContacts} from './src/modules/surface/contact'"
 ].join('\n'),resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs'})
new Function('module','require',bundle.outputFiles[0].text)(port,require)
const {layout,newRail,railRig,chainMonitor,drapeSolver,clothContacts}=port.exports
function measure(rows,label){
 const rig=railRig(layout(rows,label)),monitor=chainMonitor(rig.poses)
 let overlaps=0,bend=0,movingFrames=0
 for(let i=0;i<180;i++){
  const old=rig.poses.map(s=>s.turn)
  rig.step(1/60,Math.sin(i*.12)*.7,Math.cos(i*.09)*.8)
  if(rig.poses.some((s,j)=>Math.abs(s.turn-old[j])>1e-6))movingFrames++
  overlaps+=monitor.hits(true).length
  for(const s of rig.poses)for(const l of s.flex?.links??[])bend=Math.max(bend,Math.abs(l.angle))
 }
 assert.equal(overlaps,0)
 assert(bend>0&&movingFrames>90)
 const blocked=rig.blocked
 rig.step(0)
 assert(rig.poses.every(s=>!s.turn&&!s.dx&&!s.dy))
 return {frames:180,movingFrames,overlaps,blockedBranches:blocked,bendDegrees:+(bend*180/Math.PI).toFixed(4)}
}
const proof={}
for(const name of ['同桥双坠','同桥三坠']){
 const data=unzipSync(fs.readFileSync(dir+name+'.weaveme'))
 const project=JSON.parse(strFromU8(data['project.json']))
 proof[name]=measure(project.parts.at(-1).rails,'耳坠')
 if(name==='同桥三坠'){
  const template=JSON.parse(strFromU8(data['templates/template.json']))
  const sim=drapeSolver(template,true)
  for(let i=0;i<90;i++)sim.advance(1/60,'中厚',.5*Math.sin(i/15),true,true)
  assert(sim.position.every(Number.isFinite))
  proof.cloth={frames:90,vertices:sim.position.length/3,triangles:sim.net.tri.length/3,seams:sim.net.seams.length,finite:true}
 }
}
const bar=newRail('曲线');bar.nodes=[[-18,0,0],[18,0,0]]
const rows=[bar]
for(const at of [.38,.62])rows.push({...newRail('垂链',rows,0),at})
rows[1].swingLimit=55;rows[1].bendLimit=24
proof.rigid=measure(rows)
assert(proof.rigid.blockedBranches>0)
const p=new Float32Array([-.05,-.04,0,.05,-.04,0,0,.05,0,0,0,-.017])
const previous=p.slice();previous[11]=.005
const solve=clothContacts(p,new Float32Array([0,0,0,1]),[0,1,2],[],previous)
assert.equal(solve(),1)
assert(Math.abs(p[11]-.012)<1e-6)
proof.crossing={before:.005,prediction:-.017,corrected:+p[11].toFixed(5)}
console.log(proof)
fs.writeFileSync(dir+'接触实测.json',JSON.stringify(proof,null,2)+'\n')
