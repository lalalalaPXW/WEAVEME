import {workstation} from '../guest'
import {useState} from 'react'
import {decode,dataURL,download} from './media'
import {surface,type Product,type Kind} from './TryImage'
import {colors,materials,trims,describeRecipe,redesignPayload,initialRecipe,type Recipe} from './redesign'
import {GarmentMix} from './GarmentMixDialog'
import {sampleFabric} from './garmentMix'
import {guest} from '../guest'

type Props={
 kind:Kind,item:Product,current:Product,busy:boolean
 run:(title:string,task:(signal:AbortSignal)=>Promise<void>)=>Promise<void>
 apply:(item:Product)=>void
}
type Variant={product:Product,recipe:Recipe,blob:Blob,method:'织纹'|'拼色'|'Kolors'}
const title=(r:Recipe)=>r.color+' · '+r.material+' · '+r.trim

async function redraw(item:Product,kind:Kind|'coat',recipe:Recipe,signal:AbortSignal):Promise<Variant>{
 if(guest)throw Error('改款仅支持本机。')
 const response=await workstation('kolors',{
  method:'POST',redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/json','X-Weaveme-Local':'kolors'},
  body:redesignPayload(kind,item.thumb,recipe),signal:AbortSignal.any([signal,AbortSignal.timeout(750000)])
 })
 if(!response.ok)throw Error(({409:'本机正在生成，请稍后再试。',503:'未安装 Kolors 和轮廓模型，请查看本机安装说明。',504:'改款超时，已保留原款。',422:'改款失败，请检查显存与启动窗口。'} as Record<number,string>)[response.status]??'请更新并重启本机服务。')
 const blob=await response.blob()
 if(blob.type!=='image/png'||blob.size>6*1024*1024)throw Error('改款图片格式有误。')
 const thumb=dataURL(new Uint8Array(await blob.arrayBuffer()))
 const image=await decode(thumb)
 signal.throwIfAborted()
 if(image.width!==960||image.height!==960)throw Error('改款尺寸不符。')
 const ctx=surface()
 ctx.drawImage(image,0,0)
 const original=item.image.getContext('2d')!.getImageData(0,0,960,960).data
 const next=ctx.getImageData(0,0,960,960).data
 for(let i=3;i<original.length;i+=4)if(next[i]!==original[i])throw Error('轮廓发生变化，已保留原款。')
 return {product:{...item,image:ctx.canvas,thumb},recipe,blob,method:'Kolors'}
}

export function KolorsDesign({item,current,kind,busy,run,apply}:Props){
 const [coat,setCoat]=useState(false)
 const [recipe,change]=useState<Recipe>(initialRecipe)
 const [consent,allow]=useState(false),[line,type]=useState(''),[note,say]=useState('')
 const [variants,keep]=useState<Variant[]>([]),[index,select]=useState(0)
 const variant=variants[index]
 const [mix,paint]=useState(false)
 function add(result:Variant){
  keep(old=>[result,...old].slice(0,4));select(0)
 }
 function local(image?:HTMLCanvasElement){
  paint(false);allow(false)
  void run('正在保存配色…',async signal=>{
   const ctx=surface()
   if(image)ctx.drawImage(image,0,0)
   else{
    const src=item.image.getContext('2d')!.getImageData(0,0,960,960)
    ctx.putImageData(new ImageData(sampleFabric(src.data,960,recipe),960,960),0,0)
   }
   // Serialize once. Two canvas PNG encoders can round translucent edges differently.
   const thumb=ctx.canvas.toDataURL()
   const blob=await (await fetch(thumb,{signal})).blob()
   signal.throwIfAborted()
   add({method:image?'拼色':'织纹',product:{...item,image:ctx.canvas,thumb},recipe:image?variant.recipe:{...recipe,trim:'素面'},blob})
   say(image?'已另存拼色款。':'已在浏览器内试色，只模拟织纹与颜色。')
  })
 }
 function update(next:Recipe){change(next);allow(false);say('')}
 function generate(){
  if(!consent||busy)return
  allow(false);say('正在按原款轮廓生成，请保留窗口。')
  void run('正在改款，仅处理衣物…',async signal=>{
   try{
    const result=await redraw(item,kind==='overall'&&coat?'coat':kind,recipe,signal)
    signal.throwIfAborted()
    add(result)
    say('已生成预览。点击采用后才会替换试穿衣物。')
   }catch(e){
    if(!signal.aborted)say(e instanceof TypeError?'未连接本机服务，请运行启动织我工作室.cmd。':e instanceof Error?e.message:'改款失败。')
   }
  })
 }
 function field(key:'color'|'material'|'trim',label:string,options:readonly string[]){
  return <label className="fitChoice">{label}<select value={recipe[key]} disabled={busy} onChange={e=>update({...recipe,[key]:e.target.value})}>
   {options.map(v=><option key={v}>{v}</option>)}
  </select></label>
 }
 return <details className="garmentRedraw">
  <summary>按轮廓改款 · Kolors</summary>
  <small>仅限非商业使用。保留外轮廓，重绘面料与装饰。原图上的字样可能变化。</small>
  <input type="text" aria-label="一句话改款" placeholder="试试墨绿丝绒配金线刺绣" maxLength={120} disabled={busy}
   value={line} onChange={e=>{type(e.target.value);allow(false);say('点击「从描述填写选项」后核对下方选项。')}}/>
  <button disabled={!line.trim()||busy} onClick={()=>{
   const result=describeRecipe(line,recipe)
   if(!result){say('没有匹配到完整选项。去掉原颜色或面料时，请指定替代项，也可以直接手选。');return}
   update(result);say('已匹配选项，未提及的项目沿用当前选择。')
  }}>从描述填写选项</button>
  {kind==='overall'&&<label className="fitChoice">长衣类型<select value={coat?'coat':'overall'} disabled={busy} onChange={e=>{setCoat(e.target.value==='coat');allow(false)}}>
   <option value="overall">连衣裙</option><option value="coat">长款外套</option>
  </select></label>}
  {field('color','主色',colors)}{field('material','面料',materials)}{field('trim','装饰',trims)}
  <label className="fitChoice">变化<select value={recipe.strength} disabled={busy} onChange={e=>update({...recipe,strength:Number(e.target.value) as Recipe['strength']})}>
   <option value={48}>轻微</option><option value={64}>适中</option><option value={80}>明显</option>
  </select></label>
  <button disabled={busy} onClick={()=>update({...recipe,seed:(recipe.seed+1)%1000000})}>换一组细节 · {recipe.seed}</button>
  <button disabled={busy} onClick={()=>local()}>即时试色与织纹</button>
  <small>即时试色无需模型。下方 Kolors 生成会参考装饰和变化选项。</small>
  <label><input type="checkbox" disabled={busy} checked={consent} onChange={e=>allow(e.target.checked)}/>仅允许本机处理原款抠图与选项</label>
  <button className="fitExport" disabled={busy||!consent} onClick={generate}>生成改款</button>
  {note&&<small aria-live="polite">{note}</small>}
  {variant&&<>
   <div className="redrawPair"><img src={item.thumb} alt="原款"/><img src={variant.product.thumb} alt="改款预览"/></div>
   <small>{variant.method} · {title(variant.recipe)} · {variant.recipe.seed}</small>
   {variants.length>1&&<div className="fitMethods">{variants.map((v,i)=><button key={i} disabled={busy}
    title={title(v.recipe)} aria-pressed={index===i} className={index===i?'selected':''} onClick={()=>select(i)}>款 {i+1}</button>)}</div>}
   <button disabled={busy} onClick={()=>paint(true)}>手绘拼色</button>
   {mix&&<GarmentMix item={item} variant={variant.product} close={()=>paint(false)} done={local}/>}
   <button disabled={busy||current===variant.product} onClick={()=>{apply(variant.product);say('已采用，原背照及试穿结果已清除。')}}>采用改款</button>
   <button disabled={busy} onClick={()=>download(variant.blob,'织我'+variant.method+'-'+title(variant.recipe)+'-'+variant.recipe.seed+'.png')}>下载改款 PNG</button>
  </>}
  {item!==current&&<button disabled={busy} onClick={()=>{apply(item);say('已恢复原款。')}}>恢复原款</button>}
  <small>采用或恢复会清除背照和试穿结果。暂存最近四款，换衣、切换类别或退出前请下载。</small>
 </details>
}
