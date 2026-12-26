import type {Control} from './BoardTools'
import {Workbench,type Sculpt} from './Workbench'
import {panels,paperSplice} from '../contracts/panels'
import {ClothFinish} from './SurfaceFinish'
import {flatDrapes,usesBodyCloth} from '../modules/surface'
import {useMemo,useId,useRef,useState,type PointerEvent} from 'react'
import {bounds,type Part} from '../modules/garments'
import type {Project} from '../contracts'
import {Jewel} from './Jewel'
export function Canvas({air,sculpt,p,side,selected,select,move,validate,urls,zoom,clean=false,lit=false}:{air?:import('react').RefObject<Control|null>,sculpt?:Sculpt,lit?:boolean,p:Project,side:string,selected:string,select:(s:string)=>void,move:(a:Part)=>void,validate?:(a:Part)=>boolean,urls:Record<string,string>,zoom:number,clean?:boolean}){
 const scope=useId().replace(/[^a-z0-9]/gi,'')
 const svg=useRef<SVGSVGElement>(null)
 const drag=useRef<{a:Part,x:number,y:number,id:number}|null>(null)
 const [preview,set]=useState<Part>()
 function point(e:PointerEvent){return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())}
 function update(e:PointerEvent,end=false){
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  const q=point(e),a=d.a
  const next={...a,anchorXY:bounds(a,a.anchorXY[0]+(q.x-d.x)/600,a.anchorXY[1]+(q.y-d.y)/600)}
  if(Math.abs(next.anchorXY[0]-.5)<.006)next.anchorXY[0]=.5
  if(Math.abs(next.anchorXY[1]-.5)<.006)next.anchorXY[1]=.5
  if(end){drag.current=null;set(undefined);if(Math.hypot(q.x-d.x,q.y-d.y)>1)move(next)}else if(!validate||validate(next))set(next)
 }
 const overlay=useMemo(()=>flatDrapes((p.drapes??[]).filter(l=>!usesBodyCloth(p,l)),side),[p,side])
 const tile=p.textile?600/p.textile.repeat:0
 const regions=p.template.regions.filter(a=>a.side===side)
 const fabrics=p.parts.filter(a=>a.kind==='fabric')
 const splice=fabrics[0].seams?.find(s=>s.side===side)
 const cut=splice&&(p.template.finishes?paperSplice(p.template,splice):panels(regions[0].outline,splice.curve))
 const coords=(v:number[][])=>v.map(([x,y])=>x*600+','+y*600).join(' ')
 const board=side==='back'&&p.template.backPanels?p.template.backPanels:p.template
 const sections=board.sections
 const finish=board.finishes
 const oriented=(ring:[number,number][])=>coords(side==='front'?ring:ring.map(([x,y])=>[1-x,y]))
 const bodyClip='url(#body-'+scope+')'
 const traced=p.template.traced
 const bottom=regions[0].outline.slice(6,-1)
 const lower=['cut8','cut9'].includes(p.template.id)
 const collar=side==='front'?134:79
 const start=p.template.id==='cut2'?204:225
 const poly=(i:number)=>regions[i].outline.map(([x,y])=>x*600+','+y*600).join(' ')
 return <>{lit&&!clean&&<div hidden className="reverseSurface"><Canvas p={p} side={side==='front'?'back':'front'} selected="" select={()=>{}} move={()=>{}} urls={urls} zoom={100} clean/></div>}{lit&&<Workbench air={air} tools={!clean} sculpt={sculpt} urls={urls} svg={svg} project={p} side={side} zoom={zoom}/>}<svg ref={svg} id={clean?"design-"+scope:"design"} viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg" style={{width:zoom+'%',height:zoom+'%',touchAction:'none'}} onPointerMove={e=>update(e)} onPointerUp={e=>update(e,true)} onPointerCancel={()=>{drag.current=null;set(undefined)}}>
 <defs><linearGradient id={"shade-"+scope}>{[0,.06,.15,.35,.62,.88,.97,1].map((x,i)=><stop key={x} offset={x} stopColor={i===2||i===4?'#fff':'#000'} stopOpacity={[.16,.07,.14,.01,.06,.08,.035,.16][i]}/>)}</linearGradient>
 <clipPath id={'body-'+scope}>{finish&&sections?.map((ring,i)=>finish.zones[i]===0&&<polygon key={i} points={oriented(ring)}/>)}</clipPath>
 <clipPath id={"limit-"+scope}>{sections?sections.map((r,i)=><polygon key={i} points={coords(side==='front'?r:r.map(([x,y])=>[1-x,y]))}/>):(traced?[0]:[0,1,2]).map(i=><polygon key={i} points={poly(i)}/>)}</clipPath></defs>
 {sections?<rect width="600" height="600" clipPath={'url(#limit-'+scope+')'} fill={p.textile?'transparent':fabrics[0].color} onClick={()=>select(fabrics[0].id)}/>:(traced?[0]:[1,2,0]).map(i=><g key={i} onClick={()=>select(fabrics[side==="back"&&i>0?3-i:i].id)} stroke="#0002" strokeWidth=".8"><polygon points={poly(i)} fill={fabrics[side==="back"&&i>0?3-i:i].color}/><polygon data-baked="true" points={poly(i)} fill={"url(#shade-"+scope+")"}/></g>)}
 {finish&&!p.textile&&sections?.map((ring,i)=>{
  const part=fabrics[finish.zones[i]??0]
  return <polygon key={i} points={oriented(ring)} fill={part.color} onClick={()=>select(part.id)}/>
 })}
 {p.textile&&(!traced||side==="front"||sections)&&<g pointerEvents="none" clipPath={'url(#limit-'+scope+')'}><defs><pattern id={'tile'+scope} width={tile} height={tile} patternUnits="userSpaceOnUse"><image href={urls[side==='back'&&p.textile.rearId?p.textile.rearId:p.textile.assetId]} width={tile} height={tile}/></pattern></defs><rect transform={sections&&!p.textile.rearId&&side==='back'?'translate(600 0) scale(-1 1)':undefined} width="600" height="600" fill={'url(#tile'+scope+')'}/></g>}
 {board.panelFabric?.map((swatch,i)=>{
  if(!swatch?.color)return null
  const ring=sections?.[i]??p.template.regions[i].outline
  return <polygon key={i} pointerEvents="none" fill={swatch.color} opacity={p.textile?.58:1} style={{mixBlendMode:p.textile?'color':'normal'}} points={coords(side==='front'?ring:ring.map(([x,y])=>[1-x,y]))}/>
 })}
 {board.bindings?.map(([[i,j]],k)=>{
  const r=sections![i],a=r[j],b=r[(j+1)%r.length]
  return <line key={k} x1={600*(side==='front'?a[0]:1-a[0])} x2={600*(side==='front'?b[0]:1-b[0])} y1={600*a[1]} y2={600*b[1]} stroke="#614834" strokeDasharray="3 2" strokeWidth="1.5" pointerEvents="none"/>
 })}
 {cut&&<g pointerEvents="none" clipPath={finish?bodyClip:undefined}><polygon points={coords(cut.bottom)} fill={splice?.color} opacity={tile?.48:1}/><polyline points={coords(cut.seam)} fill="none" stroke="#0007" strokeWidth={2.5}/><polyline points={coords(cut.seam)} transform="translate(0 3)" fill="none" stroke="#fff9" strokeDasharray="3 2"/></g>}
 {finish&&sections&&<>
 <ClothFinish id={scope} hem={Math.max(...sections.flat().map(v=>v[1]))*600} fabric={p.costs?.fabric??'纯棉平纹'}/>
 {sections.map((ring,i)=>{
  const paths=(list:typeof finish.trim)=>list.filter(([k])=>k===i).map(([,j])=>'M'+oriented([ring[j],ring[(j+1)%ring.length]]).replace(' ',' L')).join('')
  const trim=paths(finish.trim),hem=paths(finish.hem)
  if(!trim&&!hem)return null
  const id='edge-'+scope+'-'+i
  return <g key={i} fill="none" strokeLinejoin="round" strokeLinecap="round">
   <defs><clipPath id={id}><polygon points={oriented(ring)}/></clipPath></defs>
   <g clipPath={'url(#'+id+')'}>
    {trim&&<g onClick={()=>select(fabrics[3].id)}>
     <path d={trim} stroke={fabrics[3].color} strokeWidth={lower?52:23}/>
     <path d={trim} stroke="#0004" strokeWidth={lower?46:16} strokeDasharray="1 2" strokeLinecap="butt"/>
    </g>}
    {hem&&<path d={hem} stroke="#0003" strokeWidth="11" strokeDasharray="2 2" strokeLinecap="butt" pointerEvents="none"/>}
   </g>
  </g>
 })}
 </>}
 {!traced&&<>
 <ClothFinish id={scope} hem={(lower?regions[0].outline[7][1]:Math.max(...bottom.map(a=>a[1])))*600} fabric={p.costs?.fabric??'纯棉平纹'}/>
 {lower?<g clipPath={'url(#limit-'+scope+')'}><rect x="60" y="63" width="480" height="26" fill={fabrics[3].color}/><path d="M60 84H540 M300 88v98" fill="none" stroke="#0007" strokeDasharray="2 2"/></g>:<>
 <path d={'M'+start+' 45 Q300 24 '+(600-start)+' 45 C373 '+collar+' 227 '+collar+' '+start+' 45'} fill={fabrics[3].color} stroke="#0002" onClick={()=>select(fabrics[3].id)}/>
 <path d={'M'+(start+12)+' 45 Q300 31 '+(588-start)+' 45 C360 '+(collar-15)+' 240 '+(collar-15)+' '+(start+12)+' 45'} fill="#151416" opacity=".7" onClick={()=>select(fabrics[3].id)}/>
 <path d={'M'+(start+6)+' 45 C366 '+(collar-6)+' 234 '+(collar-6)+' '+(594-start)+' 45'} stroke="#0004" strokeWidth="6" strokeDasharray=".55 1.5" fill="none" pointerEvents="none"/>
 </>}
 </>}
 {(!traced||!!finish?.zones.includes(0))&&<g clipPath={finish?bodyClip:undefined}>
 {p.template.id==='cut10'&&side==='front'&&<g stroke="#15161a99" fill={fabrics[3].color}><path d="M227 46L191 95L220 106L197 119L300 259Z M373 46L409 95L380 106L403 119L300 259Z"/><path d="M300 259V535 M178 370l71 6 M422 370l-71 6"/>{[277,332,387].map(y=><circle key={y} cx={292} cy={y} r={6} fill="#312e29"/>)}</g>}
 {p.template.id==='cut11'&&<g clipPath={'url(#limit-'+scope+')'}>{Array.from({length:7},(_,i)=><path key={i} d={'M15 '+(45+(i+1)*61)+'h570'} stroke="#0006" strokeDasharray="2 1"/>) }<path d="M300 104V535" stroke="#201f1e" strokeWidth="5" strokeDasharray="2 1"/></g>}
 </g>}
 {!traced&&<>
 {regions.slice(0,3).map((r,i)=><polygon key={i} points={poly(i)} fill="none" stroke="#28180e55" strokeWidth="1" strokeDasharray="1.6 1.2" pointerEvents="none" transform={'translate(300 200) scale(.99) translate(-300 -200)'} opacity={r.outline.length===3?0:.55}/>)}
 <polyline stroke="#0003" strokeDasharray="2 2" fill="none" points={coords((lower?bottom.slice(0,2):bottom).map(([x,y])=>[x,y-8/600]))}/>
 </>}
 {overlay&&<image data-drape="true" href={overlay} width="600" height="600" pointerEvents="none"/>}
 {p.parts.filter(a=>a.visible&&a.kind!=='fabric'&&a.regionId.startsWith(side)).sort((a,b)=>a.zIndex-b.zIndex).map(item=>{
 const start=drag.current?.a
 const a:Part=preview?.id===item.id?preview:preview&&start&&item.group&&item.group===preview.group?{...item,anchorXY:[item.anchorXY[0]+preview.anchorXY[0]-start.anchorXY[0],item.anchorXY[1]+preview.anchorXY[1]-start.anchorXY[1]]}:item
 const [w,h]=a.sizeXY.map(x=>x*600)
 return <g key={a.id} data-pin={a.kind==="brooch"?a.id:undefined} clipPath={a.kind==='print'?'url(#limit-'+scope+')':undefined}><g style={{cursor:clean||a.locked?'default':'move'}} transform={'translate('+a.anchorXY.map(n=>n*600).join(' ')+') rotate('+a.rotationDeg+')'} onPointerDown={e=>{
 if(drag.current||!e.isPrimary)return
 select(a.id);if(a.locked||clean)return
 const v=point(e);drag.current={a,x:v.x,y:v.y,id:e.pointerId};svg.current!.setPointerCapture(e.pointerId)
 }}>
 {a.assetId?<image href={urls[a.assetId]} x={-w/2} y={-h/2} width={w} height={h}/>:a.kind==='brooch'?<g transform={'scale('+w/100+')'}>{a.photo&&a.sourceAsset&&<image href={urls[a.sourceAsset]} x="-50" y="-50" width="100" height="100"/>}<Jewel a={a}/></g>:<text textAnchor="middle" dominantBaseline="central" fill={a.color} fontFamily="serif" fontSize={Math.min(h*.83,w/Math.max(1,(a.label||'').length)*1.5)}>{a.label}</text>}
 <rect data-layer={a.id} x={-w/2} y={-h/2} width={w} height={h} fill="transparent" stroke={!clean&&selected===a.id?'#7489a2':'none'} strokeWidth="1.6" strokeDasharray="4 2"/>
 </g></g>})}</svg></>
}

