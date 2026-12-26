// Restricted arithmetic for individual Tape measurements. Never interpret
// JavaScript, external files, strings, functions or XML markup.
export function measureMath(entries:[string,string][]){
 const fields=new Map<string,string>(),values=new Map<string,number>(),active=new Set<string>()
 for(const [key,expr] of entries){
  if(!/^@?[\w]{1,80}$/.test(key)||!expr)continue
  if(fields.has(key))throw Error('量体字段重复，请检查原文件')
  fields.set(key,expr)
 }
 function evaluate(key:string):number{
  const cached=values.get(key)
  if(cached!==undefined)return cached
  const expr=fields.get(key)
  if(!expr||expr.length>240||active.has(key)||active.size>=16)throw Error('表达式缺少引用或嵌套过深')
  const tokens=expr.match(/(?:\d+(?:\.\d+)?|@?[a-zA-Z_]\w*|[()+*/-])/g)
  if(!tokens||tokens.length>80||tokens.join('')!==expr.replace(/\s/g,''))throw Error('只支持四则运算和括号')
  active.add(key)
  let cursor=0
  function factor():number{
   const token=tokens![cursor++]
   if(!token)throw Error('表达式缺少数字')
   if(token==='-')return -factor()
   if(token==='+')return factor()
   if(token==='('){
    const val=sum()
    if(tokens![cursor++]!==')')throw Error('表达式未闭合')
    return val
   }
   if(/^\d/.test(token))return Number(token)
   return evaluate(token)
  }
  function product(){
   let n=factor()
   while(tokens![cursor]==='*'||tokens![cursor]==='/')n=tokens![cursor++]==='*'?n*factor():n/factor()
   return n
  }
  function sum(){
   let n=product()
   while(tokens![cursor]==='+'||tokens![cursor]==='-')n+=tokens![cursor++]==='+'?product():-product()
   return n
  }
  try{
   const n=sum()
   if(cursor!==tokens.length||!Number.isFinite(n)||Math.abs(n)>1e6)throw Error('表达式异常')
   values.set(key,n)
   return n
  }finally{active.delete(key)}
 }
 return evaluate
}
