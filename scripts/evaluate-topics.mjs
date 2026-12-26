import {readFileSync,writeFileSync} from 'node:fs'
import {rank,cleanText} from '../src/studio/topicRank.ts'
const rows=file=>readFileSync('scripts/'+file+'.tsv','utf8').trim().split(/\r?\n/).map(t=>t.split('\t'))
const used=new Set([...rows('topics').flatMap(r=>r[4].split('|')),...rows('eval-topics').map(r=>r[1])].map(cleanText))
const model=JSON.parse(readFileSync('src/studio/topics.json','utf8'))
const report=rows('holdout-topics').map(([expected,q])=>{
 if(used.has(cleanText(q)))throw Error('重复样本 '+q)
 used.add(cleanText(q))
 const r=rank(q,model)
 const actual=r.accept?model.cards[r.best][0]:'-'
 return {q,expected,actual,ok:expected===actual}
})
const summary={correct:report.filter(t=>t.ok).length,total:report.length,report}
writeFileSync('docs/小梭分类留出集.json',JSON.stringify(summary,null,2))
console.log(summary.correct,summary.total,report.filter(t=>!t.ok))
