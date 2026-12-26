import {stoneCenter} from './goldsmith'
import {useId} from 'react'
import type {Part} from '../modules/garments'
import {tint} from './SurfaceFinish'
type Piece=NonNullable<Part['pieces']>[number]
export function PieceArt({piece:b}:{piece:Piece}){
 const id='piece'+useId().replace(/[^a-z0-9]/gi,'')
 if(b.combine)return <polygon points={b.points.join(' ')} fill="transparent" stroke="#81673a" strokeWidth=".35" strokeDasharray="1 .65"/>
 return <g style={{filter:'drop-shadow(.6px 1px '+b.shadow/32+'px rgba(12,10,8,'+b.shadow/125+'))'}}>
 <defs><radialGradient id={id} cx=".32" cy=".25" r=".84">{[1,.42,0,-.55,.23].map((n,i)=><stop key={i} offset={[0,.17,.46,.87,1][i]} stopColor={tint(b.color,n*b.gloss/100)}/>)}</radialGradient>
 <linearGradient id={id+'m'} x2="86%" y2="55%">{[-.6,.25,.92,-.24,.04,.8,-.52].map((n,i)=><stop key={i} offset={i/6} stopColor={tint(b.color,n*b.gloss/100)}/>)}</linearGradient></defs>
 <polygon points={b.points.join(' ')} fill={'url(#'+id+(['金属','银片','拉丝金'].includes(b.material)?'m':'')+')'} stroke={tint(b.color,-.38)} strokeWidth=".35"/>
 {b.mount?.custom&&<g fill="none" stroke="#ffffff8a" strokeWidth={b.depth!*.021}>
 {b.points.map(([x,y],i)=>{
  if(i%2)return null
  const [u,v]=stoneCenter(b),scale=b.mount!.custom!.table/100
  const [x2,y2]=b.points[(i+2)%32]
  return <polyline key={i} points={[[x,y],[u+(x-u)*scale,v+(y-v)*scale],[u+(x2-u)*scale,v+(y2-v)*scale]].join(' ')}/>
 })}</g>}
 {b.mount&&<g stroke={b.mount.metal} fill={b.mount.metal}><polygon fill="none" strokeWidth={b.mount.claws?.7:1.4} points={b.points.join(' ')}/>
 {Array.from({length:b.mount.claws},(_,i)=>{
  const [x,y]=b.points[Math.round(i*32/b.mount!.claws)]
  return <circle key={i} cx={x} cy={y} r={b.depth!*.09}/>
 })}</g>}
 </g>
}
