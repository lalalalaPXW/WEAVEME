import type {Project} from '../contracts'

// Reconstruct from local confirmation receipts, never from a generated answer.
// A receipt is not proof that a later undo, import or manual edit kept it.
export function recall(history:string[],q:string){
 if(!/^(?:回顾|复查|查看)(?:本线程|之前的|最近的)?(?:设计历史|改稿记录|已应用指令|历史改稿)/.test(q))return ''
 const term=q.replace(/^.*?(?:设计历史|改稿记录|已应用指令|历史改稿)/,'').replace(/^[ ，、：:]+|[？?。]+$/g,'').trim()
 const matches=history.flatMap((s,i)=>i%2&&s.startsWith('已应用 · ')&&(!term||(history[i-1]+s).includes(term))?
  ['第 '+(i+1)/2+' 轮 · '+history[i-1].slice(0,160)+'\n'+s.slice(6,210)]:[])
 return ['本机改稿记录 · 本线程保留的 '+Math.floor(history.length/2)+' 轮中匹配 '+matches.length+' 次',
  ...matches.slice(-6),'只列最近六次确认提交。可能已撤销或另行修改，当前状态以工程为准。'].join('\n')
}
export function preferenceWarnings(before:Project,after:Project,memory:string){
 const rules=new Set<string>()
 for(const a of after.parts){
  if(a.kind!=='brooch')continue
  const old=before.parts.find(b=>b.id===a.id)
  if(/素圈|素金|(?:不[要做用加镶]|避免|无)[任何镶嵌]*[钻主宝配]石?/.test(memory)&&a.ringSet&&JSON.stringify(old?.ringSet)!==JSON.stringify(a.ringSet))
   rules.add('线程偏好提到素款或避免镶石，本次涉及主石或配石。')
  if(/(?:不要|避免|不用|不超过)多排|只要单排|只做单排/.test(memory)&&(a.ringSet?.rows??1)>1&&a.ringSet?.rows!==old?.ringSet?.rows)
   rules.add('线程偏好提到单排，本次会采用多排。')
 }
 if(/(?:不要|不做|避免)放码/.test(memory)&&after.template.grading&&JSON.stringify(after.template.grading)!==JSON.stringify(before.template.grading))
  rules.add('线程偏好提到避免放码，本次会改变分码规则。')
 return [...rules]
}
