type Link={closed?:boolean,bendLimit?:number,parent:number,endParent?:number,endAt?:number,swingLimit?:number,joinRadius?:number,mode:string}
// The links form a DAG. A moving subtree must have exactly one connection
// to the stationary structure. Includes cross-bars attached to a later row.
export function hingeBlock(rows:Link[],index:number){
 const root=rows[index],base=rows[root.parent]
 if(!base)return '摆动支点需要先挂接上级路径'
 if(root.endAt!==undefined)return '双端连接不能作为摆动支点'
 if((root.mode==='链条'||base.mode==='链条')&&!root.joinRadius)return '先补齐链节连接杆'
 const moving=new Set([index])
 for(let i=index+1;i<rows.length;i++){
  const r=rows[i],start=moving.has(r.parent),end=moving.has(r.endParent??r.parent)
  if(r.endAt!==undefined&&start!==end)return '路径 '+(i+1)+' 跨接到外部，整组无法绕单点摆动'
  if(start)moving.add(i)
 }
 return ''
}

export function flexBlock(rows:Link[],index:number){
 const row=rows[index]
 if(row.mode!=='链条'||row.closed||row.parent<0||row.endAt!==undefined)return '逐节摆动只适用于单端挂接的开放垂链'
 if(rows.some(r=>r.parent===index||r.endParent===index))return '垂链有下级或跨接，请先解除逐节摆动或改用末端垂链'
 if(!row.swingLimit||!row.joinRadius)return '逐节摆动需要支点和连接杆'
 if(row.bendLimit!==undefined&&(!Number.isFinite(row.bendLimit)||row.bendLimit<2||row.bendLimit>35))return '节间弯角请用 2 至 35 度'
 return ''
}
