import {useNarrow} from './useNarrow'
import {shapeSample,silhouette,traceDraft} from './referenceShape'
import {recall,preferenceWarnings} from './threadRecall'
import {projectQuestion} from './projectQuestions'
import {localDesignAnswer} from './designAnswers'
import {cloudEndpoint,cloudReady,cloudRequest} from './cloudAssistant'
import {BriefEditor} from './BriefEditor'
import {staticSite,guest,inferenceHost,takeGarment} from '../guest'
import {cloContours} from './cloDraft'
import {BlenderDesk} from './BlenderDesk'
import {actions,browserTool,editable,jewelRequest,providers,requestTool,toolContext,toolExamples,toolOps,type Provider,type Action} from './studioTools'
import {MotionRoom} from './MotionRoom'
import {combinedSteps,editLook} from './lookWork'
import {RunwayProof} from './RunwayProof'
import shawlPlan from '../../deliverables/雾织套装/立裁参数.json'
import {refitRequest} from './refitPlan'
import {petalExample,customExample} from './petalPanels'
import {cutExample,layerExample} from './layerCommands'
import {applyWork,construct,draftInstructions,localWork,tailoringExample,workSteps} from './garmentWork'
import {askPaper,paperExample,paperRequest,makePaper,planPaper,type PaperPlan} from './paperAgent'
import {engineRequest,generateFromText,type EngineChoice} from './PatternMachine'
import {garmentRequest,askGarment,planGarment,examplesForGarment,type GarmentPlan} from './garmentAgent'
import {sizeExample} from './sizeCommands'
import {metalChanges,panelChanges,railEditRequest,workshopCommands} from './workshopCommands'
import {chainOf} from './LinkPath'
import model from './topics.json'
import {rank,mergeNotes,findNotes,unsupported} from './topicRank'
import {download} from './media'
import {Study} from './Study'
import {outfitAdvice,variants} from './outfits'
import {crossContacts} from './chainContact'
import {linkReport} from './railConnections'
import {railRequest,railChoices,railDraft,railExample,flexExample,twinExample,tripleExample,lookExample,shawlExample,splitLook} from './railAgent'
import {PinView} from './Jewel'
import {lessons,study} from './lessons'
import {Canvas} from './Canvas'
import {Bom,estimate} from './Costs'
import {hexToOklch,mapToSrgb} from '../modules/color'
import {advise,Dictate,includeTurn,safeHistory} from './LocalAssistant'
import {useState,useEffect,useRef} from 'react'
import type {Batch,Project} from '../contracts'
import type {Part} from '../modules/garments'
import {guides,lookup} from './assistantRules'
import {dataURL,extract} from './media'
import {StyleBook} from './StyleBook'
import './assistant.css'

type Ops=Batch['operations']
type Props={compareVariants:(b:Batch[])=>void,side:string,urls:Record<string,string>,a:Part,p:Project,colorOps:(c:string)=>Ops,batch:(ops:Ops)=>Batch,preview:(b:Batch)=>Project,apply:(b:Batch)=>boolean}
function difference(a:Part,b:Part){
 const xy=(t:Part)=>t.anchorXY.map(v=>+(v*100).toFixed(2)+'%').join(' / ')
 const size=(t:Part)=>t.sizeXY.map(v=>+(100*v).toFixed(2)+'%').join(' × ')
 const changed=b.pieces?.flatMap((piece,i)=>a.pieces?.[i]&&a.pieces[i].color!==piece.color?['材料 '+(i+1)+' · '+piece.material+' '+a.pieces[i].color+' → '+piece.color]:[])??[]
 return [...metalChanges(a,b),...changed,size(a)!==size(b)&&"尺寸 "+size(a)+" → "+size(b),!changed.length&&a.color!==b.color&&a.color+' → '+b.color,xy(a)!==xy(b)&&'位置 '+xy(a)+' → '+xy(b),a.rotationDeg!==b.rotationDeg&&'角度 '+a.rotationDeg+'° → '+b.rotationDeg+'°'].filter(Boolean).join('　')
}
export function Assistant({compareVariants,side,urls,a,p,colorOps,batch,preview,apply}:Props){
 const selectedId=a.id
 const [cmd,set]=useState('')
 const [fitting,tryLook]=useState(false)
 const [rendered,displayStudy]=useState(false)
 const narrow=useNarrow()
 type Candidate={companion?:Part,garmentText?:string,externalPattern?:boolean,engineChoice?:EngineChoice,steps?:string[],layerIds?:string[],paper?:PaperPlan,tool?:Action,toolId?:string,render?:boolean,plan?:GarmentPlan,b:Batch,changes:string[],after:Project,target:string,view:string,text:string}
 const [extra,append]=useState(''),[previous,remember]=useState<Candidate[]>([])
 const [draft,prepare]=useState<Candidate>(),[notice,note]=useState('')
 const [ref,image]=useState<{src:string,colors:string[],sample?:ImageData}>(),[busy,wait]=useState(false)
 const [original,compare]=useState(false)
 const request=useRef<AbortController|null>(null)
 const [thinking,think]=useState(false)
 function cancelRequest(){request.current?.abort();request.current=null;think(false)}
 useEffect(()=>()=>request.current?.abort(),[])
 const key='weaveme:threads:'+p.id
 type Thread={title:string,messages:string[],memory?:string}
 function load<T,>(k:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(k)??'null')??fallback}catch{return fallback}
 }
 const [threads,saveThreads]=useState<Thread[]>(()=>load(key,[{title:'新设计',messages:[]}]))
 const [notes,saveNotes]=useState<string[]>(()=>load('weaveme:notes',[]))
 const [shared,share]=useState<string>(()=>load('weaveme:style',''))
 function keep(v:string){
  try{if(v)localStorage.setItem('weaveme:style',JSON.stringify(v));else localStorage.removeItem('weaveme:style')
   share(v);note(v?'已保存到本机，可在其他工程手动套用':'本机常用偏好已移除')
  }catch{warn(true)}
 }
 const [batchNotes,stage]=useState<string[]>([])
 const [active,select]=useState(0),[search,filter]=useState(''),[mode,switchTo]=useState(1)
 const [target,focus]=useState(a.id),[view,inspect]=useState(a.kind==='brooch'?'微距':side==='front'?'正面':'背面')
 const [storageError,warn]=useState(false)
 useEffect(()=>{
  try{localStorage.setItem(key,JSON.stringify(threads));localStorage.setItem('weaveme:notes',JSON.stringify(notes));warn(false)}catch{warn(true)}
 },[threads,notes,key])
 const history=threads[active].messages,memory=threads[active].memory??''
 const [quote,cite]=useState<{source:string[],at:number}>()
 const quoted=quote?.source===history?quote.at:-1
 function record(q:string,reply:string){
  cite(undefined)
  saveThreads(ts=>ts.map((t,i)=>i===active?{...t,title:t.messages.length?t.title:q.slice(0,20),messages:[...t.messages,q,reply].slice(-100)}:t))
 }
 async function generate(q:string){
  const controller=new AbortController()
  request.current=controller;think(true)
  const mentions=p.parts.filter(t=>t.label&&q.includes(t.label))
  const reference=mentions.length===1?mentions[0].id:target
  try{
   focus(reference)
   const answer=await advise(p,reference,includeTurn(history,quoted),q,AbortSignal.any([controller.signal,AbortSignal.timeout(160000)]),memory,ref?.colors)
   if(!controller.signal.aborted)record(q,answer)
  }catch(e){
   if(!controller.signal.aborted){
    const local=localDesignAnswer(p,reference,q,history)
    if(local){record(q,'生成服务暂不可用，以下为本机资料。\n\n'+local);return}
    set(q)
    note((e instanceof Error&&!(e instanceof TypeError||e instanceof DOMException)?e.message:'请检查推理服务。')+' 也可切换到专业问答使用离线资料。')
   }
  }finally{if(request.current===controller)cancelRequest()}
 }
 const [provider,chooseProvider]=useState<Provider|'rules'>('builtin'),[modelId,identify]=useState('')
 const [action,chooseAction]=useState<Action>('design_jewel'),[renderAfter,autoRender]=useState(false)
 const [askCloud,selectAdvice]=useState(true),[consent,agree]=useState(false)
 const [cloudStatus,setCloudStatus]=useState<'checking'|'ready'|'off'|'error'>('checking')
 const cloud=mode===6&&!!cloudEndpoint
 useEffect(()=>{
  if(!cloud)return
  const controller=new AbortController()
  setCloudStatus('checking')
  cloudReady(controller.signal).then(ready=>{
   if(!controller.signal.aborted)setCloudStatus(ready?'ready':'off')
  }).catch(()=>{if(!controller.signal.aborted)setCloudStatus('error')})
  return ()=>controller.abort()
 },[cloud])
 async function askQwen(q:string){
  const controller=new AbortController()
  request.current=controller;think(true)
  try{
   const text=await cloudRequest('advice',q,null,controller.signal)
   if(!controller.signal.aborted){record(q,'云端千问 · '+text);set('')}
  }catch(e){
   if(!controller.signal.aborted)note((e as Error).message+' 可切换到专业问答。')
  }finally{if(request.current===controller)cancelRequest()}
 }
 const [subjectId,pickSubject]=useState('')
 const jewels=p.parts.filter(editable),layers=p.drapes?.filter(l=>l.visible)??[]
 const objectId=action==='edit_jewel'?(jewels.find(j=>j.id===subjectId)??jewels.find(j=>j.id===a.id)??jewels[0])?.id:
  action==='style_layer'?(layers.find(l=>l.id===subjectId)??layers.at(-1))?.id:undefined
 async function callTool(q:string,name:Action,base?:Candidate,sourceMode:'selected'|'automatic'|'cloud'='selected'){
  if(request.current||guest)return
  if(!base)change(q)
  switchTo(sourceMode==='cloud'?6:5);compare(false);note('')
  const controller=new AbortController()
  request.current=controller;think(true)
  try{
   if(base&&(base.b.baseRevision!==p.revision||base.b.projectId!==p.id))throw Error('工程已更新，请重新预览。')
   const text=base?base.text+'｜'+q:q
   if(text.length>1600||base&&previous.length>=7)throw Error('已达本轮上限，请先确认预览。')
   const source=base?.after??p,id=base?.toolId??objectId??''
   const current=toolContext(source,name,id)
   const via=sourceMode==='cloud'?'cloud':staticSite?'rules':sourceMode==='automatic'?'builtin':provider
   const raw=via==='cloud'?await cloudRequest(name,q,current,controller.signal)
    :via==='rules'?browserTool(source,name,id,q):await requestTool(via,modelId.trim(),name,current,q,controller.signal)
   if(controller.signal.aborted)return
   const {ops,changes,target,view,plan,steps,layerIds}=toolOps(source,name,id,q,raw)
   const b=batch([...(base?.b.operations??[]),...ops]),after=preview(b)
   const toolId=name==='design_jewel'?target:id
   const next=[(via==='cloud'?'云端千问':via==='rules'?'浏览器规则':providers[via])+' · '+actions[name]+' / '+name,...changes]
   if(via==='cloud')next.push('追加预览使用浏览器规则，不再发送到云端。')
   if(base)next.push('一并应用前 '+(previous.length+1)+' 轮改动。')
   showCandidate({b,changes:next,after,target,view,plan,steps,layerIds,text,tool:name,toolId,render:!staticSite&&sourceMode==='selected'&&renderAfter&&!plan},base?[...previous,base]:[])
  }catch(e){
   if(controller.signal.aborted)return
   if(sourceMode==='cloud')note((e instanceof Error&&e.name==='Error'?e.message:'无法预览本次结果。')+' 原稿未改，可切换到设计工具。')
   else note(e instanceof TypeError?'请先启动本机工作室服务。':e instanceof DOMException?'模型响应超时，原稿未改。':e instanceof Error?e.message:'模型调用失败。')
  }finally{if(request.current===controller)cancelRequest()}
 }
 async function createGarment(q:string,allowModel:boolean,base?:Candidate){
  if(staticSite)allowModel=false
  if(request.current)return
  if(q.length>800){note('一句成衣限 800 字。');return}
  if(!base)change(q)
  switchTo(4);compare(false);note('')
  const controller=new AbortController()
  request.current=controller;think(true)
  try{
   if(p.parts.some(t=>t.locked))throw Error('生成整件作品需要更换版型，请先解除锁定或在新工程起稿。')
   if(base&&(base.b.baseRevision!==p.revision||base.b.projectId!==p.id))throw Error('工程已更新，请重新起稿。')
   const text=base?base.text+'｜'+q:q
   if(text.length>1600||base&&previous.length>=7)throw Error('已达本轮上限，请先确认当前预览。')
   const outfit=splitLook(q)
   if(outfit)q=outfit.garment
   const garmentText=base?(base.garmentText??base.text)+'｜'+q:q
   const choice=outfit&&allowModel&&!guest?await railChoices(outfit.jewel,controller.signal).catch(()=>undefined):undefined
   if(controller.signal.aborted)return
   const rails=outfit?railDraft(p,outfit.jewel,choice):undefined
   const companion=rails?.part??base?.companion
   function present(result:Candidate){
    if(companion){
     const b=batch([...result.b.operations,{type:'add',part:companion}])
     const changes=[...result.changes,...(rails?.changes.slice(0,-1)??[]),
      '微距查看'+companion.label+'，正面查看服装。两者一起确认，首饰独立编辑。'+(companion.label==='耳坠'?'确认后可在动态试衣中选择同款耳坠。':'')+'可追加「路径4连接杆半径0.65」。']
     result={...result,b,after:preview(b),companion,garmentText,changes}
     if(outfit?.edits.length){
      const done=editLook(p,b.operations,outfit.edits,companion.id,result.layerIds)
      result={...result,b:batch(done.ops),after:done.after,companion:done.companion,changes:changes.concat(done.changes),
       layerIds:done.ids,steps:[...(result.steps??[]),...done.garmentSteps]}
     }
    }
    showCandidate(result,base?[...previous,base]:[])
   }
   if(engineRequest(q)||base?.externalPattern){
    const work=await generateFromText(garmentText,controller.signal,base?.engineChoice)
    if(controller.signal.aborted)return
    const b=batch(work.ops),after=preview(b)
    if(base&&JSON.stringify(base.after.template)===JSON.stringify(after.template)&&base.after.parts[0].color===after.parts[0].color)throw Error('未识别到可调整的款式、颜色或比例。')
    present({externalPattern:true,engineChoice:work.choice,b,after,changes:work.changes,target:'zone0',text,view:'正面'})
    return
   }
   const {description,steps}=draftInstructions(q)
   let choices,modelPaper
   if(allowModel&&!base){
    try{
     const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(155000)])
     if(paperRequest(q))modelPaper=await askPaper(q,signal)
     else choices=await askGarment(description,signal)
    }
    catch{if(controller.signal.aborted)return}
   }
   if(controller.signal.aborted)return
   const plan=planGarment(description,choices,base?.paper?.style??base?.plan)
   if(base?.paper||paperRequest(q)){
    const paper=modelPaper??planPaper(q,plan,base?.paper)
    const {ops,changes}=makePaper(p,paper),b=batch(ops),after=preview(b)
    if(base&&JSON.stringify(base.after.template)===JSON.stringify(after.template)&&base.after.parts[0].color===after.parts[0].color)
     throw Error('没有识别到纸样改动。可以说「改成方领和长袖」或「波浪裙摆，左侧开衩」。')
    changes.unshift((modelPaper?inferenceHost+' Qwen3 / draft_pattern':base?'按指令调整':allowModel?'模型结果不可用，改用本机参数制版':'本机参数制版')+' · 纸样预演')
    present({paper,b,changes,after,target:'zone0',text,view:'正面'})
    return
   }
   if(base&&!steps.length&&JSON.stringify(plan)===JSON.stringify(base.plan))throw Error('没有识别到新的造型参数。可以说「去掉流苏，衣身改成墨绿，改为大摆」。')
   const tasks=[...(base?.steps??[]),...steps]
   const work=construct(p,plan,tasks)
   const b=batch(work.ops),after=preview(b)
   const where=plan.sites.map(s=>s==='摆'?'下摆':s==='袖'?(plan.cuffSide??'双')+'袖口':
    s==='肩'&&plan.shape!=='单肩礼裙'?(plan.shoulderSide??'')+'肩':s).join('、')
   const source=base?'按指令调整':choices?inferenceHost+' Qwen3 规划 · 编辑器构建':allowModel?'模型未返回可用方案 · 离线规则起稿':'本机规则起稿'
   const changes=[source+'　'+plan.shape+' / '+plan.fabric,
    plan.length+'款 · '+plan.volume+' · '+plan.lapel+' · '+(plan.trim==='流苏'?where+(plan.fringeStyle??'流苏'):plan.trim==='无'?'无流苏':'褶裥'),
    '新衣身与 '+after.drapes!.length+' 个可编辑层，会替换原版型、分色与叠搭。'+(p.textile?'保留原整件面料。':'')]
   if(plan.shawlSide)changes.push(plan.shawlSide+'侧披肩 · 垂长 '+((plan.shawlDrop??.168)*100).toFixed(1)+'% · 可在手动立裁中调整。')
   changes.push(...work.changes)
   present({plan,b,changes,after,target:'zone0',text,view:work.view,steps:tasks,layerIds:work.ids})
  }catch(e){if(!controller.signal.aborted)note(e instanceof Error?e.message:'构建失败，原稿保留。')}
  finally{if(request.current===controller)cancelRequest()}
 }
 const onEntry=useRef(()=>{
  const q=takeGarment(p.id)
  if(q!==undefined){switchTo(4);if(q)void createGarment(q,guest)}
 })
 useEffect(()=>{onEntry.current()},[])
 function editSet(v:string,steps:string[],base?:Candidate){
  try{
   if(base&&(base.b.projectId!==p.id||base.b.baseRevision!==p.revision))throw Error('工程已更新，请重新预览。')
   const text=base?base.text+'｜'+v:v
   if(text.length>1600||base&&previous.length>=7)throw Error('已达本轮上限，请先确认预览。')
   const result=editLook(p,base?.b.operations??[],steps,base?.companion?.id??target,base?.layerIds)
   const b=batch(result.ops),after=preview(b)
   if(JSON.stringify(after)===JSON.stringify(base?.after??p))throw Error('与当前设计相同，无需提交。')
   const changes=['服装和首饰一起改稿，确认后可一次撤销。',...result.changes]
   if(base)changes.push('将一并应用此前 '+(previous.length+1)+' 轮预览。')
   showCandidate({...base,b,after,changes,text,view:'正面',target:result.companion.id,companion:result.companion,
    steps:[...(base?.steps??[]),...result.garmentSteps],layerIds:result.ids},base?[...previous,base]:[])
  }catch(e){if(!base)set(v);note((e as Error).message)}
 }
 function editLayers(q:string,base?:Candidate){
  if(request.current)return
  try{
   if(base&&(base.b.projectId!==p.id||base.b.baseRevision!==p.revision))throw Error('工程已更新，请重新预览。')
   const text=base?base.text+'｜'+q:q
   if(text.length>1600||base&&previous.length>=7)throw Error('已达本轮上限，请先确认预览。')
   const tasks=workSteps(q)
   if(!tasks.length)throw Error('请说明要修改的部位')
   const result=applyWork(p,base?.b.operations??[],tasks,base?.layerIds)
   const b=batch(result.ops),after=preview(b)
   if(JSON.stringify(after)===JSON.stringify(base?.after??p))throw Error('当前缝边已符合要求，无需重复提交。')
   const changes=result.changes
   if(base)changes.push('将一并应用此前 '+(previous.length+1)+' 轮预览。'+(base.plan?'含替换衣身、分色与叠搭。':''))
   else if(!changes.some(s=>s.startsWith('同款改稿')))changes.push('保留原轮廓及其余叠搭。')
   showCandidate({b,after,changes,text,target:'zone0',view:result.view,layerIds:result.ids,plan:base?.plan,
    companion:base?.companion,garmentText:base?.garmentText,
    steps:[...(base?.steps??[]),...tasks]},base?[...previous,base]:[])
  }catch(e){note((e as Error).message)}
 }
 async function designRails(q:string){
  const controller=new AbortController()
  request.current=controller;think(true);switchTo(0)
  try{
   const choice=await railChoices(q,controller.signal).catch(()=>undefined)
   if(controller.signal.aborted)return
   const {part,changes}=railDraft(p,q,choice)
   const b=batch([{type:'add',part}]),after=preview(b)
   showCandidate({b,after,changes,text:q,target:part.id,view:'微距'},[])
  }catch(e){if(!controller.signal.aborted)note((e as Error).message)}
  finally{if(request.current===controller)cancelRequest()}
 }
 function send(q:string,m=mode){
  if(request.current)return
  q=q.trim()
  if(!q)return
  if(m===6){
   if(!cloud||!consent||cloudStatus!=='ready'||draft||busy)return
   change(q);compare(false)
   if(askCloud)return void askQwen(q)
   return void callTool(q,action,undefined,'cloud')
  }
  change('');compare(false)
  const together=combinedSteps(q)
  if((m===0||m===1||m===4)&&together&&!splitLook(q))return editSet(q,together)
  if((m===0||m===1||m===4)&&railEditRequest(q)){
   const candidates=p.parts.filter(item=>item.rails?.length)
   const piece=candidates.find(item=>item.id===target)??(candidates.length===1?candidates[0]:undefined)
   if(!piece){
    switchTo(0);change(q)
    note(candidates.length?'请在引用对象中选择要改的自由结构首饰。':'请先添加或导入自由结构首饰。')
    return
   }
   return suggest(q,true,undefined,piece.id)
  }
  if((m===0||m===1||m===4)&&splitLook(q))return void createGarment(q,!guest||m===4)
  if((m===0||m===1||m===4)&&railRequest(q))return void designRails(q)
  if((m===0||m===1||m===4)&&engineRequest(q))return void createGarment(q,false)
  if(!guest&&m===5)return void callTool(q,action)
  if((m===0||m===1||m===4)&&localWork(q))return editLayers(q)
  if(!guest&&(m===1||m===0)&&jewelRequest(q)&&!garmentRequest(q)){
   chooseProvider('builtin');chooseAction('design_jewel');autoRender(false)
   return void callTool(q,'design_jewel',undefined,'automatic')
  }
  if(m===4||m!==2&&(garmentRequest(q)||paperRequest(q))){
   return void createGarment(q,!guest||m===4)
  }
  if(m===0)return suggest(q)
  if(m===2){
   try{
    const next=mergeNotes(notes,[q])
    if(next.length===notes.length){note('没有新内容，已跳过空白或重复笔记。');return}
    saveNotes(next)
   }catch(e){note((e as Error).message);return}
   record(q,'已加入本机知识库 · 待核验。仅供检索。')
   return
  }
  if(/^(我的|当前|本线程|记住的|这次的).{0,8}偏好/.test(q)&&!/怎么|如何/.test(q)){
   record(q,memory?'本线程偏好 · '+memory:'本线程尚未填写偏好。可在左侧手动套用常用偏好。');return
  }
  const past=recall(history,q)
  if(past){record(q,past);return}
  const unsupportedReply=unsupported(q)
  if(unsupportedReply){record(q,unsupportedReply);return}
  if(/本稿|这件|当前|这套|我的|这个工程/.test(q)&&/预算|报价|成本|多少钱|总价/.test(q)){
   const bill=estimate(p)
   const summary=bill.items.map(t=>t.label+'　'+(t.price===null?'待报价':'¥'+t.price+' × '+t.qty))
   record(q,['当前工程 · 修订 '+p.revision+(bill.expired?' · 报价已过期':''),...summary,
    '已知小计 '+(bill.subtotal===null?'暂无有效报价':'¥'+bill.subtotal.toFixed(2))+(bill.pending?'，仍有 '+bill.pending+' 项待报价，无法确定总价。':''),
    '已依据 · 当前工程材料预算 / '+(p.costs?.quoteSource||'来源待确认')].join('\n'))
   return
  }
  if(/^第?\s*\d+\s*(?:号|篇)?(?:笔记|资料)/.test(q)){
   const n=Number(q.match(/\d+/)![0])
   record(q,notes[n-1]?'本机笔记编号 '+n+' · 待核验 · 用户笔记 / '+notes[n-1]:'本机没有这篇笔记。');return
  }
  const measured=projectQuestion(p,target,q,history)
  if(measured){record(q,measured);return}
  if(m===3){
   if(q.length>800){set(q);note('生成问答限 800 字。');return}
   if(/价格|成本|报价|缩水率|多少钱/.test(q)){record(q,'请从工程预算或供应商实测记录核对。输入「当前工程成本」查看已有报价。');return}
   if(guest&&!confirm('将问题、'+(quoted>=0?'指定的第 '+(quoted/2+1)+' 轮与最近一轮':'最近两轮')+'对话、本线程偏好、参考图色号、结构摘要与匹配的设计资料交给本站 AI 服务器生成建议。不会发送工程文件和照片。继续吗？')){change(q);return}
   void generate(q);return
  }
  if(/搭配|穿搭|怎么配|怎么穿|配饰|通勤/.test(q)&&!/报价|价格|多少钱|缩水率/.test(q)){
   record(q,outfitAdvice(p,q));return
  }
  const mentioned=p.parts.filter(t=>t.label&&q.includes(t.label))
  const design=localDesignAnswer(p,mentioned.length===1?mentioned[0].id:target,q,history)
  if(design){record(q,[design,...findNotes(q,notes).map(n=>'待核验 · 用户笔记 / '+n+'（本机笔记编号 '+(notes.indexOf(n)+1)+'）')].join('\n\n'));return}
  const refs=study(q).map(([category,name,,body,exercise])=>body+'\n练习 · '+exercise+'\n已依据 · 工作室笔记 / '+category+' / '+name)
  if(!refs.length&&!/缩水率|报价|最新|多少钱/.test(q))refs.push(...lookup(q).map(([name,,body])=>body+'\n已依据 · 操作手册 / '+name))
  const prediction=rank(q,model)
  const exact=model.cards.find(c=>c[0]===q)
  const card=exact??(prediction.accept?model.cards[prediction.best]:undefined)
  if(card&&!/多少钱|今年|最新|真伪|品牌排名|今日|实时价格/.test(q)){
   const [name,category,body,exercise]=card
   refs.unshift(body+'\n核对 · '+exercise+'\n已依据 · 工作室自编 / '+category+' / '+name+' · '+(exact?'直接查阅':'本机分类匹配'))
  }
  const hits=findNotes(q,notes)
  record(q,[refs.join('\n\n')||(hits.length?'仅找到个人记录，请核对原始出处。':'本地资料不足，无法确定。'),...hits.map(n=>'待核验 · 用户笔记 / '+n+'（本机笔记编号 '+(notes.indexOf(n)+1)+'）')].join('\n\n'))
 }
 function change(v:string){cancelRequest();agree(false);set(v);prepare(undefined);note('');append('');remember([])}
 function showCandidate(next:Candidate,prior:Candidate[]){
  set(next.text);prepare(next);remember(prior);focus(next.target);inspect(next.view)
  append('');note('');compare(false)
 }
 function suggest(v:string,onlySelected=false,base?:Candidate,explicitTarget?:string){
  const together=combinedSteps(v)
  if(base&&together)return editSet(v,together,base)
  if(base?.companion&&(railEditRequest(v)||/^(?:路径\s*\d+|(?:检查并)?补齐(?:链节)?连接)/.test(v.trim()))){
   try{
    if(base.b.projectId!==p.id||base.b.baseRevision!==p.revision)throw Error('工程已更新，请重新预览。')
    const text=base.text+'｜'+v
    if(previous.length>=7||text.length>1600)throw Error('已达本轮上限，请先确认当前预览。')
    const id=base.companion.id
    const ops=workshopCommands(v,base.after,id)
    const b=batch([...base.b.operations,...ops]),after=preview(b)
    const companion=after.parts.find(t=>t.id===id)
    if(!companion?.rails)throw Error('找不到本轮的首饰路径。')
    const changes=['已保留整件服装和配饰。微距查看修改，确认后一起应用。',companion.label+' · '+v]
   const checked=linkReport(companion.rails,companion.label!)
   if(checked.missing.length)changes.push('还有 '+checked.missing.length+' 条路径缺少连接杆，可追加「检查并补齐连接杆」。')
   else changes.push('已检查 '+checked.rods+' 根连接杆，'+companion.rails.filter(r=>r.swingLimit).length+' 个活动支点。')
   if(companion.rails.some(r=>r.bendLimit))changes.push('已启用末端垂链逐节摆动。')
   const conflicts=crossContacts(companion.rails,companion.label)
   if(conflicts.length)changes.push('跨链干涉 · '+conflicts.map(s=>'路径 '+(s.first+1)+' 与 '+(s.second+1)).join('、')+'。末端垂链可追加「路径'+(conflicts[0].second+1)+'错开挂点」。')
   if(checked.short.length)changes.push('请复核过短路径 '+checked.short.map(i=>i+1).join('、'))
    showCandidate({...base,text,changes,companion,b,after,view:'微距'},[...previous,base])
   }catch(e){note((e as Error).message)}
   return
  }
  if(base&&(localWork(v)||base.layerIds?.length&&(!base.plan||!refitRequest('原稿'+v)&&/^(?:密度|方向|长度|加长|缩短|旋转|辅色|换成|改成|显示|隐藏)/.test(v))||!base.plan&&base.steps))return editLayers(v,base)
  if(base?.plan||base?.paper||base?.externalPattern)return void createGarment(v,false,base)
  if(base?.tool)return void callTool(v,base.tool==='design_jewel'?'edit_jewel':base.tool,base)
  if(!base)change(v)
  try{
   switchTo(0)
   if(base&&(base.b.baseRevision!==p.revision||base.b.projectId!==p.id))throw Error('工程已更新，请重新预览。')
   const prior=base?[...previous]:[]
   let current=base
   for(const step of v.split('｜')){
    if(!step.trim()||prior.length+(current?1:0)>=8)throw Error('每轮需要填写指令，最多连续预演 8 轮。')
    const text=current?current.text+'｜'+step:step
    if(text.length>1600)throw Error('合并后的指令请控制在 1600 字以内。')
    const id=current?.target??explicitTarget??target
    const ops=workshopCommands(step,current?.after??p,id,!current&&!onlySelected&&id===selectedId?colorOps:undefined)
    // Validate every round together against the original revision.
    const b=batch([...(current?.b.operations??[]),...ops]),after=preview(b)
    const first=ops[0]
    const obj=first.type==='edit'?after.parts.find(t=>t.id===first.target):undefined
    const changes=p.parts.flatMap(t=>{
     const d=difference(t,after.parts.find(u=>u.id===t.id)!)
     return d?[t.label+'　'+d]:[]
    })
    for(const op of b.operations)if(op.type==='add'){
     const result=after.parts.find(t=>t.id===op.part.id)
     if(!result)continue
     const d=difference(op.part,result)
     changes.unshift('按轮廓新增'+op.part.label+(d?' · '+d:''))
    }
    changes.unshift(...panelChanges(p,after))
    if(!changes.length)throw Error('与原稿一致，无需提交。')
    if(current)prior.push(current)
    current={b,changes,after,text,target:obj?.id??id,view:obj?.kind==='brooch'?'微距':obj?.regionId.startsWith('back')?'背面':'正面'}
   }
   if(current)showCandidate(current,prior)
  }catch(e){note(e instanceof Error?e.message:'预览失败')}
 }
 const [threshold,adjustMask]=useState(46),[chain,setChainMode]=useState(false)
 function trace(kind:Parameters<typeof traceDraft>[2]){
  if(!ref?.sample)return
  try{
   change('');switchTo(0)
   const {ops,target,changes}=traceDraft(p,silhouette(ref.sample,threshold),kind,chain)
   const b=batch(ops),after=preview(b)
   showCandidate({text:'参考图外轮廓 · '+kind,b,after,target,changes,view:kind==='裁片'?'正面':'微距'},[])
  }catch(e){note(e instanceof Error?e.message:'无法提取外形，请换纯色背景图。')}
 }
 const ticket=useRef(0)
 function clearRef(){ticket.current++;wait(false);image(undefined);setChainMode(false);adjustMask(46);focus(a.id)}
 async function sample(file:File){
  const n=++ticket.current
  change('');wait(true);image(undefined)
  try{
   if(file.size>12*1024*1024)throw Error('参考图不能超过 12 MiB。')
   const src=dataURL(new Uint8Array(await file.arrayBuffer())),colors=await extract(src)
   if(!colors.length)throw Error('没有可提取的可见颜色。')
   const sample=await shapeSample(src).catch(()=>undefined)
   if(n===ticket.current)image({src,colors,sample})
  }catch(e){if(n===ticket.current)note(e instanceof Error?e.message:'无法读取图片')}finally{if(n===ticket.current)wait(false)}
 }
 const shown=draft&&!original?draft.after:p
 const subject=shown.parts.find(t=>t.id===target)??a
 const pin=shown.parts.find(t=>t.id===draft?.companion?.id)??(subject.kind==='brooch'?subject:shown.parts.find(t=>t.kind==='brooch'))
 const inspected=view==='微距'&&pin?pin:subject
 const color=hexToOklch(inspected.color)
 const match=(s:string)=>s.toLowerCase().includes(search.trim().toLowerCase())
 const pinned=subject.rails?.findIndex(r=>r.parent>=0&&!r.closed&&r.endAt===undefined)??-1
 const examples=[railExample,...(p.template.couture?.shape==='裹身长衣'?['给原稿加双肩流苏','给原稿加双袖口流苏',p.template.couture.lapel==='荷叶边'?'把原稿的领型改成绒领':'把原稿的领型改成荷叶边',p.template.couture.sash?'原稿去掉腰带':'给原稿加腰带']:[]),...(pinned>=0?['路径'+(pinned+1)+'原位倒转','路径'+(pinned+1)+'换端挂接']:[]),...(subject.ringSet?.pairs?['镶位1L1留空，镶位1R1大小85%，镶位1R1#9d2653']:[]),...(shown.template.referenceMm&&shown.template.sections&&!shown.template.assembly&&subject.kind==='fabric'?['横向档差20毫米，纵向档差15毫米']:[]),...(shown.template.marker&&subject.kind==='fabric'?['布幅改成150厘米，缝份12毫米']:[]),...(subject.rails?.[0]&&['圆线','扁带'].includes(subject.rails[0].mode)?[subject.rails[0].loft?.length?'路径1放样1大小160%，路径1放样1转角45度':'路径1加放样截面，路径1放样1大小160%']:[]),...(subject.rails?['路径4挂到路径2的80%，路径4末端挂到路径3的90%','路径1节点2Z设为8，路径1节点2圆滑度30%','路径1改成圆线，路径1三股平编，路径1编织周期8，路径1循环色#e9ebed#b97452','路径1改成扁带，路径1扭转2圈，路径1截面第2点135%','路径1改成链条，路径1节数24','路径1加垂链，路径1加素环','路径1改成扁带，路径1旋转30度']:[]),...(!subject.rails&&subject.label==='耳坠'&&!subject.catalogModel&&!subject.photo?['耳坠流线，耳线半径1.5，坠石半径8','耳坠水滴环，耳线闭合']:[]),...(!subject.rails&&subject.label==='戒指'&&!subject.photo&&!subject.catalogModel?['戒圈带宽6毫米，配石3排，配石直径1.3毫米，每侧配石4颗','戒身波浪，戒身第1点壁厚180%，主石公主方','主石直径5毫米，每侧配石3颗','主石祖母绿，主石水滴，六爪，配石白钻，配石渐小25%']:[]),...(subject.kind==='brooch'?[subject.gemRows?.length?'第1排第2颗换成红宝石':'沿弧线排9颗蓝宝石搭配白钻']:[]),...(subject.kind==='fabric'?sizeExample(p.template):[]),...(chainOf(subject)?['链节改成46节，挂坠移到55%','链型改为双环']:subject.photo?['整件底材换成拉丝金']:subject.kind==='fabric'?['第1片换成缎面 经向45° #526780']:[]),...(subject.pieces?.length?['第'+subject.pieces.length+'块改成 #95866B']:[]),...(!subject.assetId?['改成 #334455']:[]),...(subject.kind!=='fabric'?['向右移5%，逆时针旋转15度']:[])]
 const artwork=<div className="agentCanvas">{view==='微距'&&pin?<PinView pin={pin} urls={urls}/>:<Canvas lit p={shown} selected="" side={view==='背面'?'back':'front'} urls={urls} zoom={100} clean select={()=>{}} move={()=>{}}/>}</div>
 const studyImage=staticSite?{plan:shawlPlan,src:'./photos/shawl.png'}:(window as Window&{weaveStudy?:{plan:GarmentPlan,src:string}}).weaveStudy
 const firstStudy=studyImage&&draft?.text===shawlExample&&JSON.stringify(draft.plan)===JSON.stringify(studyImage.plan)
 if(rendered&&firstStudy)return <div className="lookStudy">
  <div><button className="primary" onClick={()=>displayStudy(false)}>返回预演</button>
  <a download="雾织披肩.png" href={studyImage.src}>保存首稿图 ↓</a></div>
  <img src={studyImage.src} alt="雾织披肩 · Blender 首稿概念图"/>
  <p>雾织披肩　/　Blender Cycles　·　本机预渲染</p>
  <small>这张图只展示首稿的服装材质与轮廓。{staticSite?'改稿后可分别导出服装与首饰的 Blender 场景。':'改稿后可在预演中单独渲染服装或首饰。'}</small>
 </div>
 if(fitting&&draft)return <div className="draftFitting">
  <div className="row"><button className="primary" onClick={()=>tryLook(false)}>返回改稿</button><span>候选试穿 · 尚未提交。调整仅用于试穿。</span></div>
  <MotionRoom p={draft.after} urls={urls} sample={draft.companion?.label==='耳坠'?draft.companion.id:true}/>
 </div>
 return <div className="agentGrid">
 <div className="shelf"><small>01　/　工程线程</small>
 <button onClick={()=>{saveThreads([...threads,{title:'新设计',messages:[]}]);clearRef();cite(undefined);select(threads.length);change('')}}>＋ 新建线程</button>
 {threads.map((t,i)=>match(t.title+t.messages.join(" "))&&<button className={active===i?'sel':''} key={i} onClick={()=>{clearRef();cite(undefined);select(i);change('')}}>{t.title}</button>)}
 <details><summary>本线程偏好{memory?' · 已记录':''}</summary>
 <textarea aria-label="本线程偏好" style={{width:'100%',minHeight:82}} placeholder="如偏爱不对称、素金，不用主石" value={memory} maxLength={140} onChange={e=>saveThreads(threads.map((t,i)=>i===active?{...t,memory:e.target.value}:t))}/>
 <small>保存在本机。生成问答会引用本线程偏好。常用偏好须手动套用，清空会话不会清除独立保存的常用偏好。</small>
 <button disabled={!memory.trim()} onClick={()=>keep(memory)}>另存为常用偏好</button>
 {shared&&<><p>{shared}</p><button onClick={()=>saveThreads(threads.map((t,i)=>i===active?{...t,memory:shared}:t))}>套用到本线程</button><button onClick={()=>keep('')}>清除常用偏好</button></>}</details>
 <Study last={history.at(-1)??''}/><hr/><small>02　/　专业知识库</small>
 <input placeholder="搜索线程、笔记和手册" value={search} onChange={e=>filter(e.target.value)}/>
 <button onClick={()=>{switchTo(2);change('')}}>＋ 投喂知识</button>
 <details><summary>导入与备份 · {notes.length} 篇个人笔记</summary>
 <p>UTF-8 文本按空行分篇，或导入本机 JSON 备份。请在正文标明来源。仅供检索，不训练模型。</p>
 <input type="file" aria-label="导入笔记" accept=".txt,.json,.md" style={{maxWidth:'100%'}} onChange={async e=>{
  const file=e.target.files?.[0];e.target.value='';stage([])
  if(!file)return
  try{
   if(file.size>1024*1024)throw Error('文件不能超过 1 MiB')
   const text=(await file.text()).replace(/\r/g,'')
   const lines=/\.json$/i.test(file.name)?JSON.parse(text):text.split(/\n[ \t]*\n+/)
   if(!Array.isArray(lines)||lines.some(x=>typeof x!=='string'))throw Error('仅接收文本数组')
   const result=mergeNotes(notes,lines)
   stage(result.slice(0,result.length-notes.length))
   note('新增 '+(result.length-notes.length)+' 篇，重复或空白 '+(lines.length-result.length+notes.length)+' 篇。')
  }catch(e){note((e as Error).message)}
 }}/>
 {batchNotes.length>0&&<><p>{batchNotes[0].slice(0,65)}</p><button onClick={()=>{try{saveNotes(mergeNotes(notes,batchNotes));stage([]);note('已导入 · 待核验')}catch(e){note((e as Error).message)}}}>确认导入 {batchNotes.length} 篇</button><button onClick={()=>stage([])}>取消导入</button></>}
 <button disabled={!notes.length} onClick={()=>download(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'}),'小梭个人笔记.json')}>备份个人笔记</button></details>
 <small>本机问题分类 · {model.cards.length} 个主题 · {model.samples} 条自编训练样本</small>
 {model.cards.filter(t=>match(t.join(' '))).map(([name,c])=><button key={name} onClick={()=>send(name,1)}><small>{c}</small>　{name}</button>)}
 {notes.map((n,i)=>match(n)&&<div key={i}><button onClick={()=>send('第'+(i+1)+'篇笔记',1)}>#{i+1} 待核验 · {n.slice(0,40)}</button><button onClick={()=>saveNotes(notes.filter(x=>x!==n))}>移除笔记</button></div>)}
 {lessons.filter(t=>match(t.join(' '))).map(([c,n])=><button key={n} onClick={()=>send(n,1)}><small>{c}</small>　{n}</button>)}
 {guides.filter(t=>match(t.join(' '))).map(([n])=><button key={n} onClick={()=>send(n,1)}><small>手册</small>　{n}</button>)}</div>
 <div className="loom">
 <div className="garmentBar">
  <button aria-pressed={mode===4} onClick={()=>{switchTo(4);change('')}}>一句成衣</button>
  {!guest&&<button aria-pressed={mode===5} onClick={()=>{switchTo(5);change(cloud&&!draft?cmd:'')}}>{staticSite?'设计工具':'模型操作'}</button>}
  {cloudEndpoint&&<button aria-pressed={cloud} onClick={()=>{switchTo(6);change(draft?'':cmd)}}>云端千问</button>}
  <small>{cloud?'每次发送前单独确认。':mode===5?'只预演所选工具，确认后一次写入。':mode===4?'输入灵感，小梭会画衣身、配色并构建各层。':'试试说「帮我设计一件潮汐般的蓝色单肩礼裙」'}</small>
 </div>
 {cloud&&cloudStatus!=='ready'&&<div role="status">{cloudStatus==='checking'?'正在检查服务状态…':cloudStatus==='off'?'本站暂未开启千问，仍可使用设计工具和专业问答。':'无法连接千问，仍可使用设计工具和专业问答。'}</div>}
 {!guest&&(mode===5||cloud&&cloudStatus==='ready')&&!draft&&<fieldset className="modelDock" disabled={thinking}>
  {!staticSite&&!cloud&&<select aria-label="推理来源" value={provider} onChange={e=>{chooseProvider(e.target.value as Provider|'rules');identify('')}}><option value="rules">浏览器规则</option>{(Object.keys(providers) as Provider[]).map(k=><option value={k} key={k}>{providers[k]}</option>)}</select>}
  {(staticSite||!cloud)&&provider!=='rules'&&provider!=='builtin'&&<input aria-label="本机模型 ID" maxLength={96} placeholder={provider==='ollama'?'本机模型名，如 qwen3:8b':'本机模型 ID'} value={modelId} onChange={e=>identify(e.target.value)}/>}
  <select aria-label={cloud?'千问任务':'授权工具'} value={cloud&&askCloud?'advice':action} onChange={e=>{
   const name=e.target.value
   if(cloud)selectAdvice(name==='advice')
   if(name!=='advice')chooseAction(name as Action)
   pickSubject('');change(cloud?cmd:'')
  }}>{cloud&&<option value="advice">设计问答</option>}{(Object.keys(actions) as Action[]).map(k=><option key={k} value={k}>{actions[k]}</option>)}</select>
  {(!cloud||!askCloud)&&action==='edit_jewel'&&<select aria-label="修改哪件首饰" value={objectId??''} onChange={e=>{pickSubject(e.target.value);agree(false)}}>{!jewels.length&&<option value="">暂无可修改件</option>}{jewels.map((j,i)=><option key={j.id} value={j.id}>{i+1} · {j.label}</option>)}</select>}
  {(!cloud||!askCloud)&&action==='style_layer'&&<select aria-label="修改哪一层" value={objectId??''} onChange={e=>{pickSubject(e.target.value);agree(false)}}>{!layers.length&&<option value="">请先添加叠层</option>}{layers.map(l=><option key={l.id} value={l.id}>第 {p.drapes!.indexOf(l)+1} 层 · {l.side==='front'?'正面':'背面'}{l.kind} {l.color}</option>)}</select>}
  {!staticSite&&!cloud&&action!=='build_garment'&&<label><input type="checkbox" checked={renderAfter} onChange={e=>autoRender(e.target.checked)}/>自动用 Blender 试渲染</label>}
  {cloud?<small>不附带图片、笔记、历史对话或工程文件。{askCloud?'建议仅供参考。':'先预览，确认后才写入作品。'}</small>:staticSite||provider==='rules'?<small>在浏览器按规则生成可编辑预览，确认后才写入。{staticSite&&'连接 Qwen3、LM Studio 或 Ollama 需启动本机工作室。'}</small>:<small>仅提交本轮文字和所选颜色、切形。{provider==='builtin'?'Qwen3 在本机运行。':'请仅连接离线模型，确认本机服务不会转发内容。端口 '+(provider==='ollama'?'11434':'1234')+'。'} 不发送图片或工程文件。</small>}
  {cloud&&askCloud?<button onClick={()=>change('墨绿披风怎样搭配金色首饰？')}>墨绿披风怎样搭配金色首饰？</button>:<button onClick={()=>change(toolExamples[action])}>{toolExamples[action]}</button>}
 </fieldset>}
 <div className="row"><b>{threads[active].title}</b><small>{storageError?'本机存储失败':'本机检索 · 线程随工程编号保存'}</small><button onClick={()=>{saveThreads(threads.map((t,i)=>i===active?{title:'新设计',messages:[]}:t));change('');clearRef()}}>清空会话</button></div>
 <div className="chat" ref={node=>{if(node)node.scrollTop=node.scrollHeight}}>
 {mode===4&&!draft&&<div className="garmentPrompts"><h2>这次想穿什么？</h2><p>点选一条作为起点，也可以自己写。</p>{[shawlExample,tailoringExample,lookExample+'，珍珠垂饰摆动32度',lookExample.split('，再配')[0]+'；'+petalExample,lookExample.split('，再配')[0]+'；'+customExample,...examplesForGarment,railExample,flexExample,twinExample,tripleExample,'用 FreeSewing 做一条酒红色 Penelope 铅笔裙，试缝','用 FreeSewing 做一件墨绿 Tiberius 长袍，自动配缝',...guest?[]:['用开源制版帮我设计一件酒红色翻领上衣，右侧长袖，左侧无袖，V 领','用 FreeSewing 设计深蓝 Simon 衬衫，自动配缝','用 GarmentCode 做一件酒红色 V 领上衣，袖长 70%'],paperExample,'设计纸样，酒红色方领无袖连衣裙，前短后长，波浪裙摆，左侧开衩'].map(q=><button key={q} onClick={()=>change(q)}>{q}</button>)}</div>}
 {!history.length&&mode!==4&&mode!==5&&<div><h2>从哪一步开始？</h2><p>选一篇设计笔记学习，或结合当前图层试着改稿。</p>{['圆领如何搭配首饰？','怎么做同色系层次？','宝石和金属怎样分配光泽？','当前工程还有哪些待报价？'].map(q=><button key={q} onClick={()=>send(q,1)}>{q}</button>)}</div>}
 {history.map((m,i)=>{
  if(i%2!==1||!m.startsWith(inferenceHost+' Qwen3'))return <p key={i} className={i%2?'reply':'question'}>{m}
   {mode===3&&i%2===0&&i<history.length-4&&safeHistory(history.slice(i,i+2)).length===2&&<button disabled={busy} className="repeatDesign" onClick={()=>cite(quoted===i?undefined:{source:history,at:i})}>{quoted===i?'取消引用':'引用第 '+(i/2+1)+' 轮'}</button>}
   {i%2===1&&m.startsWith('已应用 · ')&&history[i-1]&&!history[i-1].startsWith('参考图外轮廓')&&<button className="repeatDesign" disabled={busy} onClick={()=>{
    switchTo(0);change(history[i-1]);compare(false)
    note('已填入上次指令。请核对引用对象，编辑后发送以重新预览。')
   }}>复用并修改指令</button>}</p>
  const [answer,source]=m.split('\n\n参考 · ')
  const colors=Array.from(new Set(answer.match(/#[0-9A-Fa-f]{6}(?![0-9A-Fa-f])/g))).slice(0,4)
  return <div className="reply modelReply" key={i}>{answer}
   <div>{colors.map(c=><button key={c} onClick={()=>suggest('改成 '+c,true)}><span style={{background:c}}/>预览 {c} · {subject.label}</button>)}</div>
   {source&&<details><summary>查看本次参考资料</summary>{source}</details>}
  </div>
 })}</div>
  {draft&&<div className="proof">{draft.companion&&<div className="lookSwitch"><strong>整套预览</strong>
  <button type="button" aria-pressed={view!=='微距'} onClick={()=>inspect('正面')}>看服装</button>
  <button type="button" aria-pressed={view==='微距'} onClick={()=>inspect('微距')}>看{draft.companion.label}</button>
  {firstStudy&&<button onClick={()=>displayStudy(true)}>首稿 Blender 图</button>}
  {!guest&&draft.companion.label==='耳坠'&&<button onClick={()=>tryLook(true)}>整套样片试穿</button>}
  <small>同一工程 · 分开预览 · 一次确认</small></div>}
  {narrow&&draft.companion&&artwork}
  {draft.plan&&!draft.companion&&!draft.steps?.length&&<RunwayProof key={draft.b.id} plan={draft.plan}/>}<div className="proofDetails"><small>工程版本 {p.revision}　/　变更预览 · 第 {previous.length+1} 轮 · 尚未提交</small>{preferenceWarnings(p,draft.after,memory).map(w=><p role="alert" style={{color:'#a14313'}} key={w}>偏好提醒 · {w}</p>)}{draft.changes.map((s,i)=><p key={i}>{s}</p>)}</div>
  <BlenderDesk key={'snapshot-'+draft.b.id+(draft.companion?view:'')} p={draft.after} part={draft.companion?(view==='微距'?draft.companion:undefined):draft.view==='微距'?draft.after.parts.find(t=>t.id===draft.target):undefined} urls={urls} requested={draft.render} label={draft.companion?view==='微距'?'渲染这件首饰':'渲染这件服装':'渲染候选网格'}/>
  {draft.plan&&<details className="cloOut"><summary>CLO 轮廓交换 · 试验</summary>
 <small>只导出前后外轮廓与闭合叠片。画板暂按 1000 毫米示意。需要在 CLO 空白工程中运行 Python 并重新定尺、缝合。未在 CLO 客户端验证。</small>
 <button onClick={()=>{try{download(new Blob([cloContours(draft.after)],{type:'text/plain'}),'WEAVEME-CLO.py')}catch(e){note((e as Error).message)}}}>下载 CLO 轮廓脚本</button></details>}
 {draft.companion&&draft.after.template.couture?.shawlSide&&<div className="lookActions">
  <button disabled={thinking} onClick={()=>append('右侧披肩流苏改成酒红色；路径4连接杆半径0.85')}>一起改穗色与连接杆</button>
  <button disabled={thinking} onClick={()=>append('把原稿的领型改成荷叶边；原稿去掉腰带')}>换领并拆腰带</button>
 </div>}
 <div className="nextEdit"><input aria-label="追加设计指令" value={extra} maxLength={1600} placeholder="继续修改这一稿，确认后一起应用" onChange={e=>append(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&extra.trim())suggest(extra.trim(),true,draft)}}/>
 <button disabled={thinking||!extra.trim()} onClick={()=>suggest(extra.trim(),true,draft)}>追加预览</button>
 {previous.length>0&&<button disabled={thinking} onClick={()=>showCandidate(previous.at(-1)!,previous.slice(0,-1))}>退回上轮</button>}</div>
 <button className="primary" disabled={thinking||!!extra.trim()} onClick={()=>{if(apply(draft.b)){record(cmd,"已应用 · "+draft.changes.join("，"));change("")}else{prepare(undefined);note('未能应用，请重新预览。')}}}>确认提交</button><button onClick={()=>{cancelRequest();if(!p.parts.some(t=>t.id===target))focus(a.id);prepare(undefined)}}>取消</button></div>}
 <div>{mode===1&&<><button onClick={()=>send('回顾改稿记录',1)}>回顾改稿记录</button><button onClick={()=>send('这件衣服怎么搭配？',1)}>分析当前穿搭</button><button className="sel" onClick={()=>{try{const options=variants(p).map(batch);options.forEach(preview);compareVariants(options)}catch(e){note(e instanceof Error?e.message:'生成失败')}}}>生成两套配色并对比</button></>}</div>
 <div className="modes">{['⚡ 下发指令','💬 专业问答与穿搭建议','📚 投喂知识',guest?'AI 设计建议':'本机生成'].slice(0,staticSite?3:4).map((m,i)=><button className={mode===i?'sel':''} key={m} onClick={()=>{switchTo(i);change('')}}>{m}</button>)}</div>
 {mode===4&&<small>{staticSite?'根据本机规则生成服装和首饰。':guest?'开源制版使用浏览器内置纸样。其他起稿只向本站 AI 提供这句描述。':'只在本机运行。可用 Qwen3 和 Blender，未启动时以本机规则起稿。'} 可用分号串联起稿、试缝和局部改稿。确认前只预演。</small>}
 {mode===4&&!draft&&!guest&&<button className="localLook" disabled={thinking||!cmd.trim()||!garmentRequest(cmd)} onClick={()=>void createGarment(cmd.trim(),false)}>按这句话快速起稿 · 本机规则</button>}
 {mode===3&&<label>试色对象 <select aria-label="生成试色对象" value={target} onChange={e=>focus(e.target.value)} disabled={thinking}>{p.parts.map((t,i)=><option key={t.id} value={t.id}>@{t.label} · {i+1}</option>)}</select></label>}
 {mode===3&&quoted>=0&&<button onClick={()=>cite(undefined)}>撤下引用 · 第 {quoted/2+1} 轮 · {history[quoted].slice(0,36)}</button>}
 {mode===3&&<small>发送时仅向{inferenceHost} Qwen3 提供问题、{quoted>=0?'第 '+(quoted/2+1)+' 轮与最近一轮':'最近两轮'}对话、本线程偏好、参考图色号、结构摘要及匹配的工作室笔记。无图片。生成建议需核对，点色号可预览。</small>}
 {thinking&&<div role="status">模型推理中… <button onClick={()=>{cancelRequest();note('已取消接收。推理任务可能仍在运行。')}}>取消生成</button></div>}
 {mode===0&&<div><select aria-label="引用对象" value={target} onChange={e=>{focus(e.target.value);change('')}}>{(draft?.after??p).parts.map((t,i)=><option key={t.id} value={t.id}>@{t.label} · {i+1}</option>)}</select>{examples.map(s=><button key={s} disabled={busy} onClick={()=>suggest(s)}>{s}</button>)}</div>}
 {cloud&&cloudStatus==='ready'&&!draft&&<label className="cloudConsent"><input type="checkbox" checked={consent} disabled={thinking||!cmd.trim()} onChange={e=>agree(e.target.checked)}/>
  同意本次将输入文字{!askCloud&&(action==='edit_jewel'?'和所选首饰的配色、切形':action==='style_layer'?'和所选叠层的配色':'')}经本站服务发送给阿里云百炼
 </label>}
 <form onSubmit={e=>{e.preventDefault();send(cmd)}}><input aria-label="对话与指令" maxLength={cloud?800:1600} placeholder={['@衣身 改成 #334455，@领口 改成 #C8B390','检索设计笔记、操作手册与个人资料…','输入知识与出处，仅保存在本机，标记待核验…','结合当前作品提问，最多 800 字…','写一句设计要求，如雾灰长衣、绒领、袖口流苏…',staticSite?'写下款式、材质和颜色…':'写下希望模型执行的设计要求…','输入设计问题或要求，最多 800 字…'][mode]} value={cmd} onChange={e=>change(e.target.value)}/><button className="primary" disabled={thinking||busy||!cmd.trim()||cloud&&(!consent||cloudStatus!=='ready'||!!draft)}>发送</button></form>
 {!thinking&&<Dictate key={active+'-'+mode+'-'+cmd} fill={text=>change((cmd+text).slice(0,1600))}/>}
  <div className="reference"><label>{busy?'正在提色…':ref?'更换参考图':'＋ 上传参考图提色'}<input hidden type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void sample(f)}}/></label>
 {ref?<><img src={ref.src} alt="提色参考"/><div>{ref.colors.map(c=><button key={c} title={c} aria-label={c} style={{background:c}} onClick={()=>suggest('改成 '+c)}/>)}</div></>:<small>仅本次取色，图片不会加入工程</small>}</div>
 {ref?.sample&&<details><summary>用参考图外形起稿</summary>
 <small>本机提取最大主体外轮廓。适合纯色背景的平铺图。图像不会加入工程。</small>
 <label>去底强度 {threshold} <input type="range" min="10" max="145" value={threshold} onChange={e=>{adjustMask(+e.target.value);prepare(undefined)}}/></label>
 <button onClick={()=>trace('裁片')}>预演独立裁片</button>
 <label><input type="checkbox" checked={chain} onChange={e=>{setChainMode(e.target.checked);prepare(undefined)}}/>用链节勾边</label>
 {(['吊坠','耳坠','手镯'] as const).map(kind=><button key={kind} onClick={()=>trace(kind)}>预演{kind}</button>)}
 </details>}
 <div role="status">{notice}</div>

 </div><div className="agentProof"><BriefEditor key={a.id} p={p} target={a.kind==='brooch'?a.id:null} save={brief=>{if(!apply(batch([{type:'brief',brief}])))return false;prepare(undefined);return true}}/><small>{draft&&!original?'候选预演':'当前作品'}　/　修订 {p.revision}</small><h2>{inspected.label}</h2>
 {['正面','背面','微距'].map(t=><button key={t} disabled={t==='微距'&&!pin} className={view===t?'sel':''} onClick={()=>inspect(t)}>{t}</button>)}
 {(!narrow||!draft?.companion)&&artwork}
 {!!shown.drapes?.length&&<details className="layerReadout">
  <summary>叠搭层号与局部改稿 · {shown.drapes.length} 层</summary>
  <small>可指定层号或袖口、下摆等部位。左右按画面区分。{shown.template.couture?'同款可说「保留原稿细节，改成大摆」。':''}例句为「{layerExample}」。{shown.drapes?.length?'还可输入「'+petalExample+'」。':''}{shown.template.sections?.length?'也可输入「'+cutExample+'」。':''}</small>
  {(['front','back'] as const).map(face=>shown.drapes!.filter(l=>l.side===face).map((l,i)=>{
   const label=(face==='front'?'正面':'背面')+'第 '+(i+1)+' 层'
   const phrase=label+(l.visible?'改成':'显示并改成')+'香槟金'
   return <button key={l.id} disabled={thinking} title="填入局部改稿指令" onClick={()=>{if(draft)append(phrase);else{switchTo(0);change(phrase)}}}><span style={{background:l.color}}/>{label} · {l.fringeStyle??l.kind} · {l.nodes.length} 点{l.visible?'':' · 已隐藏'}</button>
  }))}
 </details>}
 {draft&&<button onClick={()=>compare(!original)}>{original?'查看修改':'对照原稿'}</button>}
 <p><span style={{color:inspected.color}}>■</span> {inspected.color} · 屏幕 sRGB {mapToSrgb(color).warning?'已压缩':'域内'}<br/>OKLCH　{color.l.toFixed(3)}　{color.c.toFixed(3)}　{color.h.toFixed(1)}°</p>
 <StyleBook subject={subject} shown={shown} preview={cmd=>suggest(cmd,true)}/>
 <small>BOM　/　{shown.costs?.fabric??'面料待确认'} · {shown.costs?.process??'工艺待确认'}</small><Bom p={shown}/>
 </div></div>
}
