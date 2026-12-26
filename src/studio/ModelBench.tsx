import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {originForm,type GroupForm} from '../contracts/groupForm'
import type {Part} from '../modules/garments'
import {catalogLayers,designs} from './JewelryLibrary'
import {Workbench} from './Workbench'
import {Jewel} from './Jewel'
import './gemBench.css'

const fields=[
 ['width','宽度',50,150,'%'],['height','高度',50,150,'%'],['depth','厚度',50,150,'%'],
 ['spin','正面旋转',-180,180,'°'],['x','左右',-25,25,''],['y','上下',-25,25,''],['z','前后',-25,25,'']
] as const
const empty=(v:GroupForm)=>Object.keys(originForm).every(key=>v[key as keyof GroupForm]===originForm[key as keyof GroupForm])
export function ModelBench({a,urls,save,close}:{a:Part,urls:Record<string,string>,save:(patch:Partial<Part>)=>boolean,close:()=>void}){
 const model=a.catalogModel!,layers=catalogLayers(model.key)
 const dialog=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 const [index,pick]=useState(0),[solo,isolate]=useState(false),[error,warn]=useState('')
 const initial=model.forms??layers.map(()=>null)
 const [forms,set]=useState(initial)
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 const current=forms[index]??originForm
 function change(v:Partial<GroupForm>){
  const next={...current,...v}
  set(forms.map((f,i)=>i===index?empty(next)?null:next:f))
  warn('')
 }
 const visible=forms.some(f=>!f?.hidden)
 const draft=solo?forms.map((_,i)=>i===index?{...current,hidden:false}:{...originForm,hidden:true}):forms
 const design={...a,pieces:solo?[]:a.pieces,catalogModel:{...model,forms:draft}}
 const changed=JSON.stringify(forms)!==JSON.stringify(initial)
 return createPortal(<dialog className="gemBench" ref={dialog} aria-label="原模型分组塑形" onCancel={close}>
 <header><h2>{designs[model.key]} · 原模型分组塑形</h2><button onClick={close}>取消　×</button></header>
 <div className="groupLayout">
 <section><div className="proofSurface">
 <Workbench tools part={design} urls={urls} svg={svg}/>
 <svg ref={svg} width="100%" height="100%" viewBox="-50 -50 100 100"><Jewel a={design}/></svg></div>
 <label><input type="checkbox" checked={solo} onChange={e=>isolate(e.target.checked)}/> 仅查看选中组（包括已移除的部件）</label></section>
 <section><h3>选择要调整的部件</h3>
 <select aria-label="原模型部件" value={index} onChange={e=>pick(+e.target.value)}>{layers.map((l,i)=>
 <option key={i} value={i}>{i+1} · {l.accent?'镶石':'构件'} · {l.name}{forms[i]?.hidden?'（已移除）':forms[i]?'（已调整）':''}</option>)}</select>
 <p>同组部件一起变化。宽高厚沿部件自身方向缩放，位移以原模型基准长度为 100，正值向右、向上、向前。</p>
 <div className="groupControls">{fields.map(([key,label,min,max,unit])=>
 <label key={key}>{label}　{current[key]}{unit}<input type="range" aria-label={label} min={min} max={max} value={current[key]} disabled={current.hidden} onChange={e=>change({[key]:+e.target.value})}/></label>)}</div>
 <label><input type="checkbox" checked={current.hidden} onChange={e=>change({hidden:e.target.checked})}/> 从作品中移除此组</label>
 <p>移除后可在这里恢复。变形不会自动补齐接缝或调整镶爪，请检查穿插和悬空。</p></section></div>
 <footer><span role="status">{error||(!visible?'至少保留一组。':solo?'仅查看选中组不会移除其他部件。':a.widthMm?'应用后须重新确认宽度。':'相对比例仅用于外观设计。')}</span>
 <button onClick={()=>change(originForm)}>复位此组</button>
 <button className="primary" disabled={!visible||!changed} onClick={()=>{
  if(save({catalogModel:{...model,forms:forms.some(Boolean)?forms:undefined},widthMm:null}))close()
  else warn('未应用，请检查当前工程与图层状态。')
 }}>应用分组调整</button></footer>
 </dialog>,document.body)
}
