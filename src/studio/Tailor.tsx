import {useState} from 'react'
import cdt from 'cdt2d'
import {panels,paperSplice,paperHem,type Seam} from '../contracts/panels'
import type {Project} from '../contracts'
import {Canvas} from './Canvas'

export function splitPanels(outline:[number,number][],curve:Seam['curve']){
 const {seam,top,bottom}=panels(outline,curve)
 function mesh(points:number[][]){
  const edges=points.map((_,i)=>[i,(i+1)%points.length])
  return {points,triangles:cdt(points,edges,{exterior:false})}
 }
 const first=mesh(top),second=mesh(bottom)
 return {first,second,pairs:seam.map((v,i)=>[top.indexOf(v),i])}
}
export function Tailor({p,side,urls,apply}:{p:Project,side:string,urls:Record<string,string>,apply:(s:Seam[])=>void}){
 const face=side==='front'?'front':'back'
 const outline=p.template.regions.find(t=>t.id===side+'0')!.outline
 const free=!!p.template.finishes
 const max=(free?paperHem(p.template,face==='back'):Math.min(...outline.slice(6,-1).map(a=>a[1])))-.025
 const other=p.parts[0].seams?.filter(s=>s.side!==side)??[]
 const [s,change]=useState<Seam>(p.parts[0].seams?.find(t=>t.side===side)??{side:face,curve:[.46,.56,.4,.46],color:'#455262'})
 const [grid,toggle]=useState(false)
 const seams=[...other,s],candidate={...p,parts:p.parts.map(t=>t.id==='zone0'?{...t,seams}:t)}
 const mesh=free?null:splitPanels(outline,s.curve)
 const compatible=!free||!!paperSplice(p.template,s)
 return <div className="orbit">
 <div style={{position:'relative',width:590,height:590,pointerEvents:'none'}}>
 <Canvas p={candidate} urls={urls} side={side} selected="" clean zoom={100} select={()=>{}} move={()=>{}}/>
 <svg viewBox="0 0 1 1" style={{position:'absolute',inset:0,touchAction:'none',pointerEvents:'auto'}}>
 {grid&&mesh&&[mesh.first,mesh.second].map((m,j)=><g key={j}>{m.triangles.map((tri,k)=><polygon key={k} points={tri.map(i=>m.points[i].join(',')).join(' ')} fill="none" stroke="#4335" strokeWidth=".0008"/>)}</g>)}
 <polyline points={s.curve.map((y,i)=>[.25+i/6,y].join(',')).join(' ')} fill="none" stroke="#40352c" strokeDasharray=".008 .006" strokeWidth=".002"/>
 {s.curve.map((y,i)=><circle key={i} cy={y} cx={.25+i/6} r=".014" fill="white" stroke="#252525" strokeWidth=".003" cursor="ns-resize" onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{
  if(!e.currentTarget.hasPointerCapture(e.pointerId))return
  const r=e.currentTarget.ownerSVGElement!.getBoundingClientRect()
  const curve:Seam['curve']=[...s.curve];curve[i]=Math.max(.2,Math.min(max,(e.clientY-r.top)/r.height))
  change({...s,curve})
 }}/>)}</svg></div>
 <div><small>{face==='front'?'正面':'背面'} / 衣身分割</small><h2>曲线裁片</h2>
 <p>上下拖动四个节点，调整两侧的落点与中间弧度。每面一条分割线。</p>
 <label>下片参考色<input type="color" value={s.color} onChange={e=>change({...s,color:e.target.value})}/></label>
 {mesh?<><p>上片 {mesh.first.triangles.length} · 下片 {mesh.second.triangles.length} 个三角形<br/>{mesh.pairs.length} 对缝合点 · 尺寸未校准</p>
 <button onClick={()=>toggle(!grid)}>{grid?'隐藏网格':'显示网格'}</button></>:<p role="status">{compatible?'沿当前衣身调整分色，保留自由裁片的网格与接缝。':'分色线超出衣身，请上移控制点或在自由剪裁中检查下摆线。'}</p>}
 <button onClick={()=>apply(other)}>移除本面裁线</button>
 <button className="primary" disabled={!compatible} onClick={()=>apply(seams)}>{free?'确认分色':'确认分割'}</button></div></div>
}
