import {useState} from 'react'
import {hexToOklch,deltaE2000} from '../modules/color'
import {archive,captions,Tile} from './LookWall'

export function useShelf<T extends number|string>(key:string){
 const [values,save]=useState<T[]>(()=>{
  try{const data=JSON.parse(localStorage.getItem(key)??'[]');return Array.isArray(data)?data:[]}catch{return []}
 })
 const [error,tell]=useState('')
 function toggle(v:T){
  const next=values.includes(v)?values.filter(x=>x!==v):[v,...values]
  save(next)
  try{localStorage.setItem(key,JSON.stringify(next));tell('')}catch{tell('浏览器无法保存，收藏仅本次可用')}
 }
 return {values,toggle,error}
}
export function Looks({open,favorites}:{open:(k:number)=>void,favorites:number[]}){
 const [only,show]=useState(false),[query,search]=useState('')
 return <><div className="row"><input placeholder="搜索造型" value={query} onChange={e=>search(e.target.value)}/><button className={only?'sel':''} onClick={()=>show(!only)}>{only?'查看全部':'已收藏 · '+favorites.length}</button></div>
 <div className="archive">{archive.filter(k=>(!only||favorites.includes(k))&&captions[k].includes(query.trim())).map(k=><button key={k} aria-label={captions[k]} onClick={()=>open(k)}><Tile n={k}/></button>)}</div></>
}
export function ColorLibrary({colors,tryColor,current}:{colors:string[],tryColor:(c:string)=>void,current:string}){
 const fav=useShelf<string>('weaveme:favorites:colors')
 const [only,show]=useState(false),[tone,filter]=useState('全部'),[query,search]=useState('')
 const list=Array.from(new Set(only?fav.values:[current,...colors,...fav.values])).filter(c=>{
  if(!/^#[a-f0-9]{6}$/i.test(c)||!c.toLowerCase().includes(query.toLowerCase().trim()))return false
  const {l,c:chroma}=hexToOklch(c)
  return tone==='全部'||(tone==='浅色'?l>.75:tone==='深色'?l<.45:tone==='中性色'?chroma<.045:chroma>=.045)
 })
 return <><div className="row"><input placeholder="搜索 HEX" value={query} onChange={e=>search(e.target.value)}/><select value={tone} onChange={e=>filter(e.target.value)}>{['全部','浅色','深色','中性色','彩色'].map(v=><option key={v}>{v}</option>)}</select><button className={only?'sel':''} onClick={()=>show(!only)}>{only?'全部颜色':'我的收藏 · '+fav.values.length}</button></div>
 <p>{fav.error||'工作室色板与当前稿 · 屏幕 sRGB · 色差相对 '+current}</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10}}>
 {list.map(c=><div key={c}><button title={'试色 '+c} style={{width:'100%',height:65,background:c,border:'1px solid #0001'}} onClick={()=>tryColor(c)}/>
 <div className="row"><small>{c.toUpperCase()}<br/>ΔE₀₀ {deltaE2000(c,current).toFixed(1)}</small><button aria-label={'收藏 '+c} aria-pressed={fav.values.includes(c)} onClick={()=>fav.toggle(c)}>{fav.values.includes(c)?'★':'☆'}</button></div></div>)}</div></>
}
