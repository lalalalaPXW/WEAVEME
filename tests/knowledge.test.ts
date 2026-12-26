import {expect,it} from 'vitest'
import {mergeNotes,rank,findNotes,unsupported} from '../src/studio/topicRank'
import model from '../src/studio/topics.json'
import {writePdf} from '../src/studio/SpecPdf'
it('routes paraphrases to the documentation and abstains on unrelated requests',()=>{
 for(const [q,name] of [['主石和镶爪如何配合','镶座核对'],['胸针太重布料下坠','胸针承托'],['印出来的布偏色','试色与确认']]){
  const r=rank(q,model)
  expect(r.accept).toBe(true)
  expect(model.cards[r.best][0]).toBe(name)
 }
 expect(rank('如何调钢琴',model).accept).toBe(false)
 expect(rank('???',model).accept).toBe(false)
})
it('deduplicates notes without polluting training or losing their source',()=>{
 const n=mergeNotes(['原笔记'],['原 笔记','资料Ａ 格纹样衣 浅色里布','资料A 格纹样衣 浅色里布',''])
 expect(n).toHaveLength(2)
 expect(findNotes('格纹样衣的里布',n)).toEqual([n[0]])
 expect(JSON.stringify(model)).not.toContain('格纹样衣')
 expect(()=>mergeNotes(n,['长'.repeat(1601)])).toThrow()
})
it('writes byte-accurate cross-references for multiple PDF pages',async()=>{
 const pdf=writePdf([new Uint8Array([0,255,1]),new Uint8Array([1,2])])
 const raw=new TextDecoder('latin1').decode(await pdf.arrayBuffer())
 expect(raw).toContain('/Count 2')
 const index=Number(raw.split('startxref\n')[1].split('\n')[0])
 expect(raw.slice(index,index+4)).toBe('xref')
 raw.slice(index).split('\n').slice(3,11).forEach((line,i)=>{
  expect(raw.slice(Number(line.slice(0,10)))).toMatch(new RegExp('^'+(i+1)+' 0 obj'))
 })
})

it('separates appraisal and live market questions from workshop guidance',()=>{
 expect(unsupported('这颗宝石是真品吗')).toContain('不能鉴定')
 expect(unsupported('今天的金价')).toContain('没有实时')
 expect(unsupported('镶爪的位置')).toBe('')
})
