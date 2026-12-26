import {guest,inferenceHost,inference} from '../guest'
import {PatternMachine} from './PatternMachine'
import {NedoLab} from './NedoLab'
import {FreeSewing} from './FreeSewing'
import {PanelMaterial} from './PanelMaterial'
import {PatternFiles} from './PatternFiles'
import {SkirtTool} from './SkirtPanel'
import {ReliefPanel} from './ReliefPanel'
import {SequencePanel} from './SequencePanel'
import type {HemCut} from './meshHem'
import {meshReturn} from './meshReturn'
import {canWrap} from './wrapDraft'
import {WrapPanel} from './WrapPanel'
import {fitChain} from './ChainFit'
import {useState,useRef,useEffect,useCallback} from 'react'
import type {Project,Batch} from '../contracts'
import {Physical} from './Physical'
import {changeJoint,movePaperJoint,addPanel,removePanel} from './paperTopology'
import {photoEdges,draftTemplate,joinEdges,curveEdge,type XY,type Edge} from './drafting'
import type {Stroke} from './Solid'
import {download} from './media'

type Props={startSewing?:boolean,p:Project,urls:Record<string,string>,binary?:Uint8Array,active:string,apply:(ops:Batch['operations'])=>boolean,importFile:(file:File)=>Promise<void>,leave:(s:string)=>void}
export function Studio3D({startSewing,p,urls,binary,active,apply,importFile,leave}:Props){
 const [draping,simulate]=useState(()=>!!(p.template.assembly||p.template.stitches?.length||p.template.wrapEdges?.length||p.template.panelFabric?.length))
 const [links,count]=useState(28),[alloy,tint]=useState('#e6c596')
 const [metal,polish]=useState(true)
 const [approved,approve]=useState<string>()
 const [generating,setBusy]=useState(false)
 const job=useRef<AbortController|null>(null)
 useEffect(()=>()=>job.current?.abort(),[])
 const [id,pick]=useState(startSewing?'cloth':p.model?'glb':p.parts.find(t=>t.id===active&&t.kind==='brooch')?.id??'cloth')
 const part=p.parts.find(t=>t.id===id&&t.kind==='brooch')
 const glb=id==='glb'&&!!p.model
 const cloth=!part&&!glb
 const [sample,tryOn]=useState<{source:Project,project:Project,wrap?:boolean}>()
 const showSkirt=useCallback((project?:Project)=>{
  if(project)simulate(true)
  tryOn(project?{source:p,project}:undefined)
 },[p])
 const trying=cloth&&sample?.source===p&&draping?sample.project:undefined
 const source=part?.photo?part.sourceAsset:cloth&&p.template.sections?p.textile?.assetId:undefined
 async function readOBJ(files:File[],cut?:HemCut){
  setBusy(true)
  try{
   const result=await meshReturn(files,cut)
   await importFile(result.file);pick('glb')
   say('已导入 '+result.faces+' 个三角面'+(result.texture?' · 含色图':result.colors?' · 含顶点色':' · 无贴图'))
  }catch(e){say((e as Error).message)}finally{setBusy(false)}

 }
 async function generate(){
  if(!source||job.current||approved!==source)return
  approve(undefined)
  const abort=job.current=new AbortController()
  setBusy(true);say('推理中，正在生成背面和侧面…')
  const timer=setTimeout(()=>abort.abort(),180000)
  try{
   const png=await (await fetch(urls[source])).blob()
   const res=await inference('reconstruct-3d',{
    method:'POST',headers:{'Content-Type':'image/png','X-Weaveme-Consent':'user_consent_upload=true','X-Weaveme-Local':part&&metal?'metal':'1'},body:png,signal:abort.signal,credentials:'omit',redirect:'error'
   })
   if(!res.ok)throw Error(res.status===409?'本机正在处理另一件作品':'没有生成有效网格，请检查背景和轮廓')
   const data=await res.blob()
   if(abort.signal.aborted)return
   await importFile(new File([data],'照片重建 · TripoSR.glb',{type:'model/gltf-binary'}))
   pick('glb');say('已生成三维网格。遮挡处为模型推测，请旋转检查。')
  }catch(e){
   say(abort.signal.aborted?'重建取消或超时，原图保留':e instanceof TypeError?'请先打开交付目录中的「启动本机三维重建.cmd」，并允许浏览器访问本机服务。':(e as Error).message)
  }finally{clearTimeout(timer);setBusy(false);job.current=null}
 }
 const [sketch,draw]=useState<XY[]|null>(null),[edge,mark]=useState<Edge>(),[note,say]=useState('')
 const [draft,stage]=useState<XY[][]>(),[index,choose]=useState(0)
 const [anchor,align]=useState<Edge|null>(null)
 const drag=useRef<Edge|null>(null)
 const preset=!p.template.traced
 const original=p.template.regions.slice(0,['cut2','cut8','cut9'].includes(p.template.id)?1:3).map(a=>a.outline)
 const rings=draft??p.template.sections??(preset?original:[original[0]])
 const callbacks=useRef({leave,apply})
 useEffect(()=>{callbacks.current={leave,apply}})
 const exit=useCallback((s:string)=>callbacks.current.leave(s),[])
 const sculpt=useCallback((s:Stroke)=>{
  if(glb&&p.model)return callbacks.current.apply([{type:'model',model:{...p.model,strokes:[...p.model.strokes??[],s]}}])
  if(part)return callbacks.current.apply([{type:'edit',target:part.id,patch:{strokes:[...part.strokes??[],s]}}])
  return callbacks.current.apply([{type:'template',template:{...p.template,strokes:[...p.template.strokes??[],s]}}])
 },[p,part,glb])
 const bindings=p.template.bindings??[]
 const stitches=p.template.stitches??[]
 const paired=[...bindings,...stitches]
 const wrapped=p.template.wrapEdges??[]
 const joined=!!paired.length||!!wrapped.length
 const autoEdges=p.template.photoFit&&!joined?photoEdges(p.template):[]
 const across=([a,b]:Edge)=>wrapped.some(([i,j])=>a===i&&b===j)
 function sewBack(selected:Edge){
  const wrapEdges=across(selected)?wrapped.filter(([i,j])=>i!==selected[0]||j!==selected[1]):[...wrapped,selected]
  if(apply([{type:'template',template:{...p.template,wrapEdges}}])){
   mark(undefined);align(null);simulate(true)
   say(wrapEdges.length?'前后片共 '+wrapEdges.length+' 条缝边':'已拆开前后片')
  }
 }
 function sew(){
  if(!edge||!anchor)return
  if(anchor.join()===edge.join())return say('请选择两条不同的边')
  const length=([i,j]:Edge)=>{
   const r=rings[i],a=r[j],b=r[(j+1)%r.length]
   return Math.hypot(a[0]-b[0],a[1]-b[1])
  }
  const ratio=length(edge)/length(anchor)
  if(!Number.isFinite(ratio)||ratio>2||ratio<.5)return say('缝边长度差超过一倍，请先调整轮廓')
  if(apply([{type:'template',template:{...p.template,stitches:[...stitches,[anchor,edge]]}}])){
   say('已配对原长缝边 · 长度比 '+ratio.toFixed(2))
   align(null);mark(undefined);simulate(true)
  }
 }
 const [curving,bend]=useState<Edge|null>(null)
 function submit(r:XY[][],keep=false,sewn=bindings,control?:XY){
  try{
   let template=draftTemplate(p.template,r)
   if(p.template.finishes){
    const t=p.template
    if(keep&&drag.current){
     const [i,j]=drag.current
     template=changeJoint(t,false,[i,j],{move:r[i][j]})
    }else if(r.length>rings.length)template=addPanel(t,r.at(-1)!)
    else if(r.length<rings.length)template=removePanel(t,index)
    else if(edge&&r[edge[0]].length!==rings[edge[0]].length){
     template=changeJoint(t,false,edge,control?{bend:control}:'insert')
    }
   }
   if(template.panelFabric&&template.panelFabric.length!==r.length){
    if(preset)delete template.panelFabric
    else if(template.panelFabric.length>r.length)template.panelFabric.splice(index,1)
    else template.panelFabric.push(null)
   }
   if(template.panelRoles&&template.panelRoles.length!==r.length)delete template.panelRoles
   if(template.assembly&&template.assembly.frames.length!==r.length){
    delete template.assembly
    template.referenceMm=null
   }
   if(sewn.length||p.template.bindings)template.bindings=sewn
   if(keep&&preset){
    template=structuredClone(p.template)
    const [i,j]=drag.current!
    const a=r[i][j],b=original[i][j]
    for(const region of template.regions.slice(0,3)){
     for(const q of region.outline){
      const match=q[0]===b[0]&&q[1]===b[1]
      const reflected=Math.abs(q[0]+b[0]-1)<1e-6&&q[1]===b[1]
      if(match||reflected){q[0]=b[0]===.5?.5:match?a[0]:1-a[0];q[1]=a[1]}
     }
    }
    for(let k=0;k<3;k++)template.regions[k+4].outline=structuredClone(template.regions[k].outline)
    draftTemplate(template,template.regions.slice(0,original.length).map(t=>t.outline))
   }
   if(!apply([{type:'template',template}]))return false
   say('已同步三维网格');mark(undefined);align(null);bend(null);draw(null);return true
  }catch(e){say((e as Error).message);return false}
 }
 const point=(e:React.PointerEvent<SVGSVGElement>):XY=>{
  const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  return [v.x/400,v.y/400].map(n=>Math.max(0,Math.min(1,n))) as XY
 }
 function savePattern(){
  const stitches=[...paired.flat(),...wrapped].map(([i,j])=>{const a=rings[i][j],b=rings[i][(j+1)%rings[i].length];return '<path stroke="#179482" stroke-width="3" stroke-dasharray="6 4" d="M'+a[0]*1000+' '+a[1]*1000+' L'+b[0]*1000+' '+b[1]*1000+'"/>'}).join('')
  const body=rings.map(r=>'<polygon points="'+r.map(([x,y])=>x*1000+','+y*1000).join(' ')+'" fill="none" stroke="black"/>').join('')
  const mm=p.template.referenceMm
  const dimensions=mm?'width="'+mm.width+'mm" height="'+mm.height*1.04+'mm"':''
  download(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" '+dimensions+' viewBox="0 0 1000 1040">'+body+stitches+'<text y="1030">设计沟通草稿 · '+(mm?'排料图宽 '+mm.width.toFixed(2)+' mm':'相对坐标')+' · 未加缝份</text></svg>'],{type:'image/svg+xml'}),'裁片草稿.svg')
 }
 const locked=glb?p.model?.locked:part?part.locked:p.parts.some(t=>t.locked)
 return <section className="dual">
 <aside><small>01　/　SOURCE</small><h2>结构与裁片</h2>
 <select disabled={generating} aria-label="立体对象" value={glb?'glb':part?.id??'cloth'} onChange={e=>{pick(e.target.value);say('')}}>
 <option value="cloth">当前服装</option>{p.parts.filter(t=>t.kind==='brooch').map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
 {p.model&&<option value="glb">外部实体 · GLB</option>}</select>
 {source&&<div className="rebuild">{part&&<label><input type="checkbox" checked={metal} onChange={e=>polish(e.target.checked)}/> 金属光泽推测</label>}<label><input type="checkbox" disabled={generating} checked={approved===source} onChange={e=>approve(e.target.checked?source:undefined)}/> 同意将这张去底图交给{inferenceHost}重建</label><button className="primary" disabled={p.model?.locked||(!generating&&source!==approved)} onClick={()=>generating?job.current?.abort():void generate()}>{generating?'取消重建':'从照片生成三维实体'}</button>
 <p>{guest?'只将已去底图发送到本站 AI 服务器上的 TripoSR，':'先启动本机三维重建.cmd。只将已去底图发送到此电脑上的 TripoSR，'}生成结果会替换外部实体。隐藏面由模型推测。</p></div>}
 {source&&part&&<details className="linkFit"><summary>按照片轮廓重建独立链节</summary>
 <p>适合平铺成环的手链或脚链。按轮廓排列交错椭圆链节，数量、颜色由你指定。会替换外部实体。</p>
 <label>链节数量 · {links}<input type="range" min={12} max={72} step={2} value={links} onChange={e=>count(+e.target.value)}/></label>
 <label>金属参考色 <input type="color" value={alloy} onChange={e=>tint(e.target.value)}/></label>
 <button disabled={generating||p.model?.locked} onClick={async()=>{
  setBusy(true)
  try{await importFile(await fitChain(urls[source],links,alloy));pick('glb');say('已按照片路径分节。静态装配，未模拟关节运动。')}
  catch(e){say((e as Error).message)}finally{setBusy(false)}
 }}>生成独立链节</button></details>}
 <p role="status">{note}</p>
 {cloth&&<>
 <div className="panelModes"><button disabled={!!trying} className={!draping?'sel':''} onClick={()=>simulate(false)}>立体造型</button>
 <button className={draping?'sel':''} onClick={()=>simulate(true)}>缝合垂坠</button></div>
 {autoEdges.length>0&&<details className="patternFiles"><summary>按照片推测前后缝边</summary>
 <p>仅适合正面平铺图。紫色线会缝到同形背片，领口、袖口和下摆开口需手动核对。</p>
 <svg viewBox="0 0 200 200" style={{height:136,width:'100%'}}>
 <polygon points={rings[0].map(([x,y])=>x*200+','+y*200).join(' ')} fill="#d3e7e2"/>
 {autoEdges.map(([,j])=>{const r=rings[0],a=r[j],b=r[(j+1)%r.length];return <line key={j} x1={a[0]*200} y1={a[1]*200} x2={b[0]*200} y2={b[1]*200} stroke="#874598" strokeWidth={2}/>})}</svg>
 <button disabled={locked||generating} onClick={()=>{
  if(apply([{type:'template',template:{...p.template,wrapEdges:autoEdges}}])){
   mark(undefined);align(null);simulate(true);say('已应用推测缝边，点紫色线可逐边拆开')
  }
 }}>应用 {autoEdges.length} 条推测缝边</button></details>}
 {canWrap(p.template)&&<WrapPanel key={'wrap-'+p.id+'-'+p.revision} p={p} active={!!trying&&!!sample?.wrap}
  disabled={!!locked||generating||!!sketch||!!draft||!!trying&&!sample?.wrap}
  show={project=>{if(project)simulate(true);tryOn(project?{source:p,project,wrap:true}:undefined)}}
  apply={template=>{
   if(!apply([{type:'template',template}]))return false
   mark(undefined);align(null);bend(null);simulate(true);say('已更新前后缝边，叠搭和图案保留')
   return true
  }}/>}
 <SkirtTool key={p.id+'-'+p.revision} p={p} disabled={!!locked||generating||!!sketch||!!draft||!!trying&&!!sample?.wrap} preview={showSkirt} apply={ops=>{
  if(!apply(ops))return false
  drag.current=null;mark(undefined);align(null);bend(null);choose(0);simulate(true)
  say('裙摆与开衩已应用，可撤销或重新调整')
  return true
 }}/>
 <PatternMachine key={'gc-'+p.id+'-'+p.revision} disabled={!!locked||generating} apply={apply} done={()=>{
  drag.current=null;mark(undefined);align(null);bend(null);draw(null);stage(undefined);choose(0);simulate(true);say('已载入 GarmentCode 纸样')
 }}/>
 <NedoLab key={'nedo-'+p.id+'-'+p.revision} p={p}/>
 <FreeSewing auto={startSewing} previous={p.template.assembly?.recipe} disabled={locked||generating} apply={apply} done={()=>{
  drag.current=null;mark(undefined);align(null);bend(null);draw(null);stage(undefined);choose(0);simulate(true);say('量体纸样已载入 · 可拖动节点微调')
 }}/>
 <PatternFiles t={p.template} disabled={locked||generating} apply={apply} done={()=>{
  drag.current=null;mark(undefined);align(null);bend(null);draw(null);stage(undefined);choose(0);simulate(true);say('已载入空间排片 · 可拖动左侧纸样节点')
 }}/>
 {index<rings.length&&!sketch&&<details className="pieceSwatch"><summary>第 {index+1} 片 · {p.template.panelFabric?.[index]?.kind??'分片面料与经向'}</summary>
 <PanelMaterial key={p.revision+'-'+index} index={index} initial={p.template.panelFabric?.[index]} color={p.parts.find(t=>t.kind==='fabric')?.color??'#ffffff'} kind={p.costs?.fabric??'待确认'} disabled={locked||generating} submit={fabric=>{
  const list=rings.map((_,i)=>i===index?fabric:p.template.panelFabric?.[i]??null)
  const template={...p.template,panelFabric:list.some(Boolean)?list:undefined}
  if(apply([{type:'template',template}]))say('已更新第 '+(index+1)+' 片面料及预算')
 }}/>
 </details>}
 {p.template.assembly&&<p>第 {Math.min(index+1,rings.length)} 片 · {p.template.assembly.frames[index]?.name}</p>}
 {draping&&<p>动态预演 · {(trying??p).template.wrapEdges?.length?((trying??p).template.wrapEdges!.length+' 条前后缝边'):((preset&&rings.length===3?2:paired.length)+' 组片间缝边')}。试拉不会改动纸样。</p>}
 <svg className="draftBoard" viewBox="0 0 400 400" onPointerDown={e=>{if(curving){submit(curveEdge(rings,curving,point(e)),false,bindings,point(e));return}if(sketch)draw([...sketch,point(e)])}} onPointerMove={e=>{
  if(!drag.current)return
  const [i,j]=drag.current,next=structuredClone(rings)
  movePaperJoint(p.template,next,[i,j],point(e));stage(next)
 }} onPointerUp={()=>{if(drag.current&&draft)submit(draft,true);drag.current=null;stage(undefined)}} onPointerCancel={()=>{drag.current=null;stage(undefined)}}>
 {rings.map((r,i)=><g key={i}><polygon points={r.map(([x,y])=>x*400+','+y*400).join(' ')} fill={i===index?'#b6d4cc77':'#bbb7'} onClick={()=>choose(i)}/>
 {r.map(([x,y],j)=>{const b=r[(j+1)%r.length];return <line key={j} x1={x*400} y1={y*400} x2={b[0]*400} y2={b[1]*400} stroke={edge?.[0]===i&&edge[1]===j?'#d25b30':across([i,j])?'#874598':paired.some(pair=>pair.some(([a,b])=>a===i&&b===j))?'#00a17f':'#284b48'} strokeWidth={3} onClick={()=>{if(sketch||curving)return;choose(i);mark([i,j])}}/>})}
 {r.map(([x,y],j)=><circle key={j} cx={x*400} cy={y*400} r={p.template.assembly?2.5:r.length>32?3:6} stroke="#154f4b" fill="white" onPointerDown={e=>{if(sketch||curving||locked||generating)return;choose(i);drag.current=[i,j];e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)}}/>)}</g>)}
 {sketch&&<polyline points={sketch.map(([x,y])=>x*400+','+y*400).join(' ')} stroke="#d25b30" strokeWidth="3" fill="#da743522"/>}
 {stitches.map((pair,k)=>{
  const pts=pair.map(([i,j])=>{const r=rings[i],a=r[j],b=r[(j+1)%r.length];return [200*(a[0]+b[0]),200*(a[1]+b[1])]})
  return <line pointerEvents="none" key={k} x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} strokeOpacity={p.template.assembly?.22:1} stroke="#b65a28" strokeDasharray="5 4" strokeWidth="2"/>
 })}
 </svg>
 <p>{p.template.sections?'拖节点改轮廓，点线选边。':'拖点联动左右袖与正背面。逐点闭合新片将替换预设版型，可撤销。'}</p>
 <fieldset disabled={locked||generating}>
 {sketch?<><button onClick={()=>draw(sketch.slice(0,-1))}>退一点</button><button onClick={()=>draw(null)}>取消</button><button disabled={sketch.length<3} onClick={()=>submit([...(p.template.sections??[]),sketch])}>闭合并应用</button></>:<>
 <button onClick={()=>{mark(undefined);draw([])}}>逐点画片</button>
 <button disabled={preset||!edge||joined} onClick={()=>{if(!edge)return;const [i,j]=edge,next=structuredClone(rings),r=next[i],a=r[j],b=r[(j+1)%r.length];r.splice(j+1,0,[(a[0]+b[0])/2,(a[1]+b[1])/2]);submit(next)}}>分割选边</button>
 {!preset&&edge&&<button disabled={joined} onClick={()=>{bend(curving?null:edge);say(curving?'':'点击画板设置贝塞尔控制点')}}>{curving?'取消曲线':'弯曲选边'}</button>}
 {!preset&&!p.template.assembly&&edge&&!paired.some(pair=>pair.some(([i,j])=>i===edge[0]&&j===edge[1]))&&<button onClick={()=>sewBack(edge)}>{across(edge)?'拆开此边背缝':'与背片同边缝合'}</button>}
 {edge&&stitches.some(pair=>pair.some(e=>e.join()===edge.join()))&&<button onClick={()=>{
  const retained=stitches.filter(pair=>!pair.some(e=>e.join()===edge.join()))
  if(apply([{type:'template',template:{...p.template,stitches:retained}}])){mark(undefined);align(null);say('已拆开选中的一对缝段')}
 }}>拆开选中缝段</button>}
 {joined&&<button onClick={()=>{if(p.template.backPanels)return say('请在自由剪裁中分别拆开正背缝边，保留独立背片')
  if(apply([{type:'template',template:{...p.template,bindings:[],stitches:[],wrapEdges:[],assembly:undefined,panelRoles:p.template.finishes?p.template.panelRoles:undefined,backPanels:undefined}}])){align(null);mark(undefined);say('已拆线')}}}>拆开全部缝合边 ({paired.length+wrapped.length})</button>}
 <button disabled={preset||joined||rings.length<2||index>=rings.length} onClick={()=>{if(submit(rings.filter((_,i)=>i!==index)))choose(0)}}>删除此片</button>
 {!preset&&edge&&<button onClick={()=>{const [i,j]=edge;mark(undefined);say('选另一条边，片内原长缝合可收省');align([i,j])}}>设为缝合基边</button>}
 {edge&&anchor&&<button className="primary" onClick={sew}>原长缝合</button>}
 {edge&&anchor&&edge[0]!==anchor[0]&&<button onClick={()=>{try{const r=joinEdges(rings,anchor!,edge);if(submit(r,false,[...bindings,[anchor!,edge]]))say('边已对齐并绑定，拖动端点将同步两片')}catch(e){say((e as Error).message)}}}>对齐并缝合</button>}
 </>}
 </fieldset>
 <button onClick={savePattern}>导出轮廓 SVG</button>
 </>}
 {glb&&p.model&&<><p>{p.assets.find(t=>t.id===p.model!.assetId)?.source}</p><button onClick={()=>apply([{type:'model',model:{...p.model!,locked:!locked}}])}>{locked?'解锁实体':'锁定实体'}</button><button disabled={locked} onClick={()=>apply([{type:'model',model:null}])}>移除实体</button></>}
 <h3>导入三维资产</h3>
 <p>静态 GLB 2.0 · 内嵌纹理 · 最多 31 MiB。导入后替换当前外部实体，可撤销。仅导入有权使用的文件。</p>
 <ReliefPanel source={source?urls[source]:undefined} disabled={generating} locked={!!p.model?.locked} commit={async file=>{
  setBusy(true)
  try{await importFile(file);pick('glb');say('已采用浮雕，可继续拉形。')}finally{setBusy(false)}
 }}/>
 <details><summary>导回 OBJ · InstantMesh / Garment3DGen</summary>
 <p>选择单个 OBJ，可同时选一张色图。支持 UV 和顶点色，忽略 MTL 路径。无色时使用雾蓝。会内嵌成 GLB，替换当前实体，可撤销。请仅导入有权使用的作品。</p>
 <input type="file" aria-label="导入 OBJ 与色图" multiple accept=".obj,.png,.jpg,.jpeg,.mtl" disabled={p.model?.locked||generating} onChange={async e=>{
  const files=Array.from(e.target.files??[]);e.target.value=''
  if(!files.length)return
  await readOBJ(files) }}/>
 </details>
 <SequencePanel disabled={!!p.model?.locked||generating} commit={readOBJ}/>
 <input type="file" aria-label="导入 GLB" accept=".glb" disabled={p.model?.locked||generating} onChange={async e=>{
  const f=e.target.files?.[0];e.target.value='';if(!f)return
  try{say('正在检查模型…');await importFile(f);pick('glb');say('已导入实体')}catch(e){say((e as Error).message)}
 }}/>
 <p>{glb?(p.assets.find(t=>t.id===p.model!.assetId)?.source.includes('TripoSR')?'单图生成 · 全部几何及隐藏面均为推测':'外部模型 · 独立于裁片'):p.template.assembly&&cloth?'按纸样空间坐标装配 · 姿态为估算':part?.photo||cloth&&p.template.sections?p.textile?.rearId&&cloth?'背照配准 · 厚度估计':'背面与厚度为推测':'三维拉形单独保存，不反推二维裁剪线。'}</p>
 </aside>
 <Physical slice={locked||generating||trying?undefined:t=>{
  if(!apply([{type:'template',template:t}]))return false
  mark(undefined);align(null);choose(0);bend(null);draw(null);stage(undefined)
  say('已分为 '+t.sections!.length+' 片 · 剪线写入纸样')
  return true
 }} key={glb?'model':part?.id??(draping?'cloth-motion':'cloth')} draping={cloth&&draping} bake={p.model?.locked||trying?undefined:async f=>{await importFile(f);pick('glb');say('已保存当前网格，可旋转、拉形或导出')}} binary={glb?binary:undefined} p={trying??p} urls={urls} part={part} exit={exit} apply={locked||generating||(cloth&&draping)?undefined:sculpt}/>
 </section>
}
