import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Part} from '../modules/garments'
import {stoneMap,stoneNotes} from './StoneMap'
import {taperBand,layoutRing,solitaire,stoneId} from '../contracts/ringSeats'
import {drillPlan} from '../contracts/drill'
import {ringPackage} from './blenderExchange'
import {defaultBand} from './RingBand'
import {CutControls} from './GemBench'
import {startingCut} from '../contracts/gemCut'
import {gemReport} from './gemReport'
import {download} from './media'
import {gemLabels} from './gemLibrary'
import {Workbench} from './Workbench'
import {Jewel} from './Jewel'
import './gemBench.css'

export function RingDesigner({a,save,close,urls}:{a:Part,save:(patch:Partial<Part>)=>boolean,close:()=>void,urls:Record<string,string>}){
 const dialog=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[])
 const [ringSet,set]=useState(a.ringSet??solitaire)
 const [jewel,cut]=useState<NonNullable<Part['jewel']>>(a.jewel??{accent:'#008664',shape:'圆形',weight:1})
 const [color,metal]=useState(a.color),[prongs,claw]=useState(a.prongs??4)
 const [band,fit]=useState<NonNullable<Part['band']>>(a.band??defaultBand)
 const [editing,edit]=useState(false)
 const [prior,remember]=useState(ringSet.custom)
 const [error,warn]=useState('')
 const draft=useMemo(()=>({...a,band,ringSet,jewel,color,prongs}),[a,band,ringSet,jewel,color,prongs])
 const {seats,slots}=layoutRing(draft)
 const report=useMemo(()=>gemReport(layoutRing(draft).seats),[draft])
 const {holes,warning:issue,minimum}=drillPlan(draft)
 const spanX=Math.max(4,...holes.map(h=>Math.abs(h.angle*band.diameter/2)+h.r+.5))
 const spanY=Math.max(2,...holes.map(h=>Math.abs(h.z)+h.r+.5))
 const [chosen,select]=useState('M')
 const spot=seats.find(s=>stoneId(s)===chosen)??slots.find(s=>stoneId(s)===chosen)??seats[0]
 const id=stoneId(spot)
 const offset=ringSet.stoneEdits?.[id]??{}
 function tune(patch?:typeof offset,opposite=false){
  const edits={...ringSet.stoneEdits}
  if(opposite){
   const other=id.replace(/[LR]/,v=>v==='L'?'R':'L')
   const colors={...ringSet.stoneColors}
   if(colors[id])colors[other]=colors[id]
   else delete colors[other]
   edits[other]={...offset,along:-(offset.along??0)}
   set({...ringSet,stoneEdits:edits,stoneColors:colors})
   return
  }
  if(patch)edits[id]={...offset,...patch}
  else delete edits[id]
  set({...ringSet,stoneEdits:Object.keys(edits).length?edits:undefined})
 }
 function paint(hex?:string){
  if(!spot.i){if(hex)cut({...jewel,accent:hex});return}
  const stoneColors={...ringSet.stoneColors}
  if(hex)stoneColors[id]=hex
  else delete stoneColors[id]
  set({...ringSet,stoneColors})
 }
 const ranges=[['diameter','主石基准宽',1,9,.05],['pairs','每侧配石',0,10,1],['side','首颗配石直径',.65,3.5,.05],['gap','预留弧长',0,2,.01],['fade','向两侧渐小',0,.5,.01]] as const
 const stock=Object.entries(gemLabels)
 function commit(patch:Partial<Part>){
  if(save({...patch,widthMm:null}))close()
  else warn('提交失败，请检查当前工程和锁定状态。')
 }
 return createPortal(<dialog className="gemBench radialBench settingPreview" ref={dialog} onCancel={close} aria-label="戒圈联动镶嵌">
 <header><h2>戒圈联动镶嵌</h2><button onClick={close}>取消　×</button></header>
 <div className={editing?"lap cutting":"lap"}>
 <section><h3>戒圈与主石</h3>
 <div className="proofSurface"><Workbench tools part={draft} svg={svg} urls={urls}/>
 <svg ref={svg} width="100%" height="100%" viewBox="-50 -50 100 100"><Jewel a={draft}/></svg></div>
 {editing?<p>拖动白点调整切型，镶爪、底托和配石随主石变化。</p>:<>
 <label>戒圈内径 · {band.diameter} mm<input type="range" aria-label="联动内径" min="11.46" max="25.46" step=".01" value={band.diameter} onChange={e=>fit({...band,diameter:+e.target.value})}/></label>
 <label>带宽 · {band.width} mm<input type="range" aria-label="联动带宽" min={Math.max(1,band.thickness/2)} max="20" step=".01" value={band.width} onChange={e=>fit({...band,width:+e.target.value})}/></label>
 </>}
 </section>
 {editing?<CutControls metal={color} color={jewel.accent} cut={ringSet.custom??startingCut} set={custom=>set({...ringSet,custom})} warn={warn}/>:<>
 <section><h3>沿戒圈排列</h3>
 <details><summary>戒头与戒底渐变</summary>
 {[true,false].map(head=>{
  const width=band.contour?.[head?0:6].breadth??100,name=head?'戒头宽度':'戒底宽度'
  return <label key={name}>{name} · {(band.width*width/100).toFixed(2)} mm
   <input aria-label={name} type="range" min={55} max={200} value={width} onChange={e=>fit(taperBand(band,head,+e.target.value))}/></label>
 })}
 <small>沿两侧平滑过渡，沿用各点壁厚与偏移。逐点宽度限制在基准的 55% 至 200%，请复核配石和孔边距。</small>
 </details>
 <label>戒臂排数<select aria-label="戒臂排数" value={ringSet.rows??1} onChange={e=>set({...ringSet,rows:+e.target.value as 1|2|3})}><option value={1}>单排</option><option value={2}>双排交错</option><option value={3}>三排交错</option></select></label>
 <button onClick={()=>{fit({...band,width:Math.max(band.width,5.6)});set({...ringSet,side:1.32,rows:3,pairs:4,fade:.1,gap:.14});select('M')}}>试排三行密镶</button>
 {ranges.map(([k,name,min,max,step])=><label key={k}>{name} · {k==='fade'?Math.round(100*ringSet[k])+'%':ringSet[k]+(k==='pairs'?' 颗':' mm')}
 <input aria-label={name} type="range" min={min} max={max} step={step} value={ringSet[k]} onChange={e=>set({...ringSet,[k]:+e.target.value})}/></label>)}
 <button className="recutMain" onClick={()=>{remember(ringSet.custom);set({...ringSet,custom:ringSet.custom??startingCut});warn('');edit(true);dialog.current?.scrollTo(0,0)}}>{ringSet.custom?'编辑主石切面':'自定主石切面'}</button>
 {ringSet.custom?<button onClick={()=>set({...ringSet,custom:undefined})}>恢复常规切型</button>:<label>主石切型<select aria-label="联动主石切型" value={jewel.shape} onChange={e=>cut({...jewel,shape:e.target.value as typeof jewel.shape})}>{['圆形','菱形','水滴'].map(x=><option key={x}>{x}</option>)}</select></label>}
 <label>主石爪数<select aria-label="联动主石爪数" value={prongs} onChange={e=>claw(+e.target.value as typeof prongs)}>{[4,6,8].map(x=><option key={x} value={x}>{x} 爪</option>)}</select></label>
 </section>
 <section><h3>配色与镶位 · {seats.length} 颗</h3>
 <label>金属色 <input type="color" value={color} onChange={e=>metal(e.target.value)}/></label>
 {['主石','配石'].map((name,i)=>{
  const hex=i?ringSet.accent:jewel.accent
  const tint=(accent:string)=>i?set({...ringSet,accent}):cut({...jewel,accent})
  return <div className="radialStone" key={name}><span>{name}</span><select aria-label={name+'色样'} value={stock.find(t=>t[1][1]===hex)?.[0]??''} onChange={e=>tint(stock.find(t=>t[0]===e.target.value)![1][1])}>
   <option value="" disabled>自选色</option>{stock.map(([id,[label]])=><option key={id} value={id}>{label}</option>)}</select>
   <input type="color" aria-label={name+'自选色'} value={hex} onChange={e=>tint(e.target.value)}/></div>
 })}
 <details className="gemReport"><summary>分石与净距 · {report.gems.length} 组 · {report.alerts.length} 处待查</summary>
 <p>已查 {report.checked} 对。{report.nearest&&'最近 '+report.nearest.a+' 与 '+report.nearest.b+' · '+report.nearest.mm.toFixed(2)+' mm。'} 小于 0.10 mm 时提示。</p>
 {report.alerts.map(g=><button key={g.a+'-'+g.b} onClick={()=>select(g.a)}>{g.a} / {g.b} · {g.mm.toFixed(2)} mm</button>)}
 {report.gems.map(g=><p key={g.ids[0]} style={{borderLeft:'5px solid '+g.color,paddingLeft:8}}>
  {g.stone} · {g.cut} · {g.dimensions.join(' × ')} mm<br/>
  {g.qty} 颗 · {g.ct_sum===null?'估重待确认':g.ct_sum+' ct'} · {g.ids.join('、')}</p>)}
 <p>{report.warnings[0]}</p>
 <button onClick={()=>download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'分石与净距.json')}>导出分石报告</button>
 </details>
 <h3>点选单颗调整</h3>
 {stoneMap(seats,id,select)}
 <div className="radialStone"><select aria-label="镶位编号" value={id} onChange={e=>select(e.target.value)}>{slots.map(s=><option key={stoneId(s)} value={stoneId(s)}>{stoneId(s)}{ringSet.stoneEdits?.[stoneId(s)]?.omit?' · 空位':''}</option>)}</select>
 <input type="color" aria-label="单颗镶石颜色" value={spot.color} onChange={e=>paint(e.target.value)}/>
 <button disabled={!ringSet.stoneColors?.[id]} onClick={()=>paint()}>随整排</button></div>
 {!!spot.i&&<>
 <div className="paperTools"><button onClick={()=>tune({omit:!offset.omit})}>{offset.omit?'恢复这颗':'留空此位'}</button>
 <button onClick={()=>tune(undefined,true)}>镜像到对侧</button>
 <button disabled={!ringSet.stoneEdits?.[id]} onClick={()=>tune()}>重置位置和大小</button></div>
 {!offset.omit&&([['scale','单颗大小',40,160,1,100],['along','沿戒臂移动',-5,5,.05,0],['across','跨排移动',-5,5,.05,0]] as const).map(([k,label,min,max,step,initial])=>
 <label key={k}>{label} · {offset[k]??initial}{k==='scale'?'%（'+(spot.r*2).toFixed(2)+' mm）':' mm'}
 <input aria-label={label} type="range" min={min} max={max} step={step} value={offset[k]??initial} onChange={e=>tune({[k]:+e.target.value})}/></label>)}
 </>}
 <small>编号首位为排号，L 左 R 右，M 为主石。单颗调整按编号保留。可从编号列表找回空位。展开图仅供对位。</small>
 <p>{stoneNotes(seats)}</p>
 <p>镶位角度按戒圈截面、石径与爪径估算。预留弧长不代表实际最小间隙。自由部件不跟随，制作前需校核接触、壁厚与公差。</p>
 <details><summary>戒臂开孔与 Blender 实体</summary>
 <label><input type="checkbox" checked={!!ringSet.drill} onChange={e=>set({...ringSet,drill:e.target.checked?{percent:36,main:true}:undefined})}/>按镶位开通孔</label>
 {ringSet.drill&&<>
 <label>孔径占石宽 {ringSet.drill.percent}%<input aria-label="孔径比例" type="range" min="12" max="70" step="2" value={ringSet.drill.percent} onChange={e=>set({...ringSet,drill:{...ringSet.drill!,percent:+e.target.value}})}/></label>
 <label><input type="checkbox" checked={ringSet.drill.main} onChange={e=>set({...ringSet,drill:{...ringSet.drill!,main:e.target.checked}})}/>主石下开孔</label>
 <p>{holes.length} 孔{holes.length?' · 估计最窄余量 '+minimum.toFixed(2)+' mm':''}。留空位不打孔。仅为设计预警，需复核爪座与实际壁厚。</p>
 <svg style={{width:'100%',height:100,background:'#f7f5f1',borderRadius:8}} viewBox={[-spanX,-spanY,2*spanX,2*spanY].join(' ')} aria-label="通孔展开示意">{holes.map(h=><circle key={h.id} cx={h.angle*band.diameter/2} cy={h.z} r={h.r} onClick={()=>select(h.id)} fill={id===h.id?'#af6423':'#24695c'}><title>{h.id+' Ø '+(2*h.r).toFixed(2)+' mm'}</title></circle>)}</svg>
 </>}
 <button disabled={!!issue} onClick={()=>{try{ringPackage(draft)}catch(e){warn((e as Error).message)}}}>导出 Blender 戒臂工程</button>
 <small>按当前草稿导出毫米基体和可逐孔回改的刀具。需在 Blender 执行随附脚本，附独立宝石、底托与爪座网格，尚未并体。</small>
 </details>
 {a.ringSet&&<button onClick={()=>commit({ringSet:null,jewel:undefined,prongs:undefined,setting:undefined})}>移除联动镶嵌及主石</button>}
 </section></>}
 </div>
 {editing?<footer><span role="status">{issue||error||'返回镶嵌后再应用，工程当前未修改。'}</span>
 <button onClick={()=>{set({...ringSet,custom:prior});warn('');edit(false)}}>放弃本次切面</button>
 <button className="primary" onClick={()=>{edit(false);warn('');dialog.current?.scrollTo(0,0)}}>返回镶嵌</button></footer>:
 <footer><span role="status">{issue||error||'确认后清空旧实测外宽。可一次撤销。'}</span>
 <button disabled={!!issue} className="primary" onClick={()=>commit({band,ringSet,jewel,color,prongs})}>应用联动镶嵌</button></footer>}
 </dialog>,document.body)
}
