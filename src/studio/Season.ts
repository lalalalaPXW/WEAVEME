import {guest} from '../guest'
import {useEffect,useState} from 'react'
import {lookImage} from './LookWall'
import {photo} from './media'

// Keep the original eight frames available. All other groups reference
// existing looks; no network requests or generated replacements.
const groups=[
 [0,1,2,3,4,5,6,7],
 [1,3,5,8,13,2,4,0],
 [2,6,9,12,15,10,7,11],
 [4,0,1,7,8,11,13,3],
 [8,9,10,11,12,13,14,15]
]
const titles=['原版封面','金属与织物','衣身剪裁','造型混搭','结构样稿']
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
 return {images:ready?loaded.images:groups[0].map(photo),title:ready?title:titles[0],next,toggle,error}
}
