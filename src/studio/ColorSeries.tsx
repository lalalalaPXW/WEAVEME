import {useRef,useState} from 'react'
import type {Batch,Project} from '../contracts'
import {Inspiration} from './Inspiration'
import {uid,cuts,pattern} from '../modules/garments'
import {Canvas} from './Canvas'
import {texture} from './Orbit'
import {download} from './media'

type Item=NonNullable<Project['series']>[number]
const ids=['zone0','zone1','zone2','zone3']
export function bodyColors(p:Project):Item['colors']{
 return ids.map(id=>p.parts.find(t=>t.id===id)!.color) as Item['colors']
}
export function paintSeries(p:Project,item:Item):Batch['operations']{
 return ids.flatMap((target,i)=>{
  const part=p.parts.find(t=>t.id===target)!
  if(part.color.toLowerCase()===item.colors[i].toLowerCase())return []
  if(part.locked)throw Error((part.label??target)+'已锁定，整组未应用。')
  return [{type:'edit' as const,target,patch:{color:item.colors[i]}}]
 })
}
type Props={p:Project,proof:Project,urls:Record<string,string>,batch:(ops:Batch['operations'])=>Batch,commit:(b:Batch)=>boolean,preview:(b:Batch)=>Project}
export function ColorSeries({p,proof,urls,batch,commit,preview}:Props){
 const [name,title]=useState(''),[origin,source]=useState(''),[msg,tell]=useState('')
 const [side,view]=useState('front'),[busy,wait]=useState(false)
 const root=useRef<HTMLDivElement>(null)
 const [swatches,paint]=useState<Item['colors']>(),[look,choose]=useState(-1)
 const items=p.series??[],colors=swatches??bodyColors(proof)
 const visible=items.map(item=>({...item,design:{...p,...(item.cut===undefined?{}:{template:pattern(item.cut),textile:undefined}),parts:p.parts.map(t=>{
  const i=ids.indexOf(t.id);return i<0?t:{...t,color:item.colors[i]}
 })}}))
 function update(series:Item[]){
  const done=commit(batch([{type:'series',series}]))
  if(done){title('');source('');tell('系列已更新，可整步撤销。')}
  return done
 }
 function apply(item:Item){
  try{
   const ops=paintSeries(p,item)
   if(item.cut!==undefined){
    if(p.textile||p.template.sections||p.template.traced)return tell('照片或裁片工程请先另存为普通款，保留原有结构。')
    ops.unshift({type:'template',template:pattern(item.cut)})
   }
   if(!ops.length){tell('当前已经是这组配色。');return}
   const command=batch(ops)
   preview(command)
   if(commit(command))tell('已应用「'+item.title+'」，可整步撤销。')
  }catch(e){tell(e instanceof Error?e.message:'未能应用配色')}
 }
 async function sheet(){
  wait(true)
  try{
   const nodes=Array.from(root.current!.querySelectorAll<SVGSVGElement>('svg[id^="design-"]'))
   if(nodes.length!==items.length)throw Error('请稍后再试')
   const page=document.createElement('canvas'),tile=document.createElement('canvas')
   page.width=1800;page.height=200+Math.ceil(nodes.length/3)*765
   tile.width=tile.height=1200
   const ctx=page.getContext('2d')!
   ctx.fillStyle='#fbfaf7';ctx.fillRect(0,0,page.width,page.height)
   ctx.fillStyle='#222';ctx.font='bold 42px sans-serif';ctx.fillText('WEAVEME   /   '+p.name,52,74,1690)
   ctx.font='25px sans-serif';ctx.fillText('系列配色    '+(side==='front'?'正面':'背面')+'    ·    R'+p.revision+'    ·    屏幕 sRGB 参考色，实物请打样核对',52,128)
   for(const [i,node] of nodes.entries()){
    const t=items[i],x=50+i%3*580,y=169+Math.floor(i/3)*765
    const pixels=await texture(node)
    tile.getContext('2d')!.putImageData(pixels,0,0)
    ctx.fillStyle='#fff';ctx.fillRect(x,y,532,532)
    ctx.drawImage(tile,x,y,532,532)
    ctx.fillStyle='#222';ctx.font='bold 28px sans-serif';ctx.fillText(t.title,x,y+573,530)
    ctx.font='21px sans-serif';ctx.fillText('R'+t.revision+'  /  '+t.source,x,y+610,530)
    t.colors.forEach((hex,j)=>{
     ctx.fillStyle=hex;ctx.fillRect(x+j*135,y+637,126,38)
     ctx.fillStyle='#333';ctx.font='20px monospace';ctx.fillText(hex,x+j*135,y+705)
    })
   }
   const blob=await new Promise<Blob|null>(r=>page.toBlob(r))
   if(!blob)throw Error('无法导出系列概览')
   download(blob,'系列配色-'+(side==='front'?'正面':'背面')+'.png')
  }catch(e){tell(e instanceof Error?e.message:'系列导出失败')}finally{wait(false)}
 }
 return <div className="series">
 <Inspiration colors={colors} change={paint}/>
 <label>系列款式<select aria-label="系列款式" value={look} onChange={e=>choose(+e.target.value)}><option value="-1">仅配色，沿用当前版型</option>{cuts.map((label,i)=><option key={label} value={i}>{label}</option>)}</select></label>
 <small>选定款式会使用对应的基础版型，应用时替换原版型和尺寸基准。可整步撤销。</small>
 <p>保存当前画布的衣身、双袖和领口颜色，含正在预览的试色。图案和首饰沿用当前稿，照片可能覆盖底色。来源由你填写。</p>
 <form className="row" onSubmit={e=>{
  e.preventDefault()
  if(!name.trim()||!origin.trim())return tell('请填写名称和配色来源。')
  update([...items,{id:uid(),...(look>=0?{cut:look}:{}),title:name.trim(),source:origin.trim(),revision:p.revision,colors}])
 }}>
 <input maxLength={36} value={name} onChange={e=>title(e.target.value)} required placeholder="方案名称" aria-label="方案名称"/>
 <input maxLength={100} value={origin} onChange={e=>source(e.target.value)} required placeholder="配色来源" aria-label="配色来源"/>
 <button className="primary" disabled={busy||items.length>=12}>保存配色 · {items.length}/12</button></form>
 <div className="row"><div>{colors.map((color,i)=><span key={i} title={color} style={{background:color}}/>)}</div>
 <button disabled={busy} onClick={()=>view(side==='front'?'back':'front')}>{side==='front'?'查看背面':'查看正面'}</button>
 <button disabled={busy||!items.length} onClick={sheet}>{busy?'导出中…':'导出系列概览 PNG'}</button></div>
 <p role="status">{msg}</p>
 <div className="seriesGrid" ref={root}>{visible.map(t=><article key={t.id}>
 <div style={{height:215,pointerEvents:'none'}}><Canvas p={t.design} side={side} selected="" clean select={()=>{}} move={()=>{}} urls={urls} zoom={100}/></div>
 <b>{t.title}</b>{t.cut!==undefined&&<small>{cuts[t.cut]} · 基础版型</small>}<small>R{t.revision} · {t.source}</small>
 {t.colors.map((color,i)=><span key={i} style={{background:color}} title={color}/>)}
 <div><button disabled={busy} onClick={()=>apply(t)}>应用此方案</button>
 <button disabled={busy} onClick={()=>{if(confirm('移除「'+t.title+'」？'))update(items.filter(s=>s.id!==t.id))}}>移除</button></div>
 </article>)}</div></div>
}
