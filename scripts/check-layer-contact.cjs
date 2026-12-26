// Independent sampling of visible fabric layers on the original sewing chart.
const {buildSync}=require('esbuild'),fs=require('node:fs'),assert=require('node:assert/strict')
const result=buildSync({stdin:{resolveDir:process.cwd(),contents:"export {bindDetails,drapeSolver} from './src/modules/surface';export {unpackProject} from './src/modules/project-delivery'"},write:false,bundle:true,platform:'node',format:'cjs'})
const mod={}
new Function('module','require',result.outputFiles[0].text)(mod,require)
const {bindDetails,drapeSolver,unpackProject}=mod.exports
function sample(details,n){
 const stack=new Float32Array(n*n),rows=[]
 for(const {mesh,binds,layer} of details){
  if(layer.side!=='front')continue
  const top=new Float32Array(stack.length)
  const {indices:ids,vertices:vs}=mesh
  const stop=mesh.tufts?.[0].first??vs.length
  for(let i=0;i<ids.length;i+=3){
   const a=ids[i],b=ids[i+1],c=ids[i+2]
   if(Math.max(a,b,c)>=stop)continue
   const x=vs[a].x*n,y=vs[a].y*n,s=vs[b].x*n-x,t=vs[b].y*n-y,u=vs[c].x*n-x,v=vs[c].y*n-y,D=s*v-t*u
   if(Math.abs(D)<1e-9)continue
   for(let j=Math.max(0,Math.floor(y+Math.min(0,t,v)));j<Math.min(n,y+Math.max(0,t,v));j++)
    for(let k=Math.max(0,Math.floor(x+Math.min(0,s,u)));k<Math.min(n,x+Math.max(0,s,u));k++){
     const r=((k+.5-x)*v-(j+.5-y)*u)/D,l=((j+.5-y)*s-(k+.5-x)*t)/D
     if(r<0||l<0||r+l>1)continue
     const h=binds[a].z*(1-r-l)+binds[b].z*r+binds[c].z*l
     top[j*n+k]=Math.max(h,top[j*n+k])
    }
  }
  let overlap=0,below=0,min=1
  for(let i=0;i<top.length;i++)if(top[i]){
   if(stack[i]){overlap++;min=Math.min(min,top[i]-stack[i]);if(top[i]<stack[i]-1e-6)below++}
   stack[i]=Math.max(stack[i],top[i])
  }
  rows.push({id:layer.id,kind:layer.kind,overlap,below,min:overlap?+min.toFixed(6):null})
 }
 return rows
}
;(async()=>{
 const files=['联合创作/雾林套装','随动叠搭/双穗围合长衣']
 const report=[]
 for(const f of files){
  const {project}=await unpackProject(fs.readFileSync('deliverables/'+f+'.weaveme'))
  const sim=drapeSolver(project.template,true)
  const details=bindDetails(project.drapes,sim.net)
  const rows=sample(details,512)
  const below=rows.reduce((v,r)=>v+r.below,0),overlap=rows.reduce((v,r)=>v+r.overlap,0)
  report.push({file:f,below,overlap,rows})
  console.log(f,below,overlap,rows.map(r=>r.kind+r.below).join(' '))
 }
 const before=process.argv.includes('--baseline')
 const dir='deliverables/立体联动/'
 fs.mkdirSync(dir,{recursive:true})
 const file=dir+(before?'原始层序':'修正层序')+'.json'
 if(before)assert(!fs.existsSync(file))
 fs.writeFileSync(file,JSON.stringify(report,null,2))
 if(!before){
  for(const r of report){assert(r.overlap>1000);assert(r.below/r.overlap<.003)}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
