import type {Part} from '../modules/garments'
import {defaultBand} from './RingBand'
import {roundBand} from '../contracts/ringSeats'
import {shankStyle,dropStyle,type Node} from './contour'

export const shapeWords=/戒身|耳坠(?:改|换|设|素环|弧月|水滴环|流线|直坠|第)|耳线|坠石半径/
export function shapeCommand(a:Part,body:string):Partial<Part>|undefined{
 const t=body.replace(/\s/g,'').replace(/^(请|帮我)?(把|将)?/,'').replace(/改成|设为|换成|改为/,'')
 if(!shapeWords.test(t))return
 const ring=t.startsWith('戒身')
 if(a.locked||a.kind!=='brooch'||a.rails||a.photo||a.catalogModel||a.assetId||a.label!==(ring?'戒指':'耳坠'))
  throw Error('请先选中未锁定的可编辑'+(ring?'戒圈':'耳坠'))
 function number(s:string,min:number,max:number){
  const v=Number(s)
  if(!(v>=min&&v<=max))throw Error('请输入 '+min+' 至 '+max+' 之间的数值')
  return v
 }
 if(ring){
  const band={...a.band??defaultBand}
  const node=t.match(/^戒身第(\d+)点(壁厚|带宽|偏移)(-?\d+(?:\.\d+)?)(%|％|毫米|mm)$/)
  if(/^戒身(波浪|扭带|宽肩|均匀)$/.test(t))band.contour=shankStyle(t.slice(2))
  else if(node){
   const [,i,field,n,unit]=node,index=number(i,1,12)-1
   if((field==='偏移')!==/毫米|mm/.test(unit))throw Error('偏移用毫米，带宽和壁厚用百分比')
   const v=field==='偏移'?{shift:number(n,-4,4)}:field==='带宽'?{breadth:number(n,55,200)}:{wall:number(n,55,250)}
   band.contour=(band.contour??roundBand()).map((p,k)=>index===k?{...p,...v}:p)
  }else throw Error('试试「戒身扭带，戒身第3点偏移2毫米」')
  return {band,widthMm:null}
 }
 let earPath={...a.earPath??dropStyle('直坠')}
 const radius=t.match(/^(耳线|坠石)半径(\d+(?:\.\d+)?)$/)
 const node=t.match(/^耳坠第(\d+)点(横向|垂直|前后)(-?\d+(?:\.\d+)?)$/)
 if(/^耳坠(素环|流线|水滴环|弧月|直坠)$/.test(t))earPath=dropStyle(t.slice(2))
 else if(t==='耳线闭合'||t==='耳线打开')earPath.closed=t==='耳线闭合'
 else if(t==='耳线镜像'||t==='耳线同向')earPath.mirror=t==='耳线镜像'
 else if(node){
  const i=number(node[1],1,earPath.nodes.length)-1,axis=['横向','垂直','前后'].indexOf(node[2])
  const value=number(node[3],[-17,2,-12][axis],[17,64,12][axis])
  earPath.nodes=earPath.nodes.map((p,j)=>j===i?p.map((v,k)=>k===axis?value:v) as Node:p)
 }else if(radius){
  if(radius[1]==='耳线')earPath.wire=number(radius[2],.6,3)
  else earPath.stone=number(radius[2],0,14)
 }else throw Error('试试「耳坠流线，耳线半径1.5，坠石半径8」')
 return {earPath,widthMm:null}
}
export function shapeChanges(a:Part,b:Part){
 const changes:string[]=[]
 const nodes=b.band?.contour
 if(nodes&&JSON.stringify(nodes)!==JSON.stringify(a.band?.contour)){
  const diff=nodes.flatMap((v,i)=>JSON.stringify(v)===JSON.stringify(a.band?.contour?.[i])?[]:[i+1])
  changes.push('戒身 · '+diff.length+' 个节点变化 · 壁厚 '+nodes.map(v=>v.wall+'%').join(' / ')+' · 带宽 '+nodes.map(v=>v.breadth+'%').join(' / ')+' · 轴向偏移 mm '+nodes.map(v=>v.shift).join(' / '))
 }
 const d=b.earPath
 if(d&&JSON.stringify(d)!==JSON.stringify(a.earPath)){
  changes.push('耳坠 · '+(d.closed?'闭合':'开放')+' · '+(d.mirror?'镜像':'同向')+' · 耳线半径 '+d.wire+' · 坠石半径 '+d.stone+' · 相对坐标 '+d.nodes.map(v=>'('+v.join(',')+')').join(' '))
 }
 return changes
}
