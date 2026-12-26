import {readFileSync,writeFileSync} from 'node:fs'
import {rank,features,cleanText} from '../src/studio/topicRank.ts'
const read=f=>readFileSync('scripts/'+f+'.tsv','utf8').trim().split(/\r?\n/).map(line=>line.split('\t'))
const rows=read('topics')
const cards=rows.map(row=>row.slice(0,4))
const seen=new Set(),weights=Object.create(null),samples=[]
rows.forEach((r,i)=>{
 if(r.length!==5)throw Error(r[0])
 for(const q of r[4].split('|')){
  const id=cleanText(q)
  if(!id||seen.has(id))throw Error('空白或重复样本 '+q)
  seen.add(id);samples.push([q,i])
  for(const k of features(q))weights[k]??=cards.map(()=>0)
 }
})
const m={cards,weights,samples:samples.length}
for(let epoch=0;epoch<65;epoch++)for(let n=0;n<samples.length;n++){
 const [q,label]=samples[(n*17+epoch)%samples.length]
 const {keys,norm,scores}=rank(q,m)
 const probs=scores.map(Math.exp),sum=probs.reduce((a,b)=>a+b)
 for(const k of keys)weights[k].forEach((v,i)=>{
  weights[k][i]=v*.9999+.4*Math.sqrt(k.length)/norm*(Number(i===label)-probs[i]/sum)
 })
}
for(const k in weights)weights[k]=weights[k].map(x=>+x.toFixed(5))
const report=read('eval-topics').map(([expected,q])=>{
 if(seen.has(cleanText(q)))throw Error('训练与验证重叠')
 const {accept,best}=rank(q,m)
 const actual=accept?cards[best][0]:'-'
 return {q,expected,actual,ok:expected===actual}
})
writeFileSync('src/studio/topics.json',JSON.stringify(m))
writeFileSync('docs/小梭分类评测.json',JSON.stringify({samples:m.samples,correct:report.filter(t=>t.ok).length,total:report.length,report},null,2))
console.log(m.samples,report.filter(t=>!t.ok))
