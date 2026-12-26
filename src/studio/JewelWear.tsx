import * as T from 'three'
import {fitEarPair,earScale,earVisibility} from './earFit'
import {pendulum} from '../modules/surface'
import {wearTracking} from './wearTracking'
import {lighting} from './CameraScene'
import {frontEarring} from './JewelryLibrary'
import {useEffect,useRef,useState} from 'react'
import type {Part} from '../modules/garments'
import {handTracker,tracker} from './LiveTry'
import {defaultPlacement,digits} from './fingerFit'
import {Jewel} from './Jewel'
import {loadRelief} from './PhotoRelief'
import {deform} from './Solid'
import {WearCrop} from './WearCrop'
import {bandScale,ringZoom} from '../contracts/ringSeats'
import {assemble,prepareStudio,studioLight} from './MaterialFactory'
import {sites,siteOf,locate,type Anchor} from './wearAnchor'
import {useCameraHealth} from './useCameraHealth'
import {decode} from './media'
import {wearSnapshot} from './wearSnapshot'
import './wearOnly.css'

const w=960,h=720
function jewelryScene(part:Part,ears:boolean){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 renderer.setSize(w,h,false)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(0,w,h,0,.1,12000)
 camera.position.z=6000
 const env=studioLight(renderer,true)
 scene.environment=env.texture;scene.environmentIntensity=.82
 const root=assemble(part)
 if(part.strokes?.length)deform(root,part.strokes)
 if(ears&&(part.catalogModel?.key==='earing'||part.photo)){
  if(part.catalogModel)frontEarring(root.children[0])
  const side=new T.Group()
  side.add(...root.children.slice())
  const pair=side.clone()
  side.position.x=-.22;pair.position.x=.22
  root.add(side,pair)
 }
 const probe=new T.LightProbe()
 probe.intensity=.68
 scene.add(probe)
 const sample=document.createElement('canvas')
 sample.width=32;sample.height=24
 const ctx=sample.getContext('2d',{willReadFrequently:true})!
 const light=new T.DirectionalLight(0xfff4e8,1.6)
 light.position.set(.5,1,1)
 const blocker=new T.Mesh(new T.CapsuleGeometry(1,1,8,24),new T.MeshBasicMaterial({colorWrite:false}))
 blocker.renderOrder=-100
 scene.add(root,light,blocker)
 const up=new T.Vector3(0,1,0)
 return {
  frame(a:Anchor,scale:number,angle:number,tilt:number,wrap:boolean,turn:number,source?:CanvasImageSource,hidden=0){
   if(renderer.getContext().isContextLost())throw Error('WebGL')
   if(source){
    ctx.drawImage(source,0,0,32,24)
    lighting(probe,light,ctx.getImageData(0,0,32,24))
    light.intensity=1.12
   }
   root.position.copy(a.center);root.scale.setScalar(a.size*(ears?1:scale))
   blocker.visible=!!a.axis&&wrap
   if(a.axis&&a.normal&&wrap){
    const x=new T.Vector3().crossVectors(a.normal,a.axis).normalize()
    root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,a.normal,a.axis))
    blocker.position.copy(a.center)
    blocker.scale.set(a.radius!,a.size*.7,a.radius!)
    blocker.quaternion.setFromUnitVectors(up,a.axis)
   }else root.rotation.set(0,0,a.roll)
   if(ears)fitEarPair(root,part.label==='耳坠',turn,scale,tilt,hidden)
   else{root.rotateX(tilt);root.rotateZ(angle)}
   renderer.render(scene,camera)
   return renderer.domElement
  },
  dispose(){
   scene.traverse(o=>{if(o instanceof T.Mesh){
    o.geometry.dispose()
    for(const m of [o.material].flat()){m.map?.dispose();m.normalMap?.dispose();m.dispose()}
   }})
   env.dispose();renderer.dispose();renderer.forceContextLoss()
  }
 }
}
export function JewelWear({part,urls}:{part:Part,urls:Record<string,string>}){
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null),flat=useRef<SVGSVGElement>(null)
 const [site,choose]=useState(siteOf(part.label)),[camera,enable]=useState(false)
 const [error,fail]=useState(''),[message,tell]=useState('正在准备首饰…')
 const photo=useRef<HTMLImageElement|undefined>(undefined)
 const [crop,setCrop]=useState<HTMLCanvasElement>(),[framing,framePhoto]=useState(false)
 function resetFrame(){framePhoto(false);setCrop(undefined)}
 const [image,change]=useState(false),[version,reload]=useState(0)
 const issue=useCameraHealth(video,camera)
 const [manual,place]=useState(false),[second,swap]=useState(false)
 const hand=site==='手指'||site==='手腕'
 const ears=(camera||image)&&site==='耳侧'&&(part.label==='耳坠'||part.label==='耳钉')
 const controls=useRef({earView:'自动',scale:1,tilt:0,angle:0,digit:0,position:defaultPlacement.position,limbOffset:0,second:false,x:w/2,y:h/2,manual:false,baseSize:145,baseRoll:0})
 const [sliders,adjust]=useState({scale:1,angle:0,tilt:0})
 const [saving,save]=useState(false)
 const c=controls.current
 const [available,ready]=useState(false)
 async function capture(){
  if(!available||!canvas.current||!flat.current)return
  save(true)
  try{await wearSnapshot(canvas.current,flat.current,camera)}
  catch{fail('试戴图保存失败，请检查素材后重试')}
  finally{save(false)}
 }
 useEffect(()=>{controls.current.manual=manual;controls.current.second=second},[manual,second])
 useEffect(()=>{
  if(!camera)return
  let stream:MediaStream|undefined,live=true
  const v=video.current!
  function stop(){stream?.getTracks().forEach(t=>t.stop());v.srcObject=null}
  async function start(){
   stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:w},height:{ideal:h}},audio:false})
   if(!live){stream.getTracks().forEach(t=>t.stop());return}
   v.srcObject=stream;await v.play()
   if(live)stream.getVideoTracks()[0].onended=()=>{if(live){enable(false);fail('镜头已断开')}}
  }
  void start().catch(()=>{if(live){stop();enable(false);fail('相机不可用，请检查权限或用照片试戴。')}})
  return ()=>{live=false;stop()}
 },[camera])
 useEffect(()=>{
  ready(false)
  const visibility=earVisibility(),stabilize=wearTracking(),swing=pendulum()
  let photoMarks:Parameters<typeof locate>[1]|undefined
  let live=true,frame=0,last=-1,rendered='',model:Awaited<ReturnType<typeof handTracker|typeof tracker>>|undefined
  let scene:ReturnType<typeof jewelryScene>|undefined,anchor:Anchor|undefined,previous=''
  const stage=canvas.current!,g=stage.getContext('2d')!,v=video.current!,svg=flat.current!,opts=controls.current
  const status=(s:string)=>{if(previous!==s){previous=s;tell(s)}}
  if((camera||image)&&!manual)void (hand?handTracker():tracker()).then(t=>{if(live){model=t;rendered=''}else t.close()}).catch(()=>{if(live){fail('识别模型不可用，可在画面中拖动试戴');place(true)}})
  function tick(time:number){
   if(!live)return
   // A static preview needs a new GPU pass only when the pose or image changes.
   if(!camera){
    const key=[opts.x,opts.y,opts.angle,opts.tilt,opts.scale,opts.digit,opts.position,opts.limbOffset,opts.second].join(',')
    if(key===rendered){frame=requestAnimationFrame(tick);return}
    rendered=key
   }
   const source=camera?v.readyState>=2?v:undefined:crop??photo.current
   g.fillStyle='#eeeae4';g.fillRect(0,0,w,h)
   const sw=camera?v.videoWidth:crop?.width??photo.current?.naturalWidth??w,sh=camera?v.videoHeight:crop?.height??photo.current?.naturalHeight??h
   const ratio=Math.min(w/(sw||w),h/(sh||h)),dw=sw*ratio,dh=sh*ratio
   if(source)g.drawImage(source,(w-dw)/2,(h-dh)/2,dw,dh)
   if((camera||image)&&!opts.manual){
    if(!source)anchor=undefined
    else if(model&&(!camera||last!==v.currentTime)){
     last=v.currentTime
     try{
      // Keep one set of landmarks per still image and crop. Adjusting the
      // finger, ring or light must not run another video inference on it.
      let marks=photoMarks
      if(!marks){
       const detected=model.detectForVideo(source,time)
       marks=detected.landmarks
       if(!camera)photoMarks=marks
       if('close' in detected)detected.close()
      }
      const fit=locate(site,marks,dw,dh,opts.digit,opts.second,opts.position,opts.limbOffset)
      if(fit){fit.center.x+=(w-dw)/2;fit.center.y+=(h-dh)/2}
      anchor=camera?stabilize(fit,time,site+opts.digit+opts.second,w):fit
      if(anchor?.radius&&site==='手指'&&part.band){
       anchor.size=1.02*anchor.radius/(part.band.diameter*.5*bandScale(part.band))
      }
      if(anchor){opts.x=anchor.center.x;opts.y=anchor.center.y;opts.baseSize=anchor.size;opts.baseRoll=anchor.roll}
      if(!anchor&&!camera){fail('未识别到该部位。可框选局部重试，或拖动首饰手动定位。');place(true)}
     }catch{anchor=undefined;place(true);fail('跟随中断，请用手动定位')}
    }
   }else anchor={center:new T.Vector3(opts.x,opts.y,0),size:source?opts.baseSize:620*ringZoom(part),roll:source?opts.baseRoll:0}
   ready(!!anchor&&!!source)
   svg.style.display='none'
   if(anchor){
    const {x,y}=anchor.center
    const tilt=opts.tilt*Math.PI/180,angle=opts.angle*Math.PI/180
    const drop=part.label==='耳坠'
    const turn=angle+(ears&&drop?(camera?swing(x,anchor.size*.44,time):0)-anchor.roll:0)
    const hidden=!ears?0:opts.earView==='自动'?visibility(anchor.earYaw):opts.earView==='仅画面左侧'?1:opts.earView==='仅画面右侧'?-1:0
    if(scene){
     try{g.drawImage(scene.frame(anchor,opts.scale,angle,tilt,['戒指','手链','手镯','脚链'].includes(part.label??'')&&!part.photo,turn,source,hidden),0,0)}
     catch{scene.dispose();scene=undefined}
    }
    if(!scene){
     const split=ears&&!part.photo&&!part.catalogModel
     const size=anchor.size*(split?1:opts.scale)/ringZoom(part)
     svg.querySelectorAll<SVGGElement>('[data-ear]').forEach(el=>{
      const at=Number(el.dataset.ear)
      el.style.display=split&&Math.sign(at)===hidden?'none':''
      if(split)el.setAttribute('transform','translate('+at+' 0) rotate('+(-turn*180/Math.PI)+') scale('+earScale(drop)*opts.scale+') translate('+(-at)+' '+(drop?32:0)+')')
      else el.removeAttribute('transform')
     })
     Object.assign(svg.style,{display:'block',left:(x-size/2)/w*100+'%',top:(h-y-size/2)/h*100+'%',width:size/w*100+'%',height:size/h*100+'%',transform:'rotate('+(-(anchor.roll+(split?0:angle)))+'rad) scaleY('+Math.cos(tilt)+')'})
    }
    status((scene?'三维':'二维近似')+' · '+(!opts.manual&&image?site+'照片定位':camera&&!opts.manual?site+'跟随':source?'拖动定位':'单件预览'))
   }else status(!model?'正在加载本机模型…':hand?'请让一只手和手腕完整入镜':site==='脚踝'?'请让膝盖和脚踝入镜':'请让脸和双肩入镜')
   frame=requestAnimationFrame(tick)
  }
  async function start(){
   try{await Promise.all([prepareStudio(),loadRelief([part],urls)]);if(live)scene=jewelryScene(part,ears)}catch{scene=undefined}
   if(live)frame=requestAnimationFrame(tick)
  }
  void start()
  return ()=>{live=false;cancelAnimationFrame(frame);model?.close();scene?.dispose()}
 },[site,camera,hand,manual,part,urls,image,version,crop,ears])
 return <div className="orbit wearOnly">
 <div style={{width:590,height:442.5,overflow:'hidden',position:'relative'}}>
 <video ref={video} playsInline muted hidden/>
 <canvas ref={canvas} width={w} height={h} style={{width:'100%',height:'100%',transform:camera?'scaleX(-1)':undefined}}
 onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);if(camera||image){fail('');place(true)}}}
 onPointerMove={e=>{
  if(!e.currentTarget.hasPointerCapture(e.pointerId))return
  const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left)/r.width
  c.x=w*(camera?1-x:x);c.y=h*(1-(e.clientY-r.top)/r.height)
 }}/>
 <div style={{position:'absolute',inset:0,pointerEvents:'none',transform:camera?'scaleX(-1)':undefined}}>
 <svg ref={flat} viewBox="-50 -50 100 100" style={{position:'absolute',display:'none'}}>
 {part.photo&&part.sourceAsset&&<image x="-50" y="-50" width="100" height="100" href={urls[part.sourceAsset]}/>}
 <Jewel a={part}/></svg></div>
 {framing&&photo.current&&<WearCrop image={photo.current} apply={next=>{
  fail('');place(false);setCrop(next);framePhoto(false)
  c.x=w/2;c.y=h/2;c.baseSize=145;c.baseRoll=0
 }}/>}</div>
 <div className="wearControls"><h3>{part.label} · 独立试戴</h3>
 <p role="status">{issue||error||message}</p>
 <div className="wearSources"><button className="primary" onClick={()=>{fail('');place(false);enable(!camera);resetFrame();photo.current=undefined;change(false);c.x=w/2;c.y=h/2;c.baseSize=145;c.baseRoll=0}}>{camera?'关闭相机':'真人试戴 · 开相机'}</button>
 <label className="wearUpload">{image?'更换照片':'照片试戴'}<input aria-label="试戴照片" type="file" accept="image/png,image/webp,image/jpeg" onChange={async e=>{
  const f=e.target.files?.[0];if(!f)return
  e.target.value=''
  const url=URL.createObjectURL(f)
  try{const im=await decode(url);resetFrame();photo.current=im;enable(false);place(false);change(true);reload(n=>n+1);fail('');c.x=w/2;c.y=h/2;c.baseSize=145;c.baseRoll=0}
  catch{fail('照片读取失败')}finally{URL.revokeObjectURL(url)}
 }}/></label></div>
 <div className="wearOptions">
 {image&&<><button onClick={()=>framePhoto(!framing)}>{framing?'取消框选':'框选局部重试'}</button>
 {crop&&<button onClick={()=>{resetFrame();fail('');place(false);c.x=w/2;c.y=h/2;c.baseSize=145;c.baseRoll=0}}>还原整张照片</button>}</>}
 {image&&<button onClick={()=>{resetFrame();photo.current=undefined;change(false);c.x=w/2;c.y=h/2;c.baseSize=145;c.baseRoll=0}}>移除试戴照片</button>}
 <label>跟随部位<select aria-label="跟随部位" value={site} onChange={e=>{fail('');c.limbOffset=0;choose(e.target.value);place(false)}}>{sites.map(t=><option key={t}>{t}</option>)}</select></label>
 {ears&&<label>耳饰显示<select aria-label="耳饰显示" defaultValue={c.earView} onChange={e=>c.earView=e.target.value}>
 {['自动','双侧','仅画面左侧','仅画面右侧'].map(v=><option key={v}>{v}</option>)}</select><small>自动按转头幅度估计远侧遮挡。照片贴片和导入模型的二维预览仅支持整件。</small></label>}
 {site==='脚踝'&&<button onClick={()=>swap(!second)}>{second?'切换至左脚':'切换至右脚'}</button>}
 {(site==='手腕'||site==='脚踝')&&(camera||image)&&!manual&&<label key={site}>沿{site}移动
 <input type="range" aria-label="沿肢体移动" min={site==='手腕'?-.42:-.07} max={site==='手腕'?.1:.24} step=".01" defaultValue={c.limbOffset} onChange={e=>c.limbOffset=+e.target.value}/></label>}
 {site==='手指'&&<select aria-label="试戴手指" defaultValue={c.digit} onChange={e=>c.digit=+e.target.value}>{digits.map((v,i)=><option key={v} value={i}>{v}</option>)}</select>}
 {site==='手指'&&(camera||image)&&!manual&&<label>指根
 <input type="range" aria-label="戒指沿手指位置" min=".15" max=".85" step=".01" defaultValue={c.position} onChange={e=>c.position=+e.target.value}/>指关节</label>}
 {(camera||image)&&<button onClick={()=>{fail('');place(!manual)}}>{manual?image?'自动定位':'恢复自动跟随':'手动定位'}</button>}
 </div>
 <div className="wearTune">
 {(['scale','angle','tilt'] as const).map((key,i)=><label key={key}>{['大小','旋转','倾角'][i]}
 <input aria-label={['试戴大小','试戴旋转','试戴倾角'][i]} type="range" min={[.1,-180,-90][i]} max={[3,180,90][i]} step={i?1:.02} value={sliders[key]} onChange={e=>{c[key]=+e.target.value;adjust({...sliders,[key]:c[key]})}}/>
 <span>{i?sliders[key]+'°':Math.round(sliders.scale*100)+'%'}</span></label>)}
 </div>
 <div className="wearSources"><button onClick={()=>{const defaults={scale:1,angle:0,tilt:0};Object.assign(c,defaults);adjust(defaults)}}>复位大小和角度</button>
 {(camera||image)&&<button className="primary" disabled={saving||framing||!!issue||!available} onClick={()=>void capture()}>{saving?'正在保存…':'保存试戴图'}</button>}</div>
 <small>仅显示当前首饰。位置和大小为估计，照片可拖动微调。相机和试戴照片仅在本机预览。</small>
 </div></div>
}
