import {connectors} from './railConnections'
import {sweptOutline,projectedStrands} from './railSweep'
import {layout,pattern as railPattern,oval,line,widthAt} from './rails'
import {wirePath,bandPath} from './contour'
import {ringZoom,layoutRing,bandScale} from '../contracts/ringSeats'
import {catalogProof} from './JewelryLibrary'
import {Workbench} from './Workbench'
import {chainOf,linkLayout} from './LinkPath'
import {PieceArt} from './PieceArt'
import {tint} from './SurfaceFinish'
import {useState,useId,useRef} from 'react'
import {cuts,accessories,pattern,type Part} from '../modules/garments'
import './catalog.css'

type Settings=NonNullable<Part['jewel']>
type Design=Pick<Part,'rails'|'earPath'|'band'|'prongs'|'setting'|'ringSet'|'catalogModel'|'photo'|'chain'|'color'|'label'|'jewel'|'pieces'>
const defaults:Settings={shape:'圆形',accent:'#eee6d9',weight:1}
export function Jewel({a,native=false}:{a:Design,native?:boolean}){
 const id=useId().replace(/[^a-zA-Z0-9]/g,'')
 const accent=a.jewel?.accent??defaults.accent
 return <g transform={!native&&a.ringSet?'scale('+ringZoom(a)+')':undefined}><defs>
 <linearGradient id={'metal'+id} gradientUnits="userSpaceOnUse" x1="-42" y1="-32" x2="41" y2="29">
 {[-.55,-.17,.38,.9,.17,-.46,-.12,.59,.1,-.32,.38,.88,-.12,-.5,.33].map((t,i)=><stop key={i} offset={i/14} stopColor={tint(a.color,t)}/>)}</linearGradient>
 <radialGradient id={'stone'+id} cx=".34" cy=".3" r=".74">{[.97,.3,0,-.22,-.58,.12].map((t,i)=><stop key={i} offset={[0,.16,.34,.64,.88,1][i]} stopColor={tint(accent,t)}/>)}</radialGradient>
 </defs>{a.catalogModel?<image x="-50" y="-50" width="100" height="100" href={catalogProof(a)}/>:!a.photo&&(a.rails||a.label!=='自制首饰')&&<Ornament a={a} id={id}/>}{a.pieces?.map(b=><PieceArt key={b.id} piece={b}/>)}</g>
}
function Ornament({a,id}:{a:Design,id:string}){
 const c='url(#metal'+id+')',j=a.jewel??defaults,k=j.weight,label=a.label
 const gem=(x:number,y:number,r:number)=><g transform={'translate('+x+' '+y+') scale('+r/10+')'} stroke={c} strokeWidth={2*k} fill={'url(#stone'+id+')'}>
 {j.shape==='圆形'?<circle r="9"/>:<path d={j.shape==='菱形'?'M0 -11L9 0 0 11 -9 0Z':'M0 -12Q17 10 0 10Q-17 10 0 -12Z'}/>}
 <path d="M-4 -1L-1 -5" stroke="#fff9" strokeWidth="1.5" strokeLinecap="round"/></g>
 if(a.rails){
  const items=layout(a.rails,label)
  return <>{items.map(item=>connectors(items,item).map(({from,to,radius},k)=>
   <path key={[item.i,item.side,k].join()} data-rail={item.i} data-ear={item.side?item.side*22:undefined} data-join={k} d={line([from,to])} stroke={item.row.color??c} strokeWidth={radius*2} strokeLinecap="round"/>
  ))}{items.map(item=>{
  const {i,row,path,side,scale}=item,paint=row.color??c
  const key=i+'#'+side,attr={'data-ear':side?22*side:undefined,'data-rail':i}
  if(row.mode==='圆线'||row.mode==='扁带'){
   if(row.braid)return <g key={key} {...attr}>{projectedStrands(item,paint).map(({d,color},j)=><path key={j} fill={color} stroke={color} strokeWidth=".06" d={d}/>)}</g>
   if(row.section||row.profile||row.endProfile||row.turns||row.loft)return <path key={key} {...attr} d={sweptOutline(item)} fill={paint} stroke={paint} strokeWidth=".08"/>
   const points=path.getPoints(120),width=2*row.radius*scale*row.scale
   return <g key={key} {...attr} fill="none" stroke={paint} strokeLinecap="round">{row.widths?
    points.slice(1).map((p,j)=><path key={j} d={line([points[j],p])} strokeWidth={width*widthAt(row,(j+.5)/120)}/>):
    <path d={line(points)} strokeWidth={width}/>}</g>
  }
  const {rx,ry,radius,instances}=railPattern(item)
  const inks=[paint,...row.repeatColors??[]]
  return <g key={key} {...attr}>{row.mode==='串珠'&&<path d={line(path.getPoints(120))} fill="none" stroke={paint} strokeWidth={radius*.24}/>}{instances.map(({center,q},j)=>row.mode==='串珠'?
   <circle key={j} cx={center.x} cy={-center.y} r={radius} fill={inks[(row.reverseFrame?instances.length-1-j:j)%inks.length]}/>:
   <path key={j} data-link={j} d={line(oval(rx,ry,row.motif).map(v=>v.applyQuaternion(q).add(center)))+'Z'} fill="none" stroke={inks[(row.reverseFrame?instances.length-1-j:j)%inks.length]} strokeWidth={2*radius}/>)}</g>
 })}</>
 }
 if(label==='胸针')return <g fill={c} stroke="#0003">{[0,60,120].map(v=><ellipse key={v} rx={14*k} ry={48} transform={'rotate('+v+')'}/>)}{a.jewel?gem(0,0,13):gem(0,0,10)}</g>
 const drop=a.earPath
 if(drop&&label==='耳坠')return <g fill={c}>{[-1,1].map(side=>{
  const [x,y]=drop.nodes.at(-1)!
  return <g key={side} data-ear={22*side}><g transform={'translate('+22*side+' -32)'}>
   {drop.post!==false&&<circle r="4"/>}<path d={wirePath(drop,side)} stroke={c} strokeWidth={2*drop.wire} fill="none" strokeLinecap="round"/>
   {drop.stone>0&&gem(drop.mirror?side*x:x,y,drop.stone)}
  </g></g>
 })}</g>
 if(label==='耳钉'||label==='耳坠')return <g fill={c}>{[-22,22].map(x=><g key={x} data-ear={x}>{label==='耳坠'?<><circle cx={x} cy="-32" r="6" stroke="#422b193d"/><path d={'M'+x+' -30v39'} stroke={c} strokeWidth={k*2}/>{gem(x,20,16)}</>:a.jewel?gem(x,0,17):<circle cx={x} r={16}/>}</g>)}</g>
 if(label==='吊坠')return <g><ellipse cy="-32" rx="7" ry="11" stroke={c} strokeWidth={k*4} fill="none"/>{gem(0,9,30)}</g>
 if(label==='发箍')return <g stroke={c} fill="none" strokeWidth={14*k}><path d="M-38 35 C-65 -65 65 -65 38 35"/>{a.jewel&&gem(25,-22,10)}</g>
 const chain=chainOf(a)
 if(chain){
  const {links,rx,ry,wire,charm}=linkLayout(chain,label!=='项链',k)
  return <g stroke={c} fill="none" strokeWidth={wire*2}>
   {links.map(({x,y,turn,tilt},i)=><g key={i} transform={'translate('+x+' '+(-y)+') rotate('+(-turn*180/Math.PI)+')'}>
    {(chain.style==='双环'?[-1,1]:[0]).map(s=><ellipse key={s} rx={rx} ry={ry*Math.cos(tilt)} cy={s*wire*Math.sin(tilt)}/>)}
   </g>)}
   {charm&&<><circle cx={charm.x} cy={-charm.y+1.8} r={2.4}/>{gem(charm.x,-charm.y+10.9,7.7)}</>}
  </g>
 }
 if(a.band){
  const t=83*a.band.thickness/(a.band.diameter+2*a.band.thickness)
  return <g>{a.band.contour?<path d={bandPath(a.band)} fill={c} fillRule="evenodd"/>:<circle r={41.5-t/2} fill="none" stroke={c} strokeWidth={t}/>}{a.ringSet?layoutRing(a).seats.map(s=>{
   const u=100*bandScale(a.band!),r=u*s.r
   const cut=s.custom,table=(cut?.table??52)/100,crown=(cut?.crown??38)/100,depth=(cut?.pavilion??70)/100
   const xs=cut?.radii.map((n,i)=>n*r*Math.cos(i*Math.PI/4)/100)
   const left=xs?Math.min(...xs):-r,right=xs?Math.max(...xs):r
   return <g key={s.i} transform={'rotate('+s.angle*180/Math.PI+') translate(0 '+(-s.center*u)+')'}>
   <path d={`M${-r} 0 L${-.5*r} ${r} H${.5*r} L${r} 0Z`} fill={c}/>
   <path d={`M${left} 0 L${left*table} ${-crown*r} H${right*table} L${right} 0 L0 ${depth*r} Z`} fill={s.color} stroke={c} strokeWidth={r*.1}/>
   <path d={`M${.86*left} 0 H${.86*right} M0 ${depth*r} L${table*.86*right} ${-crown*r}`} stroke="#fff9" strokeWidth={r*.085}/>
  </g>
 }):(a.jewel||a.prongs)&&gem(0,-36,10)}</g>
 }
 const width=label==='戒指'?12:label==='手镯'?16:8
 return <g><circle r={36} fill="none" stroke={c} strokeWidth={width*k} strokeDasharray={label==='脚链'?'5 3':'none'}/>{a.jewel&&gem(0,-36,10)}</g>
}
export function Catalog({kind,active,choose}:{kind:'cut'|'jewel',active:string,choose:(k:number,label:string)=>void}){
 const clothing=kind==='cut'
 const [category,pick]=useState('全部'),[query,type]=useState('')
 const groups=clothing?['上装','上装','上装','上装','上装','上装','连衣裙','上装','下装','下装','外套','外套']:['胸颈','耳饰','胸颈','头饰','手足','手足','手足','耳饰','手足','胸颈']
 const filter=(label:string,i:number)=>(category==='全部'||groups[i]===category)&&label.includes(query.trim())
 return <><div className="catalogFilters">
 <input type="search" aria-label={clothing?'查找版型':'查找首饰'} placeholder={clothing?'搜索版型或袖型':'搜索首饰'} value={query} onChange={e=>type(e.target.value)}/>
 {['全部',...new Set(groups)].map(g=><button key={g} className={g===category?'sel':''} onClick={()=>pick(g)}>{g}</button>)}
 {!(clothing?cuts:accessories).some(filter)&&<p>当前分类没有匹配项。</p>}</div>
 <div className="catalog">{(clothing?cuts:accessories).map((label,i)=>filter(label,i)&&<button key={label} aria-pressed={clothing?active==='cut'+i:undefined} onClick={()=>choose(i,label)}>
 {clothing?<svg viewBox="-0.04 0 1.08 1.04">{pattern(i).regions.slice(0,3).map((r,k)=><polygon key={k} points={r.outline.map(x=>x.join(',')).join(' ')} fill={k?'#999691':'#c8c4bd'} stroke="#76736f" strokeWidth=".008"/>)}{i!==8&&i!==9&&<path d="M.375 .075Q.5 .29 .625 .075" fill="#fff" stroke="#76736f" strokeWidth=".02"/>}</svg>:<svg viewBox="-58 -58 116 116"><Jewel a={{label,color:'#998062'}}/></svg>}
 {label}{clothing?'':' ＋'}</button>)}</div></>
}
export function PinView({pin,urls,id,onPaint}:{pin:Part,urls:Record<string,string>,id?:string,onPaint?:(part:Part,canvas:HTMLCanvasElement)=>void}){
 const svg=useRef<SVGSVGElement>(null)
 return <><Workbench svg={svg} urls={urls} part={pin} onPaint={onPaint}/>
 <svg ref={svg} id={id} width="100%" height="100%" viewBox="-50 -50 100 100">
 {pin.photo&&pin.sourceAsset&&<image x="-50" y="-50" width="100" height="100" href={urls[pin.sourceAsset]}/>}
 <Jewel a={pin}/></svg></>
}
export function JewelDetail({a,urls,save,download}:{a:Part,urls:Record<string,string>,save:(v:Partial<Part>)=>void,download:()=>void}){
 const [color,tint]=useState(a.color),[jewel,configure]=useState(a.jewel)
 const [verified,verify]=useState(a.widthMm?.status==='confirmed'),[origin,source]=useState(a.widthMm?.status==='confirmed'?a.widthMm.source:'')
 const [width,size]=useState(String(a.widthMm?.value??''))
 const settings=jewel??defaults
 const valid=width===''||(/^\d{1,4}(\.\d{1,2})?$/.test(width)&&Number(width)>0)
 const shapes:Settings['shape'][]=['圆形','菱形','水滴']
 return <div className="jewelRoom"><div><div className="proofSurface"><PinView id="jewel-detail" urls={urls} pin={{...a,color,jewel}}/></div>
 <button onClick={download}>导出当前详图 PNG</button></div>
 <div><h3>{a.label}　/　{a.catalogModel?'模型预览':'正视图'}</h3>
 <fieldset disabled={a.locked}>
 {!a.catalogModel&&!a.photo&&<><div className="row">{shapes.map(shape=><button key={shape} className={jewel?.shape===shape?'sel':''} onClick={()=>configure({...settings,shape})}>{shape}</button>)}</div>
 <div className="row"><label>主体色<input type="color" value={color} onChange={e=>tint(e.target.value)}/></label><label>点缀色<input type="color" value={settings.accent} onChange={e=>configure({...settings,accent:e.target.value})}/></label></div>
 <label>线宽　{settings.weight.toFixed(2)} ×<input type="range" min=".5" max="1.5" step=".05" value={settings.weight} onChange={e=>configure({...settings,weight:+e.target.value})}/></label>
 </>}
 <label>目标总宽（mm）<input value={width} placeholder="待确认" inputMode="decimal" onChange={e=>{size(e.target.value);verify(false)}}/></label>
 {width&&<label><input type="checkbox" checked={verified} onChange={e=>verify(e.target.checked)}/>已核对实物或规格单</label>}
 {verified&&width&&<input aria-label="尺寸来源" placeholder="填写实物测量或规格单来源" maxLength={100} value={origin} onChange={e=>source(e.target.value)}/>}
 <p>{!valid?'请填正数，最多四位整数和两位小数。':a.locked?'图层已锁定，仅供查看。':'宽度仅用于询价，不改变画布比例。'}</p>
 <div className="row">{!a.catalogModel&&!a.photo&&<button onClick={()=>configure(undefined)}>基础造型</button>}
 <button className="primary" disabled={!valid||!!width&&verified&&!origin.trim()} onClick={()=>save({color,jewel,widthMm:width?{value:Number(width),source:verified?origin.trim():'用户输入',datum:'正视图总宽',status:verified?'confirmed':'estimated'}:null})}>应用修改</button></div>
 </fieldset></div></div>
}
