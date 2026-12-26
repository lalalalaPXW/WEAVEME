import {decode} from './media'
import type {Project} from '../contracts'

type Maps=NonNullable<NonNullable<Project['textile']>['maps']>
export type Derived={normal:Uint8Array,roughness:Uint8Array,height:Uint8Array,specular?:Uint8Array,lighting:Maps['lighting']}
type Fields={normal:HTMLImageElement,roughness:HTMLImageElement,specular?:HTMLImageElement}
const cache=new WeakMap<Maps,Fields>()
export async function loadClothMaps(p:Project|undefined,urls:Record<string,string>){
 const refs=p?.textile?.maps
 if(!refs||cache.has(refs))return
 const [normal,roughness,specular]=await Promise.all([decode(urls[refs.normal]),decode(urls[refs.roughness]),refs.specular?decode(urls[refs.specular]):undefined])
 cache.set(refs,{normal,roughness,specular})
}
export function restoreMaps(p:Project,width:number,height:number,normal:Uint8Array,roughness:Uint8Array){
 if(!p.textile?.maps)return
 const tiles=cache.get(p.textile.maps)
 if(!tiles)return
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 const g=c.getContext('2d',{willReadFrequently:true})!
 const stepX=width/p.textile.repeat,stepY=height/p.textile.repeat
 const specular=tiles.specular?new Uint8Array(normal.length):undefined
 for(const [im,dst] of [[tiles.normal,normal],[tiles.roughness,roughness],[tiles.specular,specular]] as const){
  if(!im||!dst)continue
  g.clearRect(0,0,width,height)
  const pattern=g.createPattern(im,'repeat')!
  pattern.setTransform(new DOMMatrix().scale(stepX/im.width,stepY/im.height))
  g.fillStyle=pattern;g.fillRect(0,0,width,height)
  dst.set(g.getImageData(0,0,width,height).data)
 }
 return specular
}
