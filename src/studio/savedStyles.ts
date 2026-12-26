import {z} from 'zod'
import type {Part} from '../modules/garments'
import type {Project} from '../contracts'

const hex=z.string().regex(/^#[a-f\d]{6}$/i)
export const styleBook=z.array(z.strictObject({
 name:z.string().trim().min(1).max(24),colors:z.array(hex).min(1).max(5)
})).max(12)
export type SavedStyle=z.infer<typeof styleBook>[number]

export function designColors(a:Part,p:Pick<Project,'parts'>){
 const colors=[a.color,a.jewel?.accent,a.ringSet?.accent,...(a.pieces??[]).map(b=>b.color),
  ...p.parts.filter(b=>b.visible&&b.kind==='fabric').map(b=>b.color)]
 return [...new Set(colors.filter((v):v is string=>!!v).map(c=>c.toLowerCase()))].slice(0,5)
}
export function styleCommand(a:Part,colors:string[],index=0){
 if(a.locked)throw Error('请先解锁当前部件')
 if(a.photo||a.assetId||a.catalogModel)throw Error('照片和模型请在各自的分色工具内修改')
 const group=styleBook.parse([{name:'配色',colors}])[0].colors
 const rotate=(n:number)=>group[(n+index)%group.length]
 const commands=['改成 '+rotate(0)]
 if(a.ringSet&&a.band){
  if(group.length>1)commands.push('主石'+rotate(1))
  if(group.length>2)commands.push('配石'+rotate(2))
 }
 return commands.join('，')
}
