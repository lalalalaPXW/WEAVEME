import {seamFinish} from './seamFinish'
import {fitEarPair} from './earFit'
import {strain,pendulum} from '../modules/surface'
import {anatomy} from '../modules/surface'
import * as T from 'three'
import type {Project} from '../contracts'
import {cameraScale,garmentMesh,dynamics,type Projection} from '../modules/surface'
import {dress,padSurface,attachments,fitDrapes} from './ClothMesh'
import {studioLight} from './MaterialFactory'
import {frontEarring} from './JewelryLibrary'
import {closeFit,fingerFit,defaultPlacement} from './fingerFit'
type Joint={x:number,y:number,z:number,visibility:number}

// Estimate the visible hemisphere from the camera. Unseen directions retain studio lighting.
export function lighting(probe:T.LightProbe,key:T.DirectionalLight,pixels:ImageData,still=false){
 const {width:w,height:h,data}=pixels
 const dir=new T.Vector3(),basis=new Array<number>(9),rgb=new T.Vector3()
 const sums=Array.from({length:9},()=>new T.Vector3())
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x)
  dir.set((x+.5)*2/w-1,1-(y+.5)*2/h,.76).normalize()
  T.SphericalHarmonics3.getBasisAt(dir,basis)
  rgb.set((data[i]/255)**2.2,(data[i+1]/255)**2.2,(data[i+2]/255)**2.2)
  for(let j=0;j<9;j++)sums[j].addScaledVector(rgb,basis[j]*2*Math.PI/(w*h))
 }
 sums.forEach((v,i)=>probe.sh.coefficients[i].lerp(v,still?1:.24))
 key.position.lerp(dir.set(sums[3].length()*(Math.sign(sums[3].y))*3,.6+3*sums[1].y,1.3),still?1:.22)
}
export function cameraScene(p:Project,images:ImageData[],w:number,h:number,fast=false,still=false){
 const canvas=document.createElement('canvas')
 const context=canvas.getContext('webgl2',{alpha:true,antialias:!fast})
 if(!context)throw Error('WebGL2 不可用')
 const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:!fast})
 renderer.setPixelRatio(still?2:1)
 renderer.setSize(w,h,false);renderer.setClearColor(0,0)
 renderer.shadowMap.enabled=!fast;renderer.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(),camera=new T.OrthographicCamera(0,w,h,0,.1,w*10)
 camera.position.z=w*4
 const key=new T.DirectionalLight(0xfff6ee,1.3),probe=new T.LightProbe()
 const direction=new T.Vector3(.5,.8,1.4);probe.intensity=.82
 const env=studioLight(renderer)
 scene.environment=env.texture;scene.environmentIntensity=.34
 const blockers=new T.Group()
 blockers.renderOrder=-10
 scene.add(blockers,key.target)
 const invisible=new T.MeshBasicMaterial({colorWrite:false,depthWrite:true})
 const shapes=Array.from({length:5},()=>{
  const mesh=new T.Mesh(new T.CapsuleGeometry(1,1,6,18),invisible)
  mesh.renderOrder=-10
  blockers.add(mesh)
  return mesh
 })
 const up=new T.Vector3(0,1,0)
 const finger=new T.Mesh(new T.CapsuleGeometry(1,1,5,16),invisible)
 finger.renderOrder=-10;blockers.add(finger)
 const knuckles=Array.from({length:13},()=>{
  const bone=new T.Mesh(finger.geometry,invisible)
  bone.renderOrder=-10;blockers.add(bone)
  return bone
 })
 key.castShadow=true
 key.shadow.mapSize.set(1024,1024)
 key.shadow.normalBias=.35
 key.shadow.bias=-.0003
 key.shadow.radius=2
 const clothing=dress(p,images,true)
 const reflected=new T.DataTexture(new Uint8Array(32*24*4),32,24)
 reflected.colorSpace=T.SRGBColorSpace;reflected.magFilter=T.LinearFilter
 const pivot=new T.Group()
 pivot.add(clothing);scene.add(pivot,key,probe)
 const {points,faces}=garmentMesh(p,true,false,true),simulate=dynamics(points,faces)
 const compression=strain(points,faces)
 const targets=points.map(()=>({x:0,y:0,z:0}))
 const surfaces=clothing.children.filter((o):o is T.Mesh=>o instanceof T.Mesh)
 const closeSeams=seamFinish(points,surfaces.map(s=>s.geometry))
 surfaces.forEach(o=>o.frustumCulled=false)
 const items=p.parts.filter(t=>t.kind==='brooch'&&t.visible).map(part=>{
  const node=clothing.getObjectByName(part.id)!,rear=part.regionId.startsWith('back')
  node.traverse(child=>{
   if(!(child instanceof T.Mesh))return
   const m=child.material as T.MeshPhysicalMaterial
   const before=m.onBeforeCompile.bind(m)
   const key=m.customProgramCacheKey()
   m.customProgramCacheKey=()=>key+'-camera'
   m.onBeforeCompile=(shader,renderer)=>{
    before(shader,renderer)
    shader.uniforms.capture={value:reflected}
    const ibl=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;',`
     vec2 at = vec2(.5) + vec2(.51,-.51)*reflectVec.xy/max(.5,-reflectVec.z);
     float coverage = (1.0-smoothstep(.37,.5,max(abs(at.x-.5),abs(at.y-.5))))*smoothstep(.35,.85,-reflectVec.z);
     vec3 observed=texture2D(capture,at).rgb;
     return mix(envMapColor.rgb * envMapIntensity,observed*1.25,coverage*(1.0-roughness)*.74);
    `)
    shader.fragmentShader='uniform sampler2D capture;\n'+shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',ibl)
   }
  })
  if(part.catalogModel?.key==='earing')frontEarring(node.children[0])
  if((part.photo||part.catalogModel?.key==='earing')&&(part.label==='耳坠'||part.label==='耳钉')){
   // One centered specimen, duplicated around the two tracked ear anchors.
   const left=new T.Group()
   left.add(...node.children.slice())
   const right=left.clone()
   left.position.x=-.22;right.position.x=.22
   node.add(left,right)
  }
  const [x,y]=part.anchorXY
  let best=Infinity,index=0
  points.forEach((v,i)=>{
   if(v.arm||(v.wear?.rear??v.z<0)!==rear)return
   const d=(v.u-x)**2+(v.v-y)**2
   if(d<best){best=d;index=i}
  })
  const limb=['手链','手镯','戒指','脚链'].includes(part.label??"")
  if(limb||part.label==="发箍")node.traverse(o=>o.layers.set(1))
  const swing=pendulum()
  return {part,node,index,rear,limb,swing,mount:attachments.get(node)}
 })
 key.layers.enable(1);probe.layers.enable(1)
 const axisZ=new T.Vector3(0,0,1)
 type Fit=NonNullable<ReturnType<typeof fingerFit>>
 function fingerDepth(fitFinger:Fit|undefined,span:number){
  finger.visible=!!fitFinger
  knuckles.forEach(k=>k.visible=false)
  if(fitFinger){
   const {a,b,axis,length,radius}=fitFinger
   finger.position.copy(a).lerp(b,.5)
   finger.scale.set(radius,(length+radius*2)/3,radius)
   finger.quaternion.setFromUnitVectors(up,axis)
   // Depth-only phalanges let a bent fingertip or neighbouring finger
   // cover the ring without borrowing depth from the opposite hand.
   let index=0
   for(const root of [2,5,9,13,17])for(let j=root;j<root+(root===2?2:3);j++){
    const from=fitFinger.point(fitFinger.hand[j]),to=fitFinger.point(fitFinger.hand[j+1])
    if(from.distanceToSquared(a)<1e-6)continue
    const bone=knuckles[index++],delta=to.clone().sub(from),size=delta.length()
    if(!(size>span*.01&&size<span*.35))continue
    const r=radius*(root===17?.63:root===2?.94:.8)*(1-.08*(j-root))
    bone.position.copy(from).lerp(to,.5)
    bone.quaternion.setFromUnitVectors(up,delta.normalize())
    bone.scale.set(r,(size+2*r)/3,r);bone.visible=true
   }
  }
 }
 function placeRing(node:T.Object3D,part:Project['parts'][number],fitFinger:Fit){
  const spin=-part.rotationDeg*Math.PI/180
  const {center,axis,normal,radius}=fitFinger
  node.position.copy(center)
  node.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(normal,axis),normal,axis))
  node.rotateZ(spin);node.scale.setScalar(radius*fitFinger.ringScale*(part.catalogModel?3.7:3.3))
 }
 function drawRing(hands:Joint[][],placement:typeof defaultPlacement,ringId:string,pixels:ImageData){
  const anchor=closeFit(hands,w,h,placement)
  const current=items.find(item=>item.part.id===ringId&&item.part.label==='戒指')
  if(!anchor||!current)return
  if(context!.isContextLost())throw Error('三维上下文丢失')
  const {fit,span}=anchor
  pivot.position.set(0,0,0);pivot.rotation.set(0,0,0);pivot.scale.setScalar(1)
  clothing.position.set(0,0,0)
  for(const item of items)item.node.visible=item===current
  placeRing(current.node,current.part,fit)
  blockers.visible=true
  fingerDepth(fit,span)
  reflected.image.data.set(pixels.data);reflected.needsUpdate=true
  key.position.copy(direction);lighting(probe,key,pixels,still);direction.copy(key.position)
  key.target.position.copy(fit.center)
  key.position.multiplyScalar(w*2).add(key.target.position)
  // Draw just the selected original ring and the finger depth, with no
  // garment pass. Restore layer masks before returning to body tracking.
  const bones=[finger,...knuckles]
  for(const bone of bones)bone.layers.enable(1)
  camera.layers.set(1);renderer.shadowMap.enabled=false
  try{
   renderer.render(scene,camera)
   return canvas
  }finally{
   camera.layers.set(0);renderer.shadowMap.enabled=!fast
   for(const bone of bones)bone.layers.disable(1)
  }
 }
 function draw(project:Projection,joints:Joint[],now:number,pixels:ImageData,angle:number,zoom:number,pitch=0,isolated=false,handMarks?:{x:number,y:number,z:number}[][],placement=defaultPlacement,armLength=1){
  if(context!.isContextLost())throw Error('三维上下文丢失')
  const left=joints[11],right=joints[12],front=left.x>right.x
  const span=w*Math.hypot(left.x-right.x,(left.z-right.z)*.75)
  const roll=Math.atan2((right.y-left.y)*h,(left.x-right.x)*w)
  const yaw=Math.atan2((left.z-right.z)*.78,left.x-right.x)
  points.forEach((v,i)=>project(v,targets[i]))
  const body=anatomy(joints,w,h,p.template.id,armLength)
  const fit=points[0].wear,tee=points[0].tee
  const fitWidth=w*Math.hypot(left.x-right.x,(left.z-right.z)*(Math.min(joints[23].visibility,joints[24].visibility)<.32?.38:.78))
  const fittedScale=fit?fitWidth*(fit.lower?.98:.97)/fit.span:undefined
  if(!p.template.traced||fit)simulate(targets,now,tee?[]:body.collision,fittedScale)
  blockers.visible=!isolated&&Math.acos(Math.cos(angle)*Math.cos(pitch))<.4&&Math.abs(zoom-1)<.05
  const fitFinger=handMarks&&blockers.visible?fingerFit(handMarks,joints[placement.right?16:15],w,h,span,placement,joints[placement.right?15:16]):undefined
  fingerDepth(fitFinger,span)
  shapes.forEach((mesh,i)=>{
   const c=body.depth[i]
   // On a cropped shirt the estimated elbow can sit inside the torso.
   // Use segmented skin and current-frame hand joints instead of punching
   // an invisible cylinder through the sleeve.
   mesh.visible=!!c&&!tee&&(!(p.template.photoFit||fit||project.sleeveReach)||i===0)
   if(!c)return
   const {a,b,r}=c,axis=b.clone().sub(a)
   axis.y*=-1
   mesh.position.set((a.x+b.x)/2,h-(a.y+b.y)/2,(a.z+b.z)/2)
   mesh.scale.set(r,(axis.length()+2*r)/3,r)
   mesh.quaternion.setFromUnitVectors(up,axis.normalize())
  })
  const scale=p.template.traced?(fittedScale??span*2.14):cameraScale(points,targets)
  const folds=compression(targets,scale,still?1:.35)
  if(tee)for(let i=0;i<folds.length;i++)folds[i]*=.16
  for(const mesh of surfaces){
   const attr=mesh.geometry.attributes.compression
   attr.array.set(folds);attr.needsUpdate=true
   const geo=mesh.geometry,pos=geo.attributes.position
   targets.forEach((v,i)=>pos.setXYZ(i,v.x,h-v.y,v.z))
   pos.needsUpdate=true;geo.computeVertexNormals();padSurface(geo,scale)
  }
  closeSeams()
  fitDrapes.get(clothing)?.(targets,project.detailScale??scale,h,still?0:now)
  for(const {part,node,index,rear,limb,swing,mount} of items){
   const label=part.label,spin=-part.rotationDeg*Math.PI/180
   node.visible=rear!==(Math.cos(yaw+angle)>0)
   const v=targets[index]
   const normal=new T.Vector3().fromBufferAttribute(surfaces[rear?1:0].geometry.attributes.normal,index)
   node.position.set(v.x,h-v.y,v.z).addScaledVector(normal,span*.012)
   node.scale.setScalar(part.sizeXY[0]*span*2.14)
   node.rotation.set(0,yaw+(rear?Math.PI:0),spin+(front?roll:0),'ZXY')
   if(normal.lengthSq()>.5){
    node.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
    node.rotateZ(spin+(front?roll:0))
   }
   if(label==='耳坠' ||label==='耳钉'){
    const a=joints[7],b=joints[8],width=w*Math.hypot(a.x-b.x,a.z-b.z)
    node.visible=front&&Math.min(a.visibility,b.visibility)>.42
    node.position.set((a.x+b.x)*w/2,h*(1-(a.y+b.y)/2)-width*.07,-(a.z+b.z)*w/2+span*.05)
    node.rotation.set(0,Math.atan2(a.z-b.z,a.x-b.x),Math.atan2((b.y-a.y)*h,(a.x-b.x)*w),'ZXY')
    node.scale.setScalar(width/.44)
    const turn=label==='耳坠'?swing(node.position.x,width,now)-node.rotation.z:0
    fitEarPair(node,label==='耳坠',turn)
   }else if(label==='发箍'){
    const a=joints[7],b=joints[8],width=w*Math.hypot(a.x-b.x,a.z-b.z)
    node.visible=Math.min(a.visibility,b.visibility)>.45
    node.position.set((a.x+b.x)*w/2,h*(1-(a.y+b.y)/2)+width*.28,-(a.z+b.z)*w/2+span*.11)
    node.rotation.set(0,Math.atan2(a.z-b.z,a.x-b.x),Math.atan2((b.y-a.y)*h,(a.x-b.x)*w),'ZXY')
    node.scale.setScalar(width*1.26)
   }else if(limb){
    const ring=label==='戒指',ankle=label==='脚链'
    if(ring&&handMarks){
     node.visible=!!fitFinger
     if(fitFinger){
      placeRing(node,part,fitFinger)
     }
     continue
    }
    const a=joints[ankle?27:ring?19:15],b=joints[ankle?25:ring?15:13]
    node.visible=!!a&&!!b&&Math.min(a.visibility,b.visibility)>.5
    if(!node.visible)continue
    const axis=new T.Vector3((b.x-a.x)*w,(a.y-b.y)*h,(a.z-b.z)*w)
    node.position.set(a.x*w,(1-a.y)*h,-a.z*w).addScaledVector(axis,ring?.33:.06)
    node.position.z+=span*(ring?.012:.025)
    node.quaternion.setFromUnitVectors(axisZ,axis.normalize())
    node.rotateZ(spin)
    node.scale.setScalar(span*(ring?.065:ankle?.29:.23))
   }else if(label==='项链'||label==='吊坠'){
    node.position.set((left.x+right.x)*w/2,h*(1-(left.y+right.y)/2)-span*.12,body.center.z+span*.39)
    node.scale.setScalar(span*(label==='项链'?.65:.18))
   }else if(mount){
    node.scale.setScalar(part.sizeXY[0]*scale)
    if(!mount())node.visible=false
   }
  }
  const cx=(left.x+right.x)*w/2,cy=h*(1-(left.y+right.y)*.5)-span*.55
  // Keep the shoulders stationary when rotating from the camera view.
  const cz=-(left.z+right.z)*w*.5
  pivot.position.set(cx,cy,cz);clothing.position.set(-cx,-cy,-cz)
  pivot.rotation.set(pitch,angle,0,'XYZ');pivot.scale.setScalar(zoom)
  key.position.copy(direction)
  reflected.image.data.set(pixels.data);reflected.needsUpdate=true
  lighting(probe,key,pixels,still)
  direction.copy(key.position)
  // Estimate incident light near the wearer, excluding bright outer windows.
  // Preserve highlight headroom on light-coloured cloth.
  let luma=0
  for(let y=3;y<19;y++)for(let x=8;x<24;x++){
   const i=4*(32*y+x)
   luma+=(pixels.data[i]+2*pixels.data[i+1]+pixels.data[i+2])/1020
  }
  const exposure=Math.max(.68,Math.min(1.08,.54+luma/256*.78))
  const gain=still?1:.22
  key.intensity+=(1.12*exposure-key.intensity)*gain
  scene.environmentIntensity+=(.25*exposure-scene.environmentIntensity)*gain
  scene.environmentRotation.y=key.position.x*.4
  key.target.position.set(cx,cy,0)
  key.position.multiplyScalar(w*2).add(key.target.position)
  const radius=Math.max(30,body.span*1.55)
  Object.assign(key.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:w*10})
  key.shadow.camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  return canvas
 }
 function drawLimbs(surface:CanvasRenderingContext2D){
  if(!items.some(i=>(i.limb||i.part.label==="发箍")&&i.node.visible))return
  // Keep the depth buffer from the garment pass, but composite wrist pieces after skin segmentation.
  camera.layers.set(1);renderer.autoClear=false
  try{
   renderer.clear(true,false,false)
   renderer.render(scene,camera)
   surface.drawImage(canvas,0,0)
  }finally{camera.layers.set(0);renderer.autoClear=true}
 }
 return {draw,drawRing,drawLimbs,get fingerVisible(){return finger.visible},dispose(){
  scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.normalMap?.dispose();o.material.roughnessMap?.dispose();o.material.specularColorMap?.dispose();o.material.dispose()}})
  reflected.dispose();key.shadow.dispose();env.dispose();renderer.dispose();renderer.forceContextLoss()
 }}
}
