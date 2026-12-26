// Keep the public home interactive while the editor, 3D engine and catalogue load.
import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Home,HomeHeader,Pet,useStageSize} from './studio/Home'
import {useSeason} from './studio/Season'
import './studio/assistant.css'
import './style.css'
import './responsive.css'

const root=createRoot(document.getElementById('root')!)
let loading:Promise<typeof import('./main')>|undefined
const load=()=>loading??=import('./main')
function Landing(){
 useStageSize()
 const covers=useSeason()
 const [status,setStatus]=useState('')
 const pending=useRef(false)
 async function enter(action?:string|number){
  if(action==='首页'||pending.current)return
  pending.current=true
  const timer=setTimeout(()=>setStatus('正在载入设计工作室…'),300)
  try{
   const {App}=await load()
   root.render(<App firstAction={action}/>)
  }catch{
   pending.current=false
   setStatus('工作室加载失败，请检查网络后刷新。')
  }finally{clearTimeout(timer)}
 }
 useEffect(()=>{
  const route=()=>{if(location.hash==='#/agent'||location.pathname==='/agent')void enter()}
  route()
  window.addEventListener('hashchange',route)
  const timer=setTimeout(()=>void load().catch(()=>{}),600)
  return ()=>{window.removeEventListener('hashchange',route);clearTimeout(timer)}
 },[])
 return <>
  <HomeHeader go={enter} inactive={!!status}/>
  <Home images={covers.images} inactive={!!status} go={enter} open={enter}/>
  <Pet home open={()=>void enter('设计智能体')}/>
  {status&&<output role="status">{status}{!pending.current&&<button onClick={()=>location.reload()}>刷新</button>}</output>}
 </>
}
root.render(<Landing/>)
