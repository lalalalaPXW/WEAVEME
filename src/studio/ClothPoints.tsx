import {useState} from 'react'
import {zipSync,strToU8} from 'fflate'
import {surface,readImage} from './TryImage'
import {dataURL,download} from './media'

import {dressMarks,keys,labels,readMarks,type Key,type Marks} from './markedShirt'
type Side={url:string,points:Marks}
type Apply=(result:Awaited<ReturnType<typeof dressMarks>>,usage:'personal'|'commercial')=>Promise<void>
const next=(side:Side,i:number)=>keys(i).find(k=>!side.points[k])
function bundle(sides:Side[]){
 const files:Record<string,Uint8Array>={}
 const dir='template/reference/3_Tshirt/'
 sides.forEach(({points,url},i)=>{
  const base='0_'+(i+1),imagePath=base+'.jpg'
  const bytes=Uint8Array.from(atob(url.split(',')[1]),x=>x.charCodeAt(0))
  files[dir+'bg/'+imagePath]=bytes
  files[dir+'square/'+imagePath]=bytes
  const shapes=keys(i).map(label=>({label,points:[points[label]],group_id:null,shape_type:'point',flags:{}}))
  files[dir+'square/'+base+'.json']=strToU8(JSON.stringify({version:'4.6.0',flags:{},shapes,imagePath,imageData:null,imageHeight:512,imageWidth:512}))
 })
 files['标注说明.txt']=strToU8('仅为 Cloth2Tex 阶段一短袖标注。含两张原衣平铺图的缩放副本，无人物试穿照。请在独立的仓库副本中保留 mesh 等模板，备份原样例并单独使用第 0 组输入。\npython phase1_inference.py --g 3_Tshirt --s 0.9 --d weaveme\n未运行上游模型。背照由你选择，点位须按图片左右核对。')
 download(new Blob([new Uint8Array(zipSync(files))],{type:'application/zip'}),'短袖双面标注-Cloth2Tex.zip')
}
export function ClothPoints({apply,expanded=false}:{apply?:Apply,expanded?:boolean}){
 const [usage,permit]=useState('')
 const [preview,show]=useState<Awaited<ReturnType<typeof dressMarks>>>()
 const [inline,status]=useState('')
 function invalidate(){show(undefined);status('');say('')}
 const [sides,setSides]=useState<Side[]>([{url:'',points:{}},{url:'',points:{}}])
 const [i,choose]=useState(0),[selected,select]=useState<Key>(),[busy,loading]=useState(false),[error,say]=useState('')
 const side=sides[i],key=selected??next(side,i)
 function put(s:Side){invalidate();setSides(sides.map((v,j)=>i===j?s:v));select(undefined)}
 async function open(file:File){
  loading(true);say('')
  try{
   const img=await readImage(file),ctx=surface(512),scale=496/Math.max(img.width,img.height)
   const w=img.width*scale,h=img.height*scale
   ctx.fillStyle='white';ctx.fillRect(0,0,512,512)
   ctx.drawImage(img,(512-w)/2,(512-h)/2,w,h)
   permit('');put({url:ctx.canvas.toDataURL('image/jpeg',.97),points:{}})
  }catch{say('无法读取，请换用 20 MB 以内的平铺图。')}finally{loading(false)}
 }
 async function prepare(){
  loading(true);invalidate()
  try{show(await dressMarks(sides))}catch(e){status((e as Error).message)}finally{loading(false)}
 }
 return <details open={expanded||undefined} className="clothPoints"><summary>短袖双面标注 · Cloth2Tex</summary>
 <p>分别选正背平铺图，按画面左右依次点选。点名称可重标。支持读回对应的 512 像素标注，或按点位直接生成前后片。未运行纹理推理。</p>
 {['正面','背面'].map((name,j)=><button key={j} disabled={busy} aria-pressed={j===i} onClick={()=>{choose(j);select(undefined);say('')}}>{name} {Object.keys(sides[j].points).length}/{keys(j).length}</button>)}
 <input type="file" aria-label="短袖平铺图" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f)}}/>
 {error&&<small role="alert">{error}</small>}
 {side.url&&<>
 <label>读回本面标注 JSON<input type="file" aria-label="本面点位" accept=".json" disabled={busy} onChange={async e=>{
  const f=e.target.files?.[0];e.target.value=''
  if(!f)return
  loading(true);invalidate()
  try{
   if(f.size>1024*1024)throw Error('点位文件超过 1 MiB')
   put({...side,points:readMarks(JSON.parse(await f.text()),!!i)})
  }catch(e){say((e as Error).message)}finally{loading(false)}
 }}/></label>
 <p aria-live="polite">{key?'请点选'+labels[key]:'本面已标完，可选位置重标'}</p>
 <svg viewBox="0 0 512 512" aria-label="标注衣物" style={{width:'100%',maxWidth:480,display:'block',cursor:'crosshair'}} onClick={e=>{
  if(!key||busy)return
  const r=e.currentTarget.getBoundingClientRect()
  put({...side,points:{...side.points,[key]:[Math.round((e.clientX-r.left)*511/r.width),Math.round((e.clientY-r.top)*511/r.height)]}})
 }}>
 <image width="512" height="512" href={side.url}/>
 <polygon fill="#ffffff12" stroke="#e5fb85" strokeWidth={2} points={(['ln','mn','rn','rso','rpo','rpi','rsi','rh','lh','lsi','lpi','lpo','lso'] as Key[]).flatMap(k=>side.points[k]?[side.points[k]!.join(',')]:[]).join(' ')}/>
 {keys(i).map((k,j)=>{const xy=side.points[k];return xy&&<g key={k} transform={'translate('+xy.join(' ')+')'}><circle r="12" fill={k===key?'#aa3b10':'#084940'} stroke="white" strokeWidth="2"/><text y="5" fontSize="14" fill="white" textAnchor="middle">{j+1}</text></g>})}
 </svg>
 <div>{keys(i).map((k,j)=><button key={k} aria-pressed={k===key} disabled={busy} onClick={()=>select(k)}>{side.points[k]?'✓ ':''}{j+1} {labels[k]}</button>)}</div>
 </>}
 <button disabled={busy||sides.some((v,j)=>next(v,j))} onClick={()=>bundle(sides)}>导出双面标注</button>
 {apply&&<><button className="primary" disabled={busy||sides.some((v,j)=>next(v,j))} onClick={()=>void prepare()}>预览双面裁片</button>
 {preview&&<div>
 <svg viewBox="0 0 1 1" width="100%" style={{maxWidth:490,background:'#e9ece7'}} aria-label="双面排片图">
 <image width={1} height={1} href={dataURL(preview.bytes)}/>{preview.template.sections!.map((r,j)=><polygon key={j} points={r.join(' ')} fill="none" stroke="#296964" strokeWidth=".002"/>)}
 </svg>
 <p>两片 · 8 对肩袖与侧缝 · 背片已翻转。按肩宽对齐，后领深度为估算。应用会替换版型、剪裁线与整件织纹，保留拼图，可整组撤销。</p>
 <select aria-label="双面素材授权" value={usage} onChange={e=>permit(e.target.value)}><option value="">确认两张图的使用范围</option><option value="personal">我有权个人使用</option><option value="commercial">我有商业使用授权</option></select>
 <button className="primary" disabled={busy||!usage} onClick={async()=>{
  loading(true)
  try{await apply(preview,usage==='commercial'?'commercial':'personal')}catch(e){status((e as Error).message)}finally{loading(false)}
 }}>缝合并应用双面图案</button></div>}
 {inline&&<p role="alert">{inline}</p>}</>}
 </details>
}
