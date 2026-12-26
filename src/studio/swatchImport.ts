import {dataURL,decode} from './media'
import {relief} from './Fibre'
import type {Derived} from './SwatchMaps'

type Names={base:File,normal?:File,roughness?:File,height?:File,specular?:File}
export function mapFiles(files:File[]):Names{
 if(!files.length||files.length>5||files.some(f=>!f.size||f.size>12*1024*1024))throw Error('请选择同一组 PNG，每张最多 12 MiB')
 const find=(name:string)=>files.find(f=>f.name.toLowerCase()===name+'.png')
 if(files.length===1&&/^[^\\/]+_gen_\d+\.png$/i.test(files[0].name))return {base:files[0]}
 const base=files.find(f=>/^(diffuse_\d+|basecolor)\.png$/i.test(f.name))
 if(!base)throw Error('需要 diffuse_编号.png、baseColor.png 或单张 *_gen_编号.png')
 const suffix=base.name.toLowerCase().match(/_\d+/)?.[0]??''
 const normal=find('normal'+suffix),roughness=find('roughness'+suffix)
 const specular=find('specular'+suffix),height=find('height'+suffix)
 if(!normal||!roughness||files.length!==3+Number(!!specular)+Number(!!height))throw Error('请只选一组同编号底色、法线、粗糙度，可附高光、高度')
 return {base,normal,roughness,height,specular}
}
export async function readSwatch(files:File[],invert:boolean){
 const names=mapFiles(files)
 let n=0
 async function png(f:File){
  const bytes=new Uint8Array(await f.arrayBuffer())
  if(bytes.length<33||bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71)throw Error('需要有效 PNG')
  const header=new DataView(bytes.buffer),w=header.getUint32(16),h=header.getUint32(20)
  if(w!==h||w<16||w>1024||(n&&w!==n))throw Error('贴图须为同尺寸的 16 到 1024 像素方图')
  n=w
  const im=await decode(dataURL(bytes))
  if(im.width!==w||im.height!==w)throw Error('图片尺寸异常')
  return {im,bytes}
 }
 const {im,bytes}=await png(names.base)
 if(!names.normal||!names.roughness)return {base:names.base,bytes}
 const normal=await png(names.normal),rough=await png(names.roughness)
 const c=document.createElement('canvas');c.width=c.height=n
 const g=c.getContext('2d')!
 function pixels(img:HTMLImageElement){
  g.clearRect(0,0,n,n);g.drawImage(img,0,0)
  return g.getImageData(0,0,n,n)
 }
 const encode=(pixels:ImageData)=>{
  g.putImageData(pixels,0,0)
  return Uint8Array.from(atob(c.toDataURL().split(',')[1]),x=>x.charCodeAt(0))
 }
 let height:Uint8Array
 if(names.height)height=(await png(names.height)).bytes
 else{
  const h=pixels(im)
  h.data.set(relief(h,.5).height)
  height=encode(h)
 }
 if(invert){
  const frame=pixels(normal.im)
  for(let i=1;i<frame.data.length;i+=4)frame.data[i]=255-frame.data[i]
  normal.bytes=encode(frame)
 }
 const specular=names.specular?(await png(names.specular)).bytes:undefined
 const maps:Derived={normal:normal.bytes,roughness:rough.bytes,height,specular,lighting:'external'}
 return {base:names.base,bytes,maps}
}
