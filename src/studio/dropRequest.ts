import {defaultSpan} from './chainContact'

export function dropCount(value:string){
 if(/^\d+$/.test(value))return Number(value)
 if(value==='两')return 2
 return '〇一二三四五六七八九十'.indexOf(value)
}
// Only accept a complete request. Never drop trailing edits, a negation
// or a specified side/count in order to find a matching group.
export function spacingRequest(text:string){
 const q=text.replace(/\s/g,'').replace(/％/g,'%').replace(/[。！!]$/,'')
 const m=q.match(/^(?:请)?(?:帮我)?(?:把|将|让)?(?:([左右])(?:边|侧|耳)?)?(?:的)?(?:这)?(?:(\d+|[一二两三四五六七八九十])(?:个|条|根|枚|颗))?(?:吊坠|挂坠|垂链|坠子)(?:从(\d+)%[到至](\d+)%)?(?:均匀|等距)(?:地)?(?:排开|排列|分布)(?:[，,]?(?:范围)?(?:从|在)?(\d+)%[到至](\d+)%)?$/)
 if(!m||m[3]&&m[5])return
 return {side:m[1]&&m[1]+'侧',count:m[2]?dropCount(m[2]):undefined,
  from:Number(m[3]??m[5]??defaultSpan.from),to:Number(m[4]??m[6]??defaultSpan.to)}
}
