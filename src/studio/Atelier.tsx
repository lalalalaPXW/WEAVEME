import {ringZoom} from '../contracts/ringSeats'
import {RailBench} from './RailBench'
import {dropStyle} from './contour'
import {ContourBench} from './ContourBench'
import {RingDesigner} from './RingDesigner'
import {RowBench} from './RowBench'
import {rowAt,type GemRow} from './gemRow'
import {GemBench} from './GemBench'
import {ModelBench} from './ModelBench'
import {StonePicker} from './StonePicker'
import {stone,engraving,sliceMetal,type Mount} from './goldsmith'
import {groupFinishes} from '../contracts'
import {AssemblyStl} from './AssemblyStl'
import {Setting} from './Setting'
import {RingBand} from './RingBand'
import {catalogKeys,catalogImage,catalogLayers,designs,layerColor,layerFinish} from './JewelryLibrary'
import {TraceLinks,type Propose} from './TraceLinks'
import {FinishBrush} from './FinishBrush'
import {shades,type Coating,type Finish} from './PhotoFinish'
import {booleanPiece} from './MaterialFactory'
import {chainOf,type Chain} from './LinkPath'
import {Workbench,type Sculpt} from './Workbench'
import {useState,useRef,type PointerEvent} from 'react'
import {type Part,uid} from '../modules/garments'
import {PieceArt} from './PieceArt'
import {Catalog,Jewel} from './Jewel'
import {download,exportImage} from './media'
type Piece=NonNullable<Part['pieces']>[number]
type XY=[number,number]
const stock=[['金属','#cda56d'],['宝石','#315784'],['珍珠','#e9ded1'],['珐琅','#773e50'],['银片','#aaaeb5'],['翡翠','#54977b'],['拉丝金','#e1b96c']] as const
export function splitPiece(piece:Piece,axis:0|1){
 const pts=piece.points,v=pts.map(q=>q[axis]),mid=(Math.min(...v)+Math.max(...v))/2
 return [-1,1].map(sign=>{
  const points:XY[]=[]
  pts.forEach((a,i)=>{
   const b=pts[(i+1)%pts.length]
   if((a[axis]-mid)*sign>=0)points.push(a)
   if((a[axis]-mid)*(b[axis]-mid)<0){
    const t=(mid-a[axis])/(b[axis]-a[axis])
    points.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
   }
  })
  return {...piece,id:uid(),points}
 })
}
import {BlenderDesk} from './BlenderDesk'
export function Atelier({bake,properties,order,tryOn,revision,propose,sculpt,urls,photo,remove,a,items,pick,save,add,back,detail,inspect}:{bake?:(file:File)=>Promise<void>,properties:()=>void,order:()=>void,tryOn:()=>void,revision:number,propose:Propose,sculpt?:Sculpt,urls:Record<string,string>,photo:()=>void,remove:()=>void,inspect:()=>void,a:Part,items:Part[],pick:(id:string)=>void,save:(p:Partial<Part>)=>boolean,add:(label:string,pieces:Piece[],catalogModel?:Part['catalogModel'],gemRows?:GemRow[],structure?:Pick<Part,'rails'|'earPath'>)=>boolean,back:()=>void,detail:()=>void}){
 const board=useRef<SVGSVGElement>(null)
 const assemblyPanel=useRef<HTMLDetailsElement>(null)
 const active=a.kind==='brooch',pieces=active?a.pieces??[]:[]
 const [railsMode,showRails]=useState<'new'|'edit'>()
 const [shaping,shapeBody]=useState(false)
 const [studyingRing,studyRing]=useState(false)
 const edge=60/ringZoom(a)
 const [cutOriginal,editOriginal]=useState(false)
 const [modelEdit,editModel]=useState(false)
 const [id,select]=useState(''),[draft,set]=useState<Piece>(),[hint,note]=useState('')
 const selected=pieces.find(b=>b.id===id)??pieces.at(-1)
 const [layout,arrange]=useState<GemRow|'new'>()
 const linked=active?rowAt(a,selected?.id):undefined
 const rail=!!linked&&linked.rail===selected?.id
 const drag=useRef<{b:Piece,pos:XY,index:number,pointer:number}|null>(null)
 const locked=active&&a.locked
 const [brush,paint]=useState(false),[coating,choose]=useState<Coating>('金属'),[radius,size]=useState(.045)
 const finish:Finish=a.photoFinish??{base:'原照',marks:[]}
 const painting=brush&&active&&a.photo&&!locked&&finish.marks.length<64
 const [target,chooseBase]=useState('')
 const bases=pieces.filter(b=>!rowAt(a,b.id)&&b!==selected&&!b.combine&&!b.mount)
 const [action,tool]=useState<'切割'|'刻画'|'镂空'|'镶嵌'>()
 const [trail,trace]=useState<XY[]>([]),[width,pen]=useState(1.2)
 const stroke=useRef<{pointer:number,points:XY[]}|undefined>(undefined)
 const stoneDraft=useRef<{mount:Mount,r:number,color:string}|undefined>(undefined)
 function stopTool(){
  tool(undefined);trace([]);stroke.current=undefined;draw(undefined);note('')
 }
 function startTool(k:typeof action){
  stopTool();paint(false);showNodes(false);tool(k)
  note(k==='镶嵌'?'点击白板上的镶位':k==='切割'?'在白板上拖一条直线穿过所选材料，松开切成两块':k==='刻画'?'按住并划过部件表面，松开刻出浅槽':'在材料上点出孔的轮廓，再闭合')
  if(k==='镂空')draw([])
 }
 function toolDown(e:PointerEvent){
  if(!action||!e.isPrimary||locked)return
  const q=pos(e)
  if(action==='镶嵌'){
   const {mount,r,color}=stoneDraft.current!
   const height=selected&&!selected.mount&&!selected.combine?(selected.lift??0)+(selected.depth??6):a.label==='戒指'?3:6
   const b=stone(mount,...q,r,color,Math.min(25,height+1))
   if(update([...pieces,b])){stopTool();select(b.id)}
  }else if(action!=='镂空'){
   stroke.current={pointer:e.pointerId,points:[q]};trace([q]);board.current!.setPointerCapture(e.pointerId)
  }
 }
 function toolMove(e:PointerEvent,end:boolean){
  const d=stroke.current
  if(!d||d.pointer!==e.pointerId||!selected)return
  const q=pos(e),last=d.points.at(-1)!
  if(action==='切割')d.points=[d.points[0],q]
  else if(d.points.length<48&&Math.hypot(last[0]-q[0],last[1]-q[1])>=1.3)d.points.push(q)
  trace(d.points.slice())
  if(!end)return
  stroke.current=undefined;trace([])
  try{
   if(action==='切割'){
    const halves=sliceMetal(selected,d.points[0],q)
    if(update(pieces.flatMap(b=>b===selected?halves:[b]))){stopTool();select(halves[0].id)}
   }else{
    const cutter:Piece={id:uid(),material:'金属',color:'#777777',gloss:50,shadow:0,profile:'直边',points:engraving(d.points,width),depth:3,combine:{target:selected.id,action:'浅槽'}}
    if(update([...pieces,cutter])){select(selected.id);stopTool()}
   }
  }catch(e){note((e as Error).message)}
 }
 const baseId=selected?.combine?.target??(bases.find(b=>b.id===target)?.id??bases[0]?.id)
 const isBase=pieces.some(b=>b.combine&&b.combine.target===selected?.id)
 const [path,setPath]=useState<Chain>(),[nodes,showNodes]=useState(false)
 const [anchor,selectAnchor]=useState(0)
 const chain=a.photo?undefined:path??chainOf(a)
 const track=useRef<{pointer:number,index:number}|null>(null)
 const [sketch,draw]=useState<XY[]>(),[materialIndex,chooseMaterial]=useState(0)
 function changeChain(value:Chain){
  if(!locked)save({chain:value})
  setPath(undefined)
 }
 function moveChain(e:PointerEvent,end=false){
  const d=track.current
  if(!d||!chain||e.pointerId!==d.pointer)return
  const q=pos(e).map(v=>Math.min(45,Math.max(-45,v))) as XY
  const points=chain.points.map((p,i)=>i===d.index?q:p)
  if(end){
   track.current=null
   if(JSON.stringify(points)!==JSON.stringify(chainOf(a)?.points))changeChain({...chain,points})
   else setPath(undefined)
  }else setPath({...chain,points})
 }
 function cancelDrag(){
  stroke.current=undefined;trace([]);drag.current=null;track.current=null;set(undefined);setPath(undefined)
 }
 function finishOutline(){
  if(!sketch||sketch.length<3)return
  let area=0
  for(let i=0;i<sketch.length;i++){
   const u=sketch[i],v=sketch[(i+1)%sketch.length]
   if(Math.hypot(u[0]-v[0],u[1]-v[1])<.3)return note('相邻节点过近，请退一点')
   area+=u[0]*v[1]-v[0]*u[1]
   const side=(a:XY,b:XY,c:XY)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
   for(let j=i+2;j<sketch.length;j++){
    if(i===0&&j===sketch.length-1)continue
    const c=sketch[j],d=sketch[(j+1)%sketch.length]
    if(side(u,v,c)*side(u,v,d)<0&&side(c,d,u)*side(c,d,v)<0)return note('轮廓自交，请退一点修正')
   }
  }
  if(Math.abs(area)<1)return note('材料轮廓过小')
  const [material,color]=stock[materialIndex]
  const part={id:uid(),material,color,gloss:85,shadow:40,points:sketch,profile:'直边' as const}
  if(action==='镂空'&&selected){
   if(update([...pieces,{...part,combine:{target:selected.id,action:'贯穿镂空'}}])){select(selected.id);stopTool()}
  }else if(update([...pieces,part])){select(part.id);stopTool()}
 }
 function update(list:Piece[]){
  if(list.some(b=>b.points.some(([x,y])=>Math.max(Math.abs(x),Math.abs(y))>50))){note('部件超出白板，请缩小或移近中心');return false}
  if(list.length>48||list.some(b=>b.points.length>96||b.points.length<3)){note('最多 48 块材料，每块可有 3–96 个节点。');return}
  try{
   for(const b of list){
    const tools=list.filter(c=>c.combine?.target===b.id)
    if(tools.length)booleanPiece(b,tools).dispose()
   }
  }catch(e){note((e as Error).message);return}
  note('')
  if(!active){add('自制首饰',list);return true}
  return !locked&&save({pieces:list})
 }
 function insert(n:number){
  const [material,color]=stock[n],count=[4,8,32,6,4,24,6][n]
  const points=Array.from({length:count},(_,i):XY=>{
   const r=(i+.5)*Math.PI*2/count
   if(active&&a.label==='戒指')return [Math.cos(r)*12,-35+Math.sin(r)*12]
   return [Math.cos(r)*(n===0?39:19),Math.sin(r)*(n===4?38:19)]
  })
  const b={material,color,id:uid(),points,gloss:85,shadow:40}
  update([...pieces,b]);select(b.id)
 }
 function replace(b:Piece){return update(pieces.map(v=>v.id===b.id?b:v))}
 function pos(e:PointerEvent):XY{
  const svg=e.currentTarget.closest('svg')!
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  return [pt.x,pt.y]
 }
 function begin(e:PointerEvent,b:Piece,index=-1){
  if(!e.isPrimary||locked||sketch||action)return
  select(b.id)
  if(rowAt(a,b.id)){note('请点「编辑整排」拖动曲线。解除联动可单独移动。');return}
  note('');drag.current={b,pos:pos(e),index,pointer:e.pointerId}
  e.currentTarget.closest('svg')!.setPointerCapture(e.pointerId)
 }
 function move(e:PointerEvent,end=false){
  if(stroke.current)return toolMove(e,end)
  if(track.current)return moveChain(e,end)
  const d=drag.current;if(!d||d.pointer!==e.pointerId)return
  const q=pos(e)
  const delta=q.map((v,k)=>{
   const values=d.b.points.map(t=>t[k])
   return d.index<0?Math.max(-50-Math.min(...values),Math.min(50-Math.max(...values),v-d.pos[k])):v-d.pos[k]
  })
  const points=d.b.points.map((pt,i):XY=>d.index!==-1&&d.index!==i?pt:pt.map((v,k)=>Math.max(-50,Math.min(50,v+delta[k]))) as XY)
  if(end){drag.current=null;set(undefined);if(Math.hypot(...delta)>.05)replace({...d.b,points})}else set({...d.b,points})
 }
 return <><aside className="workshop"><h2>首饰工坊</h2>
 <button className="primary" disabled={!active||a.label==='自制首饰'&&!a.photo&&!pieces.length} onClick={tryOn}>3D 试戴 · 单件</button>
 {active&&<button onClick={order}>单件制作包</button>}
 {active&&<button onClick={()=>{
  properties()
  requestAnimationFrame(()=>{
   const panel=assemblyPanel.current
   if(!panel)return
   panel.open=true
   panel.scrollIntoView({block:'center'})
   panel.querySelector('summary')?.focus({preventScroll:true})
  })
 }}>几何检查与 STL</button>}
 <button className="primary" onClick={()=>{stopTool();showRails('new')}}>＋ 自由结构</button>
 <small>从空白画线，做素环、开口、链条、串珠或多段组合。适用于全部十类首饰。</small>
 {active&&a.rails&&<button disabled={locked} onClick={()=>{stopTool();showRails('edit')}}>编辑自由结构 · {a.rails.length} 条</button>}
 {railsMode&&<RailBench key={revision} item={a} editing={railsMode==='edit'} urls={urls} close={()=>showRails(undefined)}
 apply={(label,rails)=>railsMode==='new'?add(label,[],undefined,undefined,{rails}):save({rails,widthMm:null})}/>}
 <button onClick={()=>add('自制首饰',[])}>＋ 空白首饰</button>
 <button onClick={()=>add('戒指',[])}>＋ 可编辑戒圈</button>
 <button onClick={()=>add('耳坠',[],undefined,undefined,{earPath:dropStyle('素环')})}>＋ 可编辑耳坠</button>
 {active&&!a.rails&&['戒指','耳坠'].includes(a.label??'')&&!a.photo&&!a.catalogModel&&<>
 <button className="primary" disabled={locked} onClick={()=>{stopTool();shapeBody(true)}}>{a.label==='戒指'?'自由戒身':'自由耳坠'}</button>
 <small>{a.label==='戒指'?'拖动外壁，逐段调整带宽与起伏。':'手绘耳线，弯曲、闭环与镜像。'}</small>
 {shaping&&<ContourBench key={a.id+revision} a={a} urls={urls} save={save} close={()=>shapeBody(false)}/>}</>}
 {active&&<button disabled={locked} onClick={()=>save({visible:!a.visible})}>{a.visible?'从成衣取下 · 保留设计':'搭配到成衣'}</button>}
 {active&&a.catalogModel&&<small>{['ring3','ring4'].includes(a.catalogModel.key)?'右侧可重切主石。':'右侧可分组塑形、换材。'}要改戒圈形状，请新建可编辑戒圈。</small>}
 <button onClick={photo}>照片迁移首饰</button><button disabled={!active} onClick={inspect}>实体微距</button>{active&&<BlenderDesk bake={bake} key={a.id+revision} part={a} urls={urls}/>}
 <details><summary>开源首饰 · 6 款</summary>
 <div className="catalog">{catalogKeys.map(key=><button key={key} onClick={()=>add(key==='earing'?'耳坠':key==='pendalt'?'吊坠':'戒指',[],{key})}>
 <img width="82" height="82" src={catalogImage(key)} alt=""/>{designs[key]}</button>)}</div>
 <small>Jewelry-3D-configurator · GPL-3.0<br/>按原模型分组塑形、换色，材质为模拟。</small></details>
 <h3>设计工具</h3>
 {active&&!a.rails&&a.label==='戒指'&&!a.photo&&!a.catalogModel&&<>
 <button disabled={locked} className="primary" onClick={()=>{stopTool();studyRing(true)}}>戒圈联动镶嵌</button>
 {studyingRing&&<RingDesigner key={a.id+revision} a={a} urls={urls} save={save} close={()=>studyRing(false)}/>}</>}
 <button disabled={locked||pieces.length>46} onClick={()=>{stopTool();paint(false);set(undefined);arrange('new')}}>＋ 曲线排石</button>
 {layout&&<RowBench key={a.id+revision} item={active?a:undefined} selected={selected} row={layout==='new'?undefined:layout} urls={urls} close={()=>arrange(undefined)} save={patch=>{
  const ok=active?save(patch):add('自制首饰',patch.pieces,undefined,patch.gemRows)
  if(ok){
   select(patch.gemRows[layout==='new'?patch.gemRows.length-1:a.gemRows!.indexOf(layout)].members[0])
   arrange(undefined);note('已应用曲线排石 · 可编辑整排或解除联动')
  }
  return ok
 }}/>}
 {linked&&<><button disabled={locked} className="primary" onClick={()=>{stopTool();set(undefined);paint(false);arrange(linked)}}>编辑整排 · {linked.members.length} 颗</button>
 <button disabled={locked} onClick={()=>{if(save({gemRows:a.gemRows!.filter(r=>r!==linked)}))note('已解除联动，保留所有部件')}}>解除排石联动</button></>}
 <button disabled={locked||pieces.length>=48} onClick={()=>{stopTool();paint(false);draw([]);showNodes(false);note('在白板依次点出轮廓，最后闭合')}}>自由绘制部件</button>
 <fieldset disabled={!selected||!!selected.mount||!!selected.combine||locked||rail}>
 <div className="toolLine"><button disabled={isBase} onClick={()=>startTool('切割')}>斜线切割</button><button onClick={()=>startTool('镂空')}>画孔</button><button onClick={()=>startTool('刻画')}>刻画</button></div>
 {action==='刻画'&&<label>刻线宽度 {width}<input type="range" min=".7" max="4" step=".1" value={width} onChange={e=>pen(+e.target.value)}/></label>}
 </fieldset>
 {action&&!sketch&&<button onClick={stopTool}>取消{action}</button>}
 {sketch&&<fieldset><select aria-label="绘制材质" value={materialIndex} onChange={e=>chooseMaterial(+e.target.value)}>{stock.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select>
 <button disabled={!sketch.length} onClick={()=>draw(sketch.slice(0,-1))}>退一点</button>
 <button disabled={sketch.length<3} onClick={finishOutline}>{action==='镂空'?'闭合并镂空':'闭合并拉伸'}</button>
 <button onClick={stopTool}>取消绘制</button></fieldset>}
 <h3>添加材料</h3><div className="stock">{stock.map(([s],i)=><button key={s} disabled={locked} onClick={()=>{stopTool();insert(i)}}><canvas width="120" height="120" style={{width:56,height:56,display:'block',margin:'auto'}}/>{s}</button>)}</div>
 <h3>现有首饰</h3>{items.map(t=><button key={t.id} className={t.id===a.id?'sel':''} onClick={()=>pick(t.id)}>{t.catalogModel?designs[t.catalogModel.key]:t.label}{t.photo?' · 原照':''}{t.rails?.some(r=>r.section?.hole?.length)?' · 空心截面':t.rails?.some(r=>r.braid)?' · 编织':t.rails?' · 自由线条':''}{t.visible?' · 已搭配':' · 独立'}</button>)}
 <p>先选材料，再移动节点。选择「实体微距」检查立体造型。</p><h3>新增款式</h3><Catalog kind="jewel" active="" choose={(_,label)=>add(label,[])}/></aside>
 <section className="bench"><div className="row"><button onClick={back}>← 返回成衣</button><b>{active?a.label:'空白首饰板'}</b><button disabled={!active} onClick={()=>{
 const canvas=board.current?.previousElementSibling as HTMLCanvasElement
 if(canvas?.style.visibility==='visible')canvas.toBlob(b=>{if(b)download(b,'首饰白板.png')})
 else void exportImage('首饰白板','#bench')
 }}>导出 PNG</button></div>
 <div className="liveBench"><Workbench tools={active&&!painting&&!action&&!sketch} sculpt={locked?undefined:sculpt} urls={urls} stock={stock} svg={board} part={active?{...a,chain,pieces:pieces.map(t=>draft?.id===t.id?draft:t)}:undefined}/>
 <svg ref={board} id="bench" style={{pointerEvents:painting?'none':undefined}} viewBox={[-edge,-edge,2*edge,2*edge].join(' ')} xmlns="http://www.w3.org/2000/svg" onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onLostPointerCapture={cancelDrag} onPointerCancel={cancelDrag} onPointerDown={e=>{toolDown(e);if(sketch&&sketch.length<96&&e.isPrimary)draw([...sketch,pos(e).map(n=>Math.max(-50,Math.min(50,n))) as XY])}}>
 {active&&a.photo&&a.sourceAsset&&<image href={urls[a.sourceAsset]} x="-50" y="-50" width="100" height="100"/>}
 {active&&<Jewel native a={{...a,chain,pieces:[]}}/>}
 {pieces.map(item=>{const b=draft?.id===item.id?draft:item
 return <g key={b.id}><g style={{cursor:'move'}} onPointerDown={e=>begin(e,item)}><PieceArt piece={b}/></g>
 {selected===item&&!locked&&!b.mount&&!rail&&!action&&<g data-layer="nodes">{b.points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r=".89" stroke="#252525" strokeWidth=".22" fill="white" style={{cursor:'crosshair'}} onPointerDown={e=>begin(e,item,i)}/>)}</g>}</g>})}
 {trail.length>0&&<polyline data-layer="nodes" points={trail.join(' ')} fill="none" stroke="#a52f16" strokeWidth={action==='刻画'?width:.5}/>}
 {sketch&&<g data-layer="nodes"><polyline points={sketch.map(q=>q.join(',')).join(' ')} fill={stock[materialIndex][1]+'55'} stroke="#18655b" strokeWidth=".36"/>{sketch.map(([x,y],i)=><circle key={i} cx={x} cy={y} r=".72" fill="#14645c"/>)}</g>}
 {chain&&nodes&&!locked&&<g data-layer="nodes">
 {chain.points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="1.16" stroke="#174642" strokeWidth=".3" fill={anchor===i?'#e4a968':'white'} style={{cursor:'move'}} onPointerDown={e=>{
  if(!e.isPrimary)return
  selectAnchor(i);track.current={index:i,pointer:e.pointerId};board.current!.setPointerCapture(e.pointerId)
 }}/>)}</g>}
 </svg>
 {painting&&<FinishBrush material={coating} radius={radius} finish={finish} apply={photoFinish=>save({photoFinish})}/>}</div>
 <p>{painting?'在实物正面涂抹，松开应用。选择原照可局部还原。':hint||(linked?'排石已联动，左侧可编辑整排或解除联动。':selected?.mount?'拖动宝石调整位置。更改右侧参数后点“更新这颗宝石”。':(locked?'首饰已锁定':active?a.rails?'点左侧「编辑自由结构」继续改线、加分支或调整挂接位置。':a.catalogModel?'拖动环视检查镶口与背面。可在右侧独立选石，添加到当前设计。':'拖动材料移动，拖白色节点改变轮廓。':'从左侧选择一块材料，或从已有款式开始。'))}</p></section>
 <aside className="jewelProps"><h2>{selected?.mount?'独立镶石':selected?.material??'首饰属性'}</h2>
 {active&&a.catalogModel&&<><button disabled={locked} className="primary" onClick={()=>editModel(true)}>原模型分组塑形</button>
 {modelEdit&&<ModelBench key={a.id+revision} a={a} urls={urls} save={save} close={()=>editModel(false)}/>}</>}
 {!!pieces.length&&<label>材料图层<select aria-label="材料图层" value={selected?.id} onChange={e=>{stopTool();select(e.target.value)}}>{pieces.map((b,i)=><option key={b.id} value={b.id}>{i+1} · {b.material}{b.mount?' · '+(b.mount.custom?'自定':b.mount.cut):b.combine?' · '+b.combine.action:''}</option>)}</select></label>}
 {active&&a.catalogModel&&['ring3','ring4'].includes(a.catalogModel.key)&&<fieldset disabled={locked} style={{marginBottom:15}}>
 <b>原戒指 · 重切主石</b>
 {a.catalogModel.forms?.[3]?.hidden?<p>主石已移除。请先在分组塑形中恢复第 4 组。</p>:<>
 <button onClick={()=>editOriginal(true)}>{a.catalogModel.recut?.custom?'编辑主石切型':'自定主石切型'}</button>
 {cutOriginal&&<GemBench key={a.id+revision} ring={a} color={layerColor(a,3)} editing close={()=>editOriginal(false)}
 mount={{cut:'圆形',claws:4,metal:a.color,spin:a.catalogModel.recut?.spin??0,custom:a.catalogModel.recut?.custom}}
 accept={m=>{
  if(!save({catalogModel:{...a.catalogModel!,recut:{size:100,...a.catalogModel?.recut,cut:m.cut,spin:m.spin,custom:m.custom}},widthMm:null}))return false
  editOriginal(false)
  return true
 }}/>}
 <div className="toolLine">{(['圆形','菱形','水滴'] as const).map(cut=><button key={cut} className={!a.catalogModel?.recut?.custom&&a.catalogModel?.recut?.cut===cut?'sel':''} onClick={()=>save({catalogModel:{...a.catalogModel!,recut:{size:100,spin:0,...a.catalogModel?.recut,cut,custom:undefined}},widthMm:null})}>{cut}</button>)}</div>
 {a.catalogModel.recut&&<>
 {(['size','spin'] as const).map(k=><label key={k}>{k==='size'?'主石比例 %':'主石转角 °'}
 <input type="range" key={a.catalogModel!.recut![k]} min={k==='size'?65:-180} max={k==='size'?115:180} defaultValue={a.catalogModel!.recut![k]} onChange={e=>{e.currentTarget.title=e.target.value}} onBlur={e=>{if(+e.target.value!==a.catalogModel!.recut![k])save({widthMm:null,catalogModel:{...a.catalogModel!,recut:{...a.catalogModel!.recut!,[k]:+e.target.value}}})}} onPointerUp={e=>save({widthMm:null,catalogModel:{...a.catalogModel!,recut:{...a.catalogModel!.recut!,[k]:+e.currentTarget.value}}})}/></label>)}
 <button onClick={()=>save({widthMm:null,catalogModel:{...a.catalogModel!,recut:undefined}})}>还原原主石</button></>}
 <small>请环视检查镶爪和配石是否穿插。二维图按新形状投影。</small></>}</fieldset>}
 <StonePicker key={String(selected?.id)+':'+revision} locked={!!locked} selected={selected} replace={replace} place={(mount,r,color)=>{stoneDraft.current={mount,r,color};startTool('镶嵌')}}/>
 {selected?.mount&&<fieldset disabled={locked}>
 <label>镶位高度<input type="range" min="-15" max="25" value={(draft??selected).lift??0} onChange={e=>set({...selected,lift:+e.target.value})} onBlur={()=>{if(draft){replace(draft);set(undefined)}}} onPointerUp={e=>{replace({...selected,lift:+e.currentTarget.value});set(undefined)}}/></label>
 <button disabled={!!linked} title={linked?'请先解除排石联动':undefined} onClick={()=>update(pieces.filter(b=>b!==selected))}>取下这颗宝石</button></fieldset>}
 {active&&!a.rails&&a.label==='戒指'&&!a.catalogModel&&!a.photo&&<RingBand key={a.id+revision} a={a} locked={locked} save={save}/>}
 {active&&a.catalogModel&&<fieldset disabled={locked}>
 <b>{designs[a.catalogModel.key]} · 模型分组</b>
 {catalogLayers(a.catalogModel.key).map((l,i)=><div className="modelGroup" key={l.name}>
 <label className="modelTint">{l.name}
 <input type="color" value={layerColor(a,i)} onChange={e=>{
  const setting=a.catalogModel!
  const colors=catalogLayers(setting.key).map((_,j)=>j===i?e.target.value:setting.colors?.[j]??null)
  save({catalogModel:{...setting,colors}})
 }}/></label>
 <select aria-label={l.name+' 材质'} value={layerFinish(a,i)} onChange={e=>{
  const setting=a.catalogModel!
  const choice=groupFinishes.find(k=>k===e.target.value)!
  const finishes=catalogLayers(setting.key).map((_,j)=>j===i?choice:setting.finishes?.[j]??null)
  save({catalogModel:{...setting,finishes}})
 }}>{groupFinishes.map(v=><option key={v}>{v}</option>)}</select>
 </div>)}
 <button onClick={()=>save({catalogModel:{...a.catalogModel!,colors:undefined}})}>复位分组配色</button>
 <button onClick={()=>save({catalogModel:{...a.catalogModel!,finishes:undefined}})}>复位分组材质</button>
 <p>可叠加材料或进入立体塑形。分组名来自 OBJ，二维预览按同组近似着色，材质仅作外观模拟。原始模型及许可见交付目录源码包。</p>
 </fieldset>}
 {active&&a.photo&&a.sourceAsset&&<TraceLinks key={revision} input={a} disabled={locked} urls={urls} propose={propose}/>}
 {active&&a.photo&&<fieldset disabled={locked}>
 <b>照片材质</b>
 <label>整件底材<select value={finish.base} onChange={e=>save({photoFinish:{...finish,base:e.target.value as Coating}})}>
 {Object.keys(shades).map(t=><option key={t}>{t}</option>)}</select></label>
 <button disabled={finish.marks.length>=64} className={painting?'sel':''} onClick={()=>paint(!painting)}>{painting?'结束涂抹':'局部换材'}</button>
 {painting&&<><label>笔刷材质<select value={coating} onChange={e=>choose(e.target.value as Coating)}>{Object.keys(shades).map(t=><option key={t}>{t}</option>)}</select></label>
 <label>笔刷半径<input type="range" min=".005" max=".2" step=".005" value={radius} onChange={e=>size(+e.target.value)}/></label></>}
 {!!finish.marks.length&&<button onClick={()=>save({photoFinish:{...finish,marks:[]}})}>清除局部换材（{finish.marks.length}/64）</button>}
 <p>底材覆盖正背和侧壁。局部笔刷只修改朝向镜头的一面。材质与厚度均为模拟。</p>
 </fieldset>}
 {chain&&<fieldset disabled={locked}>
 <b>链节装配</b>
 <button onClick={()=>{showNodes(!nodes);draw(undefined);note(nodes?'':'拖动链路节点改变走向，松手保存')}}>{nodes?'收起链路节点':'编辑链路节点'}</button>
 {nodes&&<div className="row">
 <button disabled={chain.points.length>=24||a.label==='项链'&&anchor>=chain.points.length-1} onClick={()=>{
  const points=chain.points.slice(),u=points[anchor],v=points[(anchor+1)%points.length]
  if(!u)return
  points.splice(anchor+1,0,[(u[0]+v[0])/2,(u[1]+v[1])/2])
  changeChain({...chain,points})
 }}>插入节点</button>
 <button disabled={chain.points.length<=3||anchor>=chain.points.length} onClick={()=>{changeChain({...chain,points:chain.points.filter((_,i)=>i!==anchor)});selectAnchor(0)}}>删除节点</button></div>}
 <label>链型<select value={chain.style} onChange={e=>changeChain({...chain,style:e.target.value as Chain['style']})}>{['椭圆','圆角长链','双环'].map(t=><option key={t}>{t}</option>)}</select></label>
 {(['count','wire','charm'] as const).map((k,i)=>chain[k]!==null&&<label key={k}>{['链节数','线径倍率','挂坠位置'][i]} · {chain[k]}<input aria-label={['链节数','线径倍率','挂坠位置'][i]} type="range" min={[16,.5,0][i]} max={[80,1.5,1][i]} step={[2,.05,.01][i]} value={chain[k]!}
 onChange={e=>setPath({...chain,[k]:+e.target.value})}
 onBlur={()=>{if(path)changeChain(path)}}
 onKeyUp={()=>{if(path)changeChain(path)}}
 onPointerUp={()=>{if(path)changeChain(path)}}
 onPointerCancel={()=>setPath(undefined)}/></label>)}
 <button onClick={()=>changeChain({...chain,charm:chain.charm===null?.5:null})}>{chain.charm===null?'加挂坠':'移除挂坠'}</button>
 <p>按弧长排列独立链节。相对尺寸，急弯处请检查穿插。</p>
 </fieldset>}
 {selected&&!selected.mount&&<fieldset disabled={locked||rail} key={selected.id+selected.color+selected.gloss+selected.shadow}>
 <button onClick={()=>{
  const x=selected.points.map(v=>v[0]),y=selected.points.map(v=>v[1])
  const cx=(Math.max(...x)+Math.min(...x))/2,cy=(Math.max(...y)+Math.min(...y))/2
  const scale=Math.min(1,12/Math.max(.01,...x.map(v=>Math.abs(v-cx)),...y.map(v=>Math.abs(v-cy))))
  replace({...selected,points:selected.points.map(([x,y])=>[(x-cx)*scale,(y-cy)*scale-35]),lift:0})
 }}>移至顶部镶位</button>
 {!isBase&&bases.length>0&&<details className="booleanPiece"><summary>部件布尔运算</summary>
 <label>承接部件<select aria-label="承接部件" value={baseId} disabled={!!selected.combine} onChange={e=>chooseBase(e.target.value)}>{bases.map(b=><option key={b.id} value={b.id}>{pieces.indexOf(b)+1} · {b.material}</option>)}</select></label>
 <p>选中件作为刀具或并入件，按两件拉伸轮廓计算，沿用承接件材质。操作可解除。浅槽深度随刀具厚度变化。</p>
 {(['贯穿镂空','浅槽','并集'] as const).map(action=><button key={action} className={selected.combine?.action===action?'sel':''} onClick={()=>replace({...selected,combine:{target:baseId,action}})}>{action}</button>)}
 {selected.combine&&<button onClick={()=>replace({...selected,combine:undefined})}>解除运算</button>}</details>}
 <button onClick={()=>{const copy={...selected,combine:undefined,id:uid(),points:selected.points.map(([x,y]):XY=>[Math.min(50,x+4),Math.min(50,y+4)])};update([...pieces,copy]);select(copy.id)}}>复制部件</button>
 <button onClick={()=>replace({...selected,points:selected.points.map(([x,y])=>[-x,y] as XY).reverse()})}>镜像部件</button>
 <label>拱度（相对）<input type="range" min="-15" max="15" value={(draft??selected).bend??0} onChange={e=>set({...selected,bend:+e.target.value})} onBlur={()=>{if(draft){replace(draft);set(undefined)}}} onPointerUp={e=>{replace({...selected,bend:+e.currentTarget.value});set(undefined)}}/></label>
 <label>刻字 · 平面拉伸件<input key={selected.id+selected.inscription} maxLength={12} placeholder="字母或数字，回车应用" defaultValue={selected.inscription} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{
  const text=e.target.value.trim()
  if(!/^[a-zA-Z0-9 ]{0,12}$/.test(text)){note('刻字支持 12 位英文字母和数字');return}
  if(text!==(selected.inscription??''))replace({...selected,profile:text?'直边':selected.profile,inscription:text})
 }}/></label>
 <label>装配高度（相对）<input type="range" min="-15" max="25" value={(draft??selected).lift??0} onChange={e=>set({...selected,lift:+e.target.value})} onBlur={()=>{if(draft){replace(draft);set(undefined)}}} onPointerUp={e=>{replace({...selected,lift:+e.currentTarget.value});set(undefined)}}/></label>
 <label>局部材质<select value={selected.material} onChange={e=>{const [material,color]=stock[e.target.selectedIndex];replace({...selected,material,color})}}>{stock.map(([k])=><option key={k}>{k}</option>)}</select></label>
 <label>实体造型<select value={selected.profile??''} onChange={e=>replace({...selected,profile:(e.target.value||undefined) as Piece['profile']})}><option value="">随材质</option>{['直边','圆弧','扫线','镶口','融合'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>拉伸厚度 · 相对值 {selected.depth??6}<input key={selected.depth} type="range" min="1" max="30" defaultValue={selected.depth??6} onPointerUp={e=>replace({...selected,depth:+e.currentTarget.value})} onKeyUp={e=>replace({...selected,depth:+e.currentTarget.value})}/></label>
 <input type="color" aria-label="材料颜色"  value={selected.color} onChange={e=>replace({...selected,color:e.target.value})}/>
 {(['gloss','shadow'] as const).map((k,i)=><label key={k}>{i?'阴影':'光泽'}　{(draft??selected)[k]}<input type="range" min="0" max="100" defaultValue={selected[k]} onChange={e=>set({...selected,[k]:+e.target.value})} onBlur={()=>{if(draft){replace(draft);set(undefined)}}} onPointerUp={e=>{replace({...selected,[k]:+e.currentTarget.value});set(undefined)}} onKeyUp={e=>{replace({...selected,[k]:+e.currentTarget.value});set(undefined)}}/></label>)}
 {([0,1] as const).map(k=><button key={k} disabled={isBase} onClick={()=>{const parts=splitPiece(selected,k);update(pieces.flatMap(b=>b===selected?parts:[b]));select(parts[1].id)}}>{k?'横向分割':'纵向分割'}</button>)}
 <button onClick={()=>update([...pieces.filter(b=>b!==selected),selected])}>移到顶层</button>
 <button disabled={isBase} title={isBase?'先解除刀具运算':undefined} onClick={()=>update(pieces.filter(b=>b!==selected))}>移除材料</button></fieldset>}
 {active&&<><AssemblyStl panel={assemblyPanel} key={a.id+revision} a={a} urls={urls}/><button onClick={detail}>首饰详情</button><button onClick={remove} disabled={locked}>删除整件首饰</button></>}
 {active&&!a.rails&&(!a.earPath||a.earPath.stone>0)&&!a.catalogModel&&!a.photo&&['胸针','耳钉','耳坠','吊坠','戒指','项链'].includes(a.label??'')&&<><h3>主石爪镶</h3><div className="row">{([4,6,8] as const).map(n=><button key={n} disabled={locked} className={(a.prongs??(a.label==='戒指'&&!a.jewel?0:4))===n?'sel':''} onClick={()=>save({prongs:n})}>{n} 爪</button>)}</div><Setting key={a.id+revision} a={a} save={save} locked={locked}/></>}
</aside></>
}
