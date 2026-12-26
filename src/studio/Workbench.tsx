import {swingPreview,swingSvg} from './railMotion'
import {ringZoom} from '../contracts/ringSeats'
import {loadClothMaps} from './SwatchMaps'
import {deform} from './Solid'
import {BoardTools,type Control,type Sculpt} from './BoardTools'
import {shifted} from './reshape'
export type {Sculpt} from './BoardTools'
import {loadRelief} from './PhotoRelief'
import * as T from 'three'
import {useEffect,useRef,useState,type RefObject} from 'react'
import {clothAnchor,offsetFor} from './clothAnchor'
import type {Project} from '../contracts'
import type {Part} from '../modules/garments'
import {assemble,prepareStudio,studioLight} from './MaterialFactory'
import {dress,padSurface} from './ClothMesh'
import {texture} from './Orbit'

function release(root:T.Object3D){
 root.traverse(o=>{
  if(o instanceof T.Mesh){
   o.geometry.dispose()
   for(const m of [o.material].flat()){
    m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.specularColorMap?.dispose();m.dispose()
   }
  }
 })
}
type Props={swing?:boolean,pickRail?:RefObject<((x:number,y:number)=>number|undefined)|null>,air?:RefObject<Control|null>,onPaint?:(part:Part,canvas:HTMLCanvasElement)=>void,tools?:boolean,sculpt?:Sculpt,urls:Record<string,string>,svg:RefObject<SVGSVGElement|null>,part?:Part,project?:Project,side?:string,zoom?:number,stock?:readonly (readonly [string,string])[]}
export function Workbench({swing,pickRail,air,onPaint,tools,sculpt,urls,svg,part,project,side,zoom=100,stock}:Props){
 const control=useRef<Control|null>(null)
 const [fallback2D,setFallback]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),refresh=useRef<()=>void>(()=>{})
 const input=useRef({part,project,side,urls,onPaint,air,swing})
 useEffect(()=>{
  if(fallback2D&&swing&&svg.current&&part?.rails)return swingSvg(svg.current,part)
 },[fallback2D,swing,svg,part])
 useEffect(()=>{
  const target=canvas.current!,overlay=svg.current!
  let live=true,animation=0,frame=0,version=0,env:T.WebGLRenderTarget|undefined,gl:T.WebGLRenderer|undefined
  const scene=new T.Scene(),root=new T.Group()
  const span=stock?.length?1.2:1
  const camera=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,20)
  camera.position.z=10
  const key=new T.DirectionalLight(0xfff4e4,1.72)
  key.position.set(-1,2,3)
  const floor=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShadowMaterial({opacity:.105}))
  floor.position.z=-.055;floor.receiveShadow=true;floor.visible=!!stock
  if(stock){key.shadow.radius=6;key.shadow.blurSamples=12}
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.001;key.shadow.bias=-.00025
  Object.assign(key.shadow.camera,{left:-.8,right:.8,top:.8,bottom:-.8,near:.1,far:8})
  key.shadow.camera.updateProjectionMatrix()
  scene.add(root,key,floor)
  let orbit=!!input.current.air,spin=0,tilt=0,magnification=1,failed=false,timeout=0
  const base=new WeakMap<T.BufferGeometry,Float32Array>()
  function render(){
   if(!gl||!live)return
   floor.visible=!!stock&&!orbit
   root.rotation.set(tilt,spin+(orbit&&input.current.side==='back'?Math.PI:0),0,'XYZ')
   root.scale.setScalar(orbit?.86*magnification:1)
   gl.render(scene,camera)
  }
  control.current={
   light(degrees){
    const angle=degrees*Math.PI/180
    key.position.set(-1,2,3).applyAxisAngle(new T.Vector3(0,0,1),angle)
    scene.environmentRotation.z=angle
    if(!failed&&gl&&!gl.getContext().isContextLost())render()
   },
   view(turn,a,b,scale=1){
    if(failed){
     overlay.style.transform=turn?'translate('+Math.sin(a)*12+'%,'+Math.sin(b)*12+'%) scale('+scale*Math.cos(a)+','+scale+')':''
     return false
    }
    overlay.style.transform=''
    const rebuild=orbit!==turn&&!!input.current.project
    orbit=turn;spin=a;tilt=b;magnification=scale
    overlay.style.opacity=turn?'0':''
    if(rebuild)paint()
    else render()
   },
   preview(p){
    root.traverse(o=>{
     if(!(o instanceof T.Mesh)||!o.userData.deform)return
     const geo=o.geometry as T.BufferGeometry,pos=geo.attributes.position
     if(!base.has(geo))base.set(geo,new Float32Array(pos.array))
     const source=base.get(geo)!
     for(let i=0;i<pos.count;i++){
      const x=source[i*3]+.5,y=.5-source[i*3+1]
      const [u,v]=p?shifted(x,y,p):[x,y]
      pos.setXY(i,u-.5,.5-v)
     }
     pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
    })
    render()
   }
  }
  function fallback(){
   ++version;clearTimeout(timeout);cancelAnimationFrame(animation);delete target.dataset.swing;delete target.dataset.flex
   failed=true;orbit=false;overlay.style.opacity='';overlay.style.transform=''
   if(live)setFallback(true)
   target.style.visibility='hidden';target.dataset.ready='error'
   overlay.classList.remove('litEdit')
  }
  function paint(){
   if(!gl||gl.getContext().isContextLost())return
   target.dataset.ready='0'
   clearTimeout(timeout);timeout=window.setTimeout(fallback,12000)
   const id=++version
   cancelAnimationFrame(animation);delete target.dataset.swing;delete target.dataset.flex
   cancelAnimationFrame(frame)
   frame=requestAnimationFrame(async()=>{
    const {part,project,side,urls}=input.current
    if(!gl||!live||gl.getContext().isContextLost())return
    const next=new T.Group()
    try{
     await loadClothMaps(project,urls)
     await loadRelief(part?[part]:project?.parts??[],urls)
     if(!live||id!==version)return
     if(part){
      camera.zoom=ringZoom(part);camera.updateProjectionMatrix()
      const piece=assemble(part)
      if(part.strokes?.length)deform(piece,part.strokes)
      if((part.band||part.catalogModel?.key.startsWith('ring'))&&!part.pieces?.length)piece.rotation.x=.52
      if(stock)floor.position.z=part.catalogModel||part.band||part.rails||part.earPath?Math.min(-.055,new T.Box3().setFromObject(piece).min.z-.012):-.055
      next.add(piece)
     }
     else if(project){
      const clone=overlay.cloneNode(true) as SVGSVGElement
      clone.classList.remove('litEdit')
      clone.querySelectorAll('[data-pin]').forEach(t=>t.remove())
      const pixels=await texture(clone,true,true)
      if(!live||id!==version)return
      if(orbit){
       const other=overlay.parentElement?.querySelector<SVGSVGElement>('.reverseSurface svg')
       const otherCopy=other?.cloneNode(true) as SVGSVGElement|undefined
       otherCopy?.querySelectorAll('[data-pin]').forEach(t=>t.remove())
       const opposite=otherCopy?await texture(otherCopy,true,true):pixels
       if(!live||id!==version)return
       const full=dress(project,side==='back'?[opposite,pixels]:[pixels,opposite])
       if(project.template.strokes?.length)deform(full,project.template.strokes)
       next.add(full)
      }else{
      const garment=dress({...project,parts:project.parts.filter(t=>t.kind!=='brooch')},[pixels,pixels],false,true)
      const pieces=garment.children.filter(o=>o instanceof T.Mesh&&o.material.map)
      const body=pieces[side==='back'?1:0] as T.Mesh
      const geo=body.geometry,pos=geo.attributes.position,uv=geo.attributes.uv
      for(let i=0;i<pos.count;i++)pos.setXYZ(i,uv.getX(i)-.5,.5-uv.getY(i),Math.abs(pos.getZ(i))*(project.template.sections?.12:1))
      pos.needsUpdate=true
      if(side==='back'){
       const idx=geo.index!
       for(let k=0;k<idx.count;k+=3){const b=idx.getX(k);idx.setX(k,idx.getX(k+1));idx.setX(k+1,b)}
      }
      geo.computeVertexNormals();padSurface(geo,1,true)
      body.userData.deform=true;next.add(body)
      const raised=garment.getObjectByName('drape-'+side)
      if(raised)next.add(raised)
      release(garment)
      for(const a of project.parts){
       if(!a.visible||a.kind!=='brooch'||!a.regionId.startsWith(side!))continue
       const jewel=assemble(a)
       if(a.strokes?.length)deform(jewel,a.strokes)
       const el=Array.from(overlay.querySelectorAll('[data-pin]')).find(n=>n.getAttribute('data-pin')===a.id)
       const matrix=(el?.firstElementChild as SVGGElement)?.transform.baseVal.getItem(0).matrix
       const [u,v]=matrix?[matrix.e/600,matrix.f/600]:a.anchorXY
       const angle=-a.rotationDeg*Math.PI/180
       const clearance=offsetFor(jewel)*a.sizeXY[0]
       jewel.scale.setScalar(a.sizeXY[0])
       if(!clothAnchor(geo,[u,v])?.(jewel,angle,clearance)){
        jewel.position.set(u-.5,.5-v,.21);jewel.rotation.z=angle
       }
       next.add(jewel)
      }
      }
     }else{fallback();return}
     release(root);root.clear();root.add(next)
     failed=false;render()
     if(gl.getContext().isContextLost()){fallback();return}
     clearTimeout(timeout);setFallback(false)
     overlay.style.opacity=orbit?'0':'';overlay.classList.add('litEdit');target.style.visibility='visible';target.dataset.ready='1'
     if(part)input.current.onPaint?.(part,target)
     if(part&&input.current.swing){
      const object=next.children[0],apply=swingPreview(object,part)
      if(apply){
       const start=performance.now()
       let last=start
       const animate=(now:number)=>{
        if(!live||id!==version||failed)return
        const t=(now-start)*.001,dt=(now-last)*.001
        const tilt=.28*Math.sin(3*t)
        last=now
        const count=apply(dt,tilt);object.rotation.z=tilt
        if(count)target.dataset.flex=String(count)
        target.dataset.swing=String(Math.round(t*1000))
        render()
        animation=requestAnimationFrame(animate)
       }
       animation=requestAnimationFrame(animate)
      }
     }
    }catch(e){if(id===version&&live){console.warn(e);release(next);fallback()}}
   })
  }
  async function init(){
   await prepareStudio()
   if(!live)return
   gl=new T.WebGLRenderer({canvas:target,alpha:true,antialias:true,preserveDrawingBuffer:true})
   gl.shadowMap.enabled=true;gl.shadowMap.type=stock?T.VSMShadowMap:T.PCFSoftShadowMap
   const size=input.current.air?720:1024
   gl.setSize(size,size,false);gl.toneMapping=T.ACESFilmicToneMapping
   env=studioLight(gl,!project);scene.environment=env.texture
   if(stock){
    const tiles=overlay.closest('main')?.querySelectorAll<HTMLCanvasElement>('.stock canvas')
    gl.setSize(128,128,false)
    stock.forEach(([material,color],i)=>{
     const tile=tiles?.[i]
     if(!tile)return
     const points=Array.from({length:24},(_,j):[number,number]=>[39*Math.cos(j*Math.PI/12),39*Math.sin(j*Math.PI/12)])
     const sample=assemble({label:'自制首饰',color,pieces:[{id:'sample',material,color,points,gloss:90,shadow:45}]} as Part)
     if(!['珍珠','翡翠','宝石'].includes(material)){
      const bead=sample.children[0] as T.Mesh
      bead.geometry.dispose();bead.geometry=new T.SphereGeometry(.4,48,32)
     }
     sample.rotation.set(.61,.52,.2);root.add(sample);gl!.render(scene,camera)
     tile.getContext('2d')!.drawImage(target,0,0,tile.width,tile.height)
     root.remove(sample);release(sample)
    })
    gl.setSize(1024,1024,false)
   }
   refresh.current=paint;paint()
  }
  if(pickRail)pickRail.current=(x,y)=>{
   if(failed||target.dataset.ready!=='1')return
   const box=target.getBoundingClientRect(),ray=new T.Raycaster()
   const size=Math.min(box.width,box.height)
   if(!size)return
   for(const [dx,dy] of [[0,0],[3,0],[-3,0],[0,-3],[0,3]]){
    const u=(x+dx-box.left-box.width/2)*2/size,v=(box.top+box.height/2-y-dy)*2/size
    ray.setFromCamera(new T.Vector2(u,v),camera)
    const hit=ray.intersectObject(root,true).find(h=>Number.isInteger(h.object.userData.rail))
    if(hit)return hit.object.userData.rail
   }
  }
  target.addEventListener('webglcontextlost',fallback)
  timeout=window.setTimeout(fallback,12000)
  void init().catch(fallback)
  return ()=>{if(pickRail)pickRail.current=null;control.current=null;live=false;refresh.current=()=>{};cancelAnimationFrame(frame);fallback();target.removeEventListener('webglcontextlost',fallback);release(root);release(floor);key.shadow.dispose();env?.dispose();gl?.dispose();gl?.forceContextLoss()}
 },[svg,stock,pickRail])
 useEffect(()=>{
  if(!air)return
  air.current=control.current
  return ()=>{air.current=null}
 },[air])
 useEffect(()=>{
  if(input.current.part?.id!==part?.id||input.current.side!==side||input.current.air!==air||!tools){
   control.current?.view(!!air,0,0);control.current?.light(0)
  }
  input.current={part,project,side,urls,onPaint,air,swing};refresh.current()
 })
 return <>{tools&&(fallback2D?<div className="boardTools"><small role="status">二维编辑 · 三维预览不可用</small></div>:air?null:<BoardTools key={part?.id??side} svg={svg} control={control} sculpt={sculpt} jewel={!!part} rear={!!project?.textile?.rearId&&!project.textile.estimatedBack} inferred={project?.textile?.estimatedBack} depth={!!(part?.photoDepth||project?.template.photoDepth)} estimated={!!(part?.photo||project?.template.sections&&!project.template.assembly&&!project.template.panelRoles)}/>)}<canvas ref={canvas} className="litView" style={{visibility:'hidden',width:zoom+'%',height:zoom+'%'}}/></>
}
