import type {Kind} from './TryImage'

export const colors=['原色','雾灰','象牙白','墨绿','酒红','藏蓝','冰蓝','炭黑','香槟金','鼠尾草绿','紫罗兰','樱粉'] as const
export const materials=['粗花呢','缎面','牛仔布','天鹅绒','针织','提花织锦','薄纱叠层','立体绗缝'] as const
export const trims=['素面','错落流苏','不对称褶裥','立体花瓣','金线刺绣','撞色拼接','珍珠钉珠','几何镶边'] as const
export type Recipe={color:typeof colors[number],material:typeof materials[number],trim:typeof trims[number],strength:48|64|80,seed:number}
export const initialRecipe:Recipe={color:'雾灰',material:'粗花呢',trim:'错落流苏',strength:80,seed:37}
const aliases:Record<string,string[]>={
 原色:['保留颜色','不改颜色'],雾灰:['灰色','灰绿'],象牙白:['米白','奶白'],酒红:['枣红'],炭黑:['黑色'],藏蓝:['深蓝'],
 缎面:['丝绸','绸缎'],牛仔布:['丹宁','牛仔'],天鹅绒:['丝绒'],粗花呢:['花呢'],针织:['毛线','毛衣'],
 提花织锦:['提花','织锦'],薄纱叠层:['薄纱','叠纱'],立体绗缝:['绗缝'],
 素面:['无装饰','纯色'],错落流苏:['流苏','穗子'],不对称褶裥:['褶皱','褶裥'],立体花瓣:['花瓣','立体花'],
 金线刺绣:['刺绣','绣花'],撞色拼接:['撞色','拼接'],珍珠钉珠:['珍珠','钉珠'],几何镶边:['镶边','包边']
}
// Parse only garment attributes. No free-form text is sent to a model.
export function describeRecipe(line:string,current:Recipe):Recipe|undefined{
 let found=false
 const input=line.replace(/\s+/g,'')
 function match<T extends string>(opts:readonly T[],fallback:T,clear?:T){
  const terms=opts.flatMap(key=>[key,...aliases[key]??[]].map(word=>({key,word})))
   .sort((a,b)=>b.word.length-a.word.length)
  let value:T|undefined=fallback
  for(let i=0;i<input.length;){
   const term=terms.find(t=>input.startsWith(t.word,i))
   if(!term){i++;continue}
   // Consume the entire term, so 去掉错落流苏 cannot match 流苏 again.
   if(/(不要|不想要|去除|别用|不用|去掉|不加|取消|不做|无)(?:的)?$/.test(input.slice(0,i))){
    if(value===term.key){value=clear===term.key?undefined:clear;found=true}
   }else{value=term.key;found=true}
   i+=term.word.length
  }
  return value
 }
 const color=match(colors,current.color),material=match(materials,current.material),trim=match(trims,current.trim,'素面')
 // Do not silently retain a rejected material or colour without a replacement.
 return found&&color&&material&&trim?{...current,color,material,trim}:undefined
}
export function redesignPayload(kind:Kind|'coat',cloth:string,recipe:Recipe){
 const {color,material,trim,strength,seed}=recipe
 return JSON.stringify({user_consent_upload:true,kind,cloth,color,material,trim,strength,seed})
}
