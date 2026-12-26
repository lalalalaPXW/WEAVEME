import {expect,it} from 'vitest'
import {fresh} from '../src/modules/garments'
import {browserTool,toolExamples,toolOps} from '../src/studio/studioTools'

it('previews a jewel and preserves its metal through a stone edit without a model',()=>{
 const p=fresh(),q=toolExamples.design_jewel
 const draft=toolOps(p,'design_jewel','',q,browserTool(p,'design_jewel','',q))
 const add=draft.ops[0]
 if(add.type!=='add')throw Error('expected a jewel')
 expect(add.part).toMatchObject({label:'戒指',jewel:{accent:'#078360',shape:'水滴'},band:{diameter:17}})
 expect(p.parts.some(t=>t.id===add.part.id)).toBe(false)
 const next={...p,parts:[...p.parts,add.part]},edit=toolExamples.edit_jewel
 const raw=browserTool(next,'edit_jewel',add.part.id,edit)
 const change=toolOps(next,'edit_jewel',add.part.id,edit,raw)
 expect(change.ops[0]).toMatchObject({type:'edit',patch:{color:add.part.color,jewel:{shape:'菱形',accent:'#162d6b'}}})
 expect(()=>browserTool(next,'edit_jewel','missing',edit)).toThrow()
 expect(()=>browserTool(next,'design_jewel','','略微修改一下')).toThrow()
})

it('keeps garment and layer changes on the same validated operation path',()=>{
 const p=fresh(),q=toolExamples.build_garment
 const work=toolOps(p,'build_garment','',q,browserTool(p,'build_garment','',q))
 expect(work.plan?.shape).toBe('披风')
 const op=work.ops.find(o=>o.type==='drapes')
 if(op?.type!=='drapes')throw Error('expected layers')
 const next={...p,drapes:op.layers},id=op.layers[0].id,edit=toolExamples.style_layer
 const change=toolOps(next,'style_layer',id,edit,browserTool(next,'style_layer',id,edit))
 expect(change.ops[0].type).toBe('drapes')
 expect(()=>browserTool(p,'style_layer','missing',edit)).toThrow()
})
