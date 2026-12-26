import {useState} from 'react'
import {readSwatch} from './swatchImport'
import {dataURL} from './media'
import type {Derived} from './SwatchMaps'

export function SwatchReturn({apply}:{apply:(file:File,bytes:Uint8Array,repeat:number,strength:number,usage:'personal'|'commercial',maps?:Derived)=>void}){
 const [result,set]=useState<Awaited<ReturnType<typeof readSwatch>>>(),[status,say]=useState(''),[busy,wait]=useState(false)
 const [repeat,scale]=useState(4),[invert,flip]=useState(false),[usage,permit]=useState('')
 return <details><summary>导回贴图 · MatFuse / fabric-diffusion</summary>
 <p>选择同编号的 diffuse、normal、roughness，可附 specular 和 height。也支持织我导出的四张图或单张 *_gen_0.png。按原样平铺，缺少高度时从底色估计。</p>
 <label><input type="checkbox" checked={invert} disabled={busy} onChange={e=>{flip(e.target.checked);set(undefined);say('请重新选择贴图')}}/>读取时翻转法线绿色通道</label>
 <input type="file" aria-label="成组导回贴图" disabled={busy} multiple accept="image/png" onChange={async e=>{
  const files=Array.from(e.target.files??[]);e.target.value=''
  if(!files.length)return
  set(undefined);wait(true);say('');permit('')
  try{set(await readSwatch(files,invert))}catch(e){say((e as Error).message)}finally{wait(false)}
 }}/>
 {status&&<p role="alert">{status}</p>}
 {result&&<>
 <div className="row">{[result.bytes,result.maps?.normal,result.maps?.roughness,result.maps?.height,result.maps?.specular].map((bytes,i)=>bytes&&
  <div key={i}><img src={dataURL(bytes)} width={112} alt={['底色','法线','粗糙度','高度','高光'][i]}/><div>{['底色','法线','粗糙度','高度','高光'][i]}</div></div>)}</div>
 <label>平铺 {repeat} 次<input type="range" min={1} max={24} value={repeat} onChange={e=>scale(+e.target.value)}/></label>
 <select aria-label="贴图使用范围" value={usage} onChange={e=>permit(e.target.value)}><option value="">确认全组使用范围</option><option value="personal">我有权个人使用</option><option value="commercial">我有商业使用授权</option></select>
 <button className="primary" disabled={!usage} onClick={()=>apply(result.base,result.bytes,repeat,.45,usage==='commercial'?'commercial':'personal',result.maps)}>应用回传面料</button>
 </>}
 </details>
}
