import {useRef,useState,type PointerEvent} from 'react'
import {fringeStyles,drapeWeaves,drapeKinds,drapeSchema,type Batch,type Drape,type Project} from '../contracts'
import {uid} from '../modules/garments'
import {followEdges,independent,releaseChildren} from '../modules/design-engine'
import {MotifPad} from './MotifPad'
import {petalPanels,reattach,type Flaps,type Profile} from './petalPanels'
import {alongEdge,cutSections,cutSource,edges,type Trim} from './edgeTrim'
import {strandPath} from '../modules/surface'
import {BlenderDesk} from './BlenderDesk'
import {Canvas} from './Canvas'
import {unpackProject} from '../modules/project-delivery'
import {transformLayer,body,drapeOps,newLayer,sampleDrape,startDraft,type Draft,type Knot} from './drapeDraft'
import './drapes.css'

type Brush=Drape['kind']|'衣身'
type Session={kind:Brush,nodes:Knot[]}
type Gesture={pointer:number,start:Knot,mode:'draw'|'move'|'point',original:Knot[],node:number}
type Props={p:Project,urls:Record<string,string>,preview:(ops:Batch['operations'])=>Project,apply:(ops:Batch['operations'])=>boolean}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const delta=(a:Knot,b:Knot)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const point=(e:PointerEvent<SVGSVGElement>):Knot=>{
 const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
 return [clamp(q.x/600),clamp(q.y/600),1]
}
function guide(nodes:Knot[],polygon:boolean){
 if(!nodes.length)return ''
 const curve=nodes.length>1&&!polygon?strandPath(nodes):null
 const path=curve?Array.from({length:121},(_,i)=>curve.at(i/120)):nodes
 return 'M'+path.map(([x,y])=>x*600+' '+y*600).join('L')+(polygon&&nodes.length>2?'Z':'')
}
export function DrapeEditor({p,urls,preview,apply}:Props){
 const [history,record]=useState<Draft[]>(()=>[startDraft(p)])
 const draft=history[history.length-1],layers=draft.layers
 const [side,turn]=useState<Drape['side']>('front')
 const [selected,pick]=useState(layers.slice().reverse().find(l=>l.side==='front')?.id)
 const [panel,mark]=useState(-1)
 const rings=cutSections(draft.template,side)
 const cut=rings[panel]?cutSource(draft.template,side,panel,draft.color):undefined
 const active=cut?undefined:layers.find(l=>l.id===selected&&l.side===side)
 const [index,select]=useState(0)
 const [edgeMode,traceEdge]=useState(false),[edgeCount,steps]=useState(1),[backwards,reverse]=useState(false)
 const [profile,sketch]=useState<Profile>([[1,.28],[.75,.9],[.54,.56],[.31,1],[0,.3]])
 const [petals,arrange]=useState<Flaps>({style:'花瓣',count:4,length:.1,stagger:.3,inward:false})
 const [pen,draw]=useState<Session>()
 const [ghost,trace]=useState<Knot[]>()
 const [clean,show]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 const [library,store]=useState<Drape[]>([])
 const [source,borrow]=useState(0)
 const [error,warn]=useState('')
 const drag=useRef<Gesture|null>(null)
 const simple=draft.template.sections?.length===1&&!draft.template.panelRoles&&!draft.template.assembly&&!draft.template.photoFit&&draft.template.sections[0].length<=64?draft.template.sections[0]:undefined
 const ops=drapeOps(p,draft)
 const current=pen?.nodes??cut?.nodes??active?.nodes??[],nodes=ghost??current
 const kind=pen?.kind??cut?.kind??active?.kind
 const polygon=kind==='叠片'||kind==='衣身'
 const focus=Math.min(index,nodes.length-1)
 const sourceEdge=cut??(edgeMode&&active?.kind==='叠片'&&active.visible?active:undefined)
 const traceable=!!sourceEdge&&!pen
 const last=traceable?(focus+(backwards?-1:1)*Math.min(edgeCount,current.length)+current.length)%current.length:0
 function addPetals(){
  if(!traceable||!sourceEdge)return
  try{
   const added=petalPanels(sourceEdge,focus,last,backwards,{...petals,profile})
   if(change({...draft,layers:[...layers,...added]},added.at(-1)!.id)){mark(-1);traceEdge(false)}
  }catch(e){warn((e as Error).message)}
 }
 function restoreFollow(){
  if(!sourceEdge)return
  try{
   const result=reattach(layers,sourceEdge,focus,last,backwards,petals.count)
   if(change({...draft,layers:result.layers},result.ids[0])){mark(-1);traceEdge(false)}
  }catch(e){warn((e as Error).message)}
 }
 function addBorder(kind:Trim){
  if(!traceable||!sourceEdge)return
  try{
   const layer=alongEdge(sourceEdge,focus,last,backwards,kind)
   if(change({...draft,layers:[...layers,layer]},layer.id))traceEdge(false)
  }catch(e){warn((e as Error).message)}
 }
 function choose(id?:string){mark(-1);traceEdge(false);steps(1);pick(id);select(0);show(false);warn('')}
 function change(next:Draft,id=active?.id){
  if(next.layers.length>20){warn('最多 20 层，可先删除不用的层。');return false}
  try{next={...next,layers:followEdges(next.layers,next.template)}}
  catch(e){warn((e as Error).message);return false}
  record(h=>[...h.slice(-49),next]);warn('')
  if(id!==active?.id)choose(id)
  return true
 }
 function update(patch:Partial<Drape>){
  if(!active)return
  const layer={...active,...patch}
  if(active.follow&&patch.nodes&&(active.nodes.length!==patch.nodes.length||
    active.nodes.slice(0,active.follow.pins).some(([x,y],i)=>x!==layer.nodes[i][0]||y!==layer.nodes[i][1]))){
   warn('这片的挂边跟随原边。可以修改自由端，移动整片或增删节点前请先解除跟随。');return
  }
  const parse=drapeSchema.safeParse(layer)
  if(!parse.success){warn(parse.error.issues[0].message);return}
  change({...draft,layers:layers.map(v=>v===active?layer:v)})
 }
 function begin(kind:Brush){
  mark(-1);traceEdge(false)
  if(kind==='衣身')turn('front')
  draw({kind,nodes:[]});select(0);warn('');show(false)
 }
 function finish(){
  if(!pen)return
  try{
   const points=pen.nodes.slice()
   if(polygon&&points.length>3&&delta(points[0],points[points.length-1])<.013)points.pop()
   if(pen.kind==='衣身'){
    const template=body(points.map(([x,y])=>[x,y]))
    change({...draft,template});choose()
   }else{
    const layer=newLayer(pen.kind,side,points)
    if(!change({...draft,layers:[...layers,layer]},layer.id))return
   }
   draw(undefined)
  }catch(e){warn((e as Error).message)}
 }
 function start(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary||e.button!==0||clean||drag.current)return
  const q=point(e),target=e.target as SVGElement,node=Number(target.dataset.node??-1)
  if(cut){
   if(node>=0)select(node)
   else if(target.dataset.edge!==undefined){
    select(+target.dataset.edge);steps(1);reverse(false)
   }
   return
  }
  const mode=node>=0?'point':pen?'draw':'move'
  if(mode==='move'&&(!active||!target.dataset.move))return
  if(mode==='draw'&&current.length>=64){warn('每条路径最多 64 点。');return}
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={pointer:e.pointerId,start:q,mode,original:current,node}
  if(mode==='draw'){trace([...current,q]);select(current.length)}
  if(mode==='point')select(node)
  warn('')
 }
 function move(e:PointerEvent<SVGSVGElement>,end=false){
  const d=drag.current
  if(!d||d.pointer!==e.pointerId)return
  const q=point(e)
  let next:Knot[]
  if(d.mode==='draw'){
   next=ghost??[...d.original,d.start]
   if(next.length<64&&delta(q,next[next.length-1])>.032)next=[...next,q]
  }else if(d.mode==='point'){
   next=d.original.map((a,i)=>i===d.node?[q[0],q[1],a[2]]:a)
  }else{
   const shift=(k:0|1)=>Math.max(-Math.min(...d.original.map(a=>a[k])),Math.min(1-Math.max(...d.original.map(a=>a[k])),q[k]-d.start[k]))
   const dx=shift(0),dy=shift(1)
   next=d.original.map(([x,y,w])=>[x+dx,y+dy,w])
  }
  if(!end){trace(next);return}
  drag.current=null;trace(undefined)
  if(d.mode!=='draw'&&delta(q,d.start)<.001)return
  if(pen)draw({...pen,nodes:next})
  else update({nodes:next})
 }
 function alterPoints(add:boolean){
  if(!current.length)return
  const r=current.slice()
  const i=!polygon&&focus===r.length-1?focus-1:focus
  if(add&&i>=0){
   const a=r[i],b=r[(i+1)%r.length]
   r.splice(i+1,0,a.map((x,k)=>(x+b[k])/2) as Knot);select(i+1)
  }else if(!add){r.splice(focus,1);select(Math.max(0,focus-1))}
  if(pen)draw({...pen,nodes:r})
  else update({nodes:r})
 }
 function example(coat:boolean){
  const d=sampleDrape(coat)
  turn('front');change(d);choose(d.layers.slice().reverse().find(l=>l.side==='front')?.id);show(true)
 }
 function undo(){
  if(pen){draw({...pen,nodes:pen.nodes.slice(0,-1)});warn('');return}
  if(history.length<=1)return
  const prev=history[history.length-2]
  record(history.slice(0,-1))
  choose(prev.layers.find(v=>v.id===selected&&v.side===side)?.id??prev.layers.slice().reverse().find(v=>v.side===side)?.id)
 }
 function save(){
  try{preview(ops);if(!apply(ops))warn('未写入，请检查版本、衣片锁定及装饰位置。')}
  catch(e){warn((e as Error).message)}
 }
 function duplicate(mirror:boolean,flip=false){
  if(!active)return
  const layer:Drape={...independent(active),id:uid(),visible:true,side:flip?(side==='front'?'back':'front'):side,
   angle:mirror?-active.angle:active.angle,nodes:active.nodes.map(([x,y,w])=>[mirror?1-x:x,y,w])}
  if(change({...draft,layers:[...layers,layer]},layer.id))turn(layer.side)
 }
 async function readLibrary(file:File){
  try{
   store([]);borrow(0)
   if(file.size>33*1024*1024)throw Error('工程文件超过 33 MiB')
   const {project}=await unpackProject(new Uint8Array(await file.arrayBuffer()))
   if(!project.drapes?.length)throw Error('这个工程没有立体叠搭。')
   store(project.drapes);warn('')
  }catch(e){warn((e as Error).message)}
 }
 function insert(){
  const l: Drape={...independent(library[source]),id:uid(),side,visible:true}
  if(change({...draft,layers:[...layers,l]},l.id))choose(l.id)
 }
 function transform(factor:number,degrees=0){
  try{if(active)update(transformLayer(active,factor,degrees))}
  catch(e){warn((e as Error).message)}
 }
 function order(direction:number){
  const next=layers.slice(),i=next.indexOf(active!)
  let j=i+direction
  while(next[j]&&next[j].side!==side)j+=direction
  if(!next[j])return
  next.splice(i,1);next.splice(j,0,active!)
  change({...draft,layers:next})
 }
 const visible=layers.filter(l=>l.side===side)
 let display=layers
 if(ghost&&active&&!active.follow&&!pen&&layers.some(l=>l.follow)){
  const edited=drapeSchema.safeParse({...active,nodes:ghost})
  if(edited.success){
   try{display=followEdges(layers.map(l=>l===active?edited.data:l),draft.template)}
   catch{/* Keep the last valid contour while the pointer crosses a boundary. */}
  }
 }
 const drawing={...p,template:draft.template,drapes:display,parts:p.parts.map(a=>a.id==='zone0'?{...a,color:draft.color}:a)}
 function edgeControls(){
  return <div className="edgeTools">
   <div className="dRow">第 {focus+1} 点 → 第 {last+1} 点
    <button aria-pressed={backwards} onClick={()=>reverse(!backwards)}>反向选边</button>
    <button disabled={current.length>=64} onClick={()=>steps(current.length)}>整圈</button>
   </div>
   {slider('连续边数',Math.min(edgeCount,current.length),steps,1,Math.min(current.length,63))}
   <div className="dRow">{(['流苏','绒边','褶带'] as const).map(k=><button key={k} disabled={layers.length>=20} onClick={()=>addBorder(k)}>沿边加{k}</button>)}</div>
   <details className="petalTools"><summary>沿边铺片 · 花瓣、尖羽或自绘</summary>
    <div className="dRow">{(['花瓣','尖羽','自绘'] as const).map(style=><button key={style} aria-pressed={petals.style===style} onClick={()=>arrange({...petals,style})}>{style}</button>)}
    <label><input type="checkbox" checked={petals.inward} onChange={e=>arrange({...petals,inward:e.target.checked})}/> 向内铺</label></div>
    {petals.style==='自绘'&&<MotifPad points={profile} change={sketch} guide={'沿'+(side==='front'?'正面':'背面')+'第'+(cut?panel+1:visible.indexOf(active!)+1)+(cut?'片':'层')+'从第'+(focus+1)+'点到第'+(last+1)+'点'+(backwards?'逆向':'')+(petals.inward?'向内':'')+'加'+petals.count+'片自绘叠片，垂长'+Number((petals.length*100).toFixed(1))+'%，错落'+Math.round(petals.stagger*100)+'%'}/>}
    {slider('片数',petals.count,count=>arrange({...petals,count}),1,8)}
    {slider('垂长',petals.length*100,n=>arrange({...petals,length:n/100}),3.5,32,.5,'%')}
    {slider('长短错落',petals.stagger*100,n=>arrange({...petals,stagger:n/100}),0,75,1,'%')}
    <button onClick={restoreFollow}>接回已有 {petals.count} 片</button>
    <small>新片默认跟随原边。旧稿可按原方向和片数接回，重合不唯一时不修改。</small>
    <button disabled={layers.length+petals.count>20} onClick={addPetals}>添加 {petals.count} 片{petals.style}</button>
    <small>按边长分段，单片可继续改形。还可加 {20-layers.length} 层。</small>
   </details>
   <small>点选起点，橙线标出所选边。生成独立一层，之后可单独改形。</small>
  </div>
 }
 function slider(name:string,value:number,action:(n:number)=>void,min:number,max:number,step=1,suffix=''){
  return <label className="dRange">{name}<input type="range" min={min} max={max} step={step} value={value} aria-label={name} onChange={e=>action(+e.target.value)}/><span>{Math.round(value*10)/10}{suffix}</span></label>
 }
 return <div className="drapeEditor">
 <div className="dMain">
  <div className="dRow">
   {(['front','back'] as const).map(s=><button key={s} disabled={!!pen} aria-pressed={side===s} onClick={()=>{turn(s);choose(layers.slice().reverse().find(l=>l.side===s)?.id)}}>{s==='front'?'正面':'背面'}</button>)}
   <button disabled={!!pen} aria-pressed={clean} onClick={()=>show(!clean)}>{clean?'显示节点':'隐藏节点'}</button>
   <button disabled={pen?!current.length:history.length===1} onClick={undo}>{pen?'退一点':'撤回一步'}</button>
   <BlenderDesk disabled={!!pen} p={drawing} urls={urls}/>
   <button className="primary" disabled={!!pen||!ops.length} onClick={save}>应用到作品</button>
  </div>
  <div className={'dBoard'+(clean?' plain':'')+(pen?' drawing':'')}>
   {pen?.kind!=='衣身'&&<Canvas p={drawing} zoom={100} side={side} clean selected="" select={()=>{}} move={()=>{}} urls={urls}/>}
   {!clean&&<svg className="dHandles" viewBox="0 0 600 600" onPointerDown={start} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onPointerCancel={()=>{drag.current=null;trace(undefined)}}>
    <path d={guide(nodes,polygon)} stroke="#fff" strokeWidth={3.5} fill="none" pointerEvents="none"/>
    <path d={guide(nodes,polygon)} stroke="#164842" strokeWidth={1.7} strokeDasharray={pen?'6 4':undefined} fill={polygon?'#365a5212':'none'} pointerEvents="none"/>
    {cut&&nodes.map(([x,y],i)=>{
     const [a,b]=nodes[(i+1)%nodes.length]
     return <line key={i} data-edge={i} x1={600*x} y1={600*y} x2={600*a} y2={600*b} stroke="transparent" strokeWidth={15} style={{cursor:'pointer'}}/>
    })}
    {!pen&&!cut&&<path data-move="1" d={guide(nodes,polygon)} stroke="transparent" strokeWidth={18} fill={polygon?'transparent':'none'} style={{cursor:'move'}}/>}
    {traceable&&sourceEdge&&<polyline points={edges(sourceEdge,focus,last,backwards).map(([x,y])=>600*x+','+600*y).join(' ')} pointerEvents="none" stroke="#e47030" strokeWidth="6" strokeLinejoin="round" fill="none"/>}
    {nodes.map(([x,y],i)=><circle key={i} data-node={i} cx={x*600} cy={y*600} r={i===focus?7:5.5} strokeWidth={2} fill={i===focus?'#ffbd63':'white'} stroke="#134d46" style={{cursor:cut?'pointer':'grab'}}/>)}
   </svg>}
  </div>
  <div className="dNote" role="status">{error?<b>{error}</b>:cut?'点击原裁片的一条边，或选择起点和连续边数。只会新增独立饰边，原裁片和缝线保留。':pen?'点按落点，或按住划线。拖动圆点修形。'+(polygon?'完成后自动封口，请勿交叉。':'按完成生成，可逐点改宽。'):draft.template!==p.template?'将替换衣身、裁片材质和原分色。其他装饰与整件面料保留，提交前会校验。':'拖线移动整层，拖圆点改形。沿边饰片可跟随原边，解除后可自由移动。'}</div>
 </div>
 <div className="dTools">
  <h3>自由造型 <small>{layers.length} / 20 层</small></h3>
  {!pen?<><div className="dRow dBrush">{drapeKinds.map(k=><button key={k} disabled={layers.length>=20} onClick={()=>begin(k)}>＋{k}</button>)}</div>
  <div className="dRow"><button onClick={()=>begin('衣身')}>空白画衣身</button><button onClick={()=>input.current?.click()}>从工程借一层</button>
  {simple&&<button onClick={()=>{begin('衣身');draw({kind:'衣身',nodes:simple.map(([x,y])=>[x,y,1])})}}>改衣身</button>}
  <input type="file" aria-label="选择叠搭工程" hidden accept=".weaveme" ref={input} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void readLibrary(file)}}/><label>衣身色 <input disabled={!!p.textile} type="color" value={draft.color} onChange={e=>change({...draft,color:e.target.value})}/></label></div>
  {!!rings.length&&<div className="edgeTools">
   <div className="dRow"><button aria-pressed={!!cut} onClick={()=>{
    if(cut){choose(selected);return}
    mark(0);select(0);steps(1);traceEdge(false);reverse(false);show(false);warn('')
   }}>{cut?'退出裁片选边':'沿原裁片加饰'}</button>
   {cut&&<select aria-label="沿边裁片" value={panel} onChange={e=>{mark(+e.target.value);select(0);steps(1);show(false)}}>
    {rings.map((ring,i)=><option key={i} value={i}>第 {i+1} 片 · {ring.length} 点</option>)}
   </select>}</div>
   {cut&&edgeControls()}
  </div>}
  {!!library.length&&<div className="dRow">
   <select aria-label="来源图层" value={source} onChange={e=>borrow(+e.target.value)}>{library.map((l,i)=><option key={l.id} value={i}>{i+1} · {l.side==='front'?'正面':'背面'} {l.kind} {l.color}</option>)}</select>
   <button onClick={insert}>放到当前面</button><button onClick={()=>store([])}>收起</button>
  </div>}
  <details open={!layers.length}><summary>可拆起稿 · 替换衣身与叠搭</summary>
   <div className="dRow"><button onClick={()=>example(true)}>苔雪 · 裹身长衣</button><button onClick={()=>example(false)}>绯潮 · 单肩短裙</button></div>
  </details>
  <hr/>
  <div className="dRow">
   <select aria-label="当前叠搭层" value={active?.id??''} onChange={e=>choose(e.target.value)}>
    {!active&&<option value="">{visible.length?'选择图层':'这面尚未叠搭'}</option>}
    {visible.slice().reverse().map((l,i)=><option key={l.id} value={l.id}>{visible.length-i} · {l.kind}　{l.color} {l.visible?'':'（隐藏）'}</option>)}
   </select>
   {active&&<button onClick={()=>update({visible:!active.visible})}>{active.visible?'隐藏层':'显示层'}</button>}
  </div>
  {active?<><div className="dRow">
   <button disabled={visible.at(-1)===active} onClick={()=>order(1)}>上移</button><button disabled={visible[0]===active} onClick={()=>order(-1)}>下移</button>
   <button onClick={()=>duplicate(false)}>复制</button><button onClick={()=>duplicate(true)}>镜像</button><button onClick={()=>duplicate(true,true)}>转印另面</button>
   <button onClick={()=>{if(change({...draft,layers:releaseChildren(layers.filter(v=>v!==active),active.id)}))choose(visible.filter(v=>v!==active).at(-1)?.id)}}>拆掉</button>
  </div>
  {active.follow&&<div className="dRow"><small>跟随{'layer' in active.follow.source?'原叠片':'原裁片'} · 第 {active.follow.index+1} / {active.follow.count} 片 · 前 {active.follow.pins} 点固定</small>
    <button onClick={()=>change({...draft,layers:layers.map(l=>l===active?independent(l):l)})}>解除跟随</button></div>}
  {layers.some(l=>l.follow&&'layer' in l.follow.source&&l.follow.source.layer===active.id)&&<div className="dRow">
   <small>沿边饰片随原边移动。拆掉原片将保留饰片。</small>
   {([-1,1] as const).map(dir=><button key={dir} onClick={()=>update({nodes:active.nodes.map(([x,y,w])=>[x+.01*dir,y,w])})}>{dir<0?'整组左移 1%':'整组右移 1%'}</button>)}
   <button onClick={()=>change({...draft,layers:releaseChildren(layers,active.id)})}>解除整组跟随</button></div>}
  {active.kind==='叠片'&&active.visible&&<div className="edgeTools">
   <button aria-pressed={edgeMode} onClick={()=>{traceEdge(!edgeMode);show(false)}}>沿选中边加饰</button>
   {traceable&&edgeControls()}
  </div>}
  <div className="dRow"><button onClick={()=>transform(.9)}>缩小</button><button onClick={()=>transform(1/.9)}>放大</button><button onClick={()=>transform(1,-15)}>左转 15°</button><button onClick={()=>transform(1,15)}>右转 15°</button></div>
  <div className="dRow"><label>主色 <input type="color" value={active.color} onChange={e=>update({color:e.target.value})}/></label>
   <label>辅色 <input type="color" value={active.accent} onChange={e=>update({accent:e.target.value})}/></label>
   <select aria-label="叠搭织纹" value={active.fabric??''} onChange={e=>update({fabric:(e.target.value||undefined) as Drape['fabric']})}><option value="">素面</option>{drapeWeaves.map(k=><option key={k}>{k}</option>)}</select>
   <button onClick={()=>update({seed:(active.seed+1979)%65536})}>重排纹理</button>
  </div>
  {kind==='流苏'&&<div className="dRow">穗型{fringeStyles.map(fringeStyle=><button key={fringeStyle} aria-pressed={(active.fringeStyle??'散穗')===fringeStyle} onClick={()=>update({fringeStyle})}>{fringeStyle}</button>)}</div>}
  {!polygon&&slider(kind==='流苏'?'穗长':'带宽',active.size*100,v=>update({size:v/100}),.5,32,.1,'%')}
  {slider('起伏',active.lift*100,v=>update({lift:v/100}),0,7.5,.1,'%')}
  {slider('密度',active.density,v=>update({density:v}),3,100)}
  {slider('变化',active.variation*100,v=>update({variation:v/100}),0,100,1,'%')}
  {kind!=='褶带'&&slider('方向',active.angle,v=>update({angle:v}),-180,180,1,'°')}
  {focus>=0&&!polygon&&slider(kind==='流苏'?'此点穗长':'此点带宽',current[focus]?.[2]*100,v=>update({nodes:current.map((q,i)=>i===focus?[q[0],q[1],v/100]:q)}),15,200,1,'%')}
  </>:<p>用叠片画不对称外襟，沿肩线铺一圈绒边。褶带和流苏可以伸出衣身。正背面能分别画。</p>}
  </>:<>
   <p>正在画{kind} · {current.length} / 64 点</p>
   <p>{kind==='衣身'?'画整件的外轮廓，生成前后同形的自由裁片。原版型、裁片材质和分色会替换，叠搭保留。':polygon?'用至少三个点圈出独立的覆盖面。':'至少画两个点，沿路径生成。'}</p>
   <div className="dRow"><button className="primary" disabled={current.length<(polygon?3:2)} onClick={finish}>完成{kind}</button><button onClick={()=>{draw(undefined);select(0);warn('')}}>放弃这笔</button></div>
  </>}
  {!clean&&!!current.length&&<div className="dRow">
   <select aria-label="当前节点" value={Math.min(focus,current.length-1)} onChange={e=>select(+e.target.value)}>{current.map((_,i)=><option key={i} value={i}>节点 {i+1} / {current.length}</option>)}</select>
   {!cut&&<><button disabled={current.length<2||current.length>=64} onClick={()=>alterPoints(true)}>插点</button><button disabled={!pen&&current.length<=(polygon?3:2)} onClick={()=>alterPoints(false)}>删点</button></>}
  </div>}
  <div className="dFine">宽、长和起伏按画板边长计。环视可观察立体效果，实际垂坠与缝合需打样。关闭放弃本次修改。</div>
 </div>
 </div>
}

