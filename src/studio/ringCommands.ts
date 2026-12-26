import type {Part} from '../modules/garments'
import {cutStarts} from '../contracts/gemCut'
import {solitaire,layoutRing,stoneId} from '../contracts/ringSeats'
import {gemLabels} from './gemLibrary'
import {defaultBand} from './RingBand'

const palette=Object.values(gemLabels)
export function stoneName(color:string){
 return palette.find(([,value])=>value===color)?.[0]??color
}
export const ringWords=/通孔|孔径比例|戒圈内径|戒圈带宽|主石|配石|镶位|预留弧长|[四六八468]爪/
export function ringCommand(a:Part,text:string):Partial<Part>|undefined{
 if(!ringWords.test(text))return
 const clause=text.replace(/\s/g,'').replace(/改成|改为|设为|换成|使用|选用|用/,'')
 const rows=clause.match(/^配石(?:排数)?([123])排$/)
 const qty=clause.match(/^(主石基准宽|主石直径|戒圈内径|戒圈带宽|每侧配石|首颗配石直径|配石直径|预留弧长|配石渐小)(\d+(?:\.\d{1,2})?)(毫米|mm|颗|%|％)$/i)
 const shape=clause.match(/^(?:主石(?:切型)?)?(水滴|菱形|圆形|椭圆|枕形|公主方|马眼|八角)形?$/)
 const claws=clause.match(/^(?:主石(?:爪数)?)?([四六八468])爪(?:镶)?$/)
 const tint=clause.match(/^(主石|配石)(?:色样)?([\u4e00-\u9fff]+|#[\da-fA-F]{6})$/)
 const move=clause.match(/^镶位([1-3][LR](?:[1-9]|10))(留空|恢复|重置|大小(\d+)%|(?:沿圈|跨排)(-?\d+(?:\.\d+)?)毫米|#[\da-f]{6})$/i)
 const bore=clause.match(/^(?:戒臂通孔|孔径比例)(\d+)[%％]$|^(关闭通孔|主石不开通孔|主石开通孔)$/)
 if(!bore&&!move&&!rows&&!qty&&!shape&&!claws&&!tint)throw Error('请核对戒圈指令，例如「主石水滴，六爪，配石白钻，配石渐小25%」')
 if(a.kind!=='brooch'||a.label!=='戒指'||a.locked||a.rails||a.photo||a.catalogModel||a.assetId)throw Error('请选择可编辑戒圈')
 const band={...a.band??defaultBand},ringSet={...a.ringSet??solitaire}
 const jewel:NonNullable<Part['jewel']>={...a.jewel??{shape:'圆形',accent:'#008664',weight:1}}
 const patch:Partial<Part>={band,widthMm:null}
 if(bore){
  const percent=bore[1]?+bore[1]:ringSet.drill?.percent??36
  if(percent<12||percent>70)throw Error('孔径比例为 12% 到 70%')
  ringSet.drill=bore[2]==='关闭通孔'?undefined:{percent,main:bore[2]?bore[2]==='主石开通孔':ringSet.drill?.main??true}
 }else if(move){
  const key=move[1].toUpperCase(),value=move[2]
  if(!layoutRing({band,ringSet}).slots.some(s=>stoneId(s)===key))throw Error('没有这个镶位，请先看戒臂编号图')
  const edits={...ringSet.stoneEdits}
  const e={...edits[key]}
  if(value.startsWith('#'))ringSet.stoneColors={...ringSet.stoneColors,[key]:value}
  else{
   if(value==='重置')delete edits[key]
   else{
    if(move[3])e.scale=+move[3]
    else if(move[4])e[value.startsWith('沿圈')?'along':'across']=+move[4]
    else e.omit=value==='留空'
    edits[key]=e
   }
   ringSet.stoneEdits=edits
  }
 }else if(rows)ringSet.rows=+rows[1] as 1|2|3
 else if(qty){
  const [,field,num,unit]=qty,n=Number(num)
  const pairs=field==='每侧配石',fade=field==='配石渐小'
  if(pairs?unit!=='颗'||!Number.isInteger(n):fade?!/[%％]/.test(unit):!/^(毫米|mm)$/i.test(unit))
   throw Error('数量用整数颗，渐小用百分比，其他尺寸用毫米')
  const range=(min:number,max:number)=>{
   if(n<min||n>max)throw Error(field+'范围为 '+min+'–'+max+unit)
   return n
  }
  if(field==='戒圈带宽'||field==='戒圈内径'){
   if(field==='戒圈带宽')band.width=range(1,20)
   else band.diameter=range(11.46,25.46)
   return patch
  }
  if(pairs)ringSet.pairs=range(0,10)
  else if(fade)ringSet.fade=range(0,50)/100
  else if(field==='预留弧长')ringSet.gap=range(0,2)
  else if(field.includes('配石直径'))ringSet.side=range(.65,3.5)
  else ringSet.diameter=range(1,9)
 }else if(shape){
  if(['圆形','菱形','水滴'].includes(shape[1])){
   ringSet.custom=undefined
   jewel.shape=shape[1] as typeof jewel.shape
  }else ringSet.custom=cutStarts[shape[1]]
 }
 else if(claws)patch.prongs=/[四4]/.test(claws[1])?4:/[六6]/.test(claws[1])?6:8
 else if(tint){
  const hex=tint[2].startsWith('#')?tint[2]:palette.find(([name])=>name===tint[2])?.[1]
  if(!hex)throw Error('请使用宝石库中的色样名称或六位色号')
  if(tint[1]==='主石')jewel.accent=hex
  else ringSet.accent=hex
 }
 return {...patch,jewel,ringSet}
}
