import {decode,download} from './media'

// Freeze the base frame before waiting for embedded SVG images. Use camera
// mirroring on the final composite exactly once, as on the preview.
export async function wearSnapshot(canvas:HTMLCanvasElement,flat:SVGSVGElement,mirror:boolean){
 const out=document.createElement('canvas')
 const w=out.width=canvas.width,h=out.height=canvas.height
 const g=out.getContext('2d')!
 if(mirror){g.translate(w,0);g.scale(-1,1)}
 g.drawImage(canvas,0,0)
 if(flat.style.display==='block'){
  const wrapper=document.createElementNS('http://www.w3.org/2000/svg','svg')
  wrapper.setAttribute('width',String(w));wrapper.setAttribute('height',String(h))
  const copy=flat.cloneNode(true) as SVGSVGElement
  const size=w*parseFloat(flat.style.width)/100
  const cx=w*parseFloat(flat.style.left)/100+size/2,cy=h*parseFloat(flat.style.top)/100+size/2
  const group=document.createElementNS(wrapper.namespaceURI,'g')
  group.setAttribute('style','transform:translate('+cx+'px,'+cy+'px) '+flat.style.transform)
  copy.removeAttribute('style')
  for(const [key,n] of Object.entries({x:-size/2,y:-size/2,width:size,height:size}))copy.setAttribute(key,String(n))
  group.append(copy);wrapper.append(group)
  for(const image of wrapper.querySelectorAll('image')){
   const url=image.href.baseVal
   if(url.startsWith('data:image/'))continue
   if(!url.startsWith('blob:'))throw Error('试戴图含未载入素材')
   const input=await decode(url),tmp=document.createElement('canvas')
   tmp.width=input.naturalWidth;tmp.height=input.naturalHeight
   tmp.getContext('2d')!.drawImage(input,0,0)
   image.setAttribute('href',tmp.toDataURL())
  }
  const overlay=await decode('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(wrapper)))
  g.drawImage(overlay,0,0)
 }
 const png=await new Promise<Blob|null>(resolve=>out.toBlob(resolve))
 if(!png)throw Error('无法生成试戴图')
 download(png,'首饰试戴.png')
}
