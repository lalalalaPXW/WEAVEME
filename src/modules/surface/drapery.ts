import {yarnField} from './yarn'
import cdt from 'cdt2d'
import type {Drape,Project} from '../../contracts'
import type {Vertex} from './mesh'

const {sin,cos,PI,max,min,floor,abs,hypot}=Math
type Knot=Drape['nodes'][number]
type Point={x:number,y:number,z:number}
type Thread=Point&{r:number,g:number,b:number}
// Ranges identify the strands sharing a root. Do not infer tuft geometry
// from vertex counts, which can change with tessellation.
type Tuft={first:number,end:number,x:number,y:number,length:number}
export type Surface={tufts?:Tuft[],fabric?:Drape['fabric'],vertices:Thread[],indices:number[]}
const mix=(x:number,y:number,f:number)=>x+(y-x)*f
function rgb(s:string){return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16))}

// Interpolate the knot widths independently of distance. Arc length keeps
// tassels evenly spaced even when the user draws slowly around corners.
export function strandPath(nodes:Knot[]){
 const path=[nodes[0]],arc=[0]
 const mid=(a:number,b:number,c:number,d:number,t:number)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)-a+d)))
 for(let i=1;i<nodes.length;i++){
  const a=nodes[max(0,i-2)],b=nodes[i-1],c=nodes[i],d=nodes[min(i+1,nodes.length-1)]
  for(let j=1;j<=12;j++){
   const q=b.map((v,k)=>mid(a[k],v,c[k],d[k],j/12)) as Knot
   const last=path[path.length-1]
   q[2]=max(.13,min(2,q[2]))
   path.push(q);arc.push(arc[arc.length-1]+hypot(last[0]-q[0],last[1]-q[1]))
  }
 }
 const length=arc[arc.length-1]
 function at(t:number):Knot{
  const s=max(0,min(1,t))*length
  let l=0,h=arc.length-1
  while(h-l>1){const k=(l+h)>>1;if(arc[k]<s)l=k;else h=k}
  return path[l].map((v,k)=>mix(v,path[h][k],(s-arc[l])/(arc[h]-arc[l]||1))) as Knot
 }
 return {length,at}
}
export type Shell={uv:[number,number][],rim:number,tri:number[]}
export function drapeGeometry(layer:Drape,conform=false,shell?:Shell):Surface{
 const {kind,nodes,size,density,variation:f,lift}=layer
 const main=rgb(layer.color),accent=rgb(layer.accent)
 let seed=layer.seed
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const vertices:Thread[]=[],indices:number[]=[]
 function add(x:number,y:number,z:number,tint:number,value:number){
  const channel=(i:number)=>min(255,max(0,mix(main[i],accent[i],tint)*value))
  vertices.push({x,y,z,r:channel(0),g:channel(1),b:channel(2)})
 }
 function quad(n:number,row:number){
  indices.push(n-row-1,n-row,n,n-row-1,n,n-1)
 }
 const angle=layer.angle*PI/180
 if(kind==='叠片'){
  // A long straight outline turns into a long unsupported chord when
  // the underlying cloth bends. Add samples along it for moving panels.
  const samples=shell?.uv??nodes.flatMap(([x,y],i)=>{
   const [a,b]=nodes[(i+1)%nodes.length]
   const count=conform?max(1,Math.ceil(hypot(a-x,b-y)*64)):1
   return Array.from({length:count},(_,k):[number,number]=>[mix(x,a,k/count),mix(y,b,k/count)])
  })
  const n=nodes.length,rim=shell?.rim??samples.length
  if(shell){for(const i of shell.tri)indices.push(i)}else{
  // Constrain the contour and keep the interior grid clear of the cut edge.
  for(let j=1;j<76;j++)for(let i=1;i<76;i++){
   const x=(i+random()*.16)/76,y=(j+random()*.16)/76
   let inside=false,near=false
   for(let k=0;k<n;k++){
    const [a,b]=nodes[k],[c,d]=nodes[(k+1)%n]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
    const u=c-a,v=d-b,t=max(0,min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)))
    if((x-a-u*t)**2+(y-b-v*t)**2<.000008){near=true;break}
   }
   if(inside&&!near)samples.push([x,y])
  }
  const faces=cdt(samples,Array.from({length:rim},(_,i)=>[i,(i+1)%rim]),{exterior:false})
  for(const [a,b,c] of faces)indices.push(a,b,c)
  }
  samples.forEach(([x,y],i)=>{
   const k=(cos(angle)*x-sin(angle)*y)*density*2*PI+sin(y*12)*f*2
   const fold=sin(k)+.26*cos(k*2+.7)
   add(x,y,lift*(.5+.36*fold),.13+random()*.24*f,(i<rim?.73:1)+f*(.24*cos(k)-.12*sin(k)+.19*(random()-.5)))
  })
  return {vertices,indices,fabric:layer.fabric}
 }
 const {at,length}=strandPath(nodes)
 function frame(t:number){
  const [x,y,w]=at(t),a=at(t-.002),b=at(t+.002)
  const len=hypot(b[0]-a[0],b[1]-a[1])||1
  return {x,y,w,dx:(b[1]-a[1])/len,dy:(a[0]-b[0])/len}
 }
 const fur=kind==='绒边',fringe=kind==='流苏'
 const rows=min(360,max(32,Math.ceil(length*250),density*5)),cols=fringe?4:12
 for(let j=0;j<=rows;j++){
  const t=j/rows,{x,y,w,dx,dy}=frame(t)
  const band=fringe?min(.016,size*.14):size*w*(fur?.78:1)
  const taper=.6+.4*min(1,sin(t*PI)*18)
  for(let i=0;i<=cols;i++){
   const s=i/cols,k=s*2-1
   const phase=2*PI*t*density+sin(13*t)*1.5+k*1.3
   const ridge=sin(s*PI)**.65
   const ripple=sin(phase)+.32*sin(phase*2+.7)
   const width=band*.5*taper*(1+f*(.26*ripple+(fur?.19*random():0)))
   const z=lift*(.12+ridge*.6+.28*f*ripple*(.4+.6*abs(k)))*taper
   const shade=.69+.33*ridge+.12*sin(2*PI*s)+f*(.26*cos(phase)+.09*sin(phase*2)+.12*(random()-.5))
   add(x+dx*width*k,y+dy*width*k,max(0,z),fur?random()*.48:.09+.25*abs(k),shade)
   if(i&&j)quad(vertices.length-1,cols+1)
  }
 }
 if(!fringe&&!fur)return {vertices,indices,fabric:layer.fabric}
 // Tapered fibres grouped into tufts. All noise comes from the saved seed.
 const tufts:Tuft[]=[]
 const cord=fringe&&(layer.fringeStyle==='绞穗'||layer.fringeStyle==='卷穗')
 const twist=layer.fringeStyle==='绞穗'
 const mixed=fringe&&layer.fringeStyle==='混纱穗'
 // Limit the total number of faces per layer. Volumetric cords use fewer
 // roots than the fine, flat individual fibres.
 const groups=min(mixed?128:cord?96:380,max(6,Math.round(length*density*(fur?12:mixed?4:cord?2.45:5))))
 for(let j=0;j<groups;j++){
  const t=(j+random())/groups,{x,y,w,dx,dy}=frame(t)
  const first=vertices.length
  const roll=random(),span=size*w
  const lean=angle+(random()-.5)*f*.88
  const a=fur?(dx*cos(lean)-dy*sin(lean))*(roll>.5?1:-1):sin(lean)
  const b=fur?(dx*sin(lean)+dy*cos(lean))*(roll>.5?1:-1):cos(lean)
  const extent=span*(fur?.57:1)*(1+f*(random()-.52))
  const palette=random(),wave=random()*PI*2
  if(mixed){
   // Straight slubs, fine flyaways and folded loops share a common grain.
   // A loop has both ends on the binding so it moves with its own tuft.
   const bend=(random()-.5)*.48,fan=.003+random()*.005
   const rootHue=palette<.32?.06:palette<.65?.54:.96
   for(let m=0;m<6;m++){
    const loop=m===0&&j%3===1
    const span=extent*(loop?.83:.57+random()*.55)
    const thickness=(m===1?.0031:m===2?.0022:.00084)*(.56+.8*random())
    const tint=m<4?rootHue:random(),wool=.75+.4*random()
    const drift=bend+(random()-.5)*.23
    const phase=wave+m*.42
    const steps=loop?24:16
    for(let i=0;i<=steps;i++){
     const u=i/steps,q=loop?sin(PI*u):u
     const wav=sin(phase+13*q)*.006+cos(4*phase+23*q)*.002
     const lean=span*q*drift+wav*min(1,7*q)+fan*(loop?sin(2*PI*u)*1.78:(m-2.5)*(.14+.44*q))
     const height=lift+(.005+.009*sin(phase+7*q))*(.35+.65*q)
     const width=thickness*(.88+.28*sin(q*34+phase))*(loop?1:1-.9*q**5)
     for(const side of [-1,1]){
      const off=lean+side*width*(loop?cos(PI*u):1)
      const len=span*q+(loop?side*width*sin(PI*u):0)
      add(x+a*len+b*off,y+b*len-a*off,height,tint,wool*(.95+.14*side+.13*cos(phase+q*21)-.08*q))
     }
     if(i)quad(vertices.length-1,2)
    }
   }
   tufts.push({first,end:vertices.length,x,y,length:extent})
   continue
  }
  if(cord){
   const steps=28,sides=5,strands=twist?3:2
   const scale=min(1.2,max(.26,extent*8))
   const bend=(random()-.5)*f*.32
   for(let m=0;m<strands;m++){
    const tint=m===0?palette*.45:.5+random()*.5
    const tube=scale*(twist?.0027:.0021)
    const hue=.82+.27*random()
    for(let i=0;i<=steps;i++){
     const q=i/steps,spin=wave+q*(twist?10:6)*PI+m*(twist?2*PI/3:.24)
     const width=(twist?.0038:.009)*scale*(1-.32*q)*min(1,10*q)
     const off=width*cos(spin)+bend*extent*q*q
     const z=lift+.007*scale+width*sin(spin)
     for(let k=0;k<sides;k++){
      const phi=2*PI*k/sides,r=tube*(1-.72*q**8)
      const u=off+r*cos(phi)
      add(x+a*extent*q+b*u,y+b*extent*q-a*u,z+r*sin(phi),tint,hue*(.92+.13*sin(phi)+.09*sin(spin)-.09*q))
      if(i){
       const p=vertices.length-1,n=k===sides-1?p+1-sides:p+1
       indices.push(p-sides,n-sides,p,p,n-sides,n)
      }
     }
    }
   }
   tufts.push({first,end:vertices.length,x,y,length:extent})
   continue
  }
  for(let m=0;m<(fur?5:4);m++){
   const root=(random()-.5)*(fur?span*.65:.012)
   const len=extent*(.83+.28*random()),curl=(.025+f*.053)*len
   const tint=m===0?random():palette
   const width=(fur?.0015:.0019)*(.3+random())*(m===0?1.48:.77)
   const wool=.7+.52*random(),drift=(random()-.5)*len*.34
   const over=random()*.006
   for(let i=0;i<=10;i++){
    const q=i/10,theta=wave+q*(fur?6:12)+m*.25
    const sway=root+drift*q+curl*(sin(theta)-sin(wave))*(.4+.6*q)
    const z=lift*((fur?.9:.65)+.18*sin(theta)-.29*q)+over
    for(const side of [-1,1]){
     const off=sway+width*side*(1-q*.94)
     add(x+a*len*q+b*off,y+b*len*q-a*off,z,tint,wool*(.91+.11*side+.16*sin(theta)-.14*q))
    }
    if(i)quad(vertices.length-1,2)
   }
  }
  tufts.push({first,end:vertices.length,x,y,length:extent})
 }
 return {vertices,indices,fabric:layer.fabric,tufts}
}

// Rasterize both the UV lookup and the WebGL-free preview with the same
// triangle coverage. X/Y here are pixel coordinates of sample centres.
function triangle(a:Point,b:Point,c:Point,w:number,h:number,pixel:(i:number,u:number,v:number,r:number)=>void){
 const x0=max(0,Math.ceil(min(a.x,b.x,c.x))),x1=min(w-1,floor(max(a.x,b.x,c.x)))
 const y0=max(0,Math.ceil(min(a.y,b.y,c.y))),y1=min(h-1,floor(max(a.y,b.y,c.y)))
 const x=b.x-a.x,y=b.y-a.y,m=c.x-a.x,n=c.y-a.y,den=x*n-y*m
 if(abs(den)<1e-10)return
 for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
  const v=((i-a.x)*n-(j-a.y)*m)/den,r=(x*(j-a.y)-y*(i-a.x))/den,u=1-v-r
  if(u>=-1e-7&&v>=-1e-7&&r>=-1e-7)pixel(j*w+i,u,v,r)
 }
}
// A full-cut overlay represents the folded body of the garment. Independent
// lapels, patches and contrasting panels keep their authored materials.
export function usesBodyCloth(p:Project,layer:Drape){
 const ring=p.template.sections?.[0]
 if(!p.textile||!ring||layer.kind!=='叠片'||layer.nodes.length!==ring.length)return false
 return layer.nodes.every(([x,y],i)=>abs((layer.side==='back'?1-x:x)-ring[i][0])<1e-6&&abs(y-ring[i][1])<1e-6)
}
export function paintDrape(surface:Surface,target:ImageData,depth:Float32Array,positions:Point[],cloth?:ImageData){
 const tile=surface.fabric?yarnField(surface.fabric):undefined
 const {vertices,indices}=surface,{width:w,height:h,data}=target
 for(let k=0;k<indices.length;k+=3){
  const i=indices[k],j=indices[k+1],l=indices[k+2]
  const a=vertices[i],b=vertices[j],c=vertices[l],p=positions[i],q=positions[j],s=positions[l]
  triangle(p,q,s,w,h,(n,u,v,r)=>{
   const z=u*p.z+v*q.z+r*s.z
   if(z<depth[n])return
   depth[n]=z
   const grain=1+(((Math.imul(n,123456791)>>>24)/255)-.5)*.13
   const tx=a.x*u+b.x*v+c.x*r,ty=a.y*u+b.y*v+c.y*r
   if(cloth){
    const pixel=4*(floor(ty*(cloth.height-1))*cloth.width+floor(tx*(cloth.width-1)))
    if(cloth.data[pixel+3]>=90){
     for(let channel=0;channel<3;channel++)data[n*4+channel]=cloth.data[pixel+channel]*grain
     data[n*4+3]=255
     return
    }
   }
   const x=floor(tx*1152),y=floor(ty*1152)
   const texel=4*(((y%192+192)%192)*192+(x%192+192)%192)
   const alpha=tile?tile[texel+3]/255:0,bias=tile?tile[texel]*alpha:0
   const shade=grain*(1-alpha)
   data[n*4]=(a.r*u+b.r*v+c.r*r)*shade+bias
   data[n*4+1]=(a.g*u+b.g*v+c.g*r)*shade+bias
   data[n*4+2]=(a.b*u+b.b*v+c.b*r)*shade+bias
   data[n*4+3]=255
  })
 }
}
// The same surface is consumed by the editor, reverse canvas, orbit and
// export. Keep only the last few rendered previews, never the source files.
const recent=new Map<string,string>()
export function flatDrapes(layers:Drape[],side:string,resolution=1200){
 const active=layers.filter(l=>l.side===side&&l.visible)
 if(!active.length)return
 const key=resolution+JSON.stringify(active),cached=recent.get(key)
 if(cached)return cached
 const c=document.createElement('canvas')
 c.width=c.height=resolution
 const ctx=c.getContext('2d')!,frame=ctx.createImageData(resolution,resolution),depth=new Float32Array(resolution**2)
 for(const l of active){
  const mesh=drapeGeometry(l)
  depth.fill(-Infinity)
  paintDrape(mesh,frame,depth,mesh.vertices.map(({x,y,z})=>({x:x*resolution-.5,y:y*resolution-.5,z})))
 }
 ctx.putImageData(frame,0,0)
 const url=c.toDataURL()
 if(recent.size>=5)recent.delete(recent.keys().next().value!)
 recent.set(key,url)
 return url
}

type Bind={i:number,j:number,k:number,u:number,v:number,r:number,x:number,y:number,z:number}
type Body={points:Vertex[],faces:[number,number,number,number][]}
// Contact is solved in material coordinates once, before skinning. A point
// sample at a vertex alone misses a narrow sash that crosses a long triangle.
// Check the interior too, then propagate the largest correction to all three
// corners. The comparison surface only contains earlier, visible cloth.
function layerContact(sign:number){
 const width=257,unit=width-1
 const height=new Float32Array(width*width)
 const slope=.48/unit
 let filled=false
 return (mesh:Surface,binds:Bind[])=>{
  const end=mesh.tufts?.[0].first??binds.length
  const projected=mesh.vertices.slice(0,end).map(({x,y},i)=>({x:x*unit,y:y*unit,z:sign*binds[i].z}))
  const {indices}=mesh
  const move=new Float32Array(end)
  const occupied=(x:number,y:number)=>height[max(0,min(unit,Math.round(y)))*width+max(0,min(unit,Math.round(x)))]
  if(filled){
   for(let i=0;i<end;i++){
    const p=projected[i]
    move[i]=max(0,occupied(p.x,p.y)+.0038-p.z)
   }
   for(let j=0;j<indices.length;j+=3){
    const i=indices[j],k=indices[j+1],l=indices[j+2]
    if(i>=end||k>=end||l>=end)break
    const a=projected[i],b=projected[k],c=projected[l]
    let correction=0
    triangle(a,b,c,width,width,(p,u,v,r)=>{
     correction=max(correction,height[p]+.0038-a.z*u-b.z*v-c.z*r)
    })
    if(correction>0)for(const t of [i,k,l])move[t]=max(move[t],correction)
   }
   for(let i=0;i<end;i++){
    projected[i].z+=move[i];binds[i].z+=sign*move[i]
   }
   // Free fibres move with their root. They never become a support for
   // subsequent cloth, and the correction must not stretch a cord.
   for(const t of mesh.tufts??[]){
    const dz=max(0,occupied(t.x*unit,t.y*unit)+.0038-sign*binds[t.first].z)
    if(dz)for(let j=t.first;j<t.end;j++)binds[j].z+=sign*dz
   }
  }
  for(let j=0;j<indices.length;j+=3){
   const a=projected[indices[j]],b=projected[indices[j+1]],c=projected[indices[j+2]]
   if(!a||!b||!c)break
   triangle(a,b,c,width,width,(p,u,v,r)=>{height[p]=max(height[p],a.z*u+b.z*v+c.z*r)})
  }
  // Bound the height gradient just outside a cut edge. This avoids a
  // vertical cliff in a strip passing over the edge of a wrap.
  for(let j=0;j<height.length;j++){
   if(j%width)height[j]=max(height[j],height[j-1]-slope)
   if(j>=width)height[j]=max(height[j],height[j-width]-slope)
  }
  for(let j=height.length-1;j>=0;j--){
   if(j%width!==unit)height[j]=max(height[j],height[j+1]-slope)
   if(j<width*unit)height[j]=max(height[j],height[j+width]-slope)
  }
  filled=true
 }
}

export function bindDrapes(layers:Drape[]|undefined,body:Body,suspend=false,shells?:Map<Drape,Shell>){
 const {points,faces}=body,n=129
 const result:{layer:Drape,mesh:Surface,binds:Bind[]}[]=[]
 for(const side of [0,1]){
  const visible=layers?.filter(l=>l.visible&&l.side===(side?'back':'front'))
  if(!visible?.length)continue
  const sign=side?-1:1,grid:Array<Bind|undefined>=new Array(n*n)
  const uv=points.map(a=>({x:a.u*(n-1),y:a.v*(n-1),z:0}))
  const queue:number[]=[]
  for(const [i,j,k,s] of faces){
   if(side!==s)continue
   triangle(uv[i],uv[j],uv[k],n,n,(idx,u,v,r)=>{
    const z=u*points[i].z+v*points[j].z+r*points[k].z
    if(grid[idx]&&sign*(grid[idx]!.z-z)>0)return
    if(!grid[idx])queue.push(idx)
    grid[idx]={i,j,k,u,v,r,x:idx%n/(n-1),y:floor(idx/n)/(n-1),z}
   })
  }
  // Extend the last attachment out past the hem so long loose ends keep
  // their length instead of collapsing on the closest valid cloth pixel.
  if(!queue.length)continue
  for(let a=0;a<queue.length;a++){
   const idx=queue[a]
   for(const t of [idx-n,idx+n,idx-1,idx+1]){
    if(t<0||t>=grid.length||grid[t]||abs(idx%n-t%n)>1)continue
    grid[t]=grid[idx];queue.push(t)
   }
  }
  const at=(x:number,y:number)=>Math.round(max(0,min(1,y))*(n-1))*n+Math.round(max(0,min(1,x))*(n-1))
  const heights=new Float32Array(n*n)
  const contact=visible.length>1?layerContact(sign):undefined
  const first=result.length
  let peak=0
  for(const layer of visible){
   const mesh=drapeGeometry(layer,suspend,shells?.get(layer))
   let tuft=0
   const binds=mesh.vertices.map(({x,y,z},i)=>{
    if(suspend&&mesh.tufts){
     if(i===mesh.tufts[tuft].end)tuft++
     const root=mesh.tufts[tuft]
     if(i>=root.first){x=root.x;y=root.y}
    }
    const idx=at(x,y),q=grid[idx]!
    return {...q,x:(x-q.x)*sign,y:y-q.y,z:sign*(z+.005+heights[idx])}
   })
   const stop=mesh.tufts?.[0].first??binds.length
   const projected=mesh.vertices.slice(0,stop).map(({x,y},i)=>({x:x*(n-1),y:y*(n-1),z:binds[i].z*sign}))
   for(let l=0;l<mesh.indices.length;l+=3){
    const a=projected[mesh.indices[l]],b=projected[mesh.indices[l+1]],c=projected[mesh.indices[l+2]]
    if(!a||!b||!c)break
    triangle(a,b,c,n,n,(idx,u,v,r)=>{heights[idx]=max(heights[idx],a.z*u+b.z*v+c.z*r)})
   }
   // Compression is monotone: the outer layer stays above the one
   // underneath without summing every fold's full height at the waist.
   for(const q of binds)q.z=sign*(.003+.074*(1-Math.exp(-abs(q.z)/.074)))
   contact?.(mesh,binds)
   for(const q of binds)peak=max(peak,abs(q.z))
   result.push({layer,mesh,binds})
  }
  // Contact can add space above a tall pile. Scale the entire face by
  // the same factor to preserve all interpolated inequalities and gaps.
  if(peak>.077){
   const ratio=.077/peak
   for(let i=first;i<result.length;i++)for(const q of result[i].binds)q.z*=ratio
  }
 }
 return result
}
export function follow(q:Bind,points:Point[],scale=1):Point{
 const {i,j,k,u,v,r}=q,a=points[i],b=points[j],c=points[k]
 return {x:a.x*u+b.x*v+c.x*r+q.x*scale,y:a.y*u+b.y*v+c.y*r+q.y*scale,z:a.z*u+b.z*v+c.z*r+q.z*scale}
}

