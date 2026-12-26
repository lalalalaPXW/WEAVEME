import {expect,it} from 'vitest'
import {fresh,object} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {engraving,sliceMetal,stone,recut,stoneCenter,type Piece} from '../src/studio/goldsmith'
import {assemble,booleanPiece} from '../src/studio/MaterialFactory'
import {locate,siteOf} from '../src/studio/wearAnchor'
import {sheerPixels} from '../src/studio/sheer'

const plate:Piece={material:'金属',id:'base',color:'#d6aca6',gloss:92,shadow:43,depth:6,points:[[-20,-20],[20,-20],[20,20],[-20,20]]}
const ruby=stone({cut:'水滴',spin:15,claws:6,metal:'#fffaaa'},10,6,5,'#be163c',7)
it('cuts across a metal outline and subtracts a hand-drawn groove',()=>{
 const [a,b]=sliceMetal(plate,[-22,-13],[22,11])
 expect(a.id).not.toBe(b.id)
 expect(a.points.filter(p=>b.points.includes(p))).toHaveLength(2)
 expect(()=>sliceMetal(plate,[-20,32],[18,31])).toThrow()
 const cutter:Piece={...plate,id:'tool',depth:2,combine:{target:plate.id,action:'浅槽'},points:engraving([[-10,2],[-4,-2],[2,1],[9,4]],1.3)}
 const cut=booleanPiece(plate,[cutter])
 expect(cut.attributes.position.array.every(Number.isFinite)).toBe(true)
 cut.dispose()
})
it('keeps each recut centered and builds the requested individual claws',()=>{
 const emerald=recut(ruby,{...ruby.mount!,claws:4,spin:40,cut:'菱形'},7)
 const [x,y]=stoneCenter(emerald)
 expect(x).toBeCloseTo(10);expect(y).toBeCloseTo(6)
 const part={...object('brooch','自制首饰','front0',5),pieces:[plate,ruby,{...emerald,id:'second'}]}
 let count=0
 assemble(part).traverse(o=>{if(o.name.startsWith('JewelCraft-prong'))count++})
 expect(count).toBe(10)
})
it('stores a standalone jewel in one reversible change without accepting an invalid attachment',async()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const part=object('brooch','自制首饰','front0',5)
 part.visible=false;part.anchorXY=[.1,.1];part.pieces=[plate,ruby]
 engine.execute({id:'stone',baseRevision:0,projectId:p.id,operations:[{type:'add',part}]})
 expect(()=>engine.execute({id:'attach',baseRevision:1,projectId:p.id,operations:[{type:'edit',target:part.id,patch:{visible:true}}]})).toThrow()
 const current=engine.getSnapshot()
 expect((await unpackProject(await packProject(current))).project).toEqual(current)
 engine.undo()
 expect(engine.getSnapshot().parts).toEqual(p.parts)
})
it.each(['ring3','ring4'] as const)('recuts only the single center stone of %s',key=>{
 const p=object('brooch','戒指','front0',5)
 p.catalogModel={key,recut:{cut:'水滴',size:95,spin:25}}
 const root=assemble(p),name=key==='ring3'?'Gem_03':'Gem_02'
 const center=root.getObjectByName(name)
 expect(center?.position.y).toBeCloseTo(.386)
 expect(root.children[0].children.filter(c=>c.position.y===0).length).toBeGreaterThan(1)
})
it('uses hand-only wrist landmarks even when hand visibility is zero and rejects ambiguous hands',()=>{
 const hand=Array.from({length:21},()=>({x:.5,y:.7,z:0,visibility:0}))
 hand[9].y=.4;hand[5].x=.39;hand[17].x=.61
 expect(locate(siteOf('手链'),[hand],720,720,0,false)?.center.y).toBeLessThan(216)
 expect(locate('手腕',[hand,hand],720,720,0,false)).toBeUndefined()
})
it('anchors ankle chains on the selected visible shin and hides on loss',()=>{
 const pose=Array.from({length:33},()=>({x:.3,y:.65,z:0,visibility:1}))
 pose[27].y=pose[28].y=.9;pose[26].x=pose[28].x=.7
 expect(locate(siteOf('脚链'),[pose],1000,800,0,true)?.center.x).toBeCloseTo(700)
 expect(locate('脚踝',[pose],1000,800,0,false)?.center.x).toBeCloseTo(300)
 pose[27].visibility=.2
 expect(locate('脚踝',[pose],1000,800,0,false)).toBeUndefined()
})
it('neutralizes sampled ground, preserving dark and colorful embroidery and exterior transparency',()=>{
 const input=new Uint8ClampedArray([192,169,151,255,183,26,56,255,16,60,38,255,240,220,212,0])
 for(const out of [sheerPixels(input,[],32,.25),sheerPixels(input,[[192,169,151]],32,.25)]){
  expect([...out.slice(0,4)]).toEqual([229,228,222,64])
  expect(out.slice(4)).toEqual(input.slice(4))
 }
 expect(input[3]).toBe(255)
})
