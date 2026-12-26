// Copyright 2023 The Qwen team, Alibaba Group. All rights reserved.
// SPDX-License-Identifier: Apache-2.0
// TypeScript adaptation of HybridSearch.sort_by_scores at
// QwenLM/Qwen-Agent 31a4d36d123688581a9e9744427272b33ce940e0.
// Use integer document indices. Keep only matching items rather than
// returning an unmatched tail. Never open files or URLs from a question.
export function fuse(lists:{index:number,score:number}[][]){
 const scores=new Map<number,number>()
 for(const list of lists)list.forEach(({index,score},i)=>{
  scores.set(index,score===Infinity?Infinity:(scores.get(index)??0)+1/(i+1+60))
 })
 return [...scores].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([index])=>index)
}
