import {useSeason} from './studio/Season'
import {placeOnCloth} from './studio/printPlacement'
import {ArchiveCheck} from './studio/ArchiveCheck'
import {ColorSeries} from './studio/ColorSeries'
import {Workspace} from './studio/Workspace'
import {Selvedge} from './studio/Selvedge'
import {clothLibrary,presetFor} from './studio/atelierFabrics'
import type {Derived} from './studio/SwatchMaps'
import {Examples} from './studio/Examples'
import {moveFinish} from './studio/PhotoFinish'
import {GaussianPanel} from './studio/GaussianPanel'
import {ClothPoints} from './studio/ClothPoints'
import {PhotoTry} from './studio/PhotoTry'
import {Studio3D} from './studio/Studio3D'
import {checkGLB} from './studio/Solid'
import {remapDepth} from './studio/Depth'
import type {Pull} from './studio/reshape'
import {reshapePhoto,PhotoStudio,type Transfer} from './studio/PhotoStudio'
import {Trace} from './studio/Trace'
import {LookBuilder} from './studio/LookBuilder'
import {Patterns,ShapeTools} from './studio/Patterns'
import {Layers} from './studio/Layers'
import {useShelf,Looks,ColorLibrary} from './studio/Library'
import {trimPhoto} from './studio/trimPhoto'
import {canDrawOpening} from './studio/airInlay'
import {Hands} from './studio/Hands'
import {BlenderDesk} from './studio/BlenderDesk'
import {HandCouture} from './studio/HandCouture'
import {DrapeEditor} from './studio/DrapeEditor'
import {PaperEdit} from './studio/PaperEdit'
import {Tailor} from './studio/Tailor'
import {Delivery} from './studio/Delivery'
import {Physical} from './studio/Physical'
import {Textile} from './studio/Textile'
import {useCallback} from 'react'
import {JewelWear} from './studio/JewelWear'
import {Atelier} from './studio/Atelier'
import {JewelDetail,Catalog} from './studio/Jewel'
import {ColorProof,resolveTrial,type Trial} from './studio/ColorProof'
import {Assistant} from './studio/Assistant'
import {Cutout} from './studio/Cutout'
import {Orbit} from './studio/Orbit'
import {MotionRoom} from './studio/MotionRoom'
import {captions,lookImage} from './studio/LookWall'
import {CostsPanel,sheet} from './studio/Costs'
import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import type {Project,Batch} from './contracts'
import {DesignEngine,fitsPanel} from './modules/design-engine'
import {fresh,pattern,cuts,object,uid,bounds,type Part} from './modules/garments'
import {saveLocal,loadLocal,packProject,unpackProject,savedIds,moveSaved} from './modules/project-delivery'
import {palette} from './modules/color'
import {Canvas} from './studio/Canvas'
import {Preview} from './studio/Preview'
import {Home,Pet} from './studio/Home'
import {photo,download,decode,extract,exportImage,dataURL} from './studio/media'
import './style.css'
import './responsive.css'
type Ops=Batch['operations']
const tools=['版型','立体','图层','素材','印花','首饰','专业配色','材料预算','预览','导出']
const colors='f7f4ef e1dbd2 cdb89a b48f70 875c4d 452e25 eae1dc efc2bd ce958c b26962 803647 4a2532 e7ecf2 bacadd 849db7 4d7396 37485c 21293c e3dfed c2bbd6 958ba7 695e7d 4d404d 271e2b ffffff dadadb a09f9d 717172 393937 171717'.split(' ').map(x=>'#'+x)
import {useDraft} from './studio/useDraft'
import {Versions,dateLabel} from './studio/Versions'
import {guest,playHome,staticSite,stageGarment} from './guest'
import {shawlExample} from './studio/railAgent'
type GuestProps={initial?:Project,entry?:string,play?:(open:(p:Project,entry?:string)=>void,resume:()=>void)=>import('react').ReactNode}
export function App({initial,play,entry='' }:GuestProps){
 const seedJewel=initial?.parts.find(t=>t.kind==='brooch')
 const covers=useSeason()
 const favorites=useShelf<number>('weaveme:favorites:looks')
 const [look,setLook]=useState({index:0,src:'',colors:[] as string[]})
 const [snapshot,setSnapshot]=useState<import('./studio/TryImage').TryShot>()
 const [orbitMode,changeOrbit]=useState('人台')
 const fromGallery=useRef(false)
 function showLook(index:number){
  if(modal!=='穿搭参考')fromGallery.current=modal==='灵感选集'
  void run(async()=>{
  const src=await lookImage(index)
  setLook({index,src,colors:await extract(src)})
  pop('穿搭参考')
 })}
 const [engine,setEngine]=useState(()=>new DesignEngine(initial??fresh())),[p,setP]=useState(()=>engine.getSnapshot())
 const [sewing,startSewing]=useState(false)
 const [pane,setPane]=useState('tools')
 const [home,showHome]=useState(!initial),[tab,setTab]=useState(seedJewel?'首饰':'版型'),[modal,pop]=useState(entry)
 useEffect(()=>{if(modal!=='截图试穿')setSnapshot(undefined)},[modal])
 const [id,setId]=useState(seedJewel?.id??'zone0'),[side,view]=useState('front'),[linked,link]=useState(true),[zoom,scale]=useState(88)
 const [name,rename]=useState(initial?.name??'未命名工程'),[busy,wait]=useState(false),[msg,say]=useState(initial?'':'选择版型，或直接编辑当前短袖')
 const [text,write]=useState(''),[list,library]=useState<(Project & {savedAt:number})[]>([]),[sample,sampleSet]=useState<string[]>([])
 const [urls,setUrls]=useState<Record<string,string>>({}),files=useRef<Record<string,Uint8Array>>({})
 const imageInput=useRef<HTMLInputElement>(null),openInput=useRef<HTMLInputElement>(null)
 const a=p.parts.find(x=>x.id===id)??p.parts[0],fabric=a.kind==='fabric'
 const [trial,setTrial]=useState<Trial>()
 const [options,propose]=useState<{b:Batch,p:Project}[]>([])
 const [base,pin]=useState<Project>()
 useEffect(()=>{
  if(playHome)return
  const route=()=>pop(m=>(location.hash==='#/agent'||location.pathname==='/agent')?'设计智能体':(m==='设计智能体'||m==='穿搭对比')?'':m)
  route()
  window.addEventListener('popstate',route)
  window.addEventListener('hashchange',route)
  return ()=>{window.removeEventListener('popstate',route);window.removeEventListener('hashchange',route)}
 },[])
 function closeModal(){
  if(!playHome&&modal==='设计智能体')window.history.replaceState(null,'',location.pathname==='/agent'?'/':location.href.split('#')[0])
  pop('')
 }
 function panel(t:string){startSewing(false);if(t==='预览'){pop('只读预览');return}if(t!==tab)setTrial(undefined);setTab(t)}
 function pick(t:string){if(t!==id)setTrial(undefined);setId(t)}
 const onSide=p.parts.filter(x=>x.kind==='fabric'||x.regionId.startsWith(side)).sort((a,b)=>b.zIndex-a.zIndex)
 const [trash,bin]=useState(false)
 const [latest,inspect]=useState<Awaited<ReturnType<typeof loadLocal>>>()
 const [switching,queueSwitch]=useState<{finish:(proceed:boolean)=>void}>()
 const draft=useDraft(p,name,files,!!switching),dirty=draft.dirty
 const project={...p,name:name.trim()||'未命名工程'}
 useEffect(()=>{const size=()=>{
  const zoom=Math.min(innerWidth/1440,innerHeight/780)
  document.body.style.zoom=String(zoom)
  document.body.style.setProperty('--workspace-height',Math.floor(innerHeight/(zoom||1))+'px')
 };size();window.addEventListener('resize',size);return()=>window.removeEventListener('resize',size)},[])
 useEffect(()=>{const leave=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=true}};window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave)},[dirty])
 function error(e:unknown){say(e instanceof Error?e.message.slice(0,100):'操作未完成')}
 async function run(fn:()=>Promise<void>){if(busy)return;wait(true);try{await fn()}catch(e){error(e)}finally{wait(false)}}
 function refresh(){setTrial(undefined);const next=engine.getSnapshot();setP(next);draft.change();say('修改已应用');if(!next.parts.some(x=>x.id===id))pick('zone0')}
 const batch=(operations:Ops):Batch=>({id:uid(),baseRevision:p.revision,projectId:p.id,operations})
 function commit(b:Batch){try{engine.preview(b);if(engine.execute(b,b.baseRevision).changed)refresh();else say('已是当前设置');return true}catch(e){error(e);return false}}
 async function commitHem(b:Batch,signal:AbortSignal){
  engine.preview(b)
  const {cmd,files:added}=await trimPhoto(p,urls,b)
  signal.throwIfAborted()
  const next=engine.preview(cmd)
  if(next.assets.length>128||next.assets.reduce((n,t)=>n+(added[t.id]??files.current[t.id]).length,0)>31*1024*1024)throw Error('裁片图像超出工程容量')
  const links=Object.fromEntries(Object.entries(added).map(([id,b])=>[id,dataURL(b)]))
  if(!commit(cmd))return false
  Object.assign(files.current,added)
  setUrls(prev=>({...prev,...links}))
  return true
 }
 function edit(patch:Partial<Part>,part=a){return commit(batch([{type:'edit',target:part.id,patch}]))}
 function colorOps(color:string):Ops{
  if(a.label==='自制首饰'&&a.kind==='brooch'&&a.pieces?.length){
   return [{type:'edit',target:a.id,patch:{color,pieces:a.pieces.map((b,i)=>i?b:{...b,color})}}]
  }
  const targets=linked&&['zone0','zone1','zone2'].includes(a.id)?['zone0','zone1','zone2']:[a.id]
  return targets.map(target=>({type:'edit',target,patch:{color}}))
 }
 function tryColor(c:string){
  if(a.assetId){pick('zone0');say('照片保留原色，已切换至衣身试色。')}
  panel('专业配色');setTrial({value:c});pop('');showHome(false)
 }
 useEffect(()=>{
  function remove(e:KeyboardEvent){
   if(home||modal||tab==='立体'||e.key!=='Delete'||e.repeat||fabric||tab==='首饰'||(e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]'))return
   e.preventDefault();commit(batch([{type:'remove',target:a.id}]))
  }
  window.addEventListener('keydown',remove)
  return ()=>window.removeEventListener('keydown',remove)
 })
 const currentTrial=trial??{value:a.color}
 const candidate=resolveTrial(currentTrial)
 const comparing=tab==='专业配色'&&!a.assetId
 const ops=colorOps(candidate?.hex??a.color)
 const targets=p.parts.filter(t=>ops.some(o=>o.type==='edit'&&o.target===t.id))
 const locked=targets.find(t=>t.locked)
 let issue=locked?locked.label+' 已锁定，请先解锁或关闭联动。':!a.visible?'请先显示当前图层。':''
 let proof=p
 const changed=!!trial&&!!candidate&&targets.some(t=>t.color.toUpperCase()!==candidate.hex)
 if(comparing&&changed&&!issue&&!currentTrial.original){
  try{proof=engine.preview(batch(ops))}catch{issue='无法预览这组配色。'}
 }
 function choose(c:string){if(a.assetId){say('照片保留原色，请选中衣片、文字或首饰');return}
  if(commit(batch(colorOps(c)))){pop('');showHome(false);panel('专业配色')}}
 function add(part:Part,asset?:Project['assets'][number]){
  if(commit(batch([{type:'add',part,asset}]))){pick(part.id);panel('图层')}
 }
 const make=(kind:Part['kind'],label:string,printSize?:number)=>{
  const t=object(kind,label,side+'0',Math.max(...p.parts.map(x=>x.zIndex))+1)
  if(printSize)t.sizeXY=[printSize,printSize]
  if(p.template.sections){
   const rings=p.template.sections.map(r=>side==='front'?r:r.map(([x,y]):[number,number]=>[1-x,y]))
   const fits=()=>rings.some(r=>fitsPanel(t,r))
   if(!fits())for(let j=0;j<20;j++)for(let i=0;i<20;i++){
    t.anchorXY=[.5+(i%2?1:-1)*Math.ceil(i/2)*.045,.5+(j%2?1:-1)*Math.ceil(j/2)*.045]
    if(fits())return t
   }
  }
  return t
 }
 function replace(next:Project,data:Record<string,Uint8Array>={},stamp:number|null=null,imported=false,start='版型',approved=false):boolean|Promise<boolean>{
  if(!cuts.some((_,i)=>next.template.id==='cut'+i)||!['front','back'].every(s=>next.template.regions.filter(r=>r.side===s).length===4)||next.parts.filter(t=>t.kind==='fabric').map(t=>t.id).join()!=='zone0,zone1,zone2,zone3')throw Error('该文件不是当前二维工作台工程，请使用原验证页读取旧版工程')
  if(!approved&&dirty){
   if(switching)return false
   return new Promise<boolean>(resolve=>queueSwitch({finish:proceed=>{
    queueSwitch(undefined)
    if(!proceed){resolve(false);return}
    try{resolve(replace(next,data,stamp,imported,start,true))}
    catch(e){error(e);resolve(false)}
   }}))
  }
  const independent=next.parts.filter(t=>t.kind!=='fabric')
  if(start==='版型'&&independent.length&&independent.every(t=>t.kind==='brooch'&&!t.visible)&&!next.textile&&!next.model&&next.template.id==='cut0')start='首饰'
  const mapped=Object.fromEntries(next.assets.filter(t=>t.id!==next.model?.assetId).map(t=>[t.id,dataURL(data[t.id])]))
  pin(undefined);setEngine(new DesignEngine(next));setP(next);files.current=data;setUrls(mapped);pick(start==='首饰'?next.parts.find(t=>t.kind==='brooch')?.id??'zone0':'zone0');view(start==='首饰'&&next.parts.find(t=>t.kind==='brooch')?.regionId.startsWith('back')?'back':'front');panel(start);scale(88);write('');sampleSet([]);rename(next.name??'未命名工程');setTrial(undefined);draft.reset(stamp,imported);showHome(false);pop('');say(stamp!==null?'已从本机打开':imported?'已导入独立副本':'编辑后将自动保存')
  return true
 }
 const fallback=useCallback((reason:string)=>{pop('');say(reason)},[])
 const currentPhoto=p.assets.find(t=>t.id===(modal==='照片迁移首饰'?a.sourceAsset:p.textile?.assetId))
 async function importFile(file:File){
  if(file.size>31*1024**2)throw Error('模型超过 31 MiB')
  const bytes=new Uint8Array(await file.arrayBuffer())
  checkGLB(bytes)
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const asset={id:uid(),source:file.name,usage:'personal' as const,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}
  const cmd=batch([{type:'model',model:{assetId:asset.id,locked:false},asset}])
  const next=engine.preview(cmd)
  if(next.assets.length>128||next.assets.reduce((sum,t)=>sum+(t.id===asset.id?bytes:files.current[t.id]).length,0)>31*1024*1024)throw Error('工程素材总量超过限制')
  if(!commit(cmd))throw Error('工程已变化，未提交')
  files.current[asset.id]=bytes
 }
 const bakeFromStudio=p.model?.locked?undefined:async(file:File)=>{
  await importFile(file)
  pop('');panel('立体');say('已应用 Blender 修改器，写入独立实体。支持一次撤销。')
 }
 async function sculpt(pull:Pull,jewel=false){
  const key=jewel?a.sourceAsset:p.textile?.assetId
  const original=p.assets.find(t=>t.id===key)
  if(!original||!key)throw Error('未找到照片')
  const {surface,bytes,rings}=await reshapePhoto(original,urls,pull,jewel)
  surface.id=uid()
  const added:Record<string,Uint8Array>={[surface.id]:bytes}
  const ops:Ops=[]
  if(jewel){
   ops.push({type:'photoSources',assets:[surface]},{type:'edit',target:a.id,patch:{sourceAsset:surface.id,photoFinish:moveFinish(a.photoFinish,pull),photoDepth:remapDepth(a.photoDepth,pull)}})
  }else{
   const template=structuredClone(p.template)
   template.photoDepth=remapDepth(template.photoDepth,pull)
   template.sections=rings
   template.regions[0].outline=rings[0]
   template.regions[4].outline=rings[0].map(([x,y])=>[1-x,y])
   const assets:Project['assets']=[surface]
   let rearId=p.textile!.rearId
   const back=p.assets.find(t=>t.id===rearId)
   if(back?.photoLayers){
    const rear=await reshapePhoto(back,urls,[1-pull[0],pull[1],-pull[2],pull[3],pull[4]],true)
    rearId=rear.surface.id=uid()
    added[rearId]=rear.bytes
    assets.push(rear.surface)
   }
   ops.push({type:'template',template},{type:'textile',textile:{...p.textile!,assetId:surface.id,rearId},assets})
  }
  const cmd=batch(ops),next=engine.preview(cmd)
  if(next.assets.length>128||next.assets.reduce((sum,t)=>sum+(added[t.id]??files.current[t.id]).length,0)>31*1024*1024)throw Error('工程素材已满')
  if(!commit(cmd))throw Error('提交失败，请重试')
  Object.assign(files.current,added)
  setUrls(prev=>({...prev,...Object.fromEntries(Object.entries(added).map(([id,b])=>[id,dataURL(b)]))}))
 }
 async function transfer({pulls,replaceJewel,wearAs,estimatedBack,rearBytes,photoFit,photoExtent,photoDepth,file,bytes,rings,jewel,usage,layers,line}:Transfer){
  const binaries:Record<string,Uint8Array>={}
  const sources:Project['assets']=[]
  async function asset(data:Uint8Array,source:string,parent?:string){
   const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(data))
   const sha256=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
   const id=uid()
   binaries[id]=data
   return {id,source,usage,sha256,parent}
  }
  async function keep(data:Uint8Array,source:string,parent?:string){
   const item=await asset(data,source,parent)
   const old=[...p.assets,...sources].find(t=>t.sha256===item.sha256&&t.usage===usage&&t.parent===parent&&!t.photoLayers)
   if(old){delete binaries[item.id];return old.id}
   sources.push(item);return item.id
  }
  const raw=await keep(new Uint8Array(await file.arrayBuffer()),file.name)
  const photoLayers=[]
  for(const {bytes,...transform} of layers){
   photoLayers.push({...transform,image:await keep(bytes,'分片 '+(photoLayers.length+1)+'.png',raw)})
  }
  const surface={...await asset(bytes,jewel?'首饰表面.png':'正面衣片.png',raw),pulls,photoLayers,photoLine:line}
  let rearId:string|undefined
  if(rearBytes&&!jewel){
   const image=await keep(rearBytes,estimatedBack?'背面布纹推测.png':'背照配准.png')
   const rear={...await asset(rearBytes,estimatedBack?'背面推测衣片.png':'背面衣片.png',image),photoLayers:[{image,x:0,y:0,w:1,h:1}]}
   rearId=rear.id;sources.push(rear)
  }
  if(replaceJewel&&(!jewel||a.kind!=='brooch'||!a.photo||a.locked))throw Error('无法更新当前首饰，请确认选区和锁定状态。')
  if(replaceJewel&&a.chain&&wearAs!==a.label)throw Error('已设置链节。请保留原试戴位置或以副本编辑。')
  const ops:Ops=[]
  // Keep all source chunks and the final textile in the same M05 revision.
  for(let i=0;i<sources.length;i+=11)ops.push({type:'photoSources',assets:sources.slice(i,i+11)})
  const part={...make('brooch',wearAs??'自制首饰'),visible:false,photo:true,photoDepth,sourceAsset:surface.id}
  if(replaceJewel)ops.push({type:'photoSources',assets:[surface]},{type:'edit',target:a.id,patch:{sourceAsset:surface.id,label:wearAs,photoDepth,widthMm:null}})
  else if(jewel)ops.push({type:'add',part,asset:surface})
  else{
   const shape=pattern(0)
   shape.traced=true;shape.sections=rings;shape.photoDepth=photoDepth;shape.photoFit=photoFit;shape.photoExtent=photoExtent
   shape.regions[0].outline=rings[0]
   shape.regions[4].outline=rings[0].map(([x,y])=>[1-x,y])
   ops.push({type:'template',template:shape},{type:'edit',target:'zone0',patch:{seams:[]}},{type:'textile',assets:[surface],textile:{assetId:surface.id,rearId,estimatedBack,repeat:1,strength:.32}})
  }
  const cmd=batch(ops)
  const checked=engine.preview(cmd)
  if(checked.assets.length>128||checked.assets.reduce((n,t)=>n+(binaries[t.id]??files.current[t.id]).length,0)>31*1024*1024)throw Error('照片超出工程容量，请减小原图或减少分片')
  if(!commit(cmd))throw Error('未提交，请检查锁定和裁线。')
  Object.assign(files.current,binaries)
  setUrls({...urls,...Object.fromEntries(Object.entries(binaries).map(([id,b])=>[id,dataURL(b)]))})
  if(jewel){pick(replaceJewel?a.id:part.id);panel('首饰')}else chooseSide('front')
  pop('');say(photoDepth?'已迁移 · 本机估计相对深度':'未取得模型深度，按轮廓估算厚度')
 }
 async function textile(f:File,tile:Uint8Array,repeat:number,strength:number,usage:'commercial'|'personal',shape?:Project['template'],maps?:Derived){
  const source=new Uint8Array(await f.arrayBuffer())
  const channels=maps?[source,tile,maps.normal,maps.roughness,maps.height,...maps.specular?[maps.specular]:[]]:[source,tile]
  const total=channels.reduce((n,b)=>n+b.length,0)
  if(p.assets.length+channels.length>128||p.assets.reduce((n,a)=>n+files.current[a.id].length,total)>31*1024*1024)throw Error('面料超出工程容量')
  const assets=await Promise.all(channels.map(async (bytes,i)=>{
   const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))
   return {id:uid(),source:[f.name,'校正织纹.png','织物法线.png','织物粗糙度.png','织物相对高度.png','织物高光.png'][i],usage,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}
  }))
  const [raw,pattern,normal,roughness,height,specular]=assets
  const prepare:Ops=shape?[{type:'template',template:shape},{type:'edit',target:'zone0',patch:{seams:[]}}]:[]
  const refs=maps?{normal:normal.id,roughness:roughness.id,height:height.id,specular:specular?.id,lighting:maps.lighting}:undefined
  if(maps)prepare.push({type:'photoSources',assets:assets.slice(2).map(a=>({...a,parent:pattern.id}))})
  if(commit(batch([...prepare,{type:'textile',assets:[raw,{...pattern,parent:raw.id}],textile:{assetId:pattern.id,repeat,strength,maps:refs}}]))){
   Object.assign(files.current,Object.fromEntries(assets.map((a,i)=>[a.id,channels[i]])))
   setUrls({...urls,...Object.fromEntries(assets.map((a,i)=>[a.id,dataURL(channels[i])]))})
   if(shape)chooseSide('front')
   pop('');say('已应用织纹，可在材质棚查看光照')
  }else if(shape?.sections)throw Error('锁定或越界，未提交。请检查已有图层。')
 }
 async function upload(file:File,original?:Part,motif=false){
  if(file.size>12*1024*1024)throw Error('单张图片请控制在 12 MiB 以内')
  if(p.assets.length>=128||p.assets.reduce((n,t)=>n+files.current[t.id].length,file.size)>31*1024*1024)throw Error('工程素材上限为 128 件、总计 31 MiB，请先移除部分图片')
  const bytes=new Uint8Array(await file.arrayBuffer()),src=dataURL(bytes),img=await decode(src)
  const digest=await crypto.subtle.digest('SHA-256',bytes),assetId=uid()
  const sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  const part=make('print',file.name.slice(0,60),motif?.14:undefined);part.assetId=assetId
  const ratio=img.width/img.height;if(!motif)part.sizeXY=[.34*Math.min(1,ratio),.34*Math.min(1,1/ratio)]
  const swatches=await extract(src)
  if(motif){
   const placement=await placeOnCloth(p,part,side)
   if(placement)Object.assign(part,placement)
   const asset={id:assetId,sha256,source:file.name,usage:'personal' as const}
   if(commit(batch([{type:'add',part,asset}]))){
    files.current[assetId]=bytes;setUrls(prev=>({...prev,[assetId]:src}));sampleSet(swatches)
    pick(part.id);panel('图层');pop('');say('已添加独立印花，可拖动、旋转或单独撤销')
   }
   return
  }
  files.current[assetId]=bytes;setUrls({...urls,[assetId]:src});sampleSet(swatches)

  const asset={id:assetId,sha256,source:file.name,usage:'unknown' as const,...(original?.assetId?{parent:original.assetId}:{})}
  if(!original){add(part,asset);return}
  part.anchorXY=bounds(part,...original.anchorXY)
  part.rotationDeg=original.rotationDeg
  if(commit(batch([{type:'edit',target:original.id,patch:{visible:false}},{type:'add',part,asset}]))){
   pick(part.id);panel('图层');say('已隐藏原图并添加透明印花，可一次撤销')
  }
 }
 async function browse(deleted:boolean){
  const results=await Promise.allSettled((await savedIds(deleted)).map(k=>loadLocal(k)))
  library(results.flatMap(r=>r.status==='fulfilled'&&r.value?.project.template.id.startsWith('cut')?[{...r.value.project,savedAt:r.value.savedAt}]:[]))
  bin(deleted)
  if(results.some(r=>r.status==='rejected'))say('存在损坏工程，已跳过')
 }
 async function copySaved(t?:Project){
  const source=t?await loadLocal((trash?'trash:':'')+t.id):{project,files:files.current}
  if(!source)throw Error('找不到原工程')
  const name=prompt('副本名称',(source.project.name??'作品')+' 副本')?.trim()
  if(!name)return
  await saveLocal({...source.project,id:uid(),name:name.slice(0,80),revision:0},source.files)
  await browse(false);say('已另存独立副本，当前工程未切换')
 }
 function go(t:string){
  if(!playHome&&t==='设计智能体')window.history.pushState(null,'',staticSite||location.protocol==='file:'?'#/agent':'/agent')
  if(t==='3D 试穿'){changeOrbit('实时试穿')}
  if(t==='3D 环视'){changeOrbit('人台');pop('3D 试穿');return}
  if(t==='试做套装'){
   const next={...fresh(),name:'雾织 · 披肩与垂链'}
   void Promise.resolve(replace(next)).then(ok=>{
    if(!ok)return
    stageGarment(next.id,shawlExample)
    go('设计智能体')
   })
   return
  }
  if(t==='新建'){replace(fresh());return}
  if(t==='首页'||t==='设计工作台'){setTrial(undefined);showHome(t==='首页');pop('');return}
  if(t==='我的作品')void run(()=>browse(false))
  pop(t)
 }
 const swatches=(arr:string[],action=choose)=> <div className="swatches">{arr.map((c,k)=><button key={k} title={c} aria-label={c} onClick={()=>action(c)} style={{background:c}}/>)}</div>
 const importButton=<button onClick={()=>openInput.current?.click()}>导入 .weaveme</button>
 const imageButton=<button className="primary" onClick={()=>imageInput.current?.click()}>上传图片</button>
 const chooseSide=(s:string)=>{view(s);if(!fabric)pick('zone0')}
 const history=(k:'undo'|'redo')=>{engine[k]();refresh()}
 function movement(t:Part){
  const old=p.parts.find(x=>x.id===t.id)!
  const dx=t.anchorXY[0]-old.anchorXY[0],dy=t.anchorXY[1]-old.anchorXY[1]
  return batch(onSide.filter(x=>x.id===t.id||(x.kind!=='fabric'&&t.group&&x.group===t.group)).map(x=>({type:'edit',target:x.id,patch:{anchorXY:[x.anchorXY[0]+dx,x.anchorXY[1]+dy]}})))
 }
 const adjustable=!fabric&&!a.locked
 function changeSize(w:number){const h=a.sizeXY[1]*w/a.sizeXY[0];if(h>1)return say('超出画布高度')
 const sizeXY:Part['sizeXY']=[w,h];edit({sizeXY,anchorXY:bounds({...a,sizeXY},...a.anchorXY)})}
 return <>
 {switching&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} aria-label="切换工程" style={{maxWidth:430,border:0,borderRadius:12,padding:28}} onCancel={e=>{e.preventDefault();if(!draft.saving)switching.finish(false)}}>
 <h2>切换前保存当前工程？</h2>
 <p>{name||'未命名工程'} · {draft.status}</p>
 {draft.failure&&<p role="alert">{draft.failure}</p>}
 <fieldset disabled={draft.saving} style={{border:0,padding:0}}>
 <button className="primary" disabled={draft.removed} onClick={async()=>{if(!draft.dirty||await draft.persist())switching.finish(true)}}>保存后继续</button>
 <button onClick={()=>switching.finish(true)}>放弃未保存修改</button>
 <button onClick={()=>switching.finish(false)}>留在当前工程</button>
 </fieldset></dialog>}
 <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(()=>upload(file))}}/>
 <input ref={openInput} type="file" accept=".weaveme" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void run(async()=>{if(f.size>33*1024**2)throw Error('工程压缩包超过 33 MiB');const data=await unpackProject(new Uint8Array(await f.arrayBuffer()));replace({...data.project,id:uid(),name:((data.project.name??'导入工程').slice(0,70)+' 副本')},data.files,null,true)})}}/>
 {!(playHome&&home)&&<header inert={!!modal}>{!home&&<button className="returnLink" onClick={()=>go('首页')}>← 返回首页</button>}<button className="logo" onClick={()=>go('首页')}>WEAVEME</button>
 {home?<nav>{['首页','我的作品','灵感选集','设计工作台','专业色库','截图试穿','3D 试穿'].map(t=><button key={t} onClick={()=>go(t)}>{t==='3D 试穿'?'3D 试穿 · 开相机':t}</button>)}</nav>:<>
 <input aria-label="工程名称" maxLength={80} value={name} onChange={e=>{rename(e.target.value);draft.change()}}/><small title={draft.failure}>修订 {p.revision}　{draft.status}</small>
 {draft.failure&&<button onClick={()=>pop('保存诊断')}>查看原因</button>}
 <button disabled={!engine.canUndo} onClick={()=>history('undo')}>↶ 撤销</button><button disabled={!engine.canRedo} onClick={()=>history('redo')}>↷ 重做</button>
 <button className="orb dockedPet" title="小梭 · 打开设计智能体" onClick={()=>go('设计智能体')}>{playHome?<span>小梭</span>:<img src={photo('pet')} alt="小梭"/>}</button><button onClick={()=>go('我的作品')}>我的作品</button><button onClick={()=>go('专业色库')}>专业色库</button><button disabled={draft.saving} title="只保存已应用的修改" onClick={()=>draft.removed?go('我的作品'):void draft.persist()}>{draft.removed?'管理作品':draft.failure?'重试保存':'本地保存'}</button></>}
 <button className="primary" onClick={()=>home?go('设计工作台'):panel('导出')}>{home?'进入工作台　↗':'导出'}</button></header>}
 {home&&playHome&&play?<div inert={!!modal||!!switching}>{play((next,entry)=>{void Promise.resolve(replace(next,{},null,true,next.parts.some(t=>t.kind==='brooch')?'首饰':'版型')).then(ok=>{if(ok&&entry){changeOrbit('人台');pop(entry)}})},()=>showHome(false))}</div>:home?<Home images={covers.images} inactive={!!modal} go={go} open={showLook}/>:<main data-pane={pane} inert={!!modal}>
 <nav className="rail">{tools.map((t,i)=><button aria-label={t} key={t} className={tab===t?'on':''} onClick={()=>{setPane('tools');if(t==='首饰'&&a.kind!=='brooch')pick(onSide.find(x=>x.kind==='brooch')?.id??'zone0');panel(t)}}><b>{['♧','◈','▱','▧','T','◇','◑','≋','⊙','⇧'][i]}</b>{t}</button>)}</nav>
 <div className="smallPanes">{(['tools','properties'] as const).map((v,i)=><button key={v} aria-pressed={pane===v} onClick={()=>setPane(v)}>{i?'属性与细节':tab+'工具'}</button>)}</div>
 {tab==='立体'?<Studio3D startSewing={sewing} key={p.id} p={p} active={a.id} binary={p.model?files.current[p.model.assetId]:undefined} urls={urls} apply={ops=>commit(batch(ops))} importFile={importFile} leave={s=>{panel('版型');say(s)}}/>:tab==='首饰'?<Atelier bake={bakeFromStudio} properties={()=>setPane('properties')} order={()=>pop('首饰制作包')} tryOn={()=>pop('3D 试戴')} key={a.id} revision={p.revision} propose={patch=>{
  const candidate={...make('brooch',patch.label!),visible:false,anchorXY:a.anchorXY,sizeXY:a.sizeXY,rotationDeg:a.rotationDeg,regionId:a.regionId,sourceAsset:a.sourceAsset,...patch}
  const cmd=batch([{type:'edit',target:a.id,patch:{visible:false}},{type:'add',part:candidate}])
  const next=engine.preview(cmd)
  return {part:next.parts.find(t=>t.id===candidate.id)!,confirm:()=>{
   if(commit(cmd)){pick(candidate.id);return true}
   return false
  }}
 }} sculpt={a.photo?pull=>sculpt(pull,true):undefined} urls={urls} photo={()=>go('照片迁移首饰')} remove={()=>commit(batch([{type:'remove',target:a.id}]))} inspect={()=>go('实体微距')} a={a} items={onSide.filter(x=>x.kind==='brooch')} pick={pick} save={edit} back={()=>panel('图层')} detail={()=>go('首饰详情')} add={(label,pieces,catalogModel,gemRows,structure)=>{const part={...make('brooch',label),visible:false,pieces,catalogModel,gemRows,...structure};if(!commit(batch([{type:'add',part}])))return false;pick(part.id);say('已添加'+label);return true}}/>:<>
 <aside><h2>{tab}</h2>
 {tab==='版型'&&<><button className="primary" onClick={()=>go('自由剪裁')}>自由剪裁</button><button className="primary" onClick={()=>go('立体叠搭')}>立体叠搭</button><button className="primary" onClick={()=>go('手动立裁')}>手动立裁</button><BlenderDesk bake={bakeFromStudio} p={p} urls={urls}/></>}
 {tab==='版型'&&!p.template.traced&&!p.template.sections&&!p.textile&&<LookBuilder key={p.id+p.revision} p={p} urls={urls} preview={ops=>engine.preview(batch(ops))} apply={ops=>commit(batch(ops))}/>}
 {(tab==='版型'||tab==='素材')&&<button onClick={()=>go('系列配色')}>灵感板与系列</button>}
 {tab==='版型'&&<button onClick={()=>go('双面照片制版')}>双面照片制版</button>}
 {tab==='版型'&&<button onClick={()=>go('SELVEDGE Studio')}>SELVEDGE · 裁片仿真</button>}
 {tab==='版型'&&<button className="primary" onClick={()=>{panel('立体');startSewing(true)}}>量体制版 · 73 款</button>}
 {(tab==='版型'||tab==='素材')&&<button className="primary" onClick={()=>go('照片迁移衣服')}>照片迁移衣服</button>}
 {tab==='素材'&&<button onClick={()=>go('照片迁移首饰')}>照片迁移首饰</button>}
 {(tab==='版型'||tab==='素材')&&<button className="primary" onClick={()=>go('原图裁片')}>整件照片 · 自由裁边</button>}
 {(tab==='版型'||tab==='素材')&&<label>整件面料<select aria-label="整件面料" value={p.costs?.fabric??'待确认'} onChange={e=>{
  const fabric=e.target.value as NonNullable<Project['costs']>['fabric']
  commit(batch([{type:'costs',costs:{count:1,process:'待确认',printing:0,setup:0,pin:0,...p.costs,atelier:undefined,fabric,shirt:0}}]))
 }}>{['待确认','纯棉平纹','棉涤混纺','亚麻混纺','运动网眼','缎面','羊毛呢','绗缝尼龙','牛仔斜纹'].map(n=><option key={n}>{n}</option>)}</select><small>换料后成衣单价需重报</small></label>}
 {(tab==='版型'||tab==='素材')&&<label>Atelier3d · 面料模拟
 <select aria-label="Atelier3d 面料" value={p.costs?.atelier??''} onChange={e=>{
  const atelier=(e.target.value||undefined) as NonNullable<Project['costs']>['atelier']
  commit(batch([{type:'costs',costs:{count:1,process:'待确认',fabric:'待确认',printing:0,setup:0,pin:0,shirt:0,...p.costs,atelier}}]))
 }}><option value="">随整件面料</option>{clothLibrary.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select>
 {p.costs?.atelier&&<><small>上游预设 · 影响光泽和缝合垂坠，未实测，不改报价。</small>
 <button onClick={()=>commit(batch(p.parts.filter(t=>t.kind==='fabric').map(t=>({type:'edit',target:t.id,patch:{color:presetFor(p.costs!.atelier)!.hex}}))))}>套用预设色到衣片</button></>}
 </label>}
 {tab==='版型'&&<><button onClick={()=>panel('立体')}>裁片与三维联动　↗</button><button onClick={()=>go('上手与隐私')}>操作指南与隐私</button><button disabled={p.template.traced&&!p.template.finishes||p.template.id==="cut8"} className="primary" onClick={()=>go("曲线裁片")}>曲线裁片</button>{!p.template.traced&&<ShapeTools key={p.id+p.revision} p={p} onApply={template=>commit(batch([{type:'template',template}]))}/>}{!p.template.traced&&<Patterns p={p} apply={ops=>commit(batch(ops))}/>}<Catalog kind="cut" active={p.template.id} choose={k=>commit(batch([{type:'template',template:pattern(k)}]))}/><p>切换版型会保留图层。检查印花是否超出衣片边缘。</p></>}
 {tab==='素材'&&<GaussianPanel place={async file=>{await upload(file)}}/>}
 {tab==='素材'&&<><button className="primary" onClick={()=>go('照片转面料')}>照片转面料</button>{p.textile&&<button onClick={()=>commit(batch([{type:'textile',assets:[],textile:null}]))}>移除整件织纹</button>}{imageButton}<p>PNG、JPEG、WebP · 单张 12 MiB 内</p>{p.assets.map(s=><div key={s.id} style={{overflowWrap:"anywhere"}}><p>{s.source} {s.parent?"源自 "+p.assets.find(t=>t.id===s.parent)?.source:""}</p><select aria-label="素材用途" value={s.usage} onChange={e=>commit(batch([{type:"usage",target:s.id,usage:e.target.value as typeof s.usage}]))}><option value="unknown">授权待确认</option><option value="personal">个人使用</option><option value="commercial">已获商业授权</option></select><button onClick={()=>{const t=make('print',s.source.slice(0,50));t.assetId=s.id;t.sizeXY=p.parts.find(a=>a.assetId===s.id)?.sizeXY??[.3,.3];add(t)}}><img width="80" src={urls[s.id]}/> 再放一张</button></div>)}</>}
 {tab==='印花'&&<><input placeholder="输入印花文字" maxLength={36} value={text} onChange={e=>write(e.target.value)}/><button disabled={!text.trim()} onClick={()=>{add(make('print',text.trim()));write('')}}>添加文字</button>{imageButton}</>}

 {tab==='专业配色'&&<><button className="primary" onClick={()=>go('系列配色')}>系列配色 · {p.series?.length??0}</button><p>点色样试搭，在右侧确认应用。切换图层或工具会取消试色。</p><h3>邻近与互补</h3>{swatches(palette(a.color),tryColor)}<h3>工作室色板</h3>{swatches(colors.slice(12,24),tryColor)}<button onClick={()=>go('专业色库')}>打开专业色库</button><button disabled={!p.assets.length} onClick={()=>run(async()=>sampleSet(await extract(urls[a.assetId??p.assets.at(-1)!.id])))}>从照片提色</button>{swatches(sample,tryColor)}<p>照片主色会保留到切换工程。</p></>}
 {tab==='材料预算'&&<CostsPanel key={p.id+p.revision} p={p} save={costs=>commit(batch([{type:'costs',costs}]))}/>}
 {tab==='导出'&&<><button onClick={()=>go('制作包')}>制作包与交付检查</button><button className="primary" onClick={()=>run(async()=>{const bytes=await packProject(project,files.current);download(new Blob([new Uint8Array(bytes)]),project.name+'.weaveme');say('工程备份已生成')})}>导出工程</button><p>可编辑工程包含原始素材。</p><button onClick={()=>run(async()=>{await exportImage(project.name+'-'+side);say('已生成透明 PNG')})}>导出当前面 PNG</button><p>1800 × 1800 · 设计预览</p><button onClick={()=>sheet(p,false)}>成衣询价 CSV</button><button disabled={!p.parts.some(t=>t.kind==='brooch')} onClick={()=>p.parts.some(t=>t.kind==='brooch'&&!t.visible)?pop('首饰制作包'):sheet(p,true)}>首饰询价 CSV</button><p>按已应用的材料预算分别导出，不含原始图片、对话和一次性打样费。</p>{importButton}</>}

 {tab==='图层'&&<Layers key={side} items={onSide} apply={ops=>commit(batch(ops))}/>}
 {(tab==='图层'||tab==='版型'||tab==='专业配色')&&<><h3>当前面 · 图层</h3>{onSide.map(t=><button key={t.id} className={a.id===t.id?'sel':''} onClick={()=>pick(t.id)}>{t.label}{t.locked?' · 锁定':''}{!t.visible?' · 隐藏':''}</button>)}</>}
 </aside>
 <section className="stage"><div className="switch"><button onClick={()=>go("材质棚")}>材质棚</button><button onClick={()=>go("截图试穿")}>截图试穿</button><button onClick={()=>go("3D 试穿")}>3D 试穿 · 开相机</button><button onClick={()=>go("3D 环视")}>3D 环视</button><button onClick={()=>go("动态试衣")}>动态试衣</button>{['front','back'].map((s,k)=><button key={s} className={side===s?'sel':''} onClick={()=>chooseSide(s)}>{k?'背面':'正面'}</button>)}</div>
 <Canvas sculpt={p.template.sections&&side==='front'&&p.assets.find(t=>t.id===p.textile?.assetId)?.photoLayers?sculpt:undefined} lit key={p.id} p={proof} side={side} selected={a.id} select={pick} validate={t=>{try{engine.preview(movement(t));return true}catch(e){error(e);return false}}} move={t=>commit(movement(t))} urls={urls} zoom={zoom} clean={tab==='预览'}/>
 <div className="zoom">{!fabric&&<button disabled={a.locked} onClick={()=>commit(batch([{type:'remove',target:a.id}]))}>删除所选</button>}{!p.template.assembly&&(!p.template.traced?!['cut8','cut9'].includes(p.template.id):p.template.photoFit&&p.template.photoFit!=='lower'&&p.template.sections?.length===1)&&<button onClick={()=>go("划线裁短")}>划线裁短</button>}{canDrawOpening(p.template)&&<button onClick={()=>go("画圈剪空")}>画圈剪空</button>}<button onClick={()=>go("隔空设计")}>隔空设计 · 开相机</button><button onClick={()=>scale(Math.max(45,zoom-10))}>−</button><button onClick={()=>scale(88)}>{zoom}%</button><button onClick={()=>scale(Math.min(125,zoom+10))}>＋</button></div>
 </section>
 <aside><h2>{a.label}</h2><button onClick={()=>commit(batch([{type:'lock',target:a.id,locked:!a.locked}]))}>{a.locked?'解锁':'锁定'}</button>
 {a.kind==='brooch'&&<button className="primary" onClick={()=>go('首饰详情')}>首饰详情</button>}
 {a.assetId&&<button disabled={a.locked} onClick={()=>go("抠图与裁剪")}>抠图与裁剪</button>}
 {comparing?<ColorProof base={a.color} trial={currentTrial} set={setTrial} targets={targets.map(t=>t.label).join(' / ')} issue={issue} changed={changed} apply={()=>commit(batch(ops))}/>:!a.assetId&&<><h3>颜色　{a.color.toUpperCase()}</h3><input type="color" value={a.color} disabled={a.locked} onChange={e=>choose(e.target.value)}/>{swatches(colors.slice(12,24))}</>}
 {fabric?<label><input type="checkbox" checked={linked} onChange={e=>link(e.target.checked)}/> 衣身与双袖联动</label>:<>
 <p>在画布中拖动定位，坐标以当前面为准。</p>
 <fieldset disabled={!adjustable}>
 {a.kind==='print'&&!a.assetId&&<input aria-label="修改文字" key={a.id+a.label} defaultValue={a.label} maxLength={36} onBlur={e=>{if(e.target.value.trim())edit({label:e.target.value.trim()})}}/>}
 <label>宽度　{Math.round(100*a.sizeXY[0])}%<input type="range" min="3" max="65" defaultValue={Math.round(100*a.sizeXY[0])} key={'size'+a.id+p.revision} onPointerUp={e=>changeSize(+e.currentTarget.value/100)} onKeyUp={e=>changeSize(+e.currentTarget.value/100)}/></label>
 <label>旋转　{a.rotationDeg}°<input type="range" min="-180" max="180" defaultValue={a.rotationDeg} key={'rot'+a.id+p.revision} onPointerUp={e=>edit({rotationDeg:+e.currentTarget.value})} onKeyUp={e=>edit({rotationDeg:+e.currentTarget.value})}/></label>
 <button onClick={()=>edit({anchorXY:[.5,.4]})}>居中</button><button onClick={()=>edit({zIndex:Math.max(...onSide.map(t=>t.zIndex))+1})}>置顶</button>
 <button onClick={()=>edit({visible:!a.visible})}>{a.visible?'隐藏':'显示'}</button>
 <button onClick={()=>commit(batch([{type:'remove',target:a.id}]))}>删除图层</button></fieldset></>}
 <p>二维概念版型，尺寸未校准。</p></aside></>}</main>}

 {modal==='穿搭对比'&&options.length===2?<Preview p={options[1].p} base={options[0].p} urls={urls} close={()=>pop('设计智能体')} pin={()=>{}} accept={i=>{if(commit(options[i].b)){showHome(false);pop('设计智能体')}}}/>:modal==='只读预览'?<Preview p={p} urls={urls} base={base} pin={()=>pin(engine.fork().getSnapshot())} close={closeModal}/>:modal&&<div className="veil"><section role="dialog" className={modal==="设计智能体"?"agentPage":["动态试衣","截图试穿","照片迁移首饰","照片迁移衣服","3D 试穿","3D 试戴","材质棚","实体微距","立体叠搭","手动立裁","自由剪裁","曲线裁片","隔空设计","划线裁短","画圈剪空"].includes(modal)?"room":""}><div className="row dialogBar"><button className="returnLink" onClick={()=>modal==='可编辑样例'?go('我的作品'):modal==='3D 试穿'&&orbitMode!=='人台'?changeOrbit('人台'):['历史版本','同步空间','工程检查'].includes(modal)?go('我的作品'):modal==='设计智能体'?closeModal():pop(modal==='穿搭参考'&&fromGallery.current?'灵感选集':'')}>← 返回</button><h2>{modal}</h2><button onClick={closeModal}>关闭　×</button></div>
 {modal==='上手与隐私'&&<><h3>从实物开始</h3>
 <p>在「素材 → 照片转面料」选择穿着照片，自动框选衣料，调整四角后确认。可在材质棚拖动查看表面，或导出 GLB。</p>
 <p>从「素材 → 上传图片」导入首饰照片，打开抠图与裁剪，点击背景，再提取首饰外轮廓。进入首饰工坊调整材质和厚度，打开实体微距。</p>
 <h3>从手势开始</h3><p>画布下方进入隔空设计。单手环视，翻掌换面，捏合拖动，剪刀手横划裁短前后片。手移出画面取消未完成的编辑。手势环视在材质棚、实体微距与实时试穿内开启。</p>
 <h3>从小梭开始</h3><p>点击小梭，选择下发指令，尝试「@衣身 改成 #334455，@领口 改成 #B5ABA0」。只在确认后修改作品。</p>
 <h3>本机存储</h3><p>照片、工程和版本默认保存在当前浏览器。{staticSite?'线上作品保存在当前设备。请用导出工程跨设备传递。':guest?'试玩版不提供云同步。共用设备请留意本地记录。使用服务器 AI 时，经确认后会发送相应输入。':'同步空间仅在手动确认后上传完整工程，获邀成员可下载。'}相机画面不自动存档。问答、用户笔记和收藏保存在本机，未接入云端训练。工程备份包含原始素材，外发前检查使用权限。</p>
 <button onClick={()=>{if(confirm('清空当前作品所有对话线程？')){localStorage.removeItem('weaveme:threads:'+p.id);say('已清空当前作品对话')}}}>清空本稿对话</button>
 <button onClick={()=>{if(confirm('删除本机所有投喂笔记？')){localStorage.removeItem('weaveme:notes');say('本机笔记已清空')}}}>删除投喂笔记</button></>}
 {(modal==='隔空设计'||modal==='划线裁短'||modal==='画圈剪空')&&<Hands camera={modal==='隔空设计'} commitHem={commitHem} undo={engine.canUndo?()=>history('undo'):undefined} p={p} urls={urls} side={side} chooseSide={chooseSide} commit={commit} batch={batch} preview={b=>engine.preview(b)}/>}
 {modal==='保存诊断'&&<><p role="alert">{draft.failure||'请查看顶部保存状态'}</p>
 <p>如果本机已有更新的版本，请另存为副本，以免覆盖作品。</p>
 <button disabled={draft.saving} onClick={()=>void draft.persist().then(ok=>{if(ok)pop('')})}>重试保存</button>
 <button disabled={draft.saving||busy} onClick={()=>run(async()=>{
  const copy={...project,id:uid(),name:project.name.slice(0,73)+' 副本'}
  const stamp=await saveLocal(copy,files.current,null)
  replace(copy,files.current,stamp,false,tab,true)
 })}>另存为独立副本</button>
 <button onClick={()=>run(async()=>download(new Blob([new Uint8Array(await packProject(project,files.current))]),project.name+'.weaveme'))}>导出工程备份</button></>}
 {modal==='手动立裁'&&<HandCouture key={p.id+'-'+p.revision} p={p} urls={urls} preview={ops=>engine.preview(batch(ops))} apply={ops=>{if(!commit(batch(ops)))return false;pop('');return true}}/>}
 {modal==='立体叠搭'&&<DrapeEditor key={p.id+'-'+p.revision} p={p} urls={urls} preview={ops=>engine.preview(batch(ops))} apply={ops=>{if(!commit(batch(ops)))return false;pop('');return true}}/>}
 {modal==='自由剪裁'&&<PaperEdit key={p.id+'-'+p.revision} p={p} urls={urls} preview={ops=>engine.preview(batch(ops))} apply={ops=>{if(!commit(batch(ops)))return false;pop('');return true}}/>}
 {modal==='曲线裁片'&&<Tailor p={p} urls={urls} side={side} apply={seams=>{if(edit({seams},p.parts[0]))pop('')}}/>}
 {(modal==='制作包'||modal==='首饰制作包')&&<Delivery p={project} urls={urls} initial={modal==='首饰制作包'?a.kind==='brooch'?a.id:p.parts.find(t=>t.kind==='brooch')?.id:undefined}/>} 
 {['照片迁移衣服','照片迁移首饰'].includes(modal)&&<PhotoStudio previous={{photoExtent:p.template.photoExtent,label:a.photo?a.label:undefined,kind:p.template.photoFit,rear:p.textile?.rearId?urls[p.textile.rearId]:undefined,estimated:p.textile?.estimatedBack}} saved={currentPhoto?.photoLayers?{pulls:currentPhoto.pulls,layers:currentPhoto.photoLayers.map(({image,...l})=>({...l,url:urls[image]})),line:currentPhoto.photoLine??[],raw:currentPhoto.parent?urls[currentPhoto.parent]:undefined}:undefined} sections={modal==='照片迁移衣服'?p.template.sections:undefined} jewel={modal==='照片迁移首饰'} existing={modal==='照片迁移首饰'?(a.photo&&a.sourceAsset?urls[a.sourceAsset]:undefined):p.template.traced&&p.textile?urls[p.textile.assetId]:undefined} commit={transfer}/>}
 {modal==='原图裁片'&&<Trace p={p} url={p.textile?urls[p.textile.assetId]:undefined} apply={(shape,source)=>{
  if(source)void run(()=>textile(source.file,source.bytes,1,.42,source.usage,shape))
  else if(commit(batch([{type:'template',template:shape}])))pop('')
 }}/>}
 {modal==='照片转面料'&&<Textile place={file=>run(()=>upload(file,undefined,true))} apply={(file,tile,repeat,strength,usage,maps)=>run(()=>textile(file,tile,repeat,strength,usage,undefined,maps))}/>}
 {['材质棚','实体微距'].includes(modal)&&<Physical bake={bakeFromStudio} p={p} urls={urls} part={modal==='实体微距'?a:undefined} exit={fallback}/>}
 {modal==='SELVEDGE Studio'&&<Selvedge key={p.id} p={p} apply={ops=>commit(batch(ops))} close={()=>{chooseSide('front');closeModal()}}/>}
 {modal==='首饰详情'&&a.kind==='brooch'&&<JewelDetail urls={urls} a={a} save={patch=>{if(edit(patch))pop('')}} download={()=>run(()=>exportImage('首饰详图','#jewel-detail'))}/>}
 {modal==="抠图与裁剪"&&a.assetId&&<Cutout jewel={piece=>{
  const part={...make('brooch','自制首饰'),visible:false,pieces:[piece],sourceAsset:a.assetId??undefined}
  if(commit(batch([{type:'edit',target:a.id,patch:{visible:false}},{type:'add',part}]))){
   pick(part.id);panel('首饰');pop('');say('已提取外轮廓，材质默认金属，可局部替换。原图已隐藏。')
  }
 }} src={urls[a.assetId]} apply={file=>run(async()=>{await upload(file,a);pop("")})}/>}
 {modal==='历史版本'&&latest&&<Versions latest={latest} restore={d=>run(async()=>{
  const name=(d.project.name??'作品').slice(0,60)+' · 恢复稿 R'+d.project.revision
  await saveLocal({...d.project,id:uid(),revision:0,name},d.files,null)
  await browse(false);pop('我的作品');say('已恢复为独立副本，原稿保留')
 })}/>}
 {modal==='可编辑样例'&&<Examples open={(name,file,jewel)=>run(async()=>{
  const bytes=new Uint8Array(await (await fetch(file)).arrayBuffer())
  const data=await unpackProject(bytes)
  replace({...data.project,id:uid(),revision:0,name},data.files,null,true,jewel?'首饰':'立体')
 })}/>}
 {modal==='选择起点'&&<><button className="primary" onClick={()=>replace(fresh(),{},null,false,'首饰')}>空白首饰板</button><h3>从版型开始</h3><Catalog kind="cut" active="" choose={k=>replace({...fresh(),template:pattern(k)})}/></>}
 {!guest&&modal==='同步空间'&&((staticSite||location.protocol==='file:')?<><p>此版本保存在当前浏览器。跨设备时可导出工程，在另一台设备的「我的作品」里导入。</p>
 <p>如需账号同步，请按开发说明启动本机工作区。只有点击上传并确认后，工作区才会收到工程素材。</p>
 <button onClick={()=>run(async()=>{const bytes=await packProject(project,files.current);download(new Blob([new Uint8Array(bytes)]),project.name+'.weaveme')})}>导出当前工程</button>
 <a href="https://github.com/lalalalaPXW/WEAVEME/blob/main/DEVELOPMENT.md" target="_blank" rel="noreferrer">本机服务配置说明 ↗</a></>:<Workspace project={project} files={files.current} open={(next,data)=>replace(next,data,null,true)}/>)}
 {modal==="我的作品" &&<><div className="row">{importButton}<button onClick={()=>go('可编辑样例')}>打开样例</button>{staticSite&&<><button onClick={()=>go('灵感选集')}>灵感选集</button><button onClick={()=>go('截图试穿')}>截图试穿</button></>}<button onClick={()=>run(()=>copySaved())}>当前工程另存为</button><button onClick={()=>go('选择起点')}>新建工程</button></div>
 <button className={trash?'':'sel'} onClick={()=>run(()=>browse(false))}>本机作品</button><button className={trash?'sel':''} onClick={()=>run(()=>browse(true))}>回收站</button>{!guest&&<button onClick={()=>go('同步空间')}>同步空间</button>}<button onClick={()=>go('工程检查')}>工程检查</button>
 {!list.length&&<p>{trash?'回收站为空':'本浏览器还没有保存的工程。'}</p>}
 {list.map(t=><div className="row entry" key={t.id}><b style={{flex:1,overflowWrap:'anywhere'}}>{t.name}　·　修订 {t.revision}<br/><small>{dateLabel(t.savedAt)}</small></b>
 {!trash&&<button onClick={()=>run(async()=>{const d=await loadLocal(t.id);if(!d)throw Error('存档不存在');inspect(d);pop('历史版本')})}>历史版本</button>}
 <button onClick={()=>run(()=>copySaved(t))}>复制</button>
 {!trash&&<button onClick={()=>run(async()=>{const d=await loadLocal(t.id);if(!d)throw Error('未找到存档');replace(d.project,d.files,d.savedAt)})}>打开</button>}
 <button onClick={()=>run(async()=>{
  if(!trash&&!confirm('移入回收站？素材随本机存档一起移动，其他作品不受影响。'))return
  await moveSaved(t.id,trash);if(p.id===t.id)draft.setRemoved(!trash);await browse(trash)
  say(trash?'作品已还原':'存档已移入回收站')
 })}>{trash?'还原':'移入回收站'}</button></div>)}</>}
 {modal==='工程检查'&&<ArchiveCheck open={d=>{try{replace({...d.project,id:uid(),name:(d.project.name??'导入工程').slice(0,70)+' 副本'},d.files,null,true)}catch(e){error(e)}}}/>}
 {modal==='系列配色'&&<ColorSeries p={project} urls={urls} proof={proof} commit={commit} batch={batch} preview={b=>engine.preview(b)}/>}
 {modal==='专业色库'&&<><p>工作室自建色 · 点选后在工作台试色，确认后应用到「{a.assetId?'衣身':a.label}」</p><ColorLibrary colors={colors} tryColor={tryColor} current={a.color}/></>}
 {modal==='灵感选集'&&<><p>时装拼图　/　点击查看造型与配色</p><Looks open={showLook} favorites={favorites.values}/><h3>本期轮播 · {covers.title}</h3><button aria-pressed={!!covers.next} onClick={covers.toggle}>{covers.next?'固定原版封面':'每五天换一组'}</button><small>{covers.error||(covers.next?'下次换组 '+new Date(covers.next).toLocaleDateString():'开启后从原版封面开始，五组循环。')}　使用工作室已有素材，外发授权待核。</small><div className="looks">{Array.from({length:8},(_,k)=><button key={k} onClick={()=>run(async()=>{sampleSet(await extract(covers.images[k]));panel('专业配色');showHome(false);pop('')})}><img alt={'造型'+(k+1)} src={covers.images[k]}/></button>)}</div></>}
 {modal==='穿搭参考'&&<div className="lookDetail"><img src={look.src} alt={captions[look.index]}/><div><small>WEAVEME　/　{look.index+1} of 36</small><h2>{captions[look.index]}</h2><button onClick={()=>favorites.toggle(look.index)}>{favorites.values.includes(look.index)?'★ 已收藏':'☆ 收藏造型'}</button>{favorites.error}<div className="row"><button onClick={()=>showLook((look.index+35)%36)}>上一张</button><button onClick={()=>showLook((look.index+1)%36)}>下一张</button></div><p>点击色样可在工作台试色</p>{swatches(look.colors,tryColor)}<button className="primary" onClick={()=>{sampleSet(look.colors);pick('zone0');panel('专业配色');showHome(false);pop('');say('配色已带入，请点选颜色试搭')}}>带回配色</button><button onClick={()=>pop('灵感选集')}>全部造型</button></div></div>}
 {modal==='设计智能体'&&<Assistant compareVariants={batches=>{propose(batches.map(b=>({b,p:engine.fork().preview(b)})));pop('穿搭对比')}} key={p.id} side={side} urls={urls} a={a} p={p} colorOps={colorOps} batch={batch} preview={b=>engine.preview(b)} apply={b=>{
   if(!commit(b))return false
   const added=b.operations.find(op=>op.type==='add'&&op.part.kind==='brooch')
   if(added?.type==='add'){pick(added.part.id);view(added.part.regionId.startsWith('back')?'back':'front');panel('首饰')}
   showHome(false);return true
 }}/>}
 {modal==='双面照片制版'&&<ClothPoints expanded apply={async({source,bytes,template},usage)=>{await textile(source,bytes,1,.32,usage,template);panel('立体')}}/>}
 {modal==='截图试穿'&&<PhotoTry p={p} snapshot={snapshot} current={p.template.traced&&p.textile?urls[p.textile.assetId]:undefined} commit={async t=>{await transfer(t);showHome(false)}}/>}
 {modal==='3D 试戴'&&a.kind==='brooch'&&<JewelWear part={a} urls={urls}/>}
 {modal==='动态试衣'&&<MotionRoom p={proof} urls={urls} binary={p.model?files.current[p.model.assetId]:undefined}/>}
 {modal==='3D 试穿'&&<Orbit snapshot={image=>{setSnapshot(image);pop('截图试穿')}} mode={orbitMode} switchMode={changeOrbit} p={proof} urls={urls}/>}
 </section></div>}
 {modal!=='设计智能体'&&(!home||modal)&&<output role="status">{!modal&&draft.removed?'本机存档已移入回收站，暂停保存。可在我的作品中还原或另存为。':!modal&&draft.failure?'保存失败 · '+draft.failure+'。可重试或导出工程。':msg}</output>}
 {!playHome&&home&&!modal&&<Pet key={String(home)} home={home} open={()=>go('设计智能体')}/>}
 {busy&&<div className="wait">正在处理…</div>}
 </>
}
if(!playHome)createRoot(document.getElementById('root')!).render(<App/>)





