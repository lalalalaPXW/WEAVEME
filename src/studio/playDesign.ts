import {z} from 'zod'
import {DesignEngine} from '../modules/design-engine'
import {fresh,object,pattern,uid} from '../modules/garments'
import type {Batch,Project} from '../contracts'

export const styles=['tee','dress','ring'] as const
export type Style=typeof styles[number]
export const titles={tee:'拼色短袖',dress:'连衣裙',ring:'圆石戒指'}
const palette={tee:['#204f54','#ece1ca','#bf774f'],dress:['#76364e','#bc7c7c','#e7c096'],ring:['#d0ac72','#7fc4ce','#f9e3c3']}
export const groupNames={tee:['衣身','双袖','领口'],dress:['裙身','双袖','领口'],ring:['戒托','主石','配石']}
export function design(style:Style,colors=palette[style]){
 const p=fresh()
 p.name=titles[style]
 if(style==='ring'){
  const a=object('brooch','戒指','front0',5)
  a.visible=false;a.color=colors[0]
  a.catalogModel={key:'ring3',colors:[null,null,colors[2],colors[1]]}
  p.parts.push(a)
 }else{
  p.template=pattern(style==='dress'?6:0)
  p.parts.forEach((part,i)=>{part.color=colors[[0,1,1,2][i]]})
 }
 return new DesignEngine(p)
}
export function tones(p:Project){
 const ring=p.parts[4],c=ring?.catalogModel?.colors
 return ring?[ring.color,c![3]!,c![2]!]:[p.parts[0].color,p.parts[1].color,p.parts[3].color]
}
const hex=z.string().regex(/^#[0-9a-fA-F]{6}$/)
const proposal=z.strictObject({name:z.literal('propose_palette'),arguments:z.strictObject({primary:hex,secondary:hex,accent:hex})})
export function toolColors(answer:string){
 try{
  const {primary,secondary,accent}=proposal.parse(JSON.parse(answer.trim().replace(/^<tool_call>\s*([\s\S]+?)\s*<\/tool_call>$/,'$1'))).arguments
  return [primary,secondary,accent].map(c=>c.toLowerCase())
 }catch{return undefined}
}
export function setPalette(p:Project,colors:string[]):Batch{
 const [base,second,accent]=z.tuple([hex,hex,hex]).parse(colors)
 const ring=p.parts[4]
 const operations:Batch['operations']=ring?[{type:'edit',target:ring.id,patch:{color:base,catalogModel:{...ring.catalogModel!,colors:[null,null,accent,second]}}}]:
  [base,second,second,accent].map((color,i)=>({type:'edit',target:p.parts[i].id,patch:{color}}))
 return {id:uid(),projectId:p.id,baseRevision:p.revision,operations}
}
export function recolor(e:DesignEngine,index:number,color:string){
 const p=e.getSnapshot(),ring=p.parts[4]
 const operations:Batch['operations']=[]
 if(ring){
  const colors=[...ring.catalogModel!.colors!]
  if(index)colors[index===1?3:2]=color
  operations.push({type:'edit',target:ring.id,patch:index?{catalogModel:{...ring.catalogModel!,colors}}:{color}})
 }else for(const i of [[0],[1,2],[3]][index])operations.push({type:'edit',target:p.parts[i].id,patch:{color}})
 e.execute({id:uid(),projectId:p.id,baseRevision:p.revision,operations})
}
// Only a predefined design and three RGB values can cross the share boundary.
export function shareHash(style:Style,p:Project){
 return '#play/'+style+'/'+tones(p).map(c=>c.slice(1)).join('-')
}
export function parseHash(hash:string){
 const m=/^#play\/(tee|dress|ring)\/([a-fA-F0-9]{6}-[a-fA-F0-9]{6}-[a-fA-F0-9]{6})$/.exec(hash)
 if(!m)return
 return {style:m[1] as Style,colors:m[2].toLowerCase().split('-').map(x=>'#'+x)}
}
