import {fringeStyles,drapeSchema,drapeWeaves,type Drape,type Project} from '../contracts'
import {alongEdge,cutSource,type Trim} from './edgeTrim'
import {petalPanels,petalExample,reattach,parseProfile} from './petalPanels'
import {followEdges,independent,releaseChildren} from '../modules/design-engine'
import {named} from './garmentAgent'

export const layerExample='把袖口流苏改成香槟金，加长 25%'
export const edgeExample='沿正面第 1 层从第 1 点到第 3 点加象牙白绒边'
export const cutExample='沿背面第 1 片从第 2 点到第 5 点加香槟金绞穗'
const sheet=/第\s*(\d+)\s*片/
const part=/第\s*(\d+)\s*层/
const kind=/流苏|混纱穗|散穗|卷穗|绞穗|穗子|绒边|绒领|褶带|叠片/
const sites=/披肩|披巾|袖口|袖边|领口|领边|肩部|腰间|下摆|裙摆/
export function layerRequest(q:string){
 if(/怎么|为什么|如何|吗|建议|[?？]|能否|是否|教程|不要|别改|不改|不要改/.test(q))return false
 return (sheet.test(q)&&/沿|点/.test(q)||part.test(q)||kind.test(q)&&(/所有|全部|每条|原有|现有|当前/.test(q)||sites.test(q)))&&
  /加|换|改|变|设为|调|拉长|缩|增|减|放大|旋转|转到|隐藏|显示|去掉|移除|延长|沿|平移|[上下左右]移|解除.*跟随/.test(q)&&
  !/设计.{0,8}(大衣|外套|披风|服装|裙|礼服)|做一件|生成一件|来一件|画一件|设计纸样/.test(q)
}
const region=(l:Drape,site?:string)=>{
 const c=l.nodes.reduce((a,[x,y])=>[a[0]+x/l.nodes.length,a[1]+y/l.nodes.length],[0,0])
 if(!site)return true
 if(site==='披肩'||site==='披巾')return !!l.shawlEdge
 if(l.shawlEdge)return false
 if(site.startsWith('袖'))return Math.abs(c[0]-.5)>.22&&c[1]>.25
 if(site.startsWith('领'))return c[1]<.31&&Math.abs(c[0]-.5)<.17
 if(site.startsWith('肩'))return c[1]<.26&&Math.abs(c[0]-.5)>=.14
 if(site==='腰间')return c[1]>.29&&c[1]<.48&&Math.abs(c[0]-.5)<.22
 return c[1]>.55
}
const sizeOf=(q:string,old:number)=>{
 const absolute=q.match(/(?:穗长|长度|带宽|宽度)(?:改为|改成|调到|设为|为)?\s*([\d.]+)\s*[%％]/)
 if(absolute)return Number(absolute[1])/100
 const delta=q.match(/(加长|拉长|延长|缩短|加宽|收窄|缩窄|放大|缩小|长度增加|长度减少)\s*(\d+(?:\.\d+)?)?\s*([%％])?/)
 if(!delta)return old
 if(delta[2]&&!delta[3])throw Error('请用百分比调整长度或宽度')
 const sign=/缩|窄|减/.test(delta[1])?-1:1
 return old*(1+sign*Number(delta[2]??20)/100)
}

export function shapeLayers(p:Project,q:string,previous:string[]=[]){
 const style=fringeStyles.find(s=>q.includes(s))
 if(style)q=q.replaceAll(style,'流苏')
 const layers=p.drapes??[]
 const face=q.includes('背面')?'back':q.includes('正面')?'front':undefined
 const number=q.match(part)?.[1]
 const paper=q.match(sheet)?.[1]
 if(number&&paper)throw Error('请分别指定叠层或原裁片')
 if(paper&&!/沿/.test(q))throw Error('请指定沿原裁片的起止点，例如「'+cutExample+'」')
 const indexed=layers.filter(l=>l.side===(face??'front'))
 const selected=number?indexed[+number-1]:undefined
 if(number&&!selected)throw Error('找不到这个叠搭层，请检查正背面和层号')
 if(selected&&/解除(整组)?跟随/.test(q)){
  const next=q.includes('整组')?releaseChildren(layers,selected.id):layers.map(l=>l===selected?independent(l):l)
  const ids=next.filter((l,i)=>!l.follow&&layers[i].follow).map(l=>l.id)
  if(!ids.length)throw Error('所选层没有对应的跟随关系')
  return {layers:next,ids,side:selected.side,summary:'已解除 '+ids.length+' 片的跟随，保留当前外形。'}
 }
 if(selected&&/平移|[上下左右]移/.test(q)){
  if(selected.follow)throw Error('请先解除跟随，或移动它跟随的原边')
  const moves=[...q.matchAll(/向?([上下左右])(?:平移|移动|移)\s*(\d+(?:\.\d+)?)\s*[%％]/g)]
  if(!moves.length||moves.length!==(q.match(/平移|[上下左右]移/g)??[]).length)throw Error('请按画板比例指定方向和距离，例如向右平移 2%')
  let x=0,y=0
  for(const [,d,n] of moves){
   if(d==='左'||d==='右')x+=(d==='左'?-1:1)*Number(n)/100
   else y+=(d==='上'?-1:1)*Number(n)/100
  }
  if(!x&&!y)throw Error('平移距离为零')
  const moved=drapeSchema.safeParse({...selected,nodes:selected.nodes.map(([a,b,w])=>[a+x,b+y,w])})
  if(!moved.success)throw Error('移动后超出画板，请缩小距离')
  const next=followEdges(layers.map(l=>l===selected?moved.data:l),p.template)
  const ids=next.filter((l,i)=>layers[i]!==l).map(l=>l.id)
  return {layers:next,ids,side:selected.side,summary:'平移第 '+number+' 层，随动饰片 '+(ids.length-1)+' 片。'}
 }
 const color=named(q)
 const edge=q.match(/从?\s*第?\s*(\d+)\s*(?:号点|点|个点|号节点|节点)\s*(?:到|至|→|-)\s*第?\s*(\d+)\s*(?:号点|点|个点|号节点|节点)/)
 const material=drapeWeaves.find(f=>q.includes(f))
 const trim=q.match(/流苏|绒边|褶带/)?.[0] as Trim|undefined
 if(paper||edge||/沿.*(?:加|铺|放)/.test(q)){
  const guide=paper?cutSource(p.template,face??'front',+paper-1,p.parts.find(t=>t.id==='zone0')!.color):selected
  if(q.includes('接回')){
   const count=q.match(/接回(?:已有)?\s*(\d+)\s*片/)
   if(!guide||!edge||!count)throw Error('请指定原边和片数，例如沿正面第3层从第2点到第4点接回5片')
   const result=reattach(layers,guide,+edge[1]-1,+edge[2]-1,/逆向|反向/.test(q),Number(count[1]))
   return {...result,side:guide.side,summary:'已接回 '+result.ids.length+' 片，保留每片原有轮廓和配色。'}
  }
  if(/花瓣叠片|尖羽叠片|自绘叠片/.test(q)){
   if(!guide||!edge)throw Error('请指定叠片或裁片的起止点，例如「'+petalExample+'」')
   if(selected&&!selected.visible)throw Error('请先显示这片')
   const count=Number(q.match(/(?:加|铺|放|做|制作)\s*([+-]?\d+(?:\.\d+)?)\s*片/)?.[1]??4)
   if(layers.length+count>20)throw Error('当前还能加 '+(20-layers.length)+' 层，请减少片数')
   const percent=(key:string,fallback:number)=>{
    const value=q.split(key)[1]
    if(value===undefined)return fallback
    const number=value.match(/^\s*(\d+(?:\.\d+)?)\s*[%％]/)
    if(!number)throw Error(key+'请用百分比')
    return +number[1]/100
   }
   const length=percent('垂长',.1),stagger=percent('错落',.3)
   const style=q.includes('自绘叠片')?'自绘':q.includes('尖羽')?'尖羽':'花瓣'
   const added=petalPanels(guide,+edge[1]-1,+edge[2]-1,/逆向|反向/.test(q),
    {count,style,profile:style==='自绘'?parseProfile(q):undefined,length,stagger,inward:q.includes('向内'),color:color[0]?.color,fabric:material})
   return {layers:[...layers,...added],ids:added.map(t=>t.id),side:guide.side,summary:'沿所选边生成 '+added.length+' 片独立'+style+'，垂长 '+Math.round(length*1000)/10+'%，保留原片与接缝。'}
  }
  if(!guide||!trim||!edge)throw Error('请指定叠片层号、起止点和饰边，例如「'+edgeExample+'」')
  if(layers.length>=20)throw Error('最多 20 层，请先移除不用的层')
  if(selected&&!selected.visible)throw Error('这片已隐藏，请先显示它')
  const next=alongEdge(guide,+edge[1]-1,+edge[2]-1,/反向|逆向/.test(q),trim,color[0]?.color)
  const l=drapeSchema.parse({...next,...(style?{fringeStyle:style}:{}),size:sizeOf(q,next.size),fabric:material??next.fabric})
  return {layers:[...layers,l],ids:[l.id],side:l.side,summary:'沿第 '+(paper?paper+' 片':number+' 层')+'的第 '+edge[1]+' 至 '+edge[2]+' 点新增'+trim+(paper?'，原裁片和缝边保持不变。':'，原叠片保持不变。')}
 }
 const name=q.match(kind)?.[0],type=name==='穗子'?'流苏':name==='绒领'?'绒边':name
 const site=name==='绒领'?'领口':q.match(sites)?.[0]
 if((q.match(/第\s*\d+\s*层/g)??[]).length>1||new Set(q.match(/流苏|绒边|褶带|叠片/g)).size>1||new Set(q.match(new RegExp(sites.source,'g'))).size>1)throw Error('每次请指定一组饰边，其他部位可在预览中继续追加。')
 const show=/显示|恢复显示/.test(q),hide=/隐藏|去掉|移除/.test(q)
 const picked=layers.filter(l=>{
  if(selected)return l===selected&&(!type||type===l.kind)
  if(!type)return previous.includes(l.id)
  if(face&&face!==l.side||!l.visible&&!show||l.kind!==type||!region(l,site))return false
  const center=l.nodes.reduce((sum,n)=>sum+n[0],0)/l.nodes.length
  return /左(侧|边|袖|肩|披)/.test(q)?center<.5:/右(侧|边|袖|肩|披)/.test(q)?center>.5:true
 })
 if(!picked.length)throw Error('没有匹配的叠层，请查阅当前作品的正背面、层号和饰边种类。')
 if(color.length>1)throw Error('请先指定一种颜色，再追加修改辅色。')
 const density=q.match(/密度(?:改成|改为|调到|设为|为)?\s*(\d+)/)?.[1]
 const angle=q.match(/(?:方向|旋转|转到)(?:改成|改为|调到|设为|为)?\s*(-?\d+)\s*°?/)?.[1]
 const changed=layers.map(l=>{
  if(!picked.includes(l))return l
  const update={...l}
  if(style)update.fringeStyle=style
  if(color.length)update[q.includes('辅色')?'accent':'color']=color[0].color
  if(material)update.fabric=material
  if(hide||show)update.visible=show
  if(density)update.density=Number(density)
  if(angle)update.angle=Number(angle)
  update.size=sizeOf(q,l.size)
  if(l.kind==='叠片'&&l.size!==update.size)throw Error('叠片的轮廓请在立体叠搭中拖点修改')
  const check=drapeSchema.safeParse(update)
  if(!check.success)throw Error('请核对穗长或带宽 0.5% 至 32%、密度 3 至 100、方向 ±180°')
  return update
 })
 if(JSON.stringify(changed)===JSON.stringify(layers))throw Error('这次没有变化。可尝试换色、加长 20%、隐藏或更改密度。')
 const ids=picked.map(l=>l.id)
 const report=changed.filter(l=>ids.includes(l.id)).map(l=>{
  const index=layers.filter(a=>a.side===l.side).findIndex(v=>v.id===l.id)+1
  return (l.side==='front'?'正面':'背面')+'第 '+index+' 层 '+(l.fringeStyle??l.kind)+' '+(l.visible?(q.includes('辅色')?l.accent:l.color)+(l.kind==='叠片'?'':' · '+Number((100*l.size).toFixed(2))+'%')+' · 密度 '+l.density+' · '+l.angle+'°':'隐藏')
 })
 return {layers:changed,ids,side:picked[0].side,summary:report.join('，')}
}
