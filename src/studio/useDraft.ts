import {useEffect,useRef,useState} from 'react'
import type {Project} from '../contracts'
import {saveLocal} from '../modules/project-delivery'

export function useDraft(p:Project,name:string,files:{current:Record<string,Uint8Array>},paused=false){
 const session=useRef({stamp:null as number|null,changes:0})
 const [dirty,mark]=useState(false)
 const [saving,setSaving]=useState(false)
 const [failure,fail]=useState('')
 const [removed,setRemoved]=useState(false)
 const [time,setTime]=useState<number|null>(null)
 function reset(stamp:number|null,edited=false){
  session.current={stamp,changes:0}
  setTime(stamp);mark(edited);fail('');setRemoved(false);setSaving(false)
 }
 function change(){
  session.current.changes++
  mark(true);fail('')
 }
 async function persist(){
  if(removed||saving)return
  const active=session.current, changes=active.changes
  setSaving(true);fail('')
  try{
   const stamp=await saveLocal({...p,name:name.trim()||'未命名工程'},files.current,active.stamp)
   if(active!==session.current)return
   active.stamp=stamp
   setTime(stamp)
   if(active.changes===changes){mark(false);return true}
  }catch(e){
   if(active===session.current){
    mark(true)
    fail(e instanceof Error && e.name==='QuotaExceededError'?'空间不足，请导出工程备份':e instanceof Error?e.message.slice(0,80):'本机存储不可用')
   }
  }finally{if(active===session.current)setSaving(false)}
 }
 useEffect(()=>{
  if(paused||!dirty||saving||removed||failure)return
  const timer=setTimeout(persist,1200)
  return ()=>clearTimeout(timer)
 },[p,name,dirty,saving,removed,failure,paused])
 const status=removed?'已移入回收站':saving?'保存中…':failure?'保存失败':dirty?'未保存':time?'已保存 '+new Date(time).toLocaleTimeString('zh-CN',{hour12:false}):time===0?'已保存':'尚未保存'
 return {dirty,change,reset,persist,status,failure,removed,setRemoved,saving,time}
}
