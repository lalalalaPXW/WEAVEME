// Model data only. Keep the GPL source archive beside the offline application.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {zlibSync,zipSync,strToU8} from 'fflate'
const sharp=createRequire(import.meta.url)('sharp')
const hashes={"earing":"62fcf72ad9bf12344f463706611d325af8d09950","pendalt":"5f949bf39c097778e7daef9672f12111e2f815fc","ring1":"9d286a159f8d2c114808220a480c1c39897ea5af","ring2":"23856ffc9942eed9e38b90f5d20e5b8aa8ee3772","ring3":"519d8c393c6314782349b5a9564b75965359493c","ring4":"e7fbcb5e80a19379b918040d3f8f7bc1b5cccef9"}
const archive={'LICENSE':readFileSync('deliverables/Jewelry-3D-configurator-LICENSE.txt'),'scripts/jewelry-library.mjs':readFileSync(new URL(import.meta.url))}
const result={}
for(const [id,sha] of Object.entries(hashes)){
 const data=readFileSync('.studio3/jewelry-obj/'+id+'.obj')
 if(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')!==sha)throw Error('OBJ mismatch '+id)
 archive['models/'+id+'/OBJ.obj']=data
 const vertices=[null],normals=[null],groups=new Map()
 let group
 for(const l of data.toString().replace(/\\\r?\n/g,' ').split(/\r?\n/)){
  const [key,...row]=l.trim().split(/\s+/)
  if(key==='g')group=row.join('_')
  if(key==='v'||key==='vn'){
   const [x,y,z]=row.map(Number)
   if(!Number.isFinite(x+y+z))throw Error(l)
   ;(key==='v'?vertices:normals).push([x,z,-y])
  }
  if(key!=='f')continue
  if(!groups.has(group))groups.set(group,{points:[],index:[],ids:new Map()})
  const {points,index,ids}=groups.get(group)
  const face=row.map(s=>{
   if(!ids.has(s)){
    const [v,,n]=s.split('/').map(Number)
    ids.set(s,points.length);points.push([...vertices[v],...normals[n]])
   }
   return ids.get(s)
  })
  for(let i=2;i<face.length;i++)index.push(face[0],face[i-1],face[i])
 }
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity)
 for(const p of vertices.slice(1))p.forEach((x,k)=>{lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x)})
 const mid=lo.map((x,i)=>(x+hi[i])/2),scale=.86/Math.max(...lo.map((x,i)=>hi[i]-x))
 const packed=[],layers=[]
 const N=320,depth=new Float32Array(N*N).fill(-Infinity),rgba=Buffer.alloc(4*N*N),groupsMap=new Uint8Array(N*N*2)
 for(const [name,{points,index}] of groups){
  if(points.length>65535)throw Error(name)
  const xyz=new Int16Array(points.length*3),normal=new Int16Array(xyz.length)
  for(const [i,p] of points.entries())for(let k=0;k<3;k++){
   p[k]=(p[k]-mid[k])*scale
   xyz[3*i+k]=Math.round(p[k]*32767);normal[3*i+k]=Math.round(p[k+3]*32767)
  }
  const accent=name.startsWith('Gem_')
  layers.push({name,accent,n:points.length,m:index.length})
  packed.push(Buffer.from(xyz.buffer),Buffer.from(normal.buffer),Buffer.from(new Uint16Array(index).buffer))
  // A small CPU-rendered reference projection for the SVG fallback and picker.
  const angle=id.startsWith('ring')?.52:0,ct=Math.cos(angle),st=Math.sin(angle)
  const view=points.map(([x,y,z,nx,ny,nz])=>[(x+.5)*N,(.5-y*ct+z*st)*N,y*st+z*ct,nx,ny*ct-nz*st,ny*st+nz*ct])
  for(let i=0;i<index.length;i+=3){
   const a=view[index[i]],b=view[index[i+1]],c=view[index[i+2]]
   const u=b[0]-a[0],v=b[1]-a[1],r=c[0]-a[0],s=c[1]-a[1],det=u*s-v*r
   if(Math.abs(det)<1e-8)continue
   const right=Math.min(N-1,Math.max(a[0],b[0],c[0])),bottom=Math.min(N-1,Math.max(a[1],b[1],c[1]))
   for(let y=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])));y<=bottom;y++)for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])));x<=right;x++){
    const f=((x-a[0])*s-(y-a[1])*r)/det,g=((y-a[1])*u-(x-a[0])*v)/det
    if(f<0||g<0||f+g>1)continue
    const k=y*N+x,at=j=>a[j]*(1-f-g)+b[j]*f+c[j]*g,z=at(2)
    if(z<=depth[k])continue
    depth[k]=z
    const l=.15+.56*Math.abs(at(4)*.6+at(5)*.8)+.65*Math.pow(Math.cos(at(3)*6+at(4)*3),6)
    groupsMap[k*2]=layers.length
    groupsMap[k*2+1]=Math.round(l*160)
    const rgb=accent?[156,195,229]:[235,197,143]
    for(let j=0;j<3;j++)rgba[k*4+j]=Math.min(255,rgb[j]*l+Math.max(0,l-.85)*135)
    rgba[k*4+3]=255
   }
  }
 }
 const png=await sharp(rgba,{raw:{width:N,height:N,channels:4}}).png().toBuffer()
 result[id]={layers,size:N,shade:Buffer.from(zlibSync(groupsMap)).toString('base64'),preview:'data:image/png;base64,'+png.toString('base64'),data:Buffer.from(zlibSync(Buffer.concat(packed))).toString('base64')}
 console.log(id,layers,lo,hi)
}
writeFileSync('vendor/jewelry.json',JSON.stringify(result))
archive['README.txt']=strToU8('SergiiSharpov/Jewelry-3D-configurator 19b22541c8db944454e3077ed8e97d6e61ea9865\nhttps://github.com/SergiiSharpov/Jewelry-3D-configurator\nOriginal OBJ files provided under GPL-3.0. WEAVEME conversion 2026-12-22: triangulated, axes changed, normalized, quantized and compressed. Material assignments and reference previews are estimates. The shade buffer stores visible OBJ group identifiers and approximate illumination for 2D recoloring. Conversion script distributed under GPL-3.0. To reproduce, copy OBJ files to .studio3/jewelry-obj/<folder>.obj and LICENSE to deliverables/Jewelry-3D-configurator-LICENSE.txt. Create vendor/ and run node scripts/jewelry-library.mjs with fflate and sharp installed.')
writeFileSync('deliverables/Jewelry-3D-configurator-source.zip',zipSync(archive,{level:6}))
