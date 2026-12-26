import {fuse} from '../../vendor/qwen/hybrid'
export type TopicModel={cards:string[][],weights:Record<string,number[]>,samples:number}
export function cleanText(q:string){
 return q.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
}
export function features(q:string){
 const s=cleanText(q).replace(/如何|怎么|为什么|哪些|怎样|请问|什么|需要/g,' ')
 const keys=new Set<string>()
 for(let i=0;i<s.length;i++)for(let n=1;n<=3&&i+n<=s.length;n++)if(!s.slice(i,i+n).includes(' '))keys.add(s.slice(i,i+n))
 return [...keys]
}
export function rank(q:string,m:TopicModel){
 const scores=m.cards.map(()=>0)
 let evidence=0
 const keys=features(q).filter(k=>Object.hasOwn(m.weights,k))
 const norm=Math.sqrt(keys.reduce((a,k)=>a+k.length,0))||1
 for(const k of keys){
  if(k.length>=2)evidence++
  const row=m.weights[k]
  for(let i=0;i<row.length;i++)scores[i]+=row[i]*Math.sqrt(k.length)/norm
 }
 const order=scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a])
 const best=order[0]
 return {scores,best,keys,norm,accept:evidence>0&&scores[best]>1&&scores[best]-scores[order[1]]>.55}
}
export function mergeNotes(old:string[],incoming:string[]){
 const seen=new Set(old.map(cleanText)),fresh:string[]=[]
 for(const line of incoming){
  const s=line.trim().replace(/\s+/g,' '),id=cleanText(s)
  if(!id||seen.has(id))continue
  if(s.length>1600)throw Error('单篇超过 1600 字，请用空行分篇。')
  seen.add(id);fresh.push(s)
 }
 const notes=[...fresh,...old]
 if(notes.length>500||notes.join('').length>250000)throw Error('笔记超出 500 篇或 25 万字，请整理后再试。')
 return notes
}
export function findNotes(q:string,notes:string[]){
 const term=cleanText(q)
 if(!term||!notes.length)return []
 const keys=features(q).filter(k=>k.length===2).slice(0,96)
 const docs=notes.map((n,index)=>{
  const s=cleanText(n)
  const counts=keys.map(k=>s.split(k).length-1)
  const count=counts.filter(Boolean).length
  const exact=s.length>0&&(s.includes(term)||term.includes(s))
  return {index,counts,count,exact,len:s.length}
 })
 const idf=keys.map((_,i)=>Math.log(1+(docs.length-docs.filter(d=>d.counts[i]).length+.5)/(docs.filter(d=>d.counts[i]).length+.5)))
 const avg=Math.max(1,docs.reduce((n,d)=>n+d.len,0)/docs.length)
 const eligible=docs.filter(d=>d.exact||d.count>=2)
 const rank=(score:(doc:typeof docs[number])=>number)=>eligible.map(d=>({index:d.index,score:score(d)})).sort((a,b)=>b.score-a.score)
 return fuse([rank(d=>d.exact?Infinity:d.count),
  rank(d=>d.counts.reduce((n,f,i)=>n+idf[i]*f*2.2/(f+1.2*(.25+.75*d.len/avg)),0))]).slice(0,3).map(i=>notes[i])
}

export function unsupported(q:string){
 const s=cleanText(q)
 if(/真伪|真的吗|是不是真的|真假|鉴定真|假货|真品|正品/.test(s))return '仅凭当前资料不能鉴定真伪。请核对实物检测报告、编号与出具机构。'
 if(/市场价|行情|实时报价|今日.{0,8}价|现在.{0,8}一克|最新价格|金价/.test(s))return '当前没有实时市场数据。请向供应商核对计价单位、报价日期和有效期。'
 return ''
}
