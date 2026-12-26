import {defaultProng,prongGeometry,prongOffset} from '../../vendor/jewelcraft/jewelry'
import {stoneCenter} from './goldsmith'
import {hingePivot} from './railMotion'
import {connectors} from './railConnections'
import {railSweep,strands} from './railSweep'
import {layout,pattern,oval,widthAt} from './rails'
import {dropCurve} from './contour'
import {previewBand} from './cutBand'
import {bandScale,seatDepth} from './RingBand'
import {layoutRing} from '../contracts/ringSeats'
import {libraryJewel} from './JewelryLibrary'
import {gemOptics} from './GemOptics'
import {chainOf,makeLinks} from './LinkPath'
import {photoJewel} from './PhotoRelief'
import {FontLoader,type FontData} from 'three/examples/jsm/loaders/FontLoader.js'
import {TextGeometry} from 'three/examples/jsm/geometries/TextGeometry.js'
import glyphs from 'three/examples/fonts/helvetiker_regular.typeface.json'
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js'
import {brilliant,girdle,petal} from './Facets'
import * as T from 'three'
import {Brush,Evaluator,SUBTRACTION,ADDITION} from 'three-bvh-csg'
import type {Part} from '../modules/garments'

type Piece=NonNullable<Part['pieces']>[number]
type Kind=Piece['material']|'面料'
export function material(kind:Kind,color:string,gloss=85){
 const roughness=.08+.62*(1-gloss/100)
 const base={color,roughness}
 switch(kind){
  case '金属':case '银片':case '拉丝金':
   return new T.MeshPhysicalMaterial({...base,metalness:1,anisotropy:kind==='拉丝金'?.92:.12,roughness:kind==='拉丝金'?Math.max(.32,roughness):roughness})
  case '翡翠':return new T.MeshPhysicalMaterial({...base,transmission:.68,ior:1.61,thickness:.24,attenuationColor:new T.Color(color),attenuationDistance:.32,clearcoat:.7})
  case '宝石':return new T.MeshPhysicalMaterial({...base,roughness:roughness*.28,transmission:.86,ior:2.38,dispersion:1.25,thickness:.16,attenuationDistance:.21,attenuationColor:new T.Color(color),flatShading:true,clearcoat:1})
  case '珍珠':return new T.MeshPhysicalMaterial({...base,iridescence:.86,iridescenceIOR:1.39,iridescenceThicknessRange:[230,520],clearcoat:.45,sheen:.45,sheenColor:new T.Color('#ffe2ce')})
  case '面料':return new T.MeshPhysicalMaterial({color,roughness:.83,sheen:.65,sheenRoughness:.65,sheenColor:new T.Color('#bab4ad'),side:T.DoubleSide})
  default:return new T.MeshPhysicalMaterial({...base,clearcoat:1,clearcoatRoughness:.08})
 }
}

// Linear radiance values above one represent the softboxes, not a tone-mapped background.
let hdr:ArrayBuffer|undefined
export async function prepareStudio(){
 if(hdr)return
 const raw=(globalThis as {studioHDR?:string}).studioHDR
 try{
  hdr=raw?Uint8Array.from(atob(raw),s=>s.charCodeAt(0)).buffer:await (await fetch('./studio.hdr',{signal:AbortSignal.timeout(3500)})).arrayBuffer()
 }catch{hdr=undefined}
}
export function studioLight(renderer:T.WebGLRenderer,jewelry=false){
 if(hdr){
  try{
   const {data,width,height,type}=new HDRLoader().parse(hdr)
   if(jewelry){
    // Neutral reflector behind the camera and two narrow side softboxes.
    // Keep the original HDR peaks for the smaller facet reflections.
    const half=type===T.HalfFloatType
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const u=x/width,v=y/height
     const front=Math.exp(-(((u-.75)/.085)**4+((v-.5)/.22)**4))
     const strip=Math.exp(-(((u-.41)/.025)**4+((v-.5)/.24)**4))+Math.exp(-(((u-.075)/.04)**4+((v-.5)/.18)**4))
     const extra=.105+front*.425+strip*2.8
     for(let k=(y*width+x)*4,j=k+3;k<j;k++){
      data[k]=half?T.DataUtils.toHalfFloat(Math.min(65504,T.DataUtils.fromHalfFloat(data[k])+extra)):data[k]+extra
     }
    }
   }
   const tex=new T.DataTexture(data,width,height,T.RGBAFormat,type)
   tex.flipY=true;tex.colorSpace=T.LinearSRGBColorSpace;tex.needsUpdate=true
   tex.magFilter=tex.minFilter=T.LinearFilter
   const gen=new T.PMREMGenerator(renderer)
   try{
    const env=gen.fromEquirectangular(tex)
    env.texture.name=jewelry?'Studio Small 09 · 首饰补光':'Studio Small 09'
    return env
   }finally{gen.dispose();tex.dispose()}
  }catch{hdr=undefined}
 }
 const w=512,h=256,data=new Float32Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,i=(y*w+x)*4
  const panel=(x:number,y:number,a:number,b:number)=>Math.exp(-(((u-x)/a)**8+((v-y)/b)**8))
  const l=(jewelry?.41:.035)+.45*v**3+9*panel(.22,.68,.08,.12)+5*panel(.66,.54,.035,.22)+15*panel(.88,.61,.018,.16)+3*panel(.47,.88,.23,.07)
  data.set([l*1.03,l,l*.96,1],i)
 }
 const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
 map.mapping=T.EquirectangularReflectionMapping;map.needsUpdate=true
 const gen=new T.PMREMGenerator(renderer)
 try{return gen.fromEquirectangular(map)}finally{gen.dispose();map.dispose()}
}

const font=new FontLoader().parse(glyphs as unknown as FontData)
export function solid(b:Piece){
 let result=baseSolid(b)
 result.computeBoundingBox()
 const box=result.boundingBox!,size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3())
 const label=b.inscription?.trim()
 if(label&&b.profile!=='扫线'&&b.profile!=='镶口'){
  const cutter=new TextGeometry(label,{font,size:1,depth:1,curveSegments:4,bevelEnabled:false})
  cutter.computeBoundingBox()
  const extent=cutter.boundingBox!.getSize(new T.Vector3())
  const scale=Math.min(size.x*.68/extent.x,size.y*.36/extent.y)
  const depth=Math.min(.018,size.z*.44)
  cutter.center().scale(scale,scale,depth*2).translate(center.x,center.y,box.max.z)
  const solver=new Evaluator();solver.useGroups=false
  try{
   const carved=solver.evaluate(new Brush(result),new Brush(cutter),SUBTRACTION).geometry
   result.dispose();result=carved
   const pos=result.attributes.position
   const colors=new Float32Array(pos.count*3).fill(1)
   for(let i=0;i<pos.count;i++){
    if(pos.getZ(i)<box.max.z-.5*depth&&pos.getZ(i)>box.max.z-1.3*depth)colors.fill(.24,i*3,i*3+3)
   }
   result.setAttribute('color',new T.BufferAttribute(colors,3))
  }finally{cutter.dispose()}
 }
 if(b.bend){
  const pos=result.attributes.position
  for(let i=0;i<pos.count;i++){
   const u=(pos.getX(i)-center.x)*2/size.x
   pos.setZ(i,pos.getZ(i)+b.bend*.01*(1-u*u))
  }
  result.computeVertexNormals()
 }
 return result
}
function baseSolid(b:Piece){
 const pts=b.points.map(([x,y])=>new T.Vector2(x/100,-y/100))
 const depth=(b.depth??6)/100
 const center=new T.Box2().setFromPoints(pts).getCenter(new T.Vector2())
 const radius=Math.min(...pts.map(v=>v.distanceTo(center)))
 if(radius<.002||Math.abs(T.ShapeUtils.area(pts))<.00001)throw Error('轮廓过小或重叠，请调整节点')
 if(b.profile==='扫线')return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(v.x,v.y,0)),true),Math.max(80,pts.length*5),depth/2,12,true)
 const shape=new T.Shape()
 if(b.profile==='圆弧'){
  const mid=(i:number)=>pts[i].clone().lerp(pts[(i+1)%pts.length],.5)
  shape.moveTo(...mid(pts.length-1).toArray())
  pts.forEach((v,i)=>shape.quadraticCurveTo(v.x,v.y,...mid(i).toArray()))
 }else shape.setFromPoints(pts)
 shape.closePath()
 const geom=new T.ExtrudeGeometry(shape,{depth,bevelThickness:.008,bevelSize:.006,bevelSegments:4,curveSegments:6})
 if(b.profile!=='镶口'&&b.profile!=='融合')return geom
 const r=radius*.53,cut=b.profile==='镶口'
 const tool=cut?new T.CylinderGeometry(r,r*.8,depth+.2,48).rotateX(Math.PI/2):new T.SphereGeometry(r,24,16)
 tool.translate(center.x,center.y,depth)
 const a=new Brush(geom),c=new Brush(tool),solver=new Evaluator()
 solver.useGroups=false
 try{
  const result=solver.evaluate(a,c,cut?SUBTRACTION:ADDITION).geometry
  if(!result.attributes.position.count)throw Error('实体运算失败，请更换轮廓')
  return result
 }finally{geom.dispose();tool.dispose()}
}

// Retain the two source contours in the design. Rebuild the cutter whenever
// the artist edits a control point, depth or lift on either operand.
export function booleanPiece(base:Piece,tools:Piece[]){
 let mesh=solid(base)
 const solver=new Evaluator()
 solver.useGroups=false
 solver.attributes=['position','normal','uv']
 try{
  for(const operand of tools){
   const action=operand.combine!.action
   const cutter=solid(operand)
   try{
    mesh.computeBoundingBox();cutter.computeBoundingBox()
    const b=mesh.boundingBox!,c=cutter.boundingBox!
    const depth=Math.max(.001,b.max.z-b.min.z)
    const height=Math.max(.001,c.max.z-c.min.z)
    const lift=(operand.lift??0)*.01
    if(action==='贯穿镂空'){
     cutter.translate(0,0,-c.min.z)
     cutter.scale(1,1,(depth+.08)/height)
     cutter.translate(0,0,b.min.z-.04)
    }else if(action==='浅槽'){
     const inset=Math.min(depth*.92,Math.max(.001,(operand.depth??6)*.005))
     cutter.translate(0,0,b.max.z-inset-c.min.z+lift)
    }else cutter.translate(0,0,b.max.z-c.min.z-Math.min(height,depth)*.35+lift)
    cutter.computeBoundingBox()
    if(!b.intersectsBox(cutter.boundingBox!))throw Error('部件没有接触，请调位置或高度')
    const next=solver.evaluate(new Brush(mesh),new Brush(cutter),action==='并集'?ADDITION:SUBTRACTION).geometry
    const vertices=next.attributes.position
    if(!vertices?.count||vertices.count>220000||!vertices.array.every(Number.isFinite)){
     next.dispose();throw Error('运算结果为空或过于复杂，请调整轮廓')
    }
    mesh.dispose();mesh=next
   }finally{cutter.dispose()}
  }
  return mesh
 }catch(e){mesh.dispose();throw e}
}

export function assemble(a:Part){
 const g=new T.Group()
 const metal=material('金属',a.color)
 const weight=a.jewel?.weight??1,chain=chainOf(a)
 function put(geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);return mesh
 }
 function gem(x:number,y:number,r:number,z=.09){
  const shape=a.jewel?.shape??'圆形'
  const path=Array.from({length:32},(_,i)=>{
   const v=girdle(shape,Math.PI*i/16)
   return new T.Vector3(v.x*r,v.y*r,0)
  })
  const rim=new T.CatmullRomCurve3(path,true)
  put(new T.TubeGeometry(rim,96,.012*weight,12,true),metal,x,y,z)
  const cut=brilliant(r,shape)
  put(cut,gemOptics(material('宝石',a.jewel?.accent??'#bbdfed'),cut),x,y,z)
  const count=a.prongs??4
  for(let i=0;i<count;i++){
   const style=a.setting??defaultProng
   const v=girdle(shape,style.rotation*Math.PI/180+i*2*Math.PI/count)
   v.setLength(prongOffset(r,v.length()*r,style))
   const claw=put(prongGeometry(r,style),metal,x+v.x,y+v.y,z)
   claw.name='JewelCraft-prong-'+(i+1)
  }
 }
 if(a.rails){
  const items=layout(a.rails,a.label)
  for(const item of items){
   const {path,row,scale,side}=item
   const m=material(row.finish,row.color??a.color)
   function mount(geo:T.BufferGeometry,p=new T.Vector3(),finish=m){
    const mesh=put(geo,finish,p.x*.01,p.y*.01,p.z*.01)
    mesh.userData.rail=item.i
    mesh.name='rail-'+item.i+'-'+row.mode
    if(side)mesh.userData.earAnchor=side*.22
    return mesh
   }
   if(row.swingLimit){
    const pivot=hingePivot(items,item),radius=Math.min(1.2,Math.max(.4,row.radius*row.scale*.72))*scale*.01
    const eye=mount(new T.TorusGeometry(radius*1.45,radius*.42,10,32),pivot)
    eye.name='swing-eye-'+item.i
    const pin=mount(new T.CylinderGeometry(radius*.84,radius*.84,radius*2.8,16).rotateX(Math.PI/2),pivot,metal)
    pin.userData.rail=row.parent;pin.name='swing-pin-'+item.i
   }
   for(const {from,to,radius} of connectors(items,item)){
    const axis=to.clone().sub(from)
    const solid=new T.CylinderGeometry(radius,radius,axis.length(),12).scale(.01,.01,.01)
    const join=mount(solid,from.clone().lerp(to,.5))
    join.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize())
    join.name='rail-join-'+item.i
   }
   if(row.mode==='链条'||row.mode==='串珠'){
    const {rx,ry,radius,instances}=pattern(item)
    if(row.mode==='串珠')mount(new T.TubeGeometry(path,144,radius*.12,8,path.closed).scale(.01,.01,.01)).name='bead-thread'
    const geo=row.mode==='链条'?new T.TubeGeometry(new T.CatmullRomCurve3(oval(rx,ry,row.motif),true),row.motif?64:36,radius,10,true):new T.SphereGeometry(radius,24,16)
    geo.scale(.01,.01,.01)
    const colors=row.repeatColors?.map(c=>material(row.finish,c))??[]
    for(const [i,{center,q}] of instances.entries()){
     const link=mount(geo,center,colors[(row.reverseFrame?instances.length-1-i:i)%(colors.length+1)-1]??m)
     link.quaternion.copy(q)
     if(row.bendLimit)link.userData.linkIndex=i
    }
   }else if(row.braid){
    const finishes=new Map([[row.color??a.color,m]])
    for(const s of strands(item,a.color)){
     if(!finishes.has(s.color))finishes.set(s.color,material(row.finish,s.color))
     mount(railSweep(s.item),undefined,finishes.get(s.color))
    }
   }else if(row.section||row.profile||row.endProfile||row.turns||row.loft){
    mount(railSweep(item))
   }else{
    const radius=row.radius*scale*row.scale
    const tube=new T.TubeGeometry(path,144,radius,16,path.closed)
    if(row.mode==='扁带'||row.widths){
     const pos=tube.getAttribute('position')
     for(let i=0;i<=144;i++){
      const c=path.getPointAt(i/144),t=tube.tangents[i]
      const factor=widthAt(row,path.getUtoTmapping(i/144,0))
      if(row.mode==='圆线'){
       for(let j=0;j<=16;j++){
        const idx=i*17+j,v=new T.Vector3().fromBufferAttribute(pos,idx).sub(c).multiplyScalar(factor).add(c)
        pos.setXYZ(idx,v.x,v.y,v.z)
       }
       continue
      }
      const across=new T.Vector3(-t.y,t.x,0)
      if(across.lengthSq()<1e-8)across.copy(tube.normals[i])
      across.normalize()
      const normal=new T.Vector3().crossVectors(t,across)
      for(let j=0;j<=16;j++){
       const v=c.clone().addScaledVector(across,-radius*factor*Math.cos(j*Math.PI/8)).addScaledVector(normal,radius*factor*.22*Math.sin(j*Math.PI/8))
       pos.setXYZ(i*17+j,v.x,v.y,v.z)
      }
     }
     tube.computeVertexNormals()
     // TubeGeometry splits vertices at each UV boundary. Average the new
     // shading normals across both seams without joining unrelated branches.
     const normals=tube.getAttribute('normal')
     const join=(a:number,b:number)=>{
      const n=new T.Vector3().fromBufferAttribute(normals,a).add(new T.Vector3().fromBufferAttribute(normals,b)).normalize()
      normals.setXYZ(a,n.x,n.y,n.z);normals.setXYZ(b,n.x,n.y,n.z)
     }
     for(let i=0;i<=144;i++)join(i*17,i*17+16)
     if(path.closed)for(let j=0;j<=16;j++)join(j,144*17+j)
    }
    mount(tube.scale(.01,.01,.01))
    if(!path.closed)for(const t of [0,1]){
     const end=mount(new T.SphereGeometry(radius*widthAt(row,t)*.01,16,12),path.getPointAt(t))
     if(row.mode==='扁带'){
      const v=path.getTangentAt(t)
      end.scale.z=.22
      end.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-v.z*v.x,-v.z*v.y,v.x*v.x+v.y*v.y).normalize())
     }
    }
   }
  }
 }else if(a.catalogModel)g.add(libraryJewel(a,material))
 else if(a.photo){g.add(photoJewel(a,material))}else if(a.label==='胸针'){
  for(let i=0;i<6;i++){
   const t=i*Math.PI/3
   const geo=petal(i)
   const m=put(geo,metal);m.scale.x=weight;m.rotation.z=t
  }
  gem(0,0,.122)
 }else if(a.earPath&&a.label==='耳坠'){
  const d=a.earPath
  for(const side of [-1,1]){
   const count=g.children.length,root=side*.22
   const path=dropCurve(d,side)
   const metalLine=new T.TubeGeometry(path,144,d.wire,16,d.closed)
   metalLine.scale(.01,.01,.01)
   put(metalLine,metal,root,.32).name='ear-wire'
   if(d.post!==false)put(new T.SphereGeometry(.04,24,16),metal,root,.32)
   const tip=path.points.at(-1)!,x=root+tip.x*.01,y=.32+tip.y*.01,z=tip.z*.01
   if(!d.closed)put(new T.SphereGeometry(d.wire*.01),metal,x,y,z)
   if(d.stone>0)gem(x,y,d.stone*.01,z+d.stone*.005)
   for(const child of g.children.slice(count))child.userData.earAnchor=root
  }
 }else if(a.label==='耳钉'||a.label==='耳坠'){
  for(const x of [-.22,.22]){
   if(a.label==='耳坠'){
    put(new T.SphereGeometry(.06),metal,x,.32)
    put(new T.CylinderGeometry(.012,.012,.46),metal,x,.1)
   }
   gem(x,a.label==='耳坠'?-.2:0,.15)
  }
 }else if(chain){
  const {group,charm}=makeLinks(chain,a.label!=='项链',weight,metal)
  g.add(group)
  if(charm){
   const x=charm.x/100,y=charm.y/100
   put(new T.TorusGeometry(.024,.005*weight,10,32),metal,x,y-.018,.007)
   gem(x,y-.109,.077,.009)
  }
 }else if(a.label==='发箍'){
  const band=material('面料',a.color)
  const curve=new T.CatmullRomCurve3(Array.from({length:32},(_,i)=>{
   const t=-.55+i*(Math.PI+1.1)/31
   return new T.Vector3(.37*Math.cos(t),.48*Math.sin(t)-.11,0)
  }))
  const geom=new T.TubeGeometry(curve,100,.068*weight,24,false)
  const pos=geom.attributes.position
  for(let i=0;i<pos.count;i++){
   const t=Math.floor(i/25)/100,v=curve.getPointAt(t)
   const k=.29+.71*Math.sin(Math.PI*t)
   pos.setXYZ(i,v.x+(pos.getX(i)-v.x)*k,v.y+(pos.getY(i)-v.y)*k,pos.getZ(i)*k*.65)
  }
  geom.computeVertexNormals();put(geom,band)
 }else if(a.label==='吊坠'){
  put(new T.TorusGeometry(.08,.02,12,40),metal,0,.31);gem(0,-.09,.29)
 }else if(a.label!=='自制首饰'){
  if(a.band)put(previewBand(a),metal)
  else put(new T.TorusGeometry(.36,(a.label==='手镯'?.075:.047)*weight,24,100),metal)
  if(a.band&&a.ringSet){
   const {seats}=layoutRing(a),scale=bandScale(a.band)
   for(const s of seats){
    const holder=new T.Group()
    holder.name='band-seat-'+s.i
    holder.rotation.order='ZXY'
    holder.rotation.z=-s.angle
    holder.rotation.x=-Math.PI/2
    holder.position.set(Math.sin(s.angle)*s.center*scale,Math.cos(s.angle)*s.center*scale,s.shift*scale)
    const r=s.r*scale,style=s.i?defaultProng:a.setting??defaultProng
    function add(geo:T.BufferGeometry,mat:T.Material=metal){
     const mesh=new T.Mesh(geo,mat)
     mesh.castShadow=true;mesh.receiveShadow=true;holder.add(mesh)
     return mesh
    }
    const cut=brilliant(r,s.shape,s.custom)
    add(cut,gemOptics(material('宝石',s.color),cut)).name='faceted-stone'
    // Tapered open basket follows the girdle. Its foot meets the shank.
    const foot=(s.center-s.base+seatDepth(a.band,s.angle,s.axial??0))*scale+Math.min(.015,a.band.thickness*scale*.25)
    const bore=a.ringSet.drill&&(s.i||a.ringSet.drill.main)?a.ringSet.drill.percent/100:0
    const throat=Math.max(.34,bore+.02),rimWidth=Math.max(.52,throat+.14)
    const profile=[[throat,-foot],[rimWidth,-foot],[.99,-r*.32],[1,-r*.16],[.86,-r*.16],[throat,-foot]]
    const basket=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x*r,y)),48)
    const pos=basket.attributes.position
    for(let i=0;i<pos.count;i++){
     const x=pos.getX(i),z=pos.getZ(i),v=girdle(s.shape,Math.atan2(-z,x),s.custom).multiplyScalar(Math.hypot(x,z))
     pos.setXYZ(i,v.x,v.y,pos.getY(i))
    }
    basket.computeVertexNormals()
    add(basket).name='basket'
    // A central neck joins the hollow basket to the curved shank even
    // when its shoulders are narrow or the profile has a sharp crest.
    if(!bore){
     const stem=add(new T.CylinderGeometry(.32*r,.42*r,foot-r*.39,24))
     stem.rotation.x=Math.PI/2
     stem.position.z=-(foot+r*.49)/2
     stem.name='seat-neck'
    }else{
     const inner=bore*r,outer=(throat+.08)*r
     const support=new T.LatheGeometry([[inner,-foot],[outer,-foot],[outer,-foot*.72],[inner,-foot*.72],[inner,-foot]].map(([x,y])=>new T.Vector2(x,y)),48)
     const collar=add(support)
     collar.rotation.x=Math.PI/2
     collar.name='seat-collar'
    }
    const rim=new T.CatmullRomCurve3(Array.from({length:48},(_,i)=>{
     const v=girdle(s.shape,Math.PI*i/24,s.custom)
     return new T.Vector3(v.x*r,v.y*r,-r*.12)
    }),true)
    add(new T.TubeGeometry(rim,64,r*.095,10,true))
    for(let i=0;i<s.count;i++){
     const v=girdle(s.shape,style.rotation*Math.PI/180+i*2*Math.PI/s.count,s.custom)
     v.setLength(prongOffset(r,v.length()*r,style))
     const claw=add(prongGeometry(r,style))
     claw.name='JewelCraft-prong-'+(i+1);claw.position.set(v.x,v.y,0)
    }
    g.add(holder)
   }
  }else if(a.jewel||a.prongs)gem(0,.36,.095)
 }
 const plane=a.label==='自制首饰'?0:a.label==='戒指'?.043:.10
 let layer=plane
 for(const b of a.pieces??[]){
  // Curve seats share a physical plane even after unlinking the row.
  const z=b.fixedLift?plane:layer
  if(b.combine)continue
  if(!b.fixedLift)layer+=.002
  const tools=a.pieces!.filter(c=>c.combine?.target===b.id)
  const mat=material(b.material,b.color,b.gloss)
  let geo:T.BufferGeometry
  if(b.mount){
   // Reuse the faceted pavilion, bezel and JewelCraft claw geometry at each seat.
   mat.dispose()
   const [cx,cy]=stoneCenter(b),j=b.mount,r=b.depth!*.01
   const group=new T.Group()
   const seat=material('金属',j.metal)
   const cut=brilliant(r,j.cut,j.custom),gemMat=gemOptics(material('宝石',b.color,b.gloss),cut)
   group.add(new T.Mesh(cut,gemMat))
   const curve=new T.CatmullRomCurve3(Array.from({length:32},(_,i)=>{
    const v=girdle(j.cut,i*Math.PI/16,j.custom);return new T.Vector3(v.x*r,v.y*r,0)
   }),true)
   group.add(new T.Mesh(new T.TubeGeometry(curve,64,r*(j.claws?.065:.13),10,true),seat))
   for(let i=0;i<j.claws;i++){
    const v=girdle(j.cut,i*Math.PI*2/j.claws,j.custom)
    v.setLength(prongOffset(r,v.length()*r,defaultProng))
    const claw=new T.Mesh(prongGeometry(r,defaultProng),seat)
    claw.position.set(v.x,v.y,0);claw.name='JewelCraft-prong-'+(i+1);group.add(claw)
   }
   group.name=b.id;group.rotation.z=j.spin*Math.PI/180
   group.position.set(cx*.01,-cy*.01,z+(b.lift??0)*.01)
   group.children.forEach(c=>{c.castShadow=true;c.receiveShadow=true})
   g.add(group)
  }else if(tools.length){
   const shape=booleanPiece(b,tools)
   put(shape,mat,0,0,z+(b.lift??0)/100)
  }else if((b.material==='珍珠'||b.material==='宝石'||b.material==='翡翠')&&!b.profile&&!b.inscription&&!b.bend&&b.points.length>=8){
   const box=new T.Box2().setFromPoints(b.points.map(([x,y])=>new T.Vector2(x/100,-y/100)))
   const c=box.getCenter(new T.Vector2()),s=box.getSize(new T.Vector2())
   geo=b.material==='宝石'?brilliant(1):new T.SphereGeometry(1,40,24)
   const h=b.depth?b.depth/100:Math.min(s.x,s.y)*.32
   geo.scale(s.x/2,s.y/2,b.material==='宝石'&&!b.depth?Math.min(s.x,s.y)*.48:h);geo.translate(c.x,c.y,h)
   if(b.material==='宝石')gemOptics(mat,geo)
   put(geo,mat,0,0,z+(b.lift??0)/100)
  }else{const shape=solid(b);mat.vertexColors=!!shape.attributes.color;put(shape,mat,0,0,z+(b.lift??0)/100)}
 }
 return g
}
