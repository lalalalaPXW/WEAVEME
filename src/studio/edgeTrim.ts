import {drapeSchema,type Drape,type Project} from '../contracts'
import {newLayer,type Knot} from './drapeDraft'

export type Trim=Exclude<Drape['kind'],'叠片'>
type Source={id?:string,panel?:number}&Pick<Drape,'kind'|'side'|'color'|'fabric'|'accent'|'seed'|'nodes'>
export function cutSections(t:Project['template'],side:Drape['side']){
 return (side==='back'?t.backPanels?.sections:undefined)??t.sections??[]
}
export function cutSource(t:Project['template'],side:Drape['side'],part:number,color:string):Source{
 const ring=cutSections(t,side)[part]
 if(!ring)throw Error('没有对应的自由裁片，请先检查正背面和片号')
 return {panel:part,kind:'叠片',side,color,accent:'#d6b88b',seed:3141+part*317,
  nodes:ring.map(([x,y])=>[side==='back'?1-x:x,y,1])}
}
export const edges=(panel:Source,start:number,end:number,reverse=false)=>{
 const n=panel.nodes.length
 if(panel.kind!=='叠片'||![start,end].every(i=>Number.isInteger(i)&&i>=0&&i<n))throw Error('请选择一个叠片及有效的起止点')
 const length=(n+(reverse?-1:1)*(end-start))%n||n
 return Array.from({length:length+1},(_,i)=>panel.nodes[(n+start+(reverse?-i:i))%n])
}

export function alongEdge(panel:Source,start:number,end:number,reverse:boolean,kind:Trim,color=panel.accent){
 const line=edges(panel,start,end,reverse)
 if(line.length>64)throw Error('整圈超过 64 点，请分两段添加')
 // Interleave near-corner samples so the Catmull-Rom path follows the
 // selected edges instead of cutting across a concave panel.
 const budget=64-line.length
 const nodes:Knot[]=[]
 const extra=Math.floor(budget/(line.length-1))>=2
 for(let i=0;i<line.length-1;i++){
  const a=line[i],b=line[i+1]
  nodes.push([...a])
  if(extra&&Math.hypot(a[0]-b[0],a[1]-b[1])>.022){
   for(const f of [.09,.91])nodes.push(a.map((v,k)=>v+(b[k]-v)*f) as Knot)
  }
 }
 nodes.push([...line.at(-1)!])
 return drapeSchema.parse(newLayer(kind,panel.side,nodes,{color,accent:panel.color,
  seed:(panel.seed+start*127+end*13+kind.charCodeAt(0))%65536,
  ...(kind==='褶带'?{fabric:panel.fabric}:{})}))
}
