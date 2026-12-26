import {readShirt,promptFile} from './chatGarment'
import clothShirt from '../../vendor/bridges/clothcraft-shirt.json'
import {clothCraft} from './clothCraft'
import {paperPackage} from './blenderExchange'
import {panelLimit} from '../contracts'
import {paperDxf} from './patternReport'
import {useState} from 'react'
import type {Project,Batch} from '../contracts'
import {importPattern,exportPattern} from './patternExchange'
import {download} from './media'
import shirt from './shirt_mean.json'
import hood from './hoody_mean.json'
import dress from './dress_pencil.json'

const samples={'短袖上衣':shirt,'连帽上衣':hood,'收腰连衣裙':dress}
const license="MIT License\n\nCopyright (c) 2024 Maria Korosteleva\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n"
type Template=Project['template']
type Props={t:Template,disabled:boolean,apply:(ops:Batch['operations'])=>boolean,done:()=>void}

export function PatternFiles({t,disabled,apply,done}:Props){
 const [pending,set]=useState<Template>(),[msg,say]=useState(''),[mm,size]=useState('')
 const [prompt,describe]=useState(''),[garment,category]=useState<'shirt'|'pants'|'dress'>('shirt')
 const suggested=t.assembly?.suggestedMm
 function preview(data:unknown){
  try{
   const craft=data!==null&&typeof data==='object'&&'format' in data&&data.format==='marvelous-cloth-template'
   set(craft?clothCraft(data):importPattern(data))
   say(craft?'已换算米制坐标、经向和完整缝边。未导入物性、固定点及网格参数，曲线已采样。':'')
  }
  catch(e){set(undefined);say((e as Error).message)}
 }
 function commit(){
  if(!pending)return
  if(apply([{type:'template',template:pending},{type:'edit',target:'zone0',patch:{seams:[]}},{type:'textile',textile:null,assets:[]}])){
   done();set(undefined);say('');size('')
  }else say('未替换，请检查锁定图层和跨缝装饰。')
 }
 return <details className="patternFiles">
 <summary>纸样交换 · GarmentCode / ClothCraft / Costumy</summary>
 <p>读取本地 JSON 或选择示例，包含空间排片、缝边和曲线采样。最多 {panelLimit} 片。</p>
 <fieldset disabled={disabled}>{Object.entries(samples).map(([name,data])=><button key={name} onClick={()=>preview(data)}>{name}</button>)}<button onClick={()=>preview(clothShirt)}>ClothCraft 连袖衫</button></fieldset>
 <details><summary>ChatGarment 款式交换</summary>
 <p>导出文字任务或读回design.yaml。支持有袖、无袖、裤装、直裙、铅笔裙、圆摆与前短后长裙。上衣与下装组合会配对腰缝。只转换轮廓，不启动模型。</p>
 <select aria-label="生成任务类型" value={garment} onChange={e=>category(e.target.value as typeof garment)}>
 <option value="shirt">上衣</option><option value="pants">裤装</option><option value="dress">连衣裙</option></select>
 <textarea aria-label="款式任务说明" value={prompt} maxLength={800} onChange={e=>describe(e.target.value)} placeholder="A crew-neck shirt with short sleeves"/>
 <button disabled={!prompt.trim()} onClick={()=>download(new Blob([promptFile(garment,prompt)],{type:'application/json'}),'weaveme_textgen_prompts.json')}>导出文字任务</button>
 <label>导入上衣、下装或组合参数
 <input type="file" disabled={disabled} aria-label="读回上衣参数" accept=".yaml,.yml" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return
  set(undefined)
  if(file.size>262144)return say('文件超过 256 KiB')
  try{set(readShirt(await file.text()));say('已生成可编辑裁片草稿。省道、腰头、前后开衩、褶裥与独立左右袖未还原。尺寸与裤裆为近似。')}
  catch(e){say((e as Error).message)}
 }}/></label></details>
 <input type="file" accept=".json" disabled={disabled} aria-label="导入纸样 JSON" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return
  set(undefined)
  if(file.size>1024*1024)return say('纸样文件超过 1 MiB')
  try{preview(JSON.parse(await file.text()))}catch{say('无法读取 JSON 文件')}
 }}/>
 {pending&&<div className="patternPending">
 <svg viewBox="0 0 200 200" aria-label="待导入纸样">{pending.sections?.map((r,i)=><polygon key={i} points={r.map(([x,y])=>x*200+','+y*200).join(' ')} fill="#b9d5cf" stroke="#215046"/>)}</svg>
 <p>{pending.sections?.length} 片 · {pending.stitches?.length} 对缝段。会替换版型、剪裁线及原照片面料，可整组撤销。尺寸待确认。</p>
 <button className="primary" disabled={disabled} onClick={commit}>应用并模拟缝合</button>
 <button onClick={()=>set(undefined)}>取消</button></div>}
 {t.sections&&<button disabled={disabled} onClick={()=>{try{paperPackage(t);say('')}catch(e){say((e as Error).message)}}}>导出 Blender 分片与缝合工程</button>}
 {t.sections&&!t.wrapEdges?.length&&<>
 <p>方形排料图边长（非成衣尺寸）{suggested?' · 文件推算 '+suggested.toFixed(1)+' mm':''}</p>
 <input type="number" min="10" max="50000" step="any" placeholder={suggested?.toFixed(1)??'输入实测值'} aria-label="排料图边长毫米" value={mm} onChange={e=>size(e.target.value)}/>
 <button disabled={disabled||(!mm&&!suggested)} onClick={()=>{
  const width=mm?Number(mm):suggested!
  if(!(width>=10&&width<=50000))return say('请确认排料图边长在 10 至 50000 mm 内')
  if(apply([{type:'template',template:{...t,referenceMm:{width,height:width,source:mm?'用户输入排料图边长':'用户确认源纸样单位换算'}}}]))say('')
 }}>确认毫米基准</button>
 {t.referenceMm&&<><p>已确认 {t.referenceMm.width.toFixed(2)} mm · 直线段近似 · 未加缝份</p>
 <button onClick={()=>download(new Blob([paperDxf(t)],{type:'application/dxf'}),'设计沟通草稿-未加缝份-mm.dxf')}>导出轮廓 DXF</button>
 <button onClick={()=>{
  try{download(new Blob([JSON.stringify(exportPattern(t),null,2)],{type:'application/json'}),'设计沟通草稿_specification.json')}catch(e){say((e as Error).message)}
 }} title="GarmentCode / Costumy specification.json 折线子集">导出纸样 JSON</button>
 <button disabled={disabled} onClick={()=>apply([{type:'template',template:{...t,referenceMm:null}}])}>清除基准</button></>}
 </>}
 {msg&&<p role="alert">{msg}</p>}
 <details><summary>示例来源与许可</summary><p>GarmentCode · assets/Patterns · shirt_mean / hoody_mean / dress_pencil</p><pre>{license}</pre></details>
 </details>
}
