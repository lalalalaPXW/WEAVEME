import {useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {createProject,type Project,type Batch} from './contracts'
import {DesignEngine} from './modules/design-engine'
import {palette} from './modules/color'
import {loadLocal,saveLocal,packProject,unpackProject} from './modules/project-delivery'
import './validation.css'

const slot='weaveme:last'
function App(){
  const [engine,setEngine]=useState(()=>new DesignEngine(createProject()))
  const files=useRef<Record<string,Uint8Array>>({})
  const [p,setProject]=useState(()=>engine.getSnapshot())
  const [message,setMessage]=useState('示例数据 · 尚未保存')
  const [busy,setBusy]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const fabric=p.parts.find(t=>t.kind==='fabric')
  const color=fabric?.color??'#304B3B'
  async function run(fn:()=>string|Promise<string>){
    setBusy(true)
    try { setMessage(await fn()) }
    catch(error){setMessage(error instanceof Error?error.message:'操作未完成')}
    finally { setBusy(false) }
  }
  function edit(operations:Batch['operations']){
    engine.execute({id:crypto.randomUUID(),projectId:p.id,baseRevision:p.revision,operations})
    setProject(engine.getSnapshot())
    return '已修改 · 请保存'
  }
  function open(data:{project:Project,files:Record<string,Uint8Array>}){
    const next=new DesignEngine(data.project)
    if(engine.canUndo && !confirm('载入将替换当前工作区和本次撤销历史，请确认已备份。'))return '已取消'
    files.current=data.files
    setEngine(next)
    setProject(next.getSnapshot())
    return '已载入工程'
  }
  return <main>
    <header><b>WEAVEME　织我</b><span>P0　/　工程验证</span></header>
    <section>
      <div className="sample" style={{background:color}}>
        <span>衣身色样</span><strong>{color}</strong>
      </div>
      <article>
        <small>修订 {p.revision}　·　{p.parts.length} 个部件</small>
        <h1>工程读写验证</h1>
        <fieldset disabled={busy}>
          <div className="row">{fabric && palette('#304B3B').map(hex=>
            <button key={hex} className="swatch" style={{background:hex}} aria-label={hex} title={hex}
              disabled={fabric.locked||hex===color} aria-pressed={hex===color}
              onClick={()=>run(()=>edit([{type:'edit',target:fabric.id,patch:{color:hex}}]))}/>)}
          {fabric&&<button onClick={()=>run(()=>edit([{type:'lock',target:fabric.id,locked:!fabric.locked}]))}>{fabric.locked?'解锁':'锁定'}</button>}</div>
          <div className="row">{(['undo','redo'] as const).map(action=>
            <button key={action} disabled={action==='undo'?!engine.canUndo:!engine.canRedo}
              onClick={()=>run(()=>{engine[action]();setProject(engine.getSnapshot());return '已修改 · 请保存'})}>
              {action==='undo'?'撤销':'重做'}</button>)}</div>
          <div className="row">
            <button className="primary" onClick={()=>run(async()=>{await saveLocal(p,files.current);localStorage.setItem(slot,p.id);return '已保存到当前浏览器'})}>本地保存</button>
            <button onClick={()=>run(async()=>{const data=await loadLocal(localStorage.getItem(slot)??'');return data?open(data):'当前浏览器没有存档'})}>重开最近工程</button>
          </div>
          <div className="row">
            <button onClick={()=>run(async()=>{
              const bytes=await packProject(p,files.current)
              const a=document.createElement('a')
              a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)]))
              a.download=p.id+'.weaveme'
              a.click()
              setTimeout(()=>URL.revokeObjectURL(a.href),30000)
              return '已生成工程备份'
            })}>导出工程</button>
            <button onClick={()=>input.current?.click()}>导入工程</button>
            <input hidden type="file" ref={input} accept=".weaveme" onChange={e=>{
              const file=e.target.files?.[0]
              e.target.value=''
              if(file)void run(async()=>open(await unpackProject(new Uint8Array(await file.arrayBuffer()))))
            }}/>
          </div>
        </fieldset>
        <output>{message}</output>
      </article>
    </section>
    <footer>本地验证环境　/　仅保存当前修订，重开后撤销历史清空。</footer>
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)

