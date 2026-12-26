import * as T from 'three'
import type {EarSettings} from './outfitEars'
import type {Project} from '../contracts'
import {coatChart,fitCoat,type CoatTuning} from './coatFit'
import {fresh} from '../modules/garments'
import {fitPose,fitScreenshot,photoShoulders,renderer} from '../modules/surface'
import type {Projection} from '../modules/surface'
import {cameraScene,lighting} from './CameraScene'
import {studioLight} from './MaterialFactory'
import {openGLB} from './Solid'
import {inspectGarment} from './glbLayout'
import {boundary} from './photoShape'
import type {Kind} from './TryImage'

type Vertex=Parameters<Projection>[0]
export type Tuning=CoatTuning&{width:number,length:number,x:number,y:number,yaw:number}
export const neutral:Tuning={width:100,length:100,x:0,y:0,yaw:0}
type Joint=Parameters<typeof fitPose>[0][number]
type Folder={type:'design',project:Project,images:ImageData[]}
type Model={type:'glb',group:T.Group,kind:Kind,report:ReturnType<typeof inspectGarment>}
export type Look=(Folder|Model)&{name:string}
export type OutfitSlot={look?:Look,tune:Tuning,ears?:EarSettings}
export function garmentRegion(look:Look):Kind{
 if(look.type==='glb')return look.kind
 const t=look.project.template
 if(t.photoFit)return t.photoFit
 const cut=coatChart(t)
 if(cut)return cut.length==='短'?'upper':'overall'
 if(['cut8','cut9'].includes(t.id)||['skirt','pants','pairedPants','pairedSkirt'].includes(t.assembly?.mount??''))return 'lower'
 if(t.assembly?.mount==='pairedTop'&&t.assembly.frames.length===4)return 'overall'
 return t.couture?t.couture.length==='短'?'upper':'overall':t.id==='cut6'?'overall':'upper'
}
export async function readModel(bytes:Uint8Array,kind:Kind,name:string):Promise<Look>{
 const report=inspectGarment(bytes)
 const group=await openGLB(bytes)
 group.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(group,true),size=box.getSize(new T.Vector3())
 if(!Number.isFinite(size.length())||size.y<1e-7||Math.hypot(size.x,size.z)<1e-7)throw Error('请检查服装的朝向和尺寸')
 return {type:'glb',group,kind,name,report}
}
export function projection(joints:Joint[],w:number,h:number,t:Project['template'],adjust:Tuning){
 const shoulder=photoShoulders(joints,w,h)
 if(!shoulder||joints.length<29)return
 const width=adjust.width/100,length=adjust.length/100,x=adjust.x/100,y=adjust.y/100
 const coat=fitCoat(t,joints,w,h,width,length,{x,y},1,1,adjust)
 if(coat)return coat
 if(t.photoFit||t.traced&&t.sections?.length===1&&!t.panelRoles&&!t.assembly){
  const photoFit=t.photoFit??(t.couture&&t.couture.length!=='短'?'overall':'upper')
  return fitScreenshot(joints,w,h,{...t,photoFit},width,length,{x,y})
 }
 const place=fitPose(joints,w,h,t.id,width,length)
 if(!place||!x&&!y)return place
 const shifted:typeof place=(v,out)=>{place(v,out);out.x+=x*shoulder.width;out.y+=y*shoulder.width}
 return shifted
}

// Bake only the node transforms. The original geometry and texture coordinates
// remain untouched when the user turns the garment or changes the fit.
function parts(group:T.Group){
 const list:{mesh:T.Mesh,rest:T.BufferGeometry,points:Vertex[]}[]=[]
 group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const rest=o.geometry.clone().applyMatrix4(o.matrixWorld)
  const mesh=new T.Mesh(rest.clone(),o.material)
  mesh.frustumCulled=false
  mesh.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(rest.attributes.position.count*3),3).setUsage(T.DynamicDrawUsage))
  list.push({mesh,rest,points:[]})
 })
 return list
}
function align(list:ReturnType<typeof parts>,angle:number){
 const rotation=new T.Matrix4().makeRotationY(angle*Math.PI/180)
 const bounds=new T.Box3(),point=new T.Vector3()
 for(const {rest} of list){
  const pos=rest.attributes.position
  for(let i=0;i<pos.count;i++)bounds.expandByPoint(point.fromBufferAttribute(pos,i).applyMatrix4(rotation))
 }
 const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
 if(size.x<1e-7||size.y<1e-7)throw Error('请调整正面角度，确保衣物朝向镜头')
 // Rasterize a small silhouette once per angle so existing sleeve / leg
 // fitting uses the cut of this mesh, including the space under the arms.
 const n=160,mask=new Uint8ClampedArray(n*n)
 for(const part of list){
  const {rest}=part,pos=rest.attributes.position
  const vertices=part.points=Array.from({length:pos.count},(_,i)=>{
   point.fromBufferAttribute(pos,i).applyMatrix4(rotation).sub(center)
   const x=point.x/size.x,v=.5-point.y/size.y
   return {x,y:.5-v,z:point.z/size.x*.52,u:x+.5,v,light:1}
  })
  const idx=rest.index,count=idx?.count??pos.count
  const at=(k:number)=>vertices[idx?idx.getX(k):k]
  for(let i=0;i<count;i+=3){
   const a=at(i),b=at(i+1),c=at(i+2)
   const first=Math.max(0,Math.ceil(n*Math.min(a.v,b.v,c.v)-.5)),last=Math.min(n-1,Math.floor(n*Math.max(a.v,b.v,c.v)-.5))
   for(let row=first;row<=last;row++){
    const y=(row+.5)/n
    let left=1,right=0
    const edge=(u:Vertex,v:Vertex)=>{
     if((u.v<=y)===(v.v<=y))return
     const x=u.u+(v.u-u.u)*(y-u.v)/(v.v-u.v)
     left=Math.min(left,x);right=Math.max(right,x)
    }
    edge(a,b);edge(b,c);edge(c,a)
    if(right>left)mask.fill(255,row*n+Math.max(0,Math.floor(left*n)),row*n+Math.min(n,Math.ceil(right*n)))
   }
  }
 }
 const square:[number,number][]=[[0,0],[1,0],[1,1],[0,1]]
 try{
  const ring=boundary(mask,n,n)
  // Detached collars and trim also belong in the overall bounding box.
  const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
  return Math.max(...xs)-Math.min(...xs)>.9&&Math.max(...ys)-Math.min(...ys)>.9?ring:square
 }catch{return square}
}

function meshFitter(item:Model,w:number,h:number,still:boolean){
 const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(!context)throw Error('GLB 需要 WebGL2，请改用织我工程或衣服图片')
 const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
 renderer.setSize(w,h,false);renderer.setClearColor(0,0)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(0,w,h,0,.1,w*10)
 camera.position.z=w*4
 const key=new T.DirectionalLight(0xfff7f1,1.6),probe=new T.LightProbe()
 key.position.set(.5,.8,1.4);probe.intensity=.8
 const env=studioLight(renderer)
 scene.environment=env.texture;scene.environmentIntensity=.48
 const list=parts(item.group)
 scene.add(key,probe,...list.map(p=>p.mesh))
 const template=fresh().template
 template.photoFit=item.kind
 let yaw=NaN
 const out={x:0,y:0,z:0}
 return {mode:'GLB',draw(joints:Joint[],tune:Tuning,light:ImageData){
  if(yaw!==tune.yaw){
   template.sections=[align(list,tune.yaw)]
   yaw=tune.yaw
  }
  const place=projection(joints,w,h,template,tune)
  if(!place)return
  lighting(probe,key,light,still)
  for(const {points,mesh} of list){
   const pos=mesh.geometry.attributes.position
   for(let i=0;i<points.length;i++){
    place(points[i],out)
    pos.setXYZ(i,out.x,h-out.y,out.z)
   }
   pos.needsUpdate=true
   mesh.geometry.computeVertexNormals()
  }
  renderer.render(scene,camera)
  return canvas
 },dispose(){
  for(const p of list){p.rest.dispose();p.mesh.geometry.dispose()}
  env.dispose();renderer.dispose();renderer.forceContextLoss()
 }}
}

export function motionFitter(item:Look,w:number,h:number,still=false){
 if(item.type==='glb')return meshFitter(item,w,h,still)
 const {project,images}=item
 let gpu:ReturnType<typeof cameraScene>|undefined,cpu:ReturnType<typeof renderer>|undefined
 const canvas=document.createElement('canvas')
 // Keep pose coordinates and physics in output pixels. Rasterize stills at
 // twice the resolution, then resolve premultiplied alpha before segmentation.
 const factor=still?2:1
 canvas.width=w*factor;canvas.height=h*factor
 try{gpu=cameraScene(project,images,w,h,true,still)}catch{cpu=renderer(canvas,project,images,undefined,true,still)}
 let sleeveReach:Projection['armReach']|number|undefined
 return {get sleeveReach(){return sleeveReach},mode:gpu?'3D':'2D',draw(joints:Joint[],tune:Tuning,light:ImageData,now:number){
  const place=projection(joints,gpu?w:canvas.width,gpu?h:canvas.height,project.template,tune)
  if(!place)return
  sleeveReach=place.armReach??place.sleeveReach
  if(gpu)return gpu.draw(place,joints,now,light,0,1)
  cpu!(0,0,1,place,now)
  return canvas
 },dispose(){gpu?.dispose()}}
}
