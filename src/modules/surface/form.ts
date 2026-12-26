import type {Project} from '../../contracts'
import {garmentMesh} from './mesh'

export type Form='平直'|'收腰'|'宽肩'
export function onForm(p:Project,shape:Form){
 const mesh=garmentMesh(p)
 const {points,faces}=mesh
 const waist=shape==='收腰'?.19:shape==='宽肩'?.08:.035
 const shoulder=shape==='宽肩'?1.12:1
 const profile=(y:number)=>1-waist*Math.exp(-(((y-.085)/.153)**2))+(shoulder-1)*Math.exp(-(((y+.29)/.24)**2))
 for(const v of points){
  const body=Math.min(1,Math.max(0,(.355-Math.abs(v.x))/.105))
  v.x*=1+(profile(v.y)-1)*body+(shoulder-1)*(1-body)
  v.z*=1+body*(.12+.12*Math.exp(-(((v.y+.145)/.12)**2))-.06*Math.exp(-(((v.y-.1)/.12)**2)))
 }
 // Radial sections in the same coordinate space as the garment. Each material
 // has a separate texture index so fabric remains independently addressable.
 type Section=[number,number,number]
 function lathe(material:number,sections:Section[]){
  const start=points.length,n=64
  sections.forEach(([y,w,d],j)=>{
   for(let i=0;i<=n;i++){
    const theta=i/n*2*Math.PI,x=Math.sin(theta),z=Math.cos(theta)
    points.push({x:x*w,y,z:z*d,u:i/n,v:j/(sections.length-1),light:.69+.28*Math.max(0,.83*z-.56*x)+.1*Math.abs(z)})
    if(i&&j){
     const k=start+j*(n+1)+i
     faces.push([k-n-2,k-n-1,k,material],[k-n-2,k,k-1,material])
    }
   }
  })
 }
 const ring=(y:number,r:number):Section=>[y,r,r]
 const torso:Section[]=[ring(-.565,.063),ring(-.468,.07),[-.44,.103,.048],[-.41,.145,.044],[-.34,.202,.072],[-.225,.218,.091],[-.12,.206,.105],[.07,.194*profile(.07),.084],[.18,.199*profile(.18),.087],[.26,.216,.092],[.34,.219,.088],[.365,.206,.08],ring(.366,0)]
 // A long chord between two safe vertices can still cut into the stand.
 // Resolve contact along the cloth edges, sharing the displacement across
 // all copies of the same seam. Paper coordinates and free openings stay put.
 if(p.template.traced&&!p.template.panelRoles&&p.drapes?.length){
  // Preserve the drawn opening and move front and back outwards separately.
  for(const v of points){
   const j=torso.findIndex(([h])=>h>=v.y)
   if(j<=0)continue
   const [a,w,d]=torso[j-1],[b,r,s]=torso[j],t=(v.y-a)/(b-a)
   const x=v.x/(w+(r-w)*t+.009)
   if(Math.abs(x)>=1)continue
   const depth=(d+(s-d)*t+.012)*Math.sqrt(1-x*x)
   v.z=(v.z<0||Object.is(v.z,-0)?-1:1)*Math.max(depth,Math.abs(v.z))
  }
 }
 if(p.template.panelRoles){
  const at=(y:number)=>{
   const j=torso.findIndex(([h])=>h>=y)
   if(j<=0)return
   const [a,w,d]=torso[j-1],[b,r,s]=torso[j],u=(y-a)/(b-a)
   return [w+(r-w)*u+.004,d+(s-d)*u+.004]
  }
  const edges=new Map<number,[number,number]>()
  for(const face of faces)for(let k=0;k<3;k++){
   const i=face[k],j=face[(k+1)%3]
   edges.set(Math.min(i,j)*points.length+Math.max(i,j),[i,j])
  }
  for(let pass=0;pass<4;pass++){
   const shifts=new Map<number,[number,number]>()
   for(const [i,j] of edges.values()){
    const a=points[i],b=points[j]
    for(const t of [0,.25,.5,.75,1]){
     const section=at(a.y+(b.y-a.y)*t)
     if(!section)continue
     const [w,d]=section,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
     const gap=1-Math.hypot(x/w,z/d)
     if(gap<=1e-6||gap>.99)continue
     const nx=x/(w*w),nz=z/(d*d),step=gap*(1-gap)/(nx*nx+nz*nz)
     for(const index of t===0?[i]:t===1?[j]:[i,j]){
      const id=points[index].wear?.seam??index,prev=shifts.get(id)
      if(!prev||Math.hypot(...prev)<step*Math.hypot(nx,nz))shifts.set(id,[nx*step,nz*step])
     }
    }
   }
   if(!shifts.size)break
   points.forEach((v,i)=>{
    const delta=shifts.get(v.wear?.seam??i)
    if(delta){v.x+=delta[0];v.z+=delta[1]}
   })
  }
 }
 lathe(2,torso)
 lathe(3,[ring(-.638,0),ring(-.634,.014),ring(-.623,.023),ring(-.606,.022),ring(-.598,.013),ring(-.581,.013),ring(-.574,.046),ring(-.567,.069),ring(-.555,.069),ring(-.554,0)])
 lathe(4,[ring(.35,.014),ring(.51,.014),ring(.516,.021),ring(.54,.021),ring(.545,.012),ring(.724,.012),ring(.74,.035),ring(.753,.158),ring(.763,.159),ring(.768,0)])
 lathe(3,[ring(.511,.022),ring(.521,.022),ring(.754,.013),ring(.761,.16),ring(.766,.16)])
 return mesh
}

export function materials(ctx:CanvasRenderingContext2D){
 return [[193,173,148],[157,119,73],[65,59,54]].map((color,m)=>{
  const im=ctx.createImageData(256,256)
  for(let i=0;i<65536;i++){
   const x=i%256,y=i>>8
   const shine=Math.pow(Math.max(0,Math.cos(x*Math.PI/64+.65)),18)
   const grain=m===0?((x%2+y%2)-1)*.035:.03*Math.sin(y*9+x*.08)+shine*(m===1?.42:.25)
   for(let c=0;c<3;c++)im.data[i*4+c]=color[c]*(1+grain)
   im.data[i*4+3]=255
  }
  return im
 })
}