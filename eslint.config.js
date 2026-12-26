import ts from 'typescript-eslint'
import path from 'node:path'

const boundary = {
  meta:{type:'problem',schema:[]},
  create(ctx){
    function check(node){
      const spec=node.source?.value
      if(typeof spec!=='string'||!spec.startsWith('.'))return
      const relative=file=>path.relative('src',file).split(path.sep)
      const [layer,owner]=relative(ctx.filename)
      const [dest,target,...internal]=relative(path.resolve(path.dirname(ctx.filename),spec))
      const allowed=layer==='contracts' ? dest==='contracts' :
        layer==='modules' ? dest==='contracts'||(dest==='modules'&&owner===target) :
        dest!=='modules'||internal.length===0
      if(!allowed)ctx.report({node,message:'模块边界违规，请在应用层通过公开入口组装'})
    }
    return {ImportDeclaration:check,ExportNamedDeclaration:check,ExportAllDeclaration:check,ImportExpression:check}
  }
}
export default [...ts.configs.recommended,{
 files:['**/*.ts','**/*.tsx'],plugins:{local:{rules:{boundary}}},
 rules:{'local/boundary':'error'}
}]
