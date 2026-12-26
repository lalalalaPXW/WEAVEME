import {garmentBlocks} from './garmentBlocks'

// Only read the scalar v fields of the supported design.yaml subset.
// No YAML constructors, aliases, dynamic code or file references.
export function readShirt(source:string){
 const values=new Map<string,string>()
 let group='',field='',sub='',roots=0
 if(source.length>262144||!/^design:\s*$/m.test(source))throw Error('需要 ChatGarment design.yaml')
 for(const line of source.replaceAll('\r','').split('\n')){
  if(/^\S/.test(line)&&(line!=='design:'||++roots>1))throw Error('仅接受单份 design 数据')
  if(/^  \S/.test(line)){group=/^  ([\w-]+):$/.exec(line)?.[1]??'';field='';sub='';continue}
  if(/^    \S/.test(line)){sub='';field=/^    (\w+):$/.exec(line)?.[1]??'';continue}
  if(/^      \S/.test(line))sub=/^      (\w+):$/.exec(line)?.[1]??''
  const v=(sub?/^        v: ([\w.-]+)$/:/^      v: ([\w.-]+)$/).exec(line)?.[1]
  if(!v||!field||!group)continue
  const key=group+'.'+field+(sub?'.'+sub:'')
  if(values.has(key))throw Error('参数重复 '+key)
  values.set(key,v)
 }
 return garmentBlocks(values)
}

export function promptFile(type:'shirt'|'pants'|'dress',instruction:string){
 const text=instruction.trim()
 if(!text||text.length>800)throw Error('请填写 1 到 800 字的款式要求')
 const key=({shirt:'upperbody garment',pants:'lowerbody garment',dress:'wholebody garment'})[type]
 return JSON.stringify([{id:'001',[key]:{name:type,text}}],null,2)
}
