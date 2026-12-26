import type {GarmentPlan} from './garmentAgent'

export const omitFringe=/(?:不想要|不要|取消|去掉|移除|去除|别加|别用|不做|不加|不用|无)(?!腰带|[^，。；,;]{0,3}领)[^，。；,;衣]{0,8}(?:流苏|穗子|穗边|垂饰)/
type Side=NonNullable<GarmentPlan['cuffSide']>

function sides(line:string,site:string):Side|undefined{
 const result=new Set<string>()
 for(const m of line.matchAll(new RegExp('(左右|两|双|左|右)(?:侧|边)?'+site,'g'))){
  if(m[1]!=='左'&&m[1]!=='右')return '双'
  result.add(m[1])
 }
 return result.size>1?'双':result.has('左')?'左':result.has('右')?'右':undefined
}

export function selectFringe(plan:GarmentPlan,q:string){
 const clauses=q.replace(/\s/g,'').split(/[，。；,;]/).filter(v=>/流苏|穗子|穗边/.test(v))
 if(!clauses.length){
  if(/百褶|褶裥/.test(q))plan.trim='褶裥'
  return
 }
 let replaced=false
 for(const line of clauses){
  const shoulder=sides(line,'肩'),cuff=sides(line,'袖')
  const sites=[shoulder||/(?<!单)肩(?:头|部|线|上|膀)?(?:.{0,6}流苏|和|、|与)/.test(line)?'肩':'',
   cuff||/袖口|袖边/.test(line)?'袖':'',/裙摆|下摆|衣摆|裙边/.test(line)?'摆':'',/腰侧|腰间|腰带上/.test(line)?'腰':''].filter(Boolean)
  if(omitFringe.test(line)){
   // A negative clause affects only its named stations, never the whole
   // garment when another clause explicitly requested a different site.
   for(const site of sites){
    const key=site==='肩'?'shoulderSide':'cuffSide'
    const side=site==='肩'?shoulder:site==='袖'?cuff:undefined
    const current=plan[key]??(site==='肩'?(plan.direction==='偏右'?'右':'左'):'双')
    if(side&&side!=='双'&&current!==side){
     if(current==='双')plan[key]=side==='左'?'右':'左'
    }else plan.sites=plan.sites.filter(s=>s!==site)
   }
   if(!sites.length||!plan.sites.length){
    plan.trim=/百褶|褶裥/.test(q)?'褶裥':'无'
    replaced=false
   }
   continue
  }
  plan.trim='流苏'
  if(!sites.length)continue
  if(!replaced){
   plan.sites=[]
   delete plan.cuffSide
   delete plan.shoulderSide
   replaced=true
  }
  for(const site of sites){
   const prior=plan.sites.includes(site)
   if(!prior)plan.sites.push(site)
   if(site!=='肩'&&site!=='袖')continue
   const key=site==='肩'?'shoulderSide':'cuffSide'
   const side=site==='肩'?shoulder:cuff
   if(side)plan[key]=prior&&side!==plan[key]?'双':side
  }
 }
}
