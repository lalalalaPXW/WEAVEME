import {useNarrow} from './useNarrow'
import {LookWall} from './LookWall'
import {useState,useEffect,useRef} from 'react'
import {photo} from './media'
import {companion} from './companion'

export function Pet({home,open}:{home:boolean,open:()=>void}){
 const ref=useRef<HTMLButtonElement>(null)
 const narrow=useNarrow()
 useEffect(()=>{if(!narrow)companion(ref.current!,home?0:8)},[home,narrow])
 if(narrow)return <button key="compact" className="orb" aria-label="小梭 · 打开设计智能体" onClick={open}>
  <img src={photo('pet')} alt=""/>
 </button>
 return <button className={'orb '+(home?'':'studioPet')} ref={ref} onClick={open}>
  <img src={photo('pet')} alt="小梭"/><span>我是小梭，点我聊设计</span>
 </button>
}
const frameVariant=['architecture','offset','dissolve','corner','inset','edge','horizon','rail']
export function Home({go,open,inactive,images}:{images:string[],inactive:boolean,go:(t:string)=>void,open:(n:number)=>void}){
 const [[n,last],set]=useState([0,-1]),[paused,pause]=useState(false)
 useEffect(()=>{if(paused||inactive)return;const timer=setTimeout(()=>set([(n+1)%8,n]),5000);return ()=>clearTimeout(timer)},[n,paused,inactive])
 return <div inert={inactive} className="hero" onPointerMove={e=>{e.currentTarget.style.setProperty('--x',e.clientX/innerWidth*70+'%');e.currentTarget.style.setProperty('--y',e.clientY/innerHeight*100+'%')}}>
 <article><small>WEAVEME　 /　 DESIGN ATELIER</small><LookWall open={open}/><h2>织出你的轮廓</h2><p>设计服装与首饰，从你的想法开始。</p><button className="primary" onClick={()=>go('新建')}>开始创作</button><button className="launchLook" onClick={()=>go('试做套装')}>试做衣饰套装　↗</button></article>
 <section aria-label="造型轮播">
 {[last,n].filter(k=>k>=0).map(k=><div key={k} className={'folio '+(k===n?'current':'past')} data-frame={frameVariant[k]} style={{backgroundImage:'url('+images[k]+')'}}/>)}
 {['上一张',paused?'继续':'暂停','下一张'].map((t,i)=><button key={i} aria-label={t} onClick={()=>i===1?pause(!paused):set([(n+7+i)%8,n])}><span>{['‹',paused?'▷':'Ⅱ','›'][i]}</span></button>)}</section></div>
}

