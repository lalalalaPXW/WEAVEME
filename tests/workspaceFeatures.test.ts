import {expect,it} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {contextFor} from '../src/studio/LocalAssistant'
import {layerMatrix,replacePivot,toLocal} from '../src/studio/photoLayer'
import {digits,defaultPlacement,fingerFit} from '../src/studio/fingerFit'
import {shadePixels,catalogKeys,catalogLayers} from '../src/studio/JewelryLibrary'
import {profiles,sizes} from '../vendor/lilivy/ring'
import {bandGeometry,defaultBand} from '../src/studio/RingBand'
import {atelierWeave} from '../src/studio/atelierWeave'
import {clothLibrary} from '../src/studio/atelierFabrics'
import {bodyColors,paintSeries} from '../src/studio/ColorSeries'
import {season} from '../src/studio/Season'

it('keeps the original covers when pinned, and cycles five distinct sets every five days',()=>{
 const start=100000000,period=5*86400000
 expect(season(0,start+period).index).toBe(0)
 expect(season(start,start+period-1).index).toBe(0)
 expect(season(start,start+period).index).toBe(1)
 expect(season(start,start+5*period).index).toBe(0)
 for(let i=0;i<5;i++)expect(new Set(season(start,start+i*period).ids).size).toBe(8)
})

it('saves a series with its source, rejects locked recoloring and restores the entire change',async()=>{
 const p=fresh(),colors=bodyColors(p)
 colors[0]='#1c3142';colors[1]='#476588'
 const item={colors,title:'夜蓝',source:'个人配色',id:uid(),revision:0}
 const engine=new DesignEngine(p)
 engine.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'series',series:[item]}]})
 const saved=engine.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project.series).toEqual([item])
 const ops=paintSeries(saved,item)
 expect(ops.length).toBe(2)
 saved.parts[1].locked=true
 expect(()=>paintSeries(saved,item)).toThrow(/锁定/)
 engine.execute({id:uid(),projectId:p.id,baseRevision:1,operations:ops})
 expect(bodyColors(engine.getSnapshot())).toEqual(colors)
 engine.undo()
 expect(bodyColors(engine.getSnapshot())).toEqual(bodyColors(p))
})

it('retires only unreferenced layers when editing an existing photo and restores them on undo',()=>{
 const p=fresh()
 const asset=(id:string)=>({id,source:id+'.png',sha256:'0'.repeat(64),usage:'personal' as const})
 const coat={...asset('coat'),parent:'raw',photoLayers:[{image:'panel',x:0,y:0,w:1,h:1}]}
 const old={...asset('old'),parent:'raw',photoLayers:[{image:'oldPanel',x:0,y:0,w:1,h:1}]}
 p.assets=[asset('raw'),asset('panel'),asset('oldPanel'),coat,old,asset('unrelated')]
 p.parts.push({...object('brooch','胸针','front0',4),photo:true,sourceAsset:'old'})
 p.textile={assetId:'coat',strength:.22,repeat:1}
 const engine=new DesignEngine(p)
 const next={...asset('new'),parent:'raw',photoLayers:[{image:'panel',x:10,y:0,w:1,h:1}]}
 const b={id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'photoSources' as const,assets:[next]},
  {type:'edit' as const,target:p.parts.at(-1)!.id,patch:{sourceAsset:'new'}}]}
 expect(engine.preview(b).assets.map(a=>a.id)).toEqual(['raw','panel','coat','unrelated','new'])
 engine.execute(b)
 expect(engine.getSnapshot().parts.length).toBe(p.parts.length)
 engine.undo()
 expect(engine.getSnapshot().assets).toEqual(p.assets)
})

it('bounds the text context and leaves assets, identifiers and older messages out',()=>{
 const p=fresh()
 p.assets.push({source:'secret.jpg',id:'secret',usage:'unknown',sha256:'1'.repeat(64)})
 const data=contextFor(p,p.parts[0].id,['oldest','1','2','3','4'],'圆领怎么搭配首饰')
 expect(data.history).not.toContain('oldest')
 expect(data.project).toContain('选中')
 expect(data.reference).toContain('领型')
 expect(JSON.stringify(data)).not.toContain('secret')
 expect(JSON.stringify(data)).not.toContain(p.id)
})
it('preserves thread coordinates when moving the pivot of a rotated, mirrored cut',()=>{
 const l={x:-111,y:80,w:.6,h:1.4,angle:72,mirror:true}
 const old=layerMatrix(l,[33,51])
 const next=replacePivot(l,[33,51],[287,321])
 layerMatrix(next,[287,321]).forEach((n,i)=>expect(n).toBeCloseTo(old[i]))
 const [a,b,c,d,e,f]=old
 const [u,v]=toLocal(next,[287,321],[a*20+c*170+e,b*20+d*170+f])
 expect(u).toBeCloseTo(20);expect(v).toBeCloseTo(170)
})
it('keeps layer stitches in the checked project package',async()=>{
 const p=fresh(),bytes=new Uint8Array([4])
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 const asset={id:'a',source:'thread',usage:'personal' as const,sha256:hash}
 p.assets.push(asset,{...asset,id:'b',photoLayers:[{image:'a',x:0,y:10,w:1,h:1,stitches:[{points:[[10,20],[13,80]],color:'#309216',weight:2}]}]})
 expect((await unpackProject(await packProject(p,{a:bytes,b:bytes}))).project.assets).toEqual(p.assets)
 p.assets[1].photoLayers![0].stitches![0].weight=11
 await expect(packProject(p,{a:bytes,b:bytes})).rejects.toThrow()
})
for(const [digit,name] of digits.entries())it('fits '+name+' and suppresses ambiguous crossed wrists',()=>{
 const wrist={x:.45,y:.5,z:-.2,visibility:.8}
 const marks=Array.from({length:21},()=>({...wrist,z:0}))
 marks[17].x=.51
 const i=digit===4?2:5+4*digit
 marks[i].y=.46;marks[i+1].y=.41;marks[i+1].x=marks[i].x
 const placement={...defaultPlacement,digit,position:.5,scale:1.12}
 const result=fingerFit([marks],wrist,800,600,230,placement)!
 expect(result.center.y).toBeCloseTo(339);expect(result.ringScale).toBe(1.12)
 expect(fingerFit([marks],wrist,800,600,230,placement,wrist)).toBeUndefined()
})
it('maps the OBJ group colors to visible 2D pixels with unchanged alpha',()=>{
 for(const key of catalogKeys){
  const paint=(color:string)=>shadePixels({color,catalogModel:{key,colors:catalogLayers(key).map(()=>color)}})
  const red=paint('#ff0000'),blue=paint('#0000ff')
  expect(red.some((v,k)=>k%4===0&&v>blue[k])).toBe(true)
  expect(red.every((v,k)=>k%4!==3||blue[k]===v)).toBe(true)
 }
})
it('uses each Atelier preset frequency and keeps photo pixels immutable',()=>{
 const bytes=new Uint8ClampedArray(128*128*4).fill(200)
 const source={width:128,height:128,data:bytes} as ImageData
 const maps=clothLibrary.map(p=>atelierWeave(source,new Uint8Array(bytes.length).fill(128),p.id))
 expect(maps.every(m=>m.every((v,k)=>k%4!==3||v===200))).toBe(true)
 expect(maps.some(m=>m.some((v,i)=>v!==maps[0][i]))).toBe(true)
 expect(bytes.every(v=>v===200)).toBe(true)
})
it('uses lilivy scale limits and rounds only the displayed sizes',()=>{
 expect(sizes(11.63+.8128*7).us).toBe(7)
 expect(sizes(40/Math.PI).uk).toBe('C')
 expect(sizes(13).jp).toBe(1)
 expect(sizes(80/Math.PI).us).toBeNull()
 expect(()=>sizes(26)).toThrow()
})
for(const profile of profiles)it('makes a closed, correctly sized '+profile+' band for STL',()=>{
 const g=bandGeometry({...defaultBand,profile},true)
 const p=g.attributes.position,idx=g.index!,edges=new Map<string,number>()
 let rMin=Infinity,rMax=0
 const key=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)].map(t=>Math.round(t*1e5)).join(',')
 for(let k=0;k<idx.count;k+=3){
  const ids=[0,1,2].map(i=>idx.getX(k+i))
  ids.forEach((i,n)=>{
   const r=Math.hypot(p.getX(i),p.getY(i))
   rMin=Math.min(rMin,r);rMax=Math.max(rMax,r)
   const a=key(i),b=key(ids[(n+1)%3])
   if(a===b)throw Error('zero length edge')
   const edge=[a,b].sort().join('/')
   edges.set(edge,(edges.get(edge)??0)+1)
  })
 }
 expect(rMin*2).toBeCloseTo(17);expect(rMax*2).toBeCloseTo(20.2)
 expect([...edges.values()].every(n=>n===2)).toBe(true)
 expect(p.array.every(Number.isFinite)).toBe(true)
 g.dispose()
})
it('applies ring dimensions atomically and preserves locks, undo and redo',()=>{
 const p=fresh(),part=object('brooch','戒指','front0',4)
 p.parts.push(part)
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'edit' as const,target:part.id,patch:{band:defaultBand}}]}
 const engine=new DesignEngine(p)
 engine.execute(batch)
 expect(engine.getSnapshot().parts.at(-1)?.band).toEqual(defaultBand)
 engine.undo();expect(engine.getSnapshot().parts.at(-1)?.band).toBeUndefined()
 engine.redo();expect(engine.getSnapshot().parts.at(-1)?.band).toEqual(defaultBand)
 part.locked=true
 expect(()=>new DesignEngine(p).preview(batch)).toThrow()
})
