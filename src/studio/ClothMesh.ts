import {usesBodyCloth,bindDrapes,bindDetails,trackedDetails,follow,yarnField} from '../modules/surface'
import {seamFinish} from './seamFinish'
import {photoWeave} from './photoWeave'
import {atelierWeave,fabricMargin} from './atelierWeave'
import {restoreMaps} from './SwatchMaps'
import {presetFor} from './atelierFabrics'
import {weavePanels,baffleField} from './PanelWeave'
import {deform} from './Solid'
import {relief} from './Fibre'
import * as T from 'three'
import {paperSide,type Project} from '../contracts'
import {garmentMesh,drapeSolver,strain,panelLayout} from '../modules/surface'
import {assemble,material} from './MaterialFactory'
import {clothAnchor,offsetFor} from './clothAnchor'
export const attachments=new WeakMap<T.Object3D,()=>boolean>()
function fabric(image:ImageData,strength:number,p:Project,rear:boolean){
 const {width:w,height:h}=image
 const {normal,roughness}=relief(image,strength,true)
 const rgb=atelierWeave(image,normal,p.textile?.maps?undefined:p.costs?.atelier)
 const albedo=new T.DataTexture(p.textile?fabricMargin(rgb,w,h):rgb,w,h)
 albedo.colorSpace=T.SRGBColorSpace;albedo.needsUpdate=true
 albedo.generateMipmaps=true;albedo.minFilter=T.LinearMipMapLinearFilter;albedo.magFilter=T.LinearFilter
 const specular=restoreMaps(p,w,h,normal,roughness)
 weavePanels(paperSide(p.template,rear),rear,w,h,normal,roughness)
 const m=material('面料','#ffffff')
 if(specular){
  const map=m.specularColorMap=new T.DataTexture(specular,w,h)
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
 }
 m.userData.rear=rear
 m.roughness=.98
 m.roughnessMap=new T.DataTexture(roughness,w,h)
 m.roughnessMap.generateMipmaps=true;m.roughnessMap.minFilter=T.LinearMipmapLinearFilter
 m.roughnessMap.magFilter=T.LinearFilter;m.roughnessMap.needsUpdate=true
 m.map=albedo;m.normalMap=new T.DataTexture(normal,w,h)
 m.normalMap.generateMipmaps=true;m.normalMap.minFilter=T.LinearMipmapLinearFilter
 m.normalMap.magFilter=T.LinearFilter;m.normalMap.needsUpdate=true
 return m
}
function finish(m:ReturnType<typeof fabric>,p:Project,live:boolean){
  const preset=presetFor(p.costs?.atelier)
  const panels=paperSide(p.template,m.userData.rear).panelFabric
  // With uniform satin, weavePanels already writes the roughness channel.
  // Don't multiply by a second satin factor or stamp a coarse cotton grid.
  const satin=!preset&&!p.textile&&!!panels?.length&&panels.every(a=>a?.kind==='缎面')
  if(satin){
   m.roughness=1;m.sheen=.67;m.sheenRoughness=.44;m.anisotropy=.56
   m.normalScale.setScalar(.23)
  }else if(preset){
   m.roughness=preset.roughness;m.sheen=preset.sheen
   m.sheenRoughness=preset.roughness;m.anisotropy=preset.sheen*.85
   m.normalScale.setScalar(.26+preset.roughness)
  }else switch(p.costs?.fabric){
   case '缎面':m.roughness=.38;m.anisotropy=.83;m.sheen=1;m.sheenRoughness=.4;m.normalScale.setScalar(.24);break
   case '羊毛呢':m.sheen=1;m.sheenRoughness=.92;m.normalScale.setScalar(1.45);break
   case '绗缝尼龙':m.roughness=.57;m.clearcoat=.23;m.clearcoatRoughness=.44;m.normalScale.setScalar(.46);break
   case '牛仔斜纹':m.normalScale.setScalar(1.25);m.sheen=.33;break
   case '亚麻混纺':m.normalScale.setScalar(1.32);m.sheen=.5;break
  }
  if(live&&!p.template.traced&&(p.template.id==='cut0'||p.template.id==='cut3')){
   m.normalScale.multiplyScalar(.28)
   m.sheen*=.36
  }
  // Fade the weave before it aliases on distant or grazing surfaces.
  // Keep the UV repeat constant when the garment stretches or the camera moves.
  const weave=p.textile?.maps?0:satin?760:(preset?.weaveScale??15)*(live?15:11)
  const twill=!satin&&(preset?.id==='raw-indigo-denim'||p.costs?.fabric==='牛仔斜纹')
  const field=m.roughnessMap as T.DataTexture
  const mixed=photoWeave(p,m.userData.rear,field.image.width,field.image.height,field.image.data as Uint8Array,{roughness:m.roughness,sheen:m.sheen,weave,twill})
  if(mixed){m.roughness=1;m.sheen=1;field.needsUpdate=true}
  m.customProgramCacheKey=()=>['woven',live,weave,twill,mixed].join('-')
  m.onBeforeCompile=shader=>{
    shader.uniforms.threadCount={value:weave}
    shader.uniforms.twillBias={value:twill?1:0}
    if(live){
    shader.vertexShader='attribute float compression; varying float fold;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfold = compression;')
    }
    shader.fragmentShader=(live?'varying float fold;':'const float fold=0.;')+'uniform float threadCount; uniform float twillBias;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',`
      vec2 st = vNormalMapUv;
      float phase = 265.0 * st.y + 38.0 * st.x + 4.0 * sin(25.0 * st.x + 9.0 * st.y);
      float strength = fold * (1.0 - smoothstep(1.2, 3.0, fwidth(phase)));
      mapN.xy *= normalScale;
      float frequency = ${mixed?'texelRoughness.b * 288.0':'threadCount'};
      float diagonal = ${mixed?'1.0-texelRoughness.a':'twillBias'};
      vec2 threadUV = st * frequency;
      vec2 foot = fwidth(threadUV);
      float contrast = 1.0 - smoothstep(0.18,0.52,max(foot.x,foot.y));
      if(contrast > 0.0 && frequency > 0.0) {
        vec2 yarn = threadUV * 6.2831853;
        float warp = mix(cos(yarn.x*.5)*cos(yarn.y*.5),sin((yarn.x+yarn.y)*.33333),diagonal);
        vec2 coverage = vec2(.5+.46*warp,.5-.46*warp);
        vec2 strand = sin(yarn)*coverage;
        mapN.xy += contrast * normalScale * (.21*strand + .06*diagonal*cos((yarn.x+yarn.y)*.33333));
        float valley = dot(coverage,.5-.5*cos(yarn));
        diffuseColor.rgb *= 1.0 + contrast * (.033-.095*valley*valley);
      }
      mapN.xy += strength * vec2(0.06*cos(phase*0.61),0.17*sin(phase)+0.06*sin(1.76*phase));
    `))
    if(mixed)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',
     T.ShaderChunk.lights_physical_fragment.replace('material.sheenColor = sheenColor;', 'material.sheenColor = sheenColor * texelRoughness.r;')
      .replace('clamp( sheenRoughness,','clamp( roughnessFactor,'))
  }
}
const padding=new WeakMap<T.BufferGeometry,Float32Array>()
function fill(geo:T.BufferGeometry,p:Project,rear:(i:number)=>boolean){
 const lift=baffleField(p.template,geo.attributes.uv,rear)
 if(lift)padding.set(geo,lift)
}
export function padSurface(geo:T.BufferGeometry,scale=1,flat=false){
 const field=padding.get(geo)
 if(!field)return
 const {position:pos,normal:n}=geo.attributes
 for(let i=0;i<field.length;i++){
  const lift=scale*field[i]
  if(!lift)continue
  if(flat)pos.setZ(i,pos.getZ(i)+lift)
  else pos.setXYZ(i,pos.getX(i)+n.getX(i)*lift,pos.getY(i)+n.getY(i)*lift,pos.getZ(i)+n.getZ(i)*lift)
 }
 pos.needsUpdate=true;geo.computeVertexNormals()
}
type Locator={x:number,y:number,z:number}
export const fitDrapes=new WeakMap<T.Group,(targets:Locator[],scale:number,h:number,time:number)=>void>()
type Binding=ReturnType<typeof bindDrapes>[number]
function detailMesh(p:Project,mesh:Binding['mesh'],layer:Binding['layer'],root:T.Object3D,live:boolean,
 rest?:{points:Locator[],binds:Binding['binds'],flat:boolean}){
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(mesh.vertices.length*3),3)
  // glTF always multiplies the map by COLOR_0, even if Three.js has
  // vertexColors disabled. A textile replaces the shell's original tint.
  const shell=usesBodyCloth(p,layer)
  const color=shell?undefined:new T.BufferAttribute(new Float32Array(mesh.vertices.length*3),3),tint=new T.Color()
  mesh.vertices.forEach(({r,g,b,x,y},i)=>{
   if(color){
    tint.setRGB(r/255,g/255,b/255,T.SRGBColorSpace)
    color.setXYZ(i,tint.r,tint.g,tint.b)
   }
   if(!rest)return
   const q=rest.binds[i],v=follow(q,rest.points)
   if(rest.flat)pos.setXYZ(i,x-.5,.5-y,(p.template.sections?.019:.155)+Math.abs(q.z))
   else pos.setXYZ(i,v.x,-v.y,v.z)
  })
  geometry.setAttribute('position',pos)
  if(color)geometry.setAttribute('color',color)
  geometry.setIndex(mesh.indices);if(rest)geometry.computeVertexNormals()
  const satin=layer.fabric==='缎面',nap=layer.kind==='绒边'||layer.kind==='流苏'
  const mat=new T.MeshPhysicalMaterial({vertexColors:!shell,side:T.DoubleSide,roughness:satin?.39:nap?.79:.91,
   sheen:satin?.52:nap?.35:.18,sheenRoughness:satin?.4:.83,sheenColor:new T.Color(layer.color)})
  if(shell){
   mat.sheenColor.set(0xffffff)
   geometry.setAttribute('uv',new T.Float32BufferAttribute(mesh.vertices.flatMap(v=>[v.x,v.y]),2))
  }else if(layer.fabric){
   const tile=yarnField(layer.fabric),pixels=new Uint8Array(tile.length)
   // Keep a neutral mean in linear light. Dark yarns used to clip to
   // black on the tweed tile, overpowering the folds at normal zoom.
   const strength=layer.fabric==='粗花呢'?.54:satin?.3:.96
   for(let i=0;i<pixels.length;i+=4){
    const value=Math.min(255,170+(tile[i]?1:-1)*tile[i+3]*strength)
    pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255
   }
   const map=new T.DataTexture(pixels,192,192)
   map.wrapS=map.wrapT=T.RepeatWrapping
   map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
   mat.map=map;mat.color.setScalar(1.5)
   const repeats=layer.fabric==='粗花呢'?8:6
   geometry.setAttribute('uv',new T.Float32BufferAttribute(mesh.vertices.flatMap(v=>[v.x*repeats,v.y*repeats]),2))
  }
  const trim=new T.Mesh(geometry,mat)
  trim.name=layer.kind+'-'+layer.id;trim.frustumCulled=!live;root.add(trim)
  function bindMaterial(source:ReturnType<typeof fabric>){
   if(!shell)return
   mat.map=source.map;mat.normalMap=source.normalMap;mat.roughnessMap=source.roughnessMap
   mat.alphaTest=.08
  }
  return {geometry,pos,bindMaterial}
}
export function dress(p:Project,images:ImageData[],live=false,flat=false){
 const {points,faces}=garmentMesh(p,true,flat,live),g=new T.Group()
 const body=points.map(v=>new T.Vector3(v.x,-v.y,v.z))
 const tracking=live?trackedDetails(p.drapes,{points,faces}):undefined
 const trims=(tracking?.details??bindDrapes(p.drapes,{points,faces})).map(({mesh,layer,binds})=>{
  const name='drape-'+layer.side
  let root=g.getObjectByName(name)
  if(!root){root=new T.Group();root.name=name;g.add(root)}
  const {geometry,pos,bindMaterial}=detailMesh(p,mesh,layer,root,live,tracking?undefined:{points,binds,flat})
  return {geometry,pos,bindMaterial,rear:layer.side==='back'}
 })
 if(tracking)fitDrapes.set(g,(targets,scale,h,time)=>{
  tracking.update(targets,scale,h,time)
  trims.forEach(({geometry,pos},i)=>{
   pos.array.set(tracking.details[i].positions)
   pos.needsUpdate=true;geometry.computeVertexNormals()
  })
 })
 for(const side of [0,1]){
  const geo=new T.BufferGeometry().setFromPoints(body)
  geo.setAttribute('uv',new T.Float32BufferAttribute(points.flatMap(v=>[v.u,v.v]),2))
  geo.setIndex(faces.flatMap(([i,j,k,s])=>s!==side?[]:side?[i,j,k]:[i,k,j]))
  geo.computeVertexNormals()
  fill(geo,p,()=>!!side)
  if(!flat&&!live)padSurface(geo)
  if(p.template.panelRoles&&!live&&!flat){
   const normals=geo.getAttribute('normal'),groups=new Map<number,number[]>()
   points.forEach(({wear},i)=>{
    if(wear?.seam===undefined||wear.rear!==!!side)return
    const group=groups.get(wear.seam)??[]
    group.push(i);groups.set(wear.seam,group)
   })
   for(const group of groups.values()){
    if(group.length<2)continue
    const n=new T.Vector3()
    for(const i of group)n.add(new T.Vector3().fromBufferAttribute(normals,i))
    if(n.lengthSq()<.01)continue
    n.normalize()
    for(const i of group)normals.setXYZ(i,n.x,n.y,n.z)
   }
  }
  const m=fabric(p.template.assembly||p.template.panelRoles||p.template.panelFabric?topstitch(images[side],p,!!side):images[side],p.textile?.strength??.15,p,!!side)
  if(p.template.sections){m.alphaTest=.08;m.transparent=true}
  finish(m,p,live)
  for(const trim of trims)if(trim.rear===!!side)trim.bindMaterial(m)
  if(live)geo.setAttribute('compression',new T.BufferAttribute(new Float32Array(points.length),1))
  const mesh=new T.Mesh(geo,m);mesh.receiveShadow=true;g.add(mesh)
  if(live||p.template.traced)continue
  const outline=p.template.regions[0].outline
  const row=!p.template.traced&&outline.length===24?points.slice(side*points.length/2+45*65,side*points.length/2+46*65):
   points.filter(v=>v.arm===undefined&&(side?v.z<0:v.z>0)&&Math.abs(v.v-outline[7][1])<1e-6)
  const thread=material('面料',p.parts[0].color)
  for(const k of [1,2]){
   const path=row.map(v=>new T.Vector3(v.x,-v.y+k*.006,v.z+(side?-.002:.002)))
   if(path.length>2)g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),70,.00085,5),thread))
  }
 }
 const surfaces=g.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&o.material.map)
 if(!live&&!flat)seamFinish(points,surfaces.map(s=>s.geometry))()
 for(const a of p.parts.filter(t=>t.kind==='brooch'&&t.visible)){
  const rear=a.regionId.startsWith('back'),[x,y]=a.anchorXY
  const dist=(v:typeof points[number])=>(v.u-x)**2+(v.v-y)**2
  const candidates=points.filter(v=>v.wear?v.wear.rear===rear:!v.arm&&(rear?v.z<0:v.z>0))
  const v=(candidates.length?candidates:points).reduce((a,b)=>dist(a)<dist(b)?a:b)
  const jewel=assemble(a)
  if(a.strokes?.length)deform(jewel,a.strokes)
  jewel.name=a.id
  const bind=clothAnchor(surfaces[rear?1:0].geometry,a.anchorXY)
  const offset=offsetFor(jewel)
  jewel.position.set(v.x,-v.y,v.z+(rear?-.007:.007))
  jewel.rotation.set(0,(rear?Math.PI:0)+(x-.5)*1.8,-a.rotationDeg*Math.PI/180)
  jewel.scale.setScalar(a.sizeXY[0]);g.add(jewel)
  if(bind){
   const update=()=>bind(jewel,-a.rotationDeg*Math.PI/180,offset*jewel.scale.x)
   attachments.set(jewel,update)
   update()
  }
 }
 return g
}

// Two narrow ridges and periodic thread relief follow each cut contour in UV
// space. Bake into the material so the same detailing survives a GLB export.
function topstitch(image:ImageData,p:Project,rear:boolean){
 const {width:w,height:h}=image
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d')!
 ctx.putImageData(image,0,0)
 ctx.globalCompositeOperation='source-atop'
 const pattern=paperSide(p.template,rear)
 for(const [panel,ring] of panelLayout(pattern).rings.entries()){
  ctx.save()
  ctx.beginPath()
  for(const [x,y] of ring)ctx.lineTo(w*(rear?1-x:x),h*y)
  ctx.closePath();ctx.clip()
  ctx.lineJoin='round'
  const stroke=(n:number,col:string,dash:number[]=[])=>{
   ctx.lineWidth=n;ctx.strokeStyle=col;ctx.setLineDash(dash);ctx.stroke()
  }
  stroke(7,'#3927171b');stroke(5,'#fff7e943')
  stroke(5,'#26170e50',[2.8,2]);stroke(3,'#fff8e3a1',[2.6,2.2])
  const swatch=pattern.panelFabric?.[panel]
  if(swatch?.kind==='绗缝尼龙'){
   ctx.scale(w/1024,h/1024)
   if(rear){ctx.translate(1024,0);ctx.scale(-1,1)}
   ctx.rotate(swatch.angle*Math.PI/180)
   ctx.beginPath()
   for(let y=-1504;y<=1504;y+=94){ctx.moveTo(-1500,y);ctx.lineTo(1500,y)}
   stroke(6,'#291c1721');stroke(2.5,'#291c1750')
   stroke(1.3,'#fff8ed8a',[2.6,1.6])
  }
  ctx.restore()
 }
 return ctx.getImageData(0,0,w,h)
}

export function hanging(p:Project,images:ImageData[],wrap:boolean){
 const sim=drapeSolver(p.template,wrap,presetFor(p.costs?.atelier)),group=new T.Group()
 const geo=new T.BufferGeometry()
 geo.setIndex(sim.net.tri)
 const visible=sim.position.slice()
 geo.setAttribute('position',new T.BufferAttribute(visible,3).setUsage(T.DynamicDrawUsage))
 const {front,frontIndices}=sim.net
 const double=front<sim.net.uv.length
 geo.setAttribute('uv',new T.Float32BufferAttribute(sim.net.uv.flatMap(([u,v],i)=>[i<front?u:1-u,v]),2))
 fill(geo,p,i=>i>=front)
 const {uv,tri,factor}=sim.net
 const samples=uv.map(([x,y])=>new T.Vector3(x,y,0))
 const compress=strain(samples,Array.from({length:tri.length/3},(_,f)=>tri.slice(3*f,3*f+3)))
 const folds=new T.BufferAttribute(new Float32Array(uv.length),1)
 geo.setAttribute('compression',folds)
 const cloth=(image:ImageData,index=0)=>{
  const mat=fabric(topstitch(image,p,index===1),p.textile?.strength??.34,p,index===1)
  mat.side=T.DoubleSide;mat.sheen=.7;mat.sheenRoughness=.75
  finish(mat,p,true)
  if(p.textile&&p.template.sections){mat.alphaTest=.08;mat.transparent=true}
  return mat
 }
 if(double){
  geo.addGroup(0,frontIndices,0)
  geo.addGroup(frontIndices,tri.length-frontIndices,1)
 }
 const mesh=new T.Mesh(geo,double?images.map(cloth):cloth(images[0]))
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='Draped panels'
 group.add(mesh)
 // Store the UV triangle and barycentric coordinates once. A rigid brooch
 // follows its local cloth frame instead of deforming with individual vertices.
 const mounts:(()=>void)[]=[]
 for(const part of p.parts.filter(t=>t.kind==='brooch'&&t.visible)){
  const rear=part.regionId.startsWith('back')
  if(rear&&!double)continue
  const [u,v]=part.anchorXY,pt=new T.Vector3(rear?1-u:u,v,0)
  for(let n=rear?frontIndices:0;n<(rear?tri.length:frontIndices);n+=3){
   const i=tri[n],j=tri[n+1],k=tri[n+2],a=samples[i],b=samples[j],c=samples[k]
   const weights=T.Triangle.getBarycoord(pt,a,b,c,new T.Vector3())
   if(!weights||Math.min(weights.x,weights.y,weights.z)<-1e-6)continue
   const obj=assemble(part)
   if(part.strokes?.length)deform(obj,part.strokes)
   obj.name=part.id;obj.scale.setScalar(part.sizeXY[0]*factor);group.add(obj)
   const t1=c.y-a.y,t2=b.y-a.y
   const sign=Math.sign((b.x-a.x)*t1-(c.x-a.x)*t2)*(rear?-1:1)
   const at=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3()
   const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),basis=new T.Matrix4()
   mounts.push(()=>{
    at.fromArray(visible,3*i)
    ab.fromArray(visible,3*j).sub(at);ac.fromArray(visible,3*k).sub(at)
    x.copy(ab).multiplyScalar(t1).addScaledVector(ac,-t2).normalize().multiplyScalar(sign)
    z.crossVectors(ab,ac).normalize();y.crossVectors(z,x).normalize()
    obj.position.copy(at).addScaledVector(ab,weights.y).addScaledVector(ac,weights.z).addScaledVector(z,.004)
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
    obj.rotateZ(-part.rotationDeg*Math.PI/180)
   })
   break
  }
 }
 const lineGeometry=new T.BufferGeometry()
 const linePositions=new T.BufferAttribute(new Float32Array(sim.net.seams.length*6),3)
 lineGeometry.setAttribute('position',linePositions)
 const thread=new T.LineSegments(lineGeometry,new T.LineBasicMaterial({color:0xa96622}))
 const markers=new T.BufferGeometry()
 markers.setAttribute('position',new T.Float32BufferAttribute(Array.from(sim.net.pins).flatMap(i=>Array.from(sim.position.slice(3*i,3*i+3))),3))
 const details=bindDetails(p.drapes,sim.net).map(({mesh:detail,layer,motion})=>{
  const {geometry,pos,bindMaterial}=detailMesh(p,detail,layer,group,true)
  bindMaterial(Array.isArray(mesh.material)?mesh.material[layer.side==='front'?0:1]:mesh.material)
  pos.setUsage(T.DynamicDrawUsage)
  return (dt:number,wind:number,mobility:number)=>{
   motion(pos.array as Float32Array,visible,geo.attributes.normal.array,dt,wind,mobility)
   pos.needsUpdate=true
   geometry.computeVertexNormals()
   geometry.boundingSphere=null;geometry.boundingBox=null
  }
 })
 const guides=new T.Group()
 guides.add(thread,new T.Points(markers,new T.PointsMaterial({color:0x10655a,size:.019,depthTest:false})))
 function sync(dt=0,wind=0,mobility=1){
  visible.set(sim.position)
  samples.forEach((v,i)=>v.fromArray(sim.position,3*i))
  folds.array.set(compress(samples,factor))
  folds.needsUpdate=true
  geo.attributes.position.needsUpdate=true
  geo.computeVertexNormals()
  padSurface(geo,factor)
  for(const update of details)update(dt,wind,mobility)
  for(const mount of mounts)mount()
  geo.computeBoundingSphere();geo.computeBoundingBox()
  sim.net.seams.forEach(([a,b],i)=>{
   for(let d=0;d<3;d++){
    linePositions.array[i*6+d]=sim.position[a*3+d]
    linePositions.array[i*6+d+3]=sim.position[b*3+d]
   }
  })
  linePositions.needsUpdate=true;lineGeometry.computeBoundingSphere()
 }
 sync()
 return {sim,group,guides,sync,mesh}
}
