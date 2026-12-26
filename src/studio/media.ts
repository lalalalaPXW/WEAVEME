export const photo=(id:string|number)=>(window as Window & {studioPhoto?:(n:string|number)=>string}).studioPhoto?.(id)??'./photos/'+id+'.png'
// Only published web builds provide previews. Exports and colour sampling use photo().
declare global {interface Window {weaveCover?:string,weaveShuttle?:string}}
export function preview(src:string){
 return window.weaveCover&&src.startsWith('./photos/')?src.replace('./photos/','./previews/').replace(/\.png$/,'.webp'):src
}
export async function readyPreview(src:string){
 const small=preview(src)
 try{return (await decode(small)).src}
 catch(error){
  if(small===src)throw error
  return (await decode(src)).src
 }
}
export function download(data:Blob,name:string){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(data);link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export function physicalCanvas(svg:SVGSVGElement){
 const c=svg.previousElementSibling
 return c instanceof HTMLCanvasElement&&c.dataset.ready==='1'&&c.style.visibility==='visible'?c:undefined
}
export async function exportImage(name:string,selector="#design"){
 const source=document.querySelector<SVGSVGElement>(selector)!
 const lit=physicalCanvas(source)
 if(lit){
  const c=document.createElement('canvas')
  c.width=c.height=1800
  c.getContext('2d')!.drawImage(lit,0,0,1800,1800)
  const png=await new Promise<Blob|null>(done=>c.toBlob(done))
  if(png){download(png,name+'.png');return}
 }
 const svg=source.cloneNode(true) as SVGSVGElement
 svg.classList.remove('litEdit')
 svg.removeAttribute('style');svg.setAttribute('width','1800');svg.setAttribute('height','1800')
 svg.querySelectorAll('[data-layer]').forEach(n=>n.remove())
 const img=new Image()
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
 await img.decode()
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1800
 canvas.getContext('2d')!.drawImage(img,0,0)
 const blob=await new Promise<Blob|null>(ok=>canvas.toBlob(ok))
 if(!blob)throw Error('无法生成图片')
 download(blob,name+'.png')
}
export function dataURL(bytes:Uint8Array){
 const mime=bytes[0]===137?'png':bytes[0]===255?'jpeg':bytes[0]===82?'webp':null
 if(!mime)throw Error('仅支持 PNG、JPEG 和 WebP 格式')
 let s=''
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return 'data:image/'+mime+';base64,'+btoa(s)
}
export async function decode(src:string){
 const img=new Image();img.src=src;await img.decode()
 if(img.naturalWidth*img.naturalHeight>30000000)throw Error('请使用 3000 万像素以内的图片')
 return img
}
export async function extract(src:string){
 const img=await decode(src),canvas=document.createElement('canvas')
 canvas.width=canvas.height=96
 const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0,96,96)
 const data=ctx.getImageData(0,0,96,96).data
 const bins=new Map<number,number[]>()
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<100)continue
  const k=(data[i]>>5)*64+(data[i+1]>>5)*8+(data[i+2]>>5)
  const b=bins.get(k)??[0,0,0,0]
  for(let j=0;j<3;j++)b[j]+=data[i+j]
  b[3]++;bins.set(k,b)
 }
 return [...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,12).map(b=>'#'+b.slice(0,3).map(v=>Math.round(v/b[3]).toString(16).padStart(2,'0')).join(''))
}
