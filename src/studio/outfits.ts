import {hexToOklch,mapToSrgb} from '../modules/color'
import {cuts} from '../modules/garments'
import type {Batch,Project} from '../contracts'

export function outfitAdvice(p:Project,question:string){
 const active=p.parts.filter(t=>t.visible&&t.regionId.startsWith('front'))
 const accent=active.find(t=>t.kind==='brooch'),print=active.find(t=>t.kind==='print')
 const formal=/工作|通勤|会议|正式/.test(question)
 const left=print&&print.anchorXY[0]>.5
 return [
  '当前稿 · '+cuts[+p.template.id.slice(3)]+'，衣身 '+p.parts[0].color+'，领口 '+p.parts[3].color+'。',
  formal?'通勤场景可让衣身和袖子保持同一色相，在领口留一处明度变化。':'可以让领口色呼应配饰，先把视觉重心放在一个区域。',
  print?'印花位于画面'+(Math.abs(print.anchorXY[0]-.5)<.06?'中部':left?'右侧':'左侧')+'，配饰可试穿戴者'+(left?'右胸':'左胸')+'，避免压住图案。':'正面暂无印花，可以比较领口附近有无点缀的效果。',
  accent?'当前有'+accent.label+'，先检查它和领口之间的留白。':'试一枚小胸针，再对比有无首饰的整体比例。',
  p.textile?'当前织纹覆盖底色，建议先调整领口。':'',
  '已依据 · 当前工程 R'+p.revision+' / 工作室笔记「焦点与比例」「同色系层次」'
 ].filter(Boolean).join('\n')
}
export function variants(p:Project):Batch['operations'][]{
 const base=hexToOklch(p.parts[0].color)
 const color=(l:number,c:number,offset:number)=>mapToSrgb({l,c,h:(base.c<.025?245:base.h)+offset}).hex
 const list=p.parts.filter(t=>!t.locked&&t.visible&&!t.assetId&&t.kind==='fabric'&&(!p.textile||t.id==='zone3'))
 if(!list.length)throw Error('没有可改色的可见衣片，请检查锁定或织纹覆盖。')
 return [0,1].map(k=>list.map(t=>({
  type:'edit' as const,target:t.id,patch:{color:k?
   (t.id==='zone3'?color(.44,.13,155):color(t.id==='zone0'?.9:.82,.045,0)):
   color(t.id==='zone3'?.67:.37,.063,0)}
 })))
}
