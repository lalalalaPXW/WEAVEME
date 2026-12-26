import {loadClothMaps} from './SwatchMaps'
import {paperSide} from '../contracts'
import {withBack} from './paperTopology'
import {cutSurface} from './cutSurface'
import type {XY} from './drafting'
import {wrapEdges} from '../modules/surface'
import {deform,openGLB,type Stroke} from './Solid'
import {loadRelief} from './PhotoRelief'
import {Movie} from './Movie'
import {HandCamera} from './Hands'
import {orbitGesture,track,type Hand} from './gestures'
import * as T from 'three'
import {useEffect,useRef,useState} from 'react'
import {BlenderDesk} from './BlenderDesk'
import {snapshotGLB} from './sceneSnapshot'
import type {Weave} from '../modules/surface'
import {dress,hanging} from './ClothMesh'
import type {Project} from '../contracts'
import type {Part} from '../modules/garments'
import {assemble,studioLight,prepareStudio} from './MaterialFactory'
import {Canvas} from './Canvas'
import {texture} from './Orbit'
import {download} from './media'

type Props={slice?:(t:Project['template'])=>boolean,draping?:boolean,bake?:(file:File)=>Promise<void>,binary?:Uint8Array,apply?:(s:Stroke)=>boolean,p:Project,part?:Part,urls:Record<string,string>,exit:(s:string)=>void}
export function Physical({slice,draping=false,bake,binary,apply,p,part,urls,exit}:Props){
 const rig=useRef<ReturnType<typeof hanging>|null>(null)
 const [wrapped,wrap]=useState(true)
 const closings=wrapEdges(p.template).length
 const motion=useRef({support:1,retention:.72,contact:true,play:true,mobility:1,wind:.24,body:true,kind:'中厚' as Weave})
 const [running,play]=useState(true)
 const [tool,setTool]=useState<'抓布'|'剪裁'|'环视'>('环视')
 const [stitch,setStitch]=useState(false)
 const cutting=draping&&tool==='剪裁'&&!!slice
 const automatic=draping&&tool==='环视'
 const airCloth=draping&&(automatic||cutting||tool==='抓布')
 const cutLine=useRef<SVGSVGElement>(null)
 const cut=useRef<{id:number,owner:number,back:boolean,path:XY[],screen:string[],running:boolean,invalid:boolean}|null>(null)
 const grasp=useRef<{id:number,plane:T.Plane,index:number}|null>(null)
 function drop(){
  grasp.current=null;rig.current?.sim.release()
 }
 function contact(e:Screen,start:boolean){
  const r=rig.current,b=brush.current
  if(!r||!b)return false
  const cast=ray(e)
  if(start){
   const hit=cast.intersectObject(r.mesh,false)[0]
   if(!hit?.face)return false
   const local=r.group.worldToLocal(hit.point.clone())
   const pos=r.mesh.geometry.attributes.position
   const d=(i:number)=>new T.Vector3().fromBufferAttribute(pos,i).distanceToSquared(local)
   const [index]=[hit.face.a,hit.face.b,hit.face.c].filter(i=>!r.sim.net.pins.has(i)).sort((a,b)=>d(a)-d(b))
   if(index===undefined)return false
   grasp.current={id:e.id,index,plane:new T.Plane().setFromNormalAndCoplanarPoint(b.camera.getWorldDirection(new T.Vector3()),hit.point)}
   motion.current.play=true;play(true);ctrl.current.moving=false
  }
  const g=grasp.current
  if(!g||g.id!==e.id)return false
  const v=cast.ray.intersectPlane(g.plane,new T.Vector3())
  if(v){r.group.worldToLocal(v);v.clampScalar(-.74,.74);r.sim.hold(g.index,v.x,v.y,v.z)}
  return true
 }
 const ref=useRef<HTMLCanvasElement>(null),root=useRef<HTMLDivElement>(null)
 const [hands,enable]=useState(false),orbit=useRef(orbitGesture())
 const [environment,envName]=useState('')
 const [ready,set]=useState(false),[error,warn]=useState('')
 const ctrl=useRef({yaw:-.24,pitch:.07,zoom:1,panX:0,panY:0,exposure:1,grid:false,light:0,moving:false}),object=useRef<T.Group|null>(null)
 const brush=useRef<{camera:T.Camera,pivot:T.Group,span:number,draw:(s?:Stroke)=>void}|null>(null)
 const [fold,crease]=useState(false),[angle,tilt]=useState(85)
 const pointer=useRef<HTMLSpanElement>(null),recognize=useRef(track(false))
 const [drawing,toggle]=useState(false),[radius,change]=useState(.18)
 const hit=useRef<{center:Stroke['center'],plane:T.Plane,origin:T.Vector3,id:number}|null>(null)
 function point(e:React.PointerEvent<HTMLCanvasElement>){
  const r=e.currentTarget.getBoundingClientRect()
  return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,id:e.pointerId}
 }
 type Screen={x:number,y:number,id:number}
 function ray(e:Screen){
  const cast=new T.Raycaster()
  cast.setFromCamera(new T.Vector2(e.x*2-1,1-e.y*2),brush.current!.camera)
  return cast
 }
 function begin(e:Screen){
  const b=brush.current
  if(!b||hit.current)return
  const selected=ray(e).intersectObject(b.pivot,true)[0]
  if(!selected)return
  const origin=b.pivot.worldToLocal(selected.point.clone())
  hit.current={origin,id:e.id,center:origin.clone().divideScalar(b.span).toArray() as Stroke['center'],plane:new T.Plane().setFromNormalAndCoplanarPoint(b.camera.getWorldDirection(new T.Vector3()),selected.point)}
 }
 function cancel(){
  if(hit.current){hit.current=null;brush.current?.draw()}
 }
 function endCut(commit=false){
  const line=cut.current
  if(!line)return
  cut.current=null
  cutLine.current?.firstElementChild?.removeAttribute('points')
  motion.current.play=line.running
  if(!commit||!slice)return
  try{
   if(line.invalid)throw Error('请在同一块连续布面内划线，避免跨越接缝')
   const cut=cutSurface(paperSide(p.template,line.back),line.owner,line.path,stitch)
   const t=!p.template.backPanels?cut:line.back?withBack(p.template,cut):withBack(cut,paperSide(p.template,true))
   if(slice(t))warn(stitch?'已分片并建立缝段':'已沿剪线分片，可撤销')
   else warn('剪裁未提交，请检查图层与接缝')
  }catch(e){warn((e as Error).message)}
 }
 function trace(e:Screen,start=false){
  const r=rig.current,canvas=ref.current,svg=cutLine.current
  if(!r||!brush.current||!canvas||!svg||(!cutting&&!(automatic&&e.id===-1&&slice)))return
  if(start){
   endCut()
   cut.current={id:e.id,owner:-1,back:false,path:[],screen:[],running:motion.current.play,invalid:false}
   motion.current.play=false;ctrl.current.moving=false;warn('')
   Object.assign(svg.style,{left:canvas.offsetLeft+'px',top:canvas.offsetTop+'px',width:canvas.offsetWidth+'px',height:canvas.offsetHeight+'px'})
  }
  const line=cut.current
  if(!line||line.id!==e.id)return
  if(line.screen.length>=480){line.invalid=true;return}
  line.screen.push(e.x*1000+','+e.y*1000)
  svg.firstElementChild?.setAttribute('points',line.screen.join(' '))
  const hit=ray(e).intersectObject(r.mesh,false)[0]
  if(!hit?.face||!hit.uv)return
  const {owners,front}=r.sim.net,owner=owners[hit.face.a],back=hit.face.a>=front
  if(line.owner===-1){line.owner=owner;line.back=back}
  if(owner!==line.owner||line.back!==back){line.invalid=true;return}
  line.path.push([back?1-hit.uv.x:hit.uv.x,hit.uv.y])
 }
 function gesture(hands:Hand[],time:number){
  if(!airCloth&&(!drawing||!apply)){orbit.current(hands,ctrl.current,time);return}
  const hand=hands.length===1?hands[0]:undefined
  const el=ref.current
  if(pointer.current&&el){
   pointer.current.style.display=hand?'block':'none'
   if(hand){
    pointer.current.style.left=el.offsetLeft+el.offsetWidth*hand.x+'px'
    pointer.current.style.top=el.offsetTop+el.offsetHeight*hand.y+'px'
    pointer.current.style.background=hit.current?'#d97c38':'#167766'
   }
  }
  if(airCloth&&(drag.current.length||grasp.current&&grasp.current.id!==-1||cut.current&&cut.current.id!==-1))return
  const scissors=cutting||!!(automatic&&slice&&(cut.current?.id===-1||!grasp.current&&hand?.scissors))
  const event=recognize.current(hand,time,scissors?'剪裁':'移动')
  if(automatic){
   const rotate=!scissors&&!grasp.current&&(event.type!=='预演'||event.path.length>1)
   orbit.current(rotate?hands:[],ctrl.current,time)
   if(pointer.current)pointer.current.style.background=scissors?'#c74422':grasp.current?'#d97c38':'#167766'
  }
  if(event.type==='锁定'||event.type==='取消'){if(cut.current?.id===-1)endCut();if(airCloth)drop()}
  if(event.type==='取消'){if(hit.current?.id===-1)cancel();return}
  if(event.type==='预演'||event.type==='提交'){
   const q={...event.path.at(-1)!,id:-1}
   if(airCloth){
    if(scissors){
     if(event.type==='提交')endCut(true)
     else trace(q,event.path.length===1)
    }else if(event.type==='提交')drop()
    else contact(q,event.path.length===1)
    return
   }
   if(event.path.length===1)begin(q)
   else pull(q,event.type==='提交')
  }
 }
 function pull(e:Screen,end=false){
  const a=hit.current,b=brush.current
  if(!a||!b||a.id!==e.id)return
  const v=ray(e).ray.intersectPlane(a.plane,new T.Vector3())
  if(!v)return
  const d=b.pivot.worldToLocal(v).sub(a.origin).divideScalar(b.span).clampLength(0,.48*radius)
  const s:Stroke={center:a.center,delta:d.toArray() as Stroke['delta'],radius}
  if(fold){
   if(d.length()<.003){if(end)cancel();return}
   const normal=a.plane.normal.clone().applyQuaternion(b.pivot.quaternion.clone().invert())
   s.fold={angle,normal:normal.toArray() as Stroke['delta']}
  }
  if(end){hit.current=null;if(d.length()<.001||!apply?.(s))b.draw()}
  else b.draw(s)
 }
 const drag=useRef<number[]>([])
 useEffect(()=>{
  const canvas=ref.current!,scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.01,50)
  let active=true,frame=0,renderer:T.WebGLRenderer|undefined,env:T.WebGLRenderTarget|undefined
  function fail(){if(active){active=false;exit('三维视图暂不可用，已返回二维编辑。作品可继续保存和导出。')}}
  const timeout=setTimeout(fail,18000)
  canvas.addEventListener('webglcontextlost',fail)
  async function start(){
   await prepareStudio();await loadClothMaps(p,urls);await loadRelief(part?[part]:p.parts,urls)
   const images=binary||part?[]:await Promise.all(Array.from(root.current!.querySelectorAll('svg')).map(el=>texture(el,true,true)))
   if(!active)return
   const context=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true})
   if(!context)throw Error('WebGL 2 unavailable')
   context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL,false)
   context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
   const gl=renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
   gl.setSize(800,800,false);gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.08
   gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap
   gl.debug.onShaderError=fail
   scene.background=new T.Color('#edeae5')
   env=studioLight(gl,part?.kind==='brooch');scene.environment=env.texture;envName(env.texture.name||'柔光箱')
   const key=new T.DirectionalLight('#fff5e6',2.1);key.castShadow=true
   key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.002;key.shadow.radius=4
   Object.assign(key.shadow.camera,{left:-.8,right:.8,bottom:-.8,top:.8,near:.1,far:10});key.shadow.camera.updateProjectionMatrix()
   scene.add(key)
   const light=new T.DirectionalLight('#dbebff',1.3);light.position.set(-1,2,-2);scene.add(light)
   const preview=draping?hanging(p,images,wrapped):null
   rig.current=preview
   const supported=p.drapes?.some(l=>l.visible)&&p.template.sections?.length===1
   if(preview&&motion.current.play){
    for(let i=0;i<4;i++)preview.sim.advance(.05,motion.current.kind,0,motion.current.body,motion.current.contact,motion.current.retention,supported?motion.current.support:0)
    preview.sync()
   }
   const g=preview?preview.group:binary?await openGLB(binary):part?assemble(part):dress(p,images)
   if(!active)return
   const strokes=binary?p.model?.strokes:part?part.strokes:p.template.strokes
   const shape=!preview&&(apply||strokes?.length)?deform(g,strokes??[]):null
   const box=new T.Box3().setFromObject(g),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
   g.position.sub(shape?.center??center)
   const pivot=new T.Group();pivot.add(g);scene.add(pivot);object.current=pivot
   const span=shape?.span??Math.max(size.x,size.y,size.z)*(preview?1.08:1)
   if(preview){
    preview.guides.position.copy(g.position);pivot.add(preview.guides)
    brush.current={camera,pivot,span,draw:()=>{}}
   }
   if(shape)brush.current={camera,pivot,span,draw:shape.draw}
   const floor=new T.Mesh(new T.PlaneGeometry(6,6),new T.ShadowMaterial({opacity:preview?.027:.055}))
   floor.position.z=-span*.53;floor.receiveShadow=true;scene.add(floor)
   const grid=new T.GridHelper(span*3,60,0x817569,0xc8bfb5)
   grid.rotation.x=Math.PI/2;grid.position.z=-span*.58
   scene.add(grid)
   const q=new T.Quaternion()
   let then=0,first=true
   function tick(now:number){
    if(!active)return
    try{
     const c=ctrl.current,dt=Math.min(.08,(now-then)/1000);then=now
     const supported=p.drapes?.some(l=>l.visible)&&p.template.sections?.length===1
   if(preview&&motion.current.play){
      const {wind,kind,body}=motion.current
      preview.sim.advance(dt,kind,wind,body,motion.current.contact,motion.current.retention,supported?motion.current.support:0);preview.sync(dt,wind,motion.current.mobility)
     }
     if(c.moving)c.yaw+=dt*.55
     q.setFromEuler(new T.Euler(c.pitch,c.yaw,0,'YXZ'))
     if(!hit.current&&!grasp.current)pivot.quaternion.slerp(q,1-Math.exp(-13*dt))
     camera.position.set(c.panX*span,c.panY*span,span*2.27/c.zoom)
     grid.visible=c.grid
     key.position.set(Math.sin(c.light)*3,2,Math.cos(c.light)*3)
     scene.environmentRotation.y=c.light
     gl.toneMappingExposure=c.exposure*(preview?.83:1)
     gl.render(scene,camera)
     if(first){first=false;clearTimeout(timeout);set(true)}
     frame=requestAnimationFrame(tick)
    }catch(e){console.error(e);fail()}
   }
   tick(performance.now())
  }
  start().catch(e=>{console.error(e);fail()})
  return ()=>{
   active=false;endCut();clearTimeout(timeout);cancelAnimationFrame(frame);canvas.removeEventListener('webglcontextlost',fail)
   scene.traverse(o=>{
    if(o instanceof T.Mesh){
     o.geometry.dispose()
     for(const m of [o.material].flat()){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.specularColorMap?.dispose();m.dispose()}
    }
    if(o instanceof T.DirectionalLight)o.shadow.dispose()
    if(o instanceof T.GridHelper)o.dispose()
    if(o instanceof T.Points||o instanceof T.LineSegments){o.geometry.dispose();for(const m of [o.material].flat())m.dispose()}
   })
   env?.dispose();renderer?.resetState();renderer?.dispose();object.current=null;rig.current=null;grasp.current=null;brush.current=null;hit.current=null;recognize.current=track(false)
  }
 },[p,part,urls,exit,binary,apply,draping,wrapped])
 async function saveModel(store:boolean){try{
  if(draping){motion.current.play=false;play(false)}
  const data=await snapshotGLB(object.current!.children[0])
  if(store&&bake){await bake(new File([data as ArrayBuffer],'垂坠快照.glb',{type:'model/gltf-binary'}));return}
  download(new Blob([data as ArrayBuffer]),'设计沟通草稿.glb')
 }catch(e){console.error(e);warn('无法导出模型，请保存工程。')}}
 const control=ctrl.current
 return <div className="orbit">
 <div hidden ref={root}>{!part&&['front','back'].map(side=><Canvas key={side} side={side} p={{...p,parts:p.parts.filter(t=>t.kind!=='brooch')}} selected="" urls={urls} clean zoom={100} select={()=>{}} move={()=>{}}/>)}</div>
 {(cutting||automatic&&slice&&hands)&&<svg ref={cutLine} style={{position:'absolute',zIndex:2,pointerEvents:'none'}} viewBox="0 0 1000 1000"><polyline fill="none" stroke="#db542c" strokeWidth={4} strokeDasharray="9 5"/></svg>}
 {hands&&(airCloth||drawing&&apply)&&<span ref={pointer} className="airPointer"/>}
 <canvas ref={ref} style={{touchAction:'none'}} onPointerDown={e=>{if(hit.current)return
 if(cut.current?.id===-1||grasp.current?.id===-1){endCut();drop();recognize.current=track(false)}
 e.currentTarget.setPointerCapture(e.pointerId)
 if(cutting&&e.button===0&&!e.shiftKey){trace(point(e),true);return}
 if(draping&&e.button===0&&!e.shiftKey&&contact(point(e),true))return
 if(drawing&&apply&&brush.current&&e.button===0){
  begin(point(e))
  return
 }
 drag.current=[e.clientX,e.clientY,control.yaw,control.pitch,control.panX,control.panY,Number(e.shiftKey||e.button===2)];control.moving=false}} onPointerUp={e=>{if(cut.current?.id===e.pointerId){trace(point(e));endCut(true);return}drop();pull(point(e),true)}} onLostPointerCapture={()=>{endCut();drop();drag.current=[];if(hit.current){hit.current=null;brush.current?.draw()}}}
 onContextMenu={e=>e.preventDefault()}
 onPointerMove={e=>{if(cut.current){trace(point(e));return}if(grasp.current){contact(point(e),false);return}if(hit.current)return pull(point(e));const [x,y,a,b,px,py,pan]=drag.current;if(x!==undefined){
 if(pan){
  const k=1.26/(e.currentTarget.clientWidth*control.zoom)
  control.panX=T.MathUtils.clamp(px-(e.clientX-x)*k,-1,1)
  control.panY=T.MathUtils.clamp(py+(e.clientY-y)*k,-1,1)
  return
 }
 control.yaw=a+(e.clientX-x)*.012;control.pitch=b+(e.clientY-y)*.012}}}
 onWheel={e=>{control.zoom=T.MathUtils.clamp(control.zoom-e.deltaY*.001,.5,3)}}/>
 <div><small>STUDIO　 /　 {binary?'GLB':part?'JEWEL':'TEXTILE'}</small><h2>{part?.label??p.name}</h2>
 {draping&&<div className="drapePanel">
 <b>缝合与垂坠 · XPBD</b>
 <label>操作模式<select aria-label="布面操作" value={tool} onChange={e=>{endCut();drop();recognize.current=track(false);setTool(e.target.value as typeof tool);warn('')}}>
 <option value="环视">鼠标抓布 · 自动手势</option><option value="抓布">鼠标与手势抓布</option>{slice&&<option value="剪裁">布面剪裁</option>}</select></label>
 {cutting?<><p>从同一片布内划线，沿两端切向延伸到边缘。{p.template.backPanels?'仅剪开命中面，避开正背连接边。':'前后同版将同步剪开。'}按住 Shift 拖动平移。</p>
 <label><input type="checkbox" checked={stitch} onChange={e=>setStitch(e.target.checked)}/> 沿剪口重新缝合</label></>:<p>拖布面抓起，松开回落。拖空白处旋转。绿色点是固定支撑。</p>}
 {error&&<p role="status">{error}</p>}
 <button onClick={()=>{motion.current.play=!running;play(!running)}}>{running?'暂停解算':'继续解算'}</button>
 <button onClick={()=>{drop();rig.current?.sim.reset();rig.current?.sync()}}>恢复初态</button>
 {p.template.photoFit&&<label>保持照片轮廓 · 辅助约束<input type="range" min="0" max="1" step=".01" defaultValue={motion.current.retention} onChange={e=>motion.current.retention=+e.target.value}/></label>}
 <label>弯曲刚度 <select aria-label="弯曲刚度" defaultValue={motion.current.kind} onChange={e=>motion.current.kind=e.target.value as Weave}>{['轻薄','中厚','硬挺'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>风力<input aria-label="风力" type="range" min="0" max="2" step=".02" defaultValue={motion.current.wind} onChange={e=>motion.current.wind=+e.target.value}/></label>
 {p.drapes?.some(l=>l.visible)&&<div className="movingDetails">
  <b>{p.drapes.filter(l=>l.visible).length} 层立体叠搭</b>
  {p.drapes.some(l=>l.visible&&l.kind==='流苏')&&<label>流苏摆幅<input aria-label="流苏摆幅" type="range" min="0" max="1.8" step=".05" defaultValue={motion.current.mobility} onChange={e=>motion.current.mobility=+e.target.value}/></label>}
  {p.template.sections?.length===1&&!(wrapped&&closings)&&<label>衣身支撑<input aria-label="衣身支撑" type="range" min="0" max="1" step=".05" defaultValue={motion.current.support} onChange={e=>motion.current.support=+e.target.value}/></label>}
  <small>饰边随布面移动，流苏按束摆动。导出 GLB 会保留此刻各层的形状。</small>
 </div>}
 <label><input type="checkbox" defaultChecked={motion.current.body} onChange={e=>motion.current.body=e.target.checked}/> 躯干碰撞约束</label>
 <label><input type="checkbox" defaultChecked={motion.current.contact} onChange={e=>motion.current.contact=e.target.checked}/> 布面自碰撞 · 顶点</label>
 {closings>0&&<label><input type="checkbox" checked={wrapped} onChange={e=>{drop();wrap(e.target.checked)}}/> 缝合前后片 · {closings} 条边</label>}
 <p>{p.template.assembly?'纸样空间装配':wrapped&&closings?('前后片围合 · '+(p.textile?.estimatedBack?'背面布纹推测':p.textile?.rearId?'背照配准':p.template.photoFit?'背面推测':'独立背面贴图')):'单层裁片'}。简化碰撞，未计首饰重量。较快拉动可能穿透。</p>
 </div>}
 {apply&&<><button className={drawing?'sel':''} onClick={()=>{control.moving=false;cancel();enable(false);crease(false);toggle(!drawing)}}>{drawing?'恢复旋转':'三维拉形'}</button>{drawing&&<><button onClick={()=>{cancel();crease(!fold)}}>{fold?'局部拉形':'沿线翻折'}</button>
 {fold&&<label>折角 {angle}°<input type="range" min="-175" max="175" value={angle} onChange={e=>tilt(+e.target.value)}/></label>}
 </>}{drawing&&<label>作用范围<input type="range" min=".04" max=".5" step=".01" value={radius} onChange={e=>change(+e.target.value)}/></label>}</>}
 <p>{draping?null:drawing&&apply?(fold?'从表面划出折轴，反向划线切换折叠侧。几何预演，不含碰撞。':'按住表面拉动 · 松开提交'):ready?'拖动旋转 · 滚轮缩放 · 右键拖动平移':'正在构建实体与摄影棚光照…'}</p>
 {['正面','侧面','背面','俯视'].map((s,i)=><button key={s} onClick={()=>Object.assign(control,{yaw:i===3?0:i*Math.PI/2,pitch:i===3?Math.PI/2:0,moving:false})}>{s}</button>)}
 <button onClick={()=>control.grid=!control.grid}>参考网格 · 每格为最大边的 5%</button>
 <label>{environment} · 曝光<input type="range" min=".3" max="2.2" step=".05" defaultValue="1" onChange={e=>control.exposure=+e.target.value}/></label>
 <label>光源角度<input type="range" min="-180" max="180" defaultValue="0" onChange={e=>control.light=+e.target.value*Math.PI/180}/></label>
 <button onClick={()=>control.moving=!control.moving}>转台 / 暂停</button><button onClick={()=>Object.assign(control,{yaw:0,pitch:0,zoom:1,panX:0,panY:0,moving:false})}>复位</button>
 <button disabled={!ready} onClick={()=>{control.moving=false;endCut();drop();cancel();recognize.current=track(false);orbit.current=orbitGesture();enable(!hands)}}>{hands?'关闭手势':automatic?'自动手势 · 开相机':airCloth?'隔空'+tool+' · 开相机':drawing&&apply?'隔空塑形 · 开相机':'手势环视 · 开相机'}</button>
 {hands&&<><HandCamera onFrame={gesture}/><small>{automatic?'捏布抓起，捏空白处环视，双手缩放。'+(slice?'剪刀手划线，合拢剪开，移出取消。':''):airCloth?cutting?'剪刀手张开划线，合拢提交。移出取消。':'捏合抓布，松开回落。':drawing&&apply?'捏合抓取 · 松开提交 · 移出取消':'单手捏合旋转 · 双手张合缩放 · 张掌横挥切换视角'}</small></>}
 {ready&&<Movie canvas={ref} name="展示"/>}
 <button disabled={!ready} onClick={()=>ref.current?.toBlob(b=>{if(b)download(b,'材质预览.png')})}>保存 PNG</button>
 <BlenderDesk bake={bake} key={p.revision+'-'+part?.id} disabled={!ready} p={p} part={part} urls={urls} binary={!!binary} label="Blender · 当前视角" source={()=>{
  if(draping){motion.current.play=false;play(false)}
  const pivot=object.current!
  return {object:pivot.children[0],rotation:pivot.quaternion.clone()}
 }}/>
 <button disabled={!ready} onClick={()=>void saveModel(false)}>导出 GLB</button>
 {draping&&bake&&<button disabled={!ready} onClick={()=>void saveModel(true)}>将当前垂坠存为实体</button>}
 {!hands&&<p>{(!draping&&error)||'设计沟通草稿 · 相对尺寸，材质和曲面均为近似。模型可能包含面料和印花图像，仅限授权范围使用。'}</p>}</div></div>
}
