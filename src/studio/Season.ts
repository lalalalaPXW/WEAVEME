import {guest} from '../guest'
import {useEffect,useState,useMemo} from 'react'
import {lookImage} from './LookWall'
import {photo} from './media'

// Keep the original eight frames available. All other groups reference
// existing looks; no network requests or generated replacements.
const groups=[
 [0,1,2,3,4,5,6,7],
 [1,14,17,20,23,28,29,31],
 [3,6,9,12,15,18,21,24],
 [5,7,8,10,11,16,26,32],
 [0,2,4,13,19,22,27,35]
]
const titles=['原版封面','海风与针织','都市剪裁','舞台色彩','户外与机能']
const storage='weaveme:season:start'
const day=86400000
export function season(start:number,now:number){
 const age=Math.max(0,Math.floor((now-start)/(day*5)))
 const index=start>0?age%groups.length:0
 return {index,ids:groups[index],title:titles[index],next:start>0?start+(age+1)*day*5:0}
}
export function useSeason(){
 const [start,set]=useState(()=>{
  if(guest)return 0
  try{const n=Number(localStorage.getItem(storage));return Number.isSafeInteger(n)&&n>0&&n<=Date.now()?n:0}catch{return 0}
 })
 const [now,tick]=useState(Date.now)
 const [loaded,show]=useState<{index:number,images:string[]}>()
 const [error,report]=useState('')
 const {index,ids,title,next}=season(start,now)
 useEffect(()=>{
  if(!next)return
  const timer=setTimeout(()=>tick(Date.now()),Math.max(1,next-Date.now()))
  return ()=>clearTimeout(timer)
 },[next])
 useEffect(()=>{
  if(!index)return
  let live=true
  Promise.all(ids.map(lookImage)).then(images=>{if(live)show({index,images})}).catch(()=>{if(live)report('本组读取失败，继续显示原版封面。')})
  return ()=>{live=false}
 },[ids,index])
 function toggle(){
  const value=start?0:Date.now()
  report('');tick(Date.now());set(value)
  try{localStorage.setItem(storage,String(value))}catch{report('浏览器无法保存轮播偏好。')}
 }
 const ready=index!==0&&loaded?.index===index
 const originals=useMemo(()=>groups[0].map(photo),[])
 return {images:ready?loaded.images:originals,title:ready?title:titles[0],next,toggle,error}
}
