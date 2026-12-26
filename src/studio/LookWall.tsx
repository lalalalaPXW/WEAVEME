import {useEffect,useState,type CSSProperties} from 'react'
import {photo} from './media'
import chain from './samples/chain.jpg?url&inline'
import quilt from './samples/quilt.jpg?url&inline'
import dress from './samples/dress.jpg?url&inline'
import cut from './samples/cut.jpg?url&inline'
import hood from './samples/hood.jpg?url&inline'
import solid from './samples/solid.jpg?url&inline'
import shirt from './samples/shirt.jpg?url&inline'
import sewn from './samples/sewn.jpg?url&inline'

const library=[chain,quilt,dress,cut,hood,solid,shirt,sewn]
export const captions=['雾织披肩','水滴戒指','冰蓝单袖','弧形手镯','围合长衣','深蓝菱形戒指','卷穗长衣','斜襟长衣','湖蓝长链','绗缝衣身','收腰连衣裙','弧线剪裁','连帽上衣','菱形切口','基础上衣','双片缝合']
export const archive=Array.from({length:captions.length},(_,i)=>i)
export function shuffle(input:number[]){
 const out=[...input]
 for(let i=out.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[out[i],out[j]]=[out[j],out[i]]
 }
 return out
}
function book(i:number){return i<8?photo(i):library[i-8]}
export async function lookImage(i:number){return book(i)}
export function Tile({n}:{n:number}){
 return <span className="cropLook" style={{backgroundImage:'url('+book(n)+')',backgroundSize:'cover',backgroundPosition:'center'}}/>
}
// Coordinates in the left editorial panel. Each successive group opens a new area.
const layout=[
 [122,221,142,-7],[242,280,124,5],[366,178,140,-4],[493,118,107,6],
 [627,246,152,5],[505,340,128,-7],[422,461,120,6],[541,539,143,-5],
 [666,459,113,7],[329,350,110,-8],[187,360,104,4],[93,299,112,-5],
 [233,196,132,7],[405,94,105,-6],[545,193,146,4],[658,318,123,-5],
 [453,286,126,6],[377,399,108,-5],[416,563,127,-6],[611,608,116,6]
]
function arrange(){
 const pool=shuffle(archive)
 return layout.slice(0,pool.length).map(([x,y,size,angle],i)=>{
  const width=Math.round(size+Math.random()*12-6)
  return {n:pool[i],left:x-width/2+Math.random()*14-7,top:y-width*.52+Math.random()*14-7,
   width,height:Math.round(width*(.99+Math.random()*.09)),rotate:(angle+Math.random()*5-2.5)+'deg',
   '--strength':.85+Math.random()*.12,'--blur':(Math.random()**3*.48)+'px'}
 })
}
export function LookWall({open}:{open:(n:number)=>void}){
 const [shots]=useState(arrange)
 const [back,flip]=useState(false)
 const [leaving,fade]=useState(false)
 const [count,show]=useState(0)
 useEffect(()=>{
  const timers:number[]=[]
  const schedule=(fn:()=>void,ms:number)=>timers.push(window.setTimeout(fn,ms))
  const start=900
  schedule(()=>flip(true),start)
  shots.forEach((_,i)=>schedule(()=>show(i+1),start+600+i*362+Math.random()*90))
  schedule(()=>fade(true),start+8300)
  schedule(()=>{show(0);flip(false)},start+9390)
  return ()=>timers.forEach(clearTimeout)
 },[shots])
 return <>
 <div className="flipArea">
 <div className={'turn'+(back?' reverse':'')}>
 <h1 aria-label="WEAVE Yourself" aria-hidden={back}>
  <svg viewBox="0 0 630 320" aria-hidden="true">
   <defs><linearGradient id="title-ink" x2="1" y2=".3">
    <stop stopColor="#211b17"/><stop offset=".48" stopColor="#563d29"/><stop offset="1" stopColor="#211b17"/>
   </linearGradient></defs>
   <g fill="url(#title-ink)" transform="rotate(-3 315 160)">
    <text x="14" y="141" fontSize="192" textLength="486" lengthAdjust="spacingAndGlyphs">Weave</text>
    <text x="95" y="277" fontSize="168" textLength="466.33" lengthAdjust="spacingAndGlyphs">Yoursel</text>
    {/* A tall loop above the join, with an extended descending flourish. */}
    <path fill="#271d16" fillRule="evenodd" d="
     M421 407 C515 407 557 305 607 196
     C633 139 662 54 684 54
     C720 54 663 165 606 232
     C561 331 514 409 421 409 Z
     M608 226 C660 164 715 56 684 56
     C669 56 641 151 608 226 Z"/>
    <path fill="none" stroke="#271d16" strokeWidth="1.2" d="M577 251 Q592 234 600 220"/>
    <path fill="#271d16" d="M570 235 Q607 231 650 232 Q610 234 570 237 Z"/>
   </g>
  </svg>
 </h1>
 </div>
 </div>
 <div className="wall" aria-hidden={!back}>
 {shots.slice(0,count).map(({n,...style},i)=>{
   const out=leaving||i<count-12
   return <button key={n} className={out?'out':''} style={{...style,zIndex:i+1,transitionDelay:leaving?Math.max(0,i-8)*31+'ms':'0ms'} as CSSProperties} title={captions[n]} aria-label={captions[n]} tabIndex={out?-1:0} onClick={()=>open(n)}><Tile n={n}/></button>
 })}
 </div>
 </>
}
