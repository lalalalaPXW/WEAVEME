import {GemLibraryPicker} from './GemLibraryPicker'
import {GemBench} from './GemBench'
import {useState} from 'react'
import {stones,recut,type Mount,type Piece} from './goldsmith'

export function StonePicker({selected,replace,place,locked}:{selected?:Piece,replace:(p:Piece)=>boolean|undefined,place:(m:Mount,r:number,color:string)=>void,locked:boolean}){
 const [custom,lap]=useState(selected?.mount?.custom),[editing,open]=useState(false)
 const [cut,shape]=useState<Mount['cut']>(selected?.mount?.cut??'圆形')
 const [claws,set]=useState<Mount['claws']>(selected?.mount?.claws??4)
 const [metal,coat]=useState(selected?.mount?.metal??'#d8b472')
 const [color,tint]=useState(selected?.mount?selected.color:stones[0][1] as string)
 const [spin,angle]=useState(selected?.mount?.spin??0)
 const [r,size]=useState(selected?.mount?selected.depth!:7)
 const mount={cut,claws,metal,spin,custom}
 return <fieldset disabled={locked} className="stonePicker"><b>选石与镶嵌</b>
 <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:3}}>{stones.map(([name,hex])=><button key={hex} aria-pressed={color===hex} onClick={()=>tint(hex)}>
 <i style={{display:'block',margin:'1px auto 4px',width:26,height:26,borderRadius:'50%',background:'radial-gradient(at 28% 25%,white,'+hex+' 32%,#191722 95%)'}}/>{name}</button>)}</div>
 <div className="row"><label>石色<input aria-label="石色" type="color" value={color} onChange={e=>tint(e.target.value)}/></label><label>托色<input aria-label="托色" type="color" value={metal} onChange={e=>coat(e.target.value)}/></label></div>
 <GemLibraryPicker color={color} tint={tint} shape={cut}/>
 <label>切型<select aria-label="独立宝石切型" value={custom?'自定':cut} onChange={e=>{lap(undefined);shape(e.target.value as Mount['cut'])}}>{custom&&<option disabled>自定</option>}{['圆形','菱形','水滴'].map(k=><option key={k}>{k}</option>)}</select></label>
 <button aria-haspopup="dialog" onClick={()=>open(true)}>{custom?'编辑自定切型':'自定切型 · 拖动轮廓'}</button>
 {editing&&<GemBench mount={mount} editing={!!selected?.mount} color={color} close={()=>open(false)} accept={m=>{
  if(selected?.mount){if(!replace({...recut(selected,m,r),color}))return false}
  else{lap(m.custom);place(m,r,color)}
  open(false);return true
 }}/>}
 <label>镶法<select aria-label="独立宝石镶法" value={claws} onChange={e=>set(+e.target.value as Mount['claws'])}>{[0,4,6,8].map(k=><option key={k} value={k}>{k?k+' 爪':'包边'}</option>)}</select></label>
 <label>相对半径 · {r}<input type="range" min="2" max="19" value={r} onChange={e=>size(+e.target.value)}/></label>
 <label>转角 · {spin}°<input type="range" min="-180" max="180" value={spin} onChange={e=>angle(+e.target.value)}/></label>
 {selected?.mount&&<button className="primary" onClick={()=>replace({...recut(selected,mount,r),color})}>更新这颗宝石</button>}
 <button onClick={()=>place(mount,r,color)}>放置新宝石</button>
 <small>点白板确定镶位，再拖动微调。宝石名称为外观模拟。</small></fieldset>
}
