export {clothContacts} from './contact'
export {panelLayout,panelNet,wrapEdges,drapeSolver,type Weave} from './drape'
export {yarnField} from './yarn'
export {pendulum} from './pendulum'
export {strain} from './strain'
export {anatomy,armFrame,repel} from './anatomy'
import {dynamics,cameraScale} from './dynamics'
import {trackedDetails} from './trimMotion'
export {dynamics,euro,cameraScale} from './dynamics'
import type {Project} from '../../contracts'
import {bindDrapes,follow,paintDrape,usesBodyCloth} from './drapery'
import {garmentMesh} from './mesh'
import {onForm,materials,type Form} from './form'
export {garmentMesh,onForm}
export {bindDetails,trackedDetails} from './trimMotion'
export {usesBodyCloth,flatDrapes,bindDrapes,follow,strandPath,drapeGeometry,paintDrape} from './drapery'
export type {Form,Projection}
export {fitPose,fitScreenshot,photoShoulders} from './pose'
import type {Projection} from './pose'
const {sin,cos,min,max,floor}=Math
// Orthographic software rasterizer with per-pixel depth, also usable on machines without WebGL.
export function renderer(canvas:HTMLCanvasElement,p:Project,images:ImageData[],form?:Form,worn=false,still=false){
 const ctx=canvas.getContext('2d')!
 const {width:w,height:h}=canvas
 const out=ctx.createImageData(w,h),buffer=out.data,depth=new Float32Array(w*h)
 const {points,faces}=form?onForm(p,form):garmentMesh(p,worn&&(p.template.id==='cut0'||p.template.id==='cut3'),false,worn)
 if(form)images=[...images,...materials(ctx)]
 const neckRadius=p.template.id==='cut2'?.14:.108
 const cloth=worn&&(!p.template.traced||p.template.panelRoles)?dynamics(points,faces):undefined
 let tracking:ReturnType<typeof trackedDetails>
 const restLayers=()=>bindDrapes(p.drapes,{points,faces}).map(layer=>({...layer,rest:layer.binds.map(q=>follow(q,points))}))
 let layers:ReturnType<typeof restLayers>|undefined
 const swatch=(layer:NonNullable<Project['drapes']>[number])=>usesBodyCloth(p,layer)?images[layer.side==='front'?0:1]:undefined
 const xy=points.map(()=>({x:0,y:0,z:0}))
 return (yaw:number,pitch:number,zoom:number,project?:Projection,frameTime=performance.now())=>{
  const scale=h*(form?.65:.95)*zoom,cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch)
  buffer.fill(0);depth.fill(-Infinity)
  for(let i=0;i<points.length;i++){
   const v=points[i],p=xy[i],z=v.z*cy-v.x*sy
   if(project){project(v,p);continue}
   p.x=w*.5-.5+scale*(v.x*cy+v.z*sy)
   p.y=h*.5-.5+scale*((v.y-(form?.065:0))*cp-z*sp)
   p.z=v.y*sp+z*cp
  }
  if(project&&cloth)cloth(xy,still?0:frameTime)
  for(const [ia,ib,ic,side] of faces){
   const a=xy[ia],b=xy[ib],c=xy[ic],ta=points[ia],tb=points[ib],tc=points[ic]
   const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,det=dx*ey-dy*ex
   if(Math.abs(det)<.0001)continue
   const x0=max(0,Math.ceil(min(a.x,b.x,c.x))),x1=min(w-1,floor(max(a.x,b.x,c.x)))
   const y0=max(0,Math.ceil(min(a.y,b.y,c.y))),y1=min(h-1,floor(max(a.y,b.y,c.y)))
   const im=images[side],tex=im.data
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const f=((x-a.x)*ey-(y-a.y)*ex)/det,g=((y-a.y)*dx-(x-a.x)*dy)/det,k=1-f-g
    if(min(k,f,g)<-1e-6)continue
    const z=a.z*k+b.z*f+c.z*g,i=y*w+x
    if(depth[i]>=z)continue
    const u=floor((ta.u*k+tb.u*f+tc.u*g)*(im.width-1)),v=floor((ta.v*k+tb.v*f+tc.v*g)*(im.height-1))
    // Open the neckline on worn views so the stand or photo shows through.
    if(project&&!p.template.traced&&side<2&&v/im.height<.171&&Math.abs(u/im.width-.5)<neckRadius){
     const edge=(u/im.width-.5)/neckRadius
     if(v/im.height<.075+.091*Math.sqrt(1-edge*edge))continue
    }
    if(!p.template.traced&&(worn||form)&&side<2&&v<im.height*.17){
     const dx=(u/im.width-.5)/neckRadius
     const drop=side===0||(worn&&!project)?.091:.04
     if(dx*dx+((v/im.height-.075)/drop)**2<1)continue
    }
    let pixel=4*(v*im.width+u)
    // An opaque paper edge may land on the transparent texel just outside
    // its SVG clip. Sample its nearest covered neighbour on the same face.
    if(side<2&&p.template.finishes&&!p.textile&&tex[pixel+3]<90){
     for(const offset of [4,-4,4*im.width,-4*im.width]){
      if(tex[pixel+offset+3]>=90){pixel+=offset;break}
     }
    }
    if(tex[pixel+3]<90)continue
    const light=(ta.light*k+tb.light*f+tc.light*g)*(1+.08*sy)
    for(let channel=0;channel<3;channel++)buffer[i*4+channel]=tex[pixel+channel]*light
    buffer[i*4+3]=255;depth[i]=z
   }
  }
  if(worn&&project)tracking??=trackedDetails(p.drapes,{points,faces})
  if(tracking&&project){
   tracking.update(xy,project.detailScale??cameraScale(points,xy),h,still?0:frameTime)
   for(const {mesh,positions,layer} of tracking.details){
    paintDrape(mesh,out,depth,mesh.vertices.map((_,i)=>({x:positions[i*3],y:h-positions[i*3+1],z:positions[i*3+2]})),swatch(layer))
   }
  }
  else for(const {mesh,rest,binds,layer} of layers??=restLayers()){
   const projected=project?binds.map(q=>follow(q,xy,scale)):rest.map(v=>{
    const z=v.z*cy-v.x*sy
    return {x:w*.5-.5+scale*(v.x*cy+v.z*sy),y:h*.5-.5+scale*((v.y-(form?.065:0))*cp-z*sp),z:v.y*sp+z*cp}
   })
   paintDrape(mesh,out,depth,projected,swatch(layer))
  }
  ctx.putImageData(out,0,0)
 }
}
