import {type Seat,stoneId,closestSeats} from '../contracts/ringSeats'
export function stoneMap(seats:Seat[],selected='M',pick?:(id:string)=>void){
 const radius=seats[0].base
 const span=Math.max(6,...seats.map(s=>Math.abs(s.angle*radius)+s.outer))
 const height=Math.max(3.6,...seats.map(s=>Math.abs(s.shift)+s.outer))
 const unit=320/(2*span)
 return <svg aria-label="戒臂展开放样图" style={{width:'100%',background:'#f7f5f1',borderRadius:8}} viewBox={[-172,-height*unit-9,344,2*height*unit+18].join(' ')} xmlns="http://www.w3.org/2000/svg">
 <path d="M-168 0H168" stroke="#b0a797" strokeDasharray="3 4"/>
 {seats.map(s=>{
  const id=stoneId(s),x=s.angle*radius*unit,y=s.shift*unit,r=s.r*unit
  const rgb=[1,3,5].map(i=>parseInt(s.color.slice(i,i+2),16))
  return <g key={id} onClick={()=>pick?.(id)} style={{cursor:pick?'pointer':'default'}} transform={'translate('+x+' '+y+')'}>
   <title>{id+' · '+(2*s.r).toFixed(2)+' mm · '+s.color}</title>
   <circle r={r} fill={s.color} stroke={pick&&selected===id?'#d95319':'#625a48'} strokeWidth={pick&&selected===id?2.2:.65}/>
   <text dominantBaseline="central" textAnchor="middle" fontSize={Math.min(12,r*2.65/id.length)} fill={(rgb[0]+2*rgb[1]+rgb[2])/4>149?'#181818':'white'}>{id}</text>
  </g>
 })}
 </svg>
}
export function stoneNotes(seats:Seat[]){
 const near=closestSeats(seats)
 return near?near.a+' 与 '+near.b+' 最近 · 预留范围间距 '+near.gap.toFixed(2)+' mm':'仅主石'
}
export function stoneSvg(seats:Seat[]){
 // Generate standalone vector output with the same coordinates and codes.
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const radius=seats[0].base
 const span=Math.max(6,...seats.map(s=>Math.abs(s.angle*radius)+s.outer))
 const height=Math.max(3.6,...seats.map(s=>Math.abs(s.shift)+s.outer))
 svg.setAttribute('viewBox',[-span-1,-height-1,2*span+2,2*height+2].join(' '))
 for(const s of seats){
  const c=document.createElementNS(svg.namespaceURI,'circle'),t=document.createElementNS(svg.namespaceURI,'text')
  const x=String(s.angle*radius),y=String(s.shift)
  for(const [k,v] of Object.entries({cx:x,cy:y,r:String(s.r),fill:s.color,stroke:'#403929','stroke-width':'.04'}))c.setAttribute(k,v)
  for(const [k,v] of Object.entries({x,y,'font-size':String(s.r*2.6/stoneId(s).length),'text-anchor':'middle','dominant-baseline':'central',fill:'black',stroke:'white','stroke-width':'.035','paint-order':'stroke'}))t.setAttribute(k,v)
  t.textContent=stoneId(s);svg.append(c,t)
 }
 return new XMLSerializer().serializeToString(svg)
}
