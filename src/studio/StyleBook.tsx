import {useState} from 'react'
import {styleBook,designColors,styleCommand,type SavedStyle} from './savedStyles'
import type {Part} from '../modules/garments'
import type {Project} from '../contracts'

const key='weaveme:palette-book:1'
export function StyleBook({subject,shown,preview}:{subject:Part,shown:Project,preview:(cmd:string)=>void}){
 const [items,setItems]=useState<SavedStyle[]>(()=>{
  try{return styleBook.parse(JSON.parse(localStorage.getItem(key)??'[]'))}catch{return []}
 })
 const [name,setName]=useState(''),[status,note]=useState('')
 const colors=designColors(subject,shown)
 function save(next:SavedStyle[]){
  try{
   if(next.length)localStorage.setItem(key,JSON.stringify(styleBook.parse(next)))
   else localStorage.removeItem(key)
   setItems(next);setName('');note(next.length>items.length?'已存到本机，可在其他工程调用。':'已从本机删除。')
  }catch{note('未能保存，请检查浏览器存储是否可用。')}
 }
 function tryColors(values:string[],index:number){
  try{preview(styleCommand(subject,values,index));note('请在变更预览中核对，再确认提交。')}
  catch(e){note((e as Error).message)}
 }
 return <details className="styleBook"><summary>我的常用配色 · {items.length} / 12</summary>
 <p>只在本浏览器保存名称和色号。色组依次取自当前对象、宝石、材料和衣片。预览时点选起始色，联动戒圈会按顺序分配金属、主石和配石。</p>
 <div>{colors.map(c=><span key={c} title={c} style={{background:c}}/>)}</div>
 <input aria-label="配色名称" placeholder="给这组颜色取名" maxLength={24} value={name} onChange={e=>setName(e.target.value)}/>
 <button disabled={!name.trim()||items.length>=12} onClick={()=>{
  if(items.some(item=>item.name===name.trim())){note('请换一个配色名称。');return}
  save([{name:name.trim(),colors},...items])
 }}>收藏当前配色</button>
 {items.map(({name,colors},i)=><div className="savedColors" key={name}>
 <div><b>{name}</b><button onClick={()=>save(items.filter((_,j)=>i!==j))} aria-label={'移除配色 '+name}>移除</button></div>
 {colors.map((c,k)=><button key={k} title={c} aria-label={name+' 从第'+(k+1)+'色预览'} style={{background:c}} onClick={()=>tryColors(colors,k)}/>)}
 </div>)}
 <small role="status">{status}</small>
 </details>
}
