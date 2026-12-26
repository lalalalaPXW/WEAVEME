import {it,expect} from 'vitest'
import {createProject,type Batch,readProject} from '../src/contracts'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {palette} from '../src/modules/color'

const initial=createProject('g01')
const edit:Batch={id:'one',projectId:'g01',baseRevision:0,operations:[
  {type:'edit',target:'print',patch:{sizeXY:[.12,.12]}},
  {type:'edit',target:'brooch',patch:{anchorXY:[.24,.37]}}
]}
it('100 previews and repeated confirmation produce one undo step',()=>{
  const engine=new DesignEngine(initial)
  for(let i=0;i<100;i++) engine.preview(edit)
  expect(engine.canUndo).toBe(false)
  expect(engine.getSnapshot()).toEqual(initial)
  expect(engine.execute(edit)).toEqual({revision:1,changed:true})
  engine.execute(edit)
  const after=engine.getSnapshot()
  engine.undo()
  expect(engine.canUndo).toBe(false)
  expect(engine.getSnapshot().parts).toEqual(initial.parts)
  engine.redo()
  expect(engine.getSnapshot().parts).toEqual(after.parts)
  engine.restore(0)
  expect(engine.getSnapshot()).toEqual({...initial,revision:4})
  engine.undo()
  expect(engine.getSnapshot().parts).toEqual(after.parts)
})
it('rejects whole batch on lock, stale preview or invalid coordinates',()=>{
  const p=structuredClone(initial)
  p.parts[2].locked=true
  const engine=new DesignEngine(p)
  expect(()=>engine.execute(edit)).toThrow('锁定')
  expect(engine.getSnapshot()).toEqual(p)
  expect(engine.canUndo).toBe(false)
  engine.execute({...edit,id:'unlock',operations:[{type:'lock',target:'brooch',locked:false}]})
  expect(()=>engine.execute(edit)).toThrow('版本冲突')
  expect(()=>engine.execute({...edit,baseRevision:1,operations:[...edit.operations,
    {type:'edit',target:'print',patch:{anchorXY:[0,0]}}]})).toThrow()
  expect(engine.getSnapshot()).toEqual({...initial,revision:1})
})
it('preserves ten confirmed edits through an offline roundtrip',async()=>{
  const engine=new DesignEngine(initial)
  const colors=palette('#304B3B')
  for(let i=0;i<10;i++)engine.execute({...edit,id:String(i),baseRevision:i,operations:[
    {type:'edit',target:'print',patch:{color:colors[i%4]}}
  ]})
  const saved=engine.getSnapshot()
  expect(saved.revision).toBe(10)
  const {project}=await unpackProject(await packProject(saved))
  expect(project).toEqual(saved)
  expect(()=>readProject({...project,schemaVersion:2})).toThrow()
})
it('ignores empty edits and clears redo after a different edit',()=>{
  const engine=new DesignEngine(initial)
  engine.execute({...edit,id:'nothing',operations:[{type:'edit',target:'print',patch:{}}]})
  expect(engine.canUndo).toBe(false)
  engine.execute(edit)
  engine.undo()
  engine.execute({...edit,id:'other',baseRevision:2})
  expect(engine.canRedo).toBe(false)
})
