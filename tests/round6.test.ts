import 'fake-indexeddb/auto'
import {expect,it} from 'vitest'
import {fresh} from '../src/modules/garments'
import {loadLocal,saveLocal,savedIds,moveSaved} from '../src/modules/project-delivery'
import {study} from '../src/studio/lessons'
it('restores the same project and does not replace another copy',async()=>{
 const p=fresh()
 await saveLocal(p)
 await moveSaved(p.id)
 expect(await savedIds()).not.toContain(p.id)
 expect(await savedIds(true)).toContain('trash:'+p.id)
 await moveSaved(p.id,true)
 expect((await loadLocal(p.id))?.project).toEqual(p)
 await moveSaved(p.id)
 await expect(saveLocal({...p,name:'新稿'})).rejects.toThrow('回收站')
 expect(await loadLocal(p.id)).toBeUndefined()
 await moveSaved(p.id,true)
 expect((await loadLocal(p.id))?.project).toEqual(p)
})
it('retrieves matching notes and abstains on unsupported claims',()=>{
 expect(study('金属和宝石的光泽')[0][1]).toBe('金属与宝石')
 expect(study('这块面料缩水率是多少')).toEqual([])
})
it('protects newer saves and keeps ten distinct recoverable snapshots across trash moves',async()=>{
 const p=fresh()
 const first=await saveLocal(p,{},null)
 expect(await saveLocal(p,{},first)).toBe(first)
 for(let i=1;i<=12;i++)await saveLocal({...p,name:'稿'+i})
 await expect(saveLocal(p,{},first)).rejects.toThrow('版本')
 await moveSaved(p.id)
 await moveSaved(p.id,true)
 const latest=await loadLocal(p.id)
 expect(latest?.history).toHaveLength(10)
 expect(latest?.project.name).toBe('稿12')
 expect((await loadLocal(p.id,latest!.history[9]))?.project.name).toBe('稿2')
 expect(await loadLocal(p.id,first)).toBeUndefined()
 expect(await savedIds()).not.toContain('meta,'+p.id)
})
