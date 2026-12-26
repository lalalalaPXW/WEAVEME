import type {Part} from '../modules/garments'
import {stones} from './goldsmith'
import {createRow,fitRow,paths,resizeRow,rowPatch} from './gemRow'

const gemColor=(name:string)=>{
 const gem=stones.find(([label])=>label===name)
 if(!gem)throw Error('请指定蓝宝石、红宝石、祖母绿、紫晶、黄晶或白钻')
 return gem[1]
}
export function rowCommand(a:Part,body:string){
 const make=body.match(/^沿(弧线|波浪|直线|戒肩)排(\d+)颗([\u4e00-\u9fff]+?)(?:搭配([\u4e00-\u9fff]+))?$/)
 const change=body.match(/^第(\d+)排(?:改成|改为|设为)(\d+)颗$/)
 const tint=body.match(/^第(\d+)排第(\d+)颗(?:换成|改成|改为)(.+)$/)
 if(!make&&!change&&!tint)return
 if(a.kind!=='brooch'||a.locked)throw Error('请先选择可编辑的首饰')
 const row=a.gemRows?.[Number((change??tint)?.[1])-1]
 if(!row&&!make)throw Error('找不到这组排石，请先新建一排')
 let d=createRow(a,undefined,row)
 if(make||change)d=resizeRow(d,Number((make??change)![2]))
 if(make){
  const main=gemColor(make[3]),accent=make[4]?gemColor(make[4]):main
  d={...d,curve:paths[make[1]],stones:d.stones.map((b,i)=>({...b,color:i%2?accent:main}))}
 }
 if(tint){
  const index=+tint[2]-1
  if(!d.stones[index])throw Error('该排没有这颗宝石')
  const color=gemColor(tint[3])
  // Color changes leave the original cuts, scale and orientation untouched.
  return {pieces:a.pieces!.map(b=>b.id===d.stones[index].id?{...b,color}:b)}
 }
 const result=rowPatch(a,fitRow(d),row)
 if(result.error)throw Error(result.error)
 return result.patch
}
