import {useNarrow} from './useNarrow'
import {LookWall} from './LookWall'
import {useState,useEffect,useRef,useLayoutEffect} from 'react'
import {photo,preview,readyPreview} from './media'
import {companion} from './companion'

export function useStageSize(){
 useLayoutEffect(()=>{
  const size=()=>{
   const w=Math.min(document.documentElement.clientWidth||innerWidth,innerWidth)
   const zoom=Math.min(w/1440,innerHeight/780)||1
   document.body.style.zoom=String(zoom)
   document.body.style.setProperty('--workspace-height',Math.floor(innerHeight/zoom)+'px')
  }
  size()
  window.addEventListener('resize',size)
  return ()=>window.removeEventListener('resize',size)
 },[])
}

export function HomeHeader({go,inactive}:{go:(t:string)=>void,inactive:boolean}){
 return <header inert={inactive}>
  <button className="logo" onClick={()=>go('首页')}>WEAVEME</button>
  <nav>{['首页','我的作品','灵感选集','设计工作台','专业色库','截图试穿','3D 试穿'].map(t=><button key={t} onClick={()=>go(t)}>{t==='3D 试穿'?'3D 试穿 · 开相机':t}</button>)}</nav>
  <button className="primary" onClick={()=>go('设计工作台')}>进入工作台　↗</button>
 </header>
}

export function ShuttleImage({alt}:{alt:string}){
 const src=photo('pet')
 return <img src={preview(src)} alt={alt}
  style={window.weaveShuttle?{aspectRatio:'1',background:'url('+window.weaveShuttle+') center/contain no-repeat'}:undefined}
  onLoad={e=>{e.currentTarget.style.background='none'}} onError={e=>{
  if(e.currentTarget.getAttribute('src')!==src)e.currentTarget.src=src
 }}/>
}
export function Pet({home,open}:{home:boolean,open:()=>void}){
 const ref=useRef<HTMLButtonElement>(null)
 const narrow=useNarrow()
 useEffect(()=>{if(!narrow)companion(ref.current!,home?0:8)},[home,narrow])
 if(narrow)return <button key="compact" className="orb" aria-label="小梭 · 打开设计智能体" onClick={open}>
  <ShuttleImage alt=""/>
 </button>
 return <button className={'orb '+(home?'':'studioPet')} ref={ref} onClick={open}>
  <ShuttleImage alt="小梭"/><span>我是小梭，点我聊设计</span>
 </button>
}
const frameVariant=['architecture','offset','dissolve','corner','inset','edge','horizon','rail']
type Frame={index:number,src:string,group?:string[]}
export function Home({go,open,inactive,images}:{images:string[],inactive:boolean,go:(t:string)=>void,open:(n:number)=>void}){
 const [[current,last],display]=useState<[Frame,Frame?]>(()=>[{index:0,src:window.weaveCover??''}])
 const [paused,pause]=useState(false)
 const [manual,request]=useState<{index:number,step:number}>()
 useEffect(()=>{
  const initial=current.group!==images
  if(inactive||(!manual&&!initial&&paused))return
  let alive=true,timer:number|undefined
  const step=manual?.step??1
  const start=manual?.index??(initial?0:current.index+1)
  const delay=new Promise<void>(done=>{timer=window.setTimeout(done,manual||initial?0:5000)})
  async function advance(){
   for(let i=0;i<images.length&&alive;i++){
    const index=(start+step*i+images.length)%images.length
    if(!initial&&index===current.index)break
    try{
     const src=await readyPreview(images[index])
     await delay
     if(!alive)return
     display([{index,src,group:images},current.src&&index!==current.index?current:undefined])
     request(undefined)
     return
    }catch{/* Skip unavailable frames and retain the last complete cover. */}
   }
   if(alive)request(undefined)
  }
  void advance()
  return ()=>{alive=false;clearTimeout(timer)}
 },[current,images,manual,paused,inactive])
 function move(i:number){
  if(i===1){pause(!paused);request(undefined);return}
  const step=i-1
  request({index:(current.index+step+images.length)%images.length,step})
 }
 return <div inert={inactive} className="hero" onPointerMove={e=>{e.currentTarget.style.setProperty('--x',e.clientX/innerWidth*70+'%');e.currentTarget.style.setProperty('--y',e.clientY/innerHeight*100+'%')}}>
 <article><small>WEAVEME　 /　 DESIGN ATELIER</small><LookWall open={open}/><h2>织出你的轮廓</h2><p>设计服装与首饰，从你的想法开始。</p><button className="primary" onClick={()=>go('新建')}>开始创作</button><button className="launchLook" onClick={()=>go('试做套装')}>试做衣饰套装　↗</button></article>
 <section aria-label="造型轮播">
 {[last,current].map(f=>f?.src&&<div key={f.index} className={'folio '+(f===current?'current':'past')} data-frame={frameVariant[f.index]} style={{backgroundImage:'url('+f.src+')'}}/>)}
 {['上一张',paused?'继续':'暂停','下一张'].map((t,i)=><button key={i} aria-label={t} onClick={()=>move(i)}><span>{['‹',paused?'▷':'Ⅱ','›'][i]}</span></button>)}</section></div>
}
