import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshStandardMaterial,SRGBColorSpace,Texture} from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {dataURL,decode} from './media'
import {trimHem,type HemCut} from './meshHem'
import {checkGLB} from './Solid'

// Parse geometry only. Material library and file/URL references are never
// resolved. InstantMesh writes an independent index for each UV corner.
export function meshGeometry(source:string){
 const pos:number[]=[],uv:number[]=[],rgb:number[]=[],index:number[]=[],points:number[]=[],colors:number[]=[],tex:number[]=[]
 const remap=new Map<string,number>()
 const color=new Color()
 let vertexColor:boolean|undefined,textured:boolean|undefined,material:string|undefined
 const bad='请使用有限坐标、完整索引的三角或四边形 OBJ'
 function subscript(s:string,count:number){
  const n=Number(s),k=n<0?n+count:n-1
  if(!/^-?\d+$/.test(s)||!Number.isInteger(k)||k<0||k>=count)throw Error(bad)
  return k
 }
 function corner(s:string){
  const [v,coord]=s.split('/')
  if(textured===undefined)textured=!!coord
  if(textured!==!!coord)throw Error('同一个 OBJ 中部分面缺少 UV')
  const a=subscript(v,pos.length/3),b=coord?subscript(coord,uv.length/2):-1
  const key=a+'/'+b,old=remap.get(key)
  if(old!==undefined)return old
  const next=remap.size
  if(next>=500000)throw Error('拆分 UV 后超过 50 万顶点，请先减面')
  remap.set(key,next)
  points.push(pos[3*a],pos[3*a+1],pos[3*a+2])
  if(vertexColor)colors.push(rgb[3*a],rgb[3*a+1],rgb[3*a+2])
  if(b>=0)tex.push(uv[2*b],uv[2*b+1])
  return next
 }
 if(source.length>32*1024**2||source.includes('\0'))throw Error('OBJ 需要 32 MiB 内的文本')
 for(const match of source.matchAll(/[^\r\n]+/g)){
  const line=match[0]
  if(line.length>8192)throw Error('OBJ 单行过长')
  const [op,...args]=line.split('#',1)[0].trim().split(/\s+/)
  if(op==='v'||op==='vt'){
   const a=args.map(Number)
   if(a.some(v=>!Number.isFinite(v)||Math.abs(v)>1e7)||pos.length>1500000||uv.length>1500000)throw Error(bad)
   if(op==='vt'){
    if(a.length<2||a.length>3)throw Error(bad)
    uv.push(a[0],a[1]);continue
   }
   if(a.length!==3&&a.length!==6)throw Error(bad)
   if(vertexColor===undefined)vertexColor=a.length===6
   if(vertexColor!==(a.length===6))throw Error('顶点色不完整')
   pos.push(a[0],a[1],a[2])
   if(vertexColor){
    if(a.slice(3).some(x=>x<0||x>1))throw Error('请将顶点色归一化到 0 至 1')
    color.setRGB(a[3],a[4],a[5],SRGBColorSpace)
    rgb.push(color.r,color.g,color.b)
   }
  }else if(op==='f'){
   if(args.length<3||args.length>4||index.length>=1500000)throw Error(bad)
   const [a,b,c,d]=args.map(corner)
   if(new Set([a,b,c]).size!==3)throw Error('OBJ 存在退化面')
   index.push(a,b,c)
   if(d!==undefined){
    if(a===d||b===d||c===d)throw Error('OBJ 存在退化面')
    index.push(a,c,d)
   }
  }else if(op==='usemtl'){
   const name=args.join(' ')
   if(material!==undefined&&material!==name)throw Error('当前每个 OBJ 仅支持一张色图，请先合并材质')
   material=name
  }else if(!['','o','g','s','vn','mtllib'].includes(op))throw Error('无法读取此类 OBJ 指令，请导出静态网格')
 }
 if(!index.length)throw Error('缺少 OBJ 表面')
 const geo=new BufferGeometry()
 geo.setAttribute('position',new Float32BufferAttribute(points,3))
 if(colors.length)geo.setAttribute('color',new Float32BufferAttribute(colors,3))
 if(tex.length)geo.setAttribute('uv',new Float32BufferAttribute(tex,2))
 geo.setIndex(index);geo.computeVertexNormals()
 return geo
}

export async function meshReturn(files:File[],cut?:HemCut){
 const obj=files.find(f=>/\.obj$/i.test(f.name)),image=files.find(f=>/\.(png|jpe?g)$/i.test(f.name))
 if(!obj||obj.size>32*1024**2||files.filter(f=>!f.name.toLowerCase().endsWith('.mtl')).length!==(image?2:1))
  throw Error('请选择一个 OBJ，可同时选择一张 PNG 或 JPEG 色图。MTL 仅忽略，不读取路径。')
 const geo=meshGeometry(await obj.text())
 const mat=new MeshStandardMaterial({color:!image&&!geo.attributes.color?'#7798b2':'#ffffff',vertexColors:!!geo.attributes.color,side:DoubleSide,roughness:.72})
 try{
  if(cut)trimHem(geo,cut)
  if(image){
   if(!geo.attributes.uv||image.size>12*1024**2)throw Error('请使用带 UV 的 OBJ，色图最多 12 MiB')
   const im=await decode(dataURL(new Uint8Array(await image.arrayBuffer())))
   if(im.width>4096||im.height>4096)throw Error('色图最长边支持 4096 像素')
   mat.map=new Texture(im)
   mat.map.colorSpace=SRGBColorSpace;mat.map.needsUpdate=true
  }
  const mesh=new Mesh(geo,mat)
  const result=await new GLTFExporter().parseAsync(mesh,{binary:true,onlyVisible:true})
  if(!(result instanceof ArrayBuffer))throw Error('无法内嵌网格')
  checkGLB(new Uint8Array(result))
  const file=new File([result],obj.name.slice(0,-4).slice(0,48)+'-OBJ.glb',{type:'model/gltf-binary'})
  return {file,faces:geo.index!.count/3,texture:!!image,colors:!!geo.attributes.color}
 }finally{mat.map?.dispose();mat.dispose();geo.dispose()}
}
