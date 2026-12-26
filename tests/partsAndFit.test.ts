import {it,expect} from 'vitest'
import {estimate} from '../src/studio/Costs'
import {photoPalette} from '../src/studio/photoPalette'
import {layerMatrix,toLocal,sweep} from '../src/studio/photoLayer'
import {boundary} from '../src/studio/photoShape'
import {partition,similarRegion,islands,fillUnderlay,sleeves} from '../src/studio/photoParts'
import {prongGeometry,prongOffset,alloys,estimateMass,defaultProng} from '../vendor/jewelcraft/jewelry'
import {bandVolume,defaultBand} from '../src/studio/RingBand'
import {assemblyStl} from '../src/studio/AssemblyStl'
import {assemble} from '../src/studio/MaterialFactory'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {pairTrack,handTransform} from '../src/studio/handTransform'
import {ringGesture,defaultPlacement} from '../src/studio/fingerFit'
import {packProject,unpackProject} from '../src/modules/project-delivery'

it('respects individual expiry, MOQ and fixed setup fees when proposing an affordable quantity',()=>{
 const p=fresh()
 const costs={fabric:'待确认' as const,process:'待确认' as const,count:10,shirt:30,printing:0,pin:0,setup:50,budget:200}
 const prices={shirt:{minimum:4,until:'2099-12-31'},setup:{until:'2099-01-01'}}
 expect(estimate(p,{...costs,validUntil:'2001-01-01',quotes:prices})).toMatchObject({subtotal:350,pending:0,alternative:5,excess:150})
 prices.shirt.minimum=6
 expect(estimate(p,{...costs,quotes:prices}).alternative).toBeUndefined()
 prices.shirt.minimum=11
 expect(estimate(p,{...costs,quotes:prices})).toMatchObject({subtotal:50,pending:1})
 prices.shirt.until='2001-01-02'
 expect(estimate(p,{...costs,quotes:prices}).items[0].reason).toBe('已过期')
})
it('detects directional colour change, ignoring transparency and declining flat inputs',()=>{
 const data=new Uint8ClampedArray(32*32*4)
 for(let i=0;i<1024;i++)data.set([i%32*8,120,240-i%32*7,255],4*i)
 const image={width:32,height:32,data} as ImageData
 const palette=photoPalette(image)
 expect(Math.abs(palette.gradient!.angle)).toBeLessThan(1)
 expect(palette.colors.length).toBeGreaterThan(3)
 data.fill(192);expect(photoPalette(image).gradient).toBeUndefined()
 data.fill(0);expect(()=>photoPalette(image)).toThrow()
})
it('only estimates enclosed cut areas, leaves the source alone and rejects open boundaries',()=>{
 const data=new Uint8ClampedArray(400).fill(255)
 const cut=new Uint8ClampedArray(100)
 for(let y=2;y<8;y++)for(let x=2;x<8;x++){cut[y*10+x]=255;data.fill(0,(y*10+x)*4,(y*10+x+1)*4)}
 const frame={width:10,height:10,data} as ImageData
 expect(fillUnderlay(frame,cut).every(v=>v===255)).toBe(true)
 expect(data[224]).toBe(0)
 data[21*4+3]=0
 expect(()=>fillUnderlay(frame,cut)).toThrow()
 cut[4]=255
 expect(()=>fillUnderlay(frame,cut)).toThrow()
})
it('splits only the connected matching patch without losing alpha or crossing a transparent cut',()=>{
 const data=new Uint8ClampedArray(16*8*4).fill(255)
 for(let i=0;i<8;i++)data[(i*16+7)*4+3]=0
 data[3]=101
 const mask=similarRegion({data,width:16,height:8} as ImageData,3,3,5)
 const alpha=Uint8ClampedArray.from(mask,(_,i)=>data[i*4+3])
 const [outside,inside]=partition(alpha,mask)
 expect(outside[8]).toBe(255);expect(inside[0]).toBe(101)
 expect(inside.every((v,i)=>v+outside[i]===alpha[i])).toBe(true)
 expect(()=>partition(alpha,alpha)).toThrow()
})
it('automatically separates large islands, keeps disconnected tiny details and respects capacity',()=>{
 const data=new Uint8ClampedArray(40*12)
 for(let y=0;y<10;y++)for(let i=0;i<3;i++)data.fill(255,y*40+12*i,y*40+12*i+9)
 data[460]=118
 const pieces=islands(data,40,2)
 expect(pieces).toHaveLength(2)
 expect(data.every((v,i)=>pieces[0][i]+pieces[1][i]===v)).toBe(true)
})
it('maps a rotated and mirrored bent sleeve back to the source and pins the shoulder',()=>{
 const cuff={joint:260,end:460,swing:32,length:127}
 const layer={x:70,y:-22,w:.92,h:1.1,angle:-17,mirror:true,cuff}
 const [a,b,c,d,e,f]=layerMatrix(layer,[400,350])
 expect(sweep(cuff,90)).toBe(0)
 const row=375,x=420+sweep(cuff,row),y=260+115*1.27
 const local=toLocal(layer,[400,350],[a*x+c*y+e,b*x+d*y+f])
 expect(local[0]).toBeCloseTo(420);expect(local[1]).toBeCloseTo(row)
})
it('traces the largest island when a detached part touches a corner pixel',()=>{
 const mask=new Uint8ClampedArray(10000)
 for(let y=10;y<60;y++)mask.fill(255,y*100+10,y*100+60)
 mask[6060]=255
 const ring=boundary(mask,100,100)
 expect(Math.max(...ring.map(([x])=>x))).toBe(.6)
})
it('separates the hem and sides of a flat top without inventing missing sleeves',()=>{
 const data=new Uint8ClampedArray(10000)
 for(let y=10;y<90;y++)data.fill(255,y*100+29,y*100+71)
 expect(()=>sleeves(data,100)).toThrow()
 for(let y=16;y<48;y++)data.fill(255,y*100+5,y*100+95)
 const [body,left,right]=sleeves(data,100)
 expect(left[3320]).toBe(255);expect(right[3380]).toBe(255)
 expect(body[6650]).toBe(255)
 expect(data.every((v,i)=>v===body[i]+left[i]+right[i])).toBe(true)
})
it('computes the annular volume and uses the JewelCraft reference density',()=>{
 const b={...defaultBand,profile:'flat' as const}
 expect(bandVolume(b)).toBeCloseTo(Math.PI*b.width*b.thickness*(b.diameter+b.thickness),7)
 expect(estimateMass(1000,'Yellow Gold 24K')).toBe(19.32)
 expect(alloys).toHaveLength(21)
 expect(()=>estimateMass(10,'unlisted')).toThrow()
})
it('scales every mesh in the assembly and fails closed without a size',()=>{
 const part=object('brooch','胸针','front0',4)
 expect(()=>assemblyStl(part)).toThrow(/总宽/)
 const {stl,size,triangles,meshes}=assemblyStl(part,45)
 expect(size[0]).toBeCloseTo(45,4)
 expect(meshes).toBeGreaterThan(6)
 expect(stl.byteLength).toBe(84+triangles*50)
 expect(stl.getUint32(80,true)).toBe(triangles)
 const ring=object('brooch','戒指','front0',4)
 const plain=assemblyStl({...ring,band:defaultBand})
 expect(plain.size[0]).toBeCloseTo(defaultBand.diameter+2*defaultBand.thickness,4)
 expect(assemblyStl({...ring,band:defaultBand,prongs:6}).meshes).toBeGreaterThan(plain.meshes+6)
})
it('keeps the applied setting, alloy and geometry through archive roundtrip and undo',async()=>{
 const p=fresh(),ring=object('brooch','戒指','front0',4)
 p.parts.push(ring)
 const patch={setting:{...defaultProng,dome:125},prongs:6 as const,band:{...defaultBand,alloy:'Silver Sterling'}}
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'edit',target:ring.id,patch}]})
 const saved=(await unpackProject(await packProject(engine.getSnapshot()))).project.parts.at(-1)!
 expect(saved).toMatchObject(patch)
 expect(assemble(saved).children.filter(n=>n.name.startsWith('JewelCraft-prong'))).toHaveLength(6)
 const g=prongGeometry(1,patch.setting);g.computeBoundingBox()
 expect(g.boundingBox!.max.z).toBeCloseTo(.19+.13*1.25)
 expect(prongOffset(1,1)).toBeCloseTo(.987)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.setting).toBeUndefined()
})
const mark=(x:number,pinch=.16)=>({x,y:.5,pinch,spread:false,scissors:false,gap:.32,angle:0})
it('previews the free-hand adjustment, requires release and cancels on missing marks',()=>{
 const grab=ringGesture(),base={...defaultPlacement}
 expect(grab(base,10,mark(.2))).toBeUndefined()
 grab(base,20,mark(.2,.8))
 grab(base,30,mark(.2));grab(base,40,mark(.22))
 const result=grab(base,50,{...mark(.3),y:.3})
 expect(result?.placement.scale).toBeCloseTo(1.34)
 expect(result?.placement.position).toBeCloseTo(.54)
 expect(grab(base,60,mark(.3,.7))?.commit).toBe(true)
 grab(base,70,mark(.3));grab(base,80)
 expect(grab(base,90,mark(.35))).toBeUndefined()
 expect(grab(base,100,mark(.35,.8))).toBeUndefined()
 expect(base).toEqual(defaultPlacement)
})
it('handles reordered hands, releases once, and cancels on loss or revision change',()=>{
 const pair=pairTrack()
 const move=(t:number,pinch:number,rev=0)=>pair([mark(.6+t/1000,pinch),mark(.4-t/1000,pinch)],t,rev)
 move(1,.8);move(10,.15)
 expect(pair([mark(.38),mark(.62)],20,0).type).toBe('预演')
 move(30,.15)
 expect(move(40,.8)).toMatchObject({type:'提交',zoom:expect.closeTo(.26/.22)})
 expect(move(50,.8).type).toBe('等待')
 move(60,.15)
 expect(pair([],70,0).type).toBe('取消')
 expect(move(75,.15).type).toBe('等待')
 move(76,.8);move(78,.15)
 expect(move(80,.15,1).type).toBe('取消')
})
it('transforms grouped pieces in one M05 batch and rejects a locked member',()=>{
 const p=fresh(),group=uid()
 const a=object('brooch','胸针','front0',6),b=object('brooch','胸针','front0',5)
 a.group=b.group=group;a.anchorXY=[.5,.5];b.anchorXY=[.6,.5]
 p.parts.push(a,b)
 const transform=()=>handTransform(p,'front',{x:.5,y:.5},{x:.5,y:.5},.8,Math.PI/2)
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:transform().ops})
 expect(engine.getSnapshot().parts.at(-1)!.anchorXY[1]).toBeCloseTo(.58)
 engine.undo();expect(engine.getSnapshot().parts).toEqual(p.parts)
 b.locked=true;expect(transform).toThrow(/锁定/)
})
